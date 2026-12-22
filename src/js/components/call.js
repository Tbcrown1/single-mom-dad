// Fixed-length 1 minute voice & video calls (WebRTC, 1-to-1).
//  - live mode: peer connection negotiated through your WebSocket signalling (see docs/API.md "Calls").
//  - mock mode: simulates the other person answering so the full UX can be reviewed.
// The 60 s limit is enforced here for UX, and MUST ALSO be enforced by the backend
// (short-lived TURN credentials + a server timer that sends "end").
import { h, icon, fmtTime, bus, sleep } from '../utils.js';
import { CONFIG } from '../config.js';
import { api } from '../api.js';
import * as realtime from '../realtime.js';
import { avatar, toast, friendlyError } from '../ui.js';
import { navigate } from '../router.js';

let active = null;

async function getMedia(type) {
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('insecure'), { name: 'InsecureContext' });
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    video: type === 'video' ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } } : false,
  });
}

function mediaErrorText(e) {
  if (e?.name === 'InsecureContext') return 'Calls need a secure (https) connection and a supported browser.';
  if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') return 'Camera or microphone access is blocked. Allow it in your browser settings, then try again.';
  if (e?.name === 'NotFoundError') return 'No microphone or camera was found on this device.';
  return 'We could not start the call. Please try again.';
}

class CallSession {
  constructor(o) {
    Object.assign(this, o);
    this.maxSeconds = Math.min(o.maxSeconds || CONFIG.LIMITS.CALL_SECONDS, CONFIG.LIMITS.CALL_SECONDS);
    this.ended = false; this.live = false; this.pendingIce = []; this.offs = []; this.waiters = {};
    this.done = new Promise((r) => { this.resolveDone = r; });
  }

  // ---- UI ---------------------------------------------------------------
  buildUi() {
    const video = this.type === 'video';
    this.remoteVideo = video ? h('video', { class: 'call-remote', autoplay: true, playsinline: true }) : null;
    this.remoteAudio = h('audio', { autoplay: true });
    this.localVideo = video ? h('video', { class: 'call-local', muted: true, autoplay: true, playsinline: true }) : null;
    this.statusEl = h('p', { class: 'muted', style: { color: 'rgba(255,255,255,.8)' } }, this.role === 'caller' ? 'Calling…' : 'Connecting…');
    this.timerEl = h('div', { class: 'call-timer', 'aria-live': 'off' }, fmtTime(this.maxSeconds));
    this.barEl = h('i', { style: { width: '100%' } });
    this.micBtn = h('button', { class: 'cbtn', type: 'button', 'aria-label': 'Mute microphone', 'aria-pressed': 'false', onClick: () => this.toggle('audio') }, icon('mic', 26));
    this.camBtn = video ? h('button', { class: 'cbtn', type: 'button', 'aria-label': 'Turn camera off', 'aria-pressed': 'false', onClick: () => this.toggle('video') }, icon('video', 26)) : null;
    this.endBtn = h('button', { class: 'cbtn end', type: 'button', 'aria-label': 'End call', onClick: () => this.finish('ended') }, icon('hangup', 30));
    this.controls = h('div', { class: 'call-controls' }, this.micBtn, this.camBtn, this.endBtn);
    this.root = h('div', { class: `call-overlay calling ${this.type}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': `${this.type === 'video' ? 'Video' : 'Voice'} call with ${this.peer.firstName}` },
      this.remoteVideo, this.remoteAudio, this.localVideo,
      h('div', { class: 'call-center' }, avatar(this.peer, 104), h('h2', this.peer.firstName), this.statusEl, this.timerEl),
      CONFIG.MODE === 'mock' ? h('p', { class: 'sim-note' }, 'Demo simulation: no live audio or video is connected.') : null,
      h('div', { class: 'call-bar', 'aria-hidden': 'true' }, this.barEl),
      h('p', { class: 'call-note' }, `Calls last exactly ${this.maxSeconds / 60 === 1 ? '1 minute' : this.maxSeconds + ' seconds'}. Never share money details or OTP codes.`),
      this.controls);
    document.getElementById('modal-root').append(this.root);
    document.body.classList.add('no-scroll');
    this.endBtn.focus();
  }

  toggle(kind) {
    const tracks = kind === 'audio' ? this.stream?.getAudioTracks() : this.stream?.getVideoTracks();
    if (tracks?.length) {
      const on = !tracks[0].enabled;
      tracks.forEach((t) => { t.enabled = on; });
      this.paintToggle(kind, on);
      return;
    }
    if (CONFIG.MODE !== 'mock') return;
    this.mockMediaState ||= { audio: true, video: true };
    this.mockMediaState[kind] = !this.mockMediaState[kind];
    this.paintToggle(kind, this.mockMediaState[kind]);
  }

  paintToggle(kind, on) {
    const btn = kind === 'audio' ? this.micBtn : this.camBtn;
    if (!btn) return;
    btn.classList.toggle('off', !on);
    btn.setAttribute('aria-pressed', String(!on));
    btn.setAttribute('aria-label', kind === 'audio' ? (on ? 'Mute microphone' : 'Unmute microphone') : (on ? 'Turn camera off' : 'Turn camera on'));
    btn.replaceChildren(icon(kind === 'audio' ? (on ? 'mic' : 'micoff') : (on ? 'video' : 'videooff'), 26));
  }

  // ---- signalling -------------------------------------------------------
  signal(kind, payload) { realtime.send('call:signal', { callId: this.callId, kind, payload }); }
  wait(kind, ms) {
    return new Promise((res) => {
      const t = setTimeout(() => res(null), ms);
      this.waiters[kind] = (p) => { clearTimeout(t); res(p ?? true); };
    });
  }
  onSignal = (m) => {
    if (!m || m.callId !== this.callId || this.ended) return;
    if (this.waiters[m.kind]) { const w = this.waiters[m.kind]; delete this.waiters[m.kind]; w(m.payload); return; }
    if (m.kind === 'ice') this.addIce(m.payload);
    if (m.kind === 'end' || m.kind === 'decline') this.finish(m.kind === 'decline' ? 'declined' : (m.payload?.reason === 'limit' ? 'limit' : 'ended'), true);
  };
  async addIce(c) {
    if (this.pc?.remoteDescription) { try { await this.pc.addIceCandidate(c); } catch { /* ignore */ } } else this.pendingIce.push(c);
  }
  async flushIce() { for (const c of this.pendingIce.splice(0)) { try { await this.pc.addIceCandidate(c); } catch { /* ignore */ } } }

  setupPc() {
    this.pc = new RTCPeerConnection({ iceServers: this.iceServers || [] });
    this.stream.getTracks().forEach((t) => this.pc.addTrack(t, this.stream));
    this.pc.onicecandidate = (e) => e.candidate && this.signal('ice', e.candidate);
    this.pc.ontrack = (e) => {
      const [s] = e.streams;
      if (this.remoteVideo) { this.remoteVideo.srcObject = s; this.remoteVideo.play().catch(() => {}); }
      this.remoteAudio.srcObject = s; this.remoteAudio.play().catch(() => {});
    };
    this.pc.onconnectionstatechange = () => {
      const st = this.pc.connectionState;
      if (st === 'connected') this.goLive();
      if (st === 'disconnected') this.statusEl.textContent = 'Reconnecting…';
      if (st === 'failed') this.finish('error');
    };
  }

  // ---- lifecycle --------------------------------------------------------
  async run() {
    this.buildUi();
    this.offs.push(bus.on('call:signal', this.onSignal));
    if (CONFIG.MODE === 'mock') {
      // Demo calls are simulated and never request real camera/microphone permissions.
      this.statusEl.textContent = this.role === 'caller' ? 'Calling demo profile…' : 'Joining demo call…';
      await sleep(1800);
      if (!this.ended) this.goLive();
      return this.done;
    }
    try { this.stream = await getMedia(this.type); } catch (e) { this.finish('permission', false, mediaErrorText(e)); return this.done; }
    if (this.localVideo) { this.localVideo.srcObject = this.stream; this.localVideo.play().catch(() => {}); }
    if (this.ended) return this.done;

    try {
      this.setupPc();
      if (this.role === 'caller') {
        if (!(await this.wait('accept', 30000))) { this.finish('no_answer'); return this.done; }
        const offer = await this.pc.createOffer();
        await this.pc.setLocalDescription(offer);
        const ans = this.wait('answer', 15000);
        this.signal('offer', offer);
        const a = await ans;
        if (!a) { this.finish('error'); return this.done; }
        await this.pc.setRemoteDescription(a); await this.flushIce();
      } else {
        const offerP = this.wait('offer', 20000);
        this.signal('accept');
        const offer = await offerP;
        if (!offer) { this.finish('error'); return this.done; }
        await this.pc.setRemoteDescription(offer); await this.flushIce();
        const answer = await this.pc.createAnswer();
        await this.pc.setLocalDescription(answer);
        this.signal('answer', answer);
      }
    } catch (e) { console.error(e); this.finish('error'); }
    return this.done;
  }

  goLive() {
    if (this.live || this.ended) return;
    this.live = true;
    this.root.classList.remove('calling'); this.root.classList.add('live');
    this.statusEl.textContent = 'Connected';
    const total = this.maxSeconds * 1000;
    const t0 = performance.now(); // performance.now keeps counting if the tab is throttled
    this.tick = setInterval(() => {
      const left = Math.max(0, total - (performance.now() - t0));
      this.timerEl.textContent = fmtTime(Math.ceil(left / 1000));
      this.barEl.style.width = `${(left / total) * 100}%`;
      this.root.classList.toggle('warn', left <= 10000);
      if (left <= 10000 && left > 9700) this.statusEl.textContent = '10 seconds left';
      if (left <= 0) this.finish('limit');
    }, 200);
  }

  finish(reason, remote = false, message = '') {
    if (this.ended) return;
    this.ended = true;
    clearInterval(this.tick);
    this.offs.forEach((o) => o());
    if (!remote && reason !== 'permission') { this.signal('end', { reason }); api.calls.end(this.callId, reason); }
    this.pc?.close();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.root.classList.remove('calling', 'live', 'warn');
    this.controls.remove();
    this.localVideo?.remove();
    const again = ['limit', 'ended', 'no_answer'].includes(reason);
    const name = this.peer.firstName;
    const text = {
      limit: ['Time is up', `Your 1-minute call with ${name} has ended. Keep the conversation going in chat.`],
      ended: ['Call ended', `Your call with ${name} has ended.`],
      declined: ['Call declined', `${name} is not available right now.`],
      no_answer: ['No answer', `${name} did not pick up. Try again later or send a voice note.`],
      permission: ['Cannot start the call', message],
      error: ['Connection lost', 'The call could not be completed. Please check your connection and try again.'],
    }[reason] || ['Call ended', ''];
    const close = () => { this.root.remove(); document.body.classList.remove('no-scroll'); active = null; this.resolveDone(); };
    const card = h('div', { class: 'call-end', role: 'alert' }, h('h2', text[0]), h('p', { class: 'muted' }, text[1]),
      h('div', { class: 'stack' },
        h('button', { class: 'btn btn-primary btn-block', type: 'button', onClick: () => { close(); if (!location.hash.includes(this.matchId)) navigate(`/chats/${this.matchId}`); } }, 'Back to chat'),
        again ? h('button', { class: 'btn btn-outline btn-block', type: 'button', onClick: () => { close(); startCall({ match: { id: this.matchId, user: this.peer }, type: this.type }); } }, 'Call again') : null));
    this.root.querySelector('.call-center')?.replaceWith(card);
    this.root.querySelector('.call-bar')?.remove();
    this.root.querySelector('.call-note')?.remove();
    this.root.querySelector('.sim-note')?.remove();
    card.querySelector('button')?.focus();
  }
}

export async function startCall({ match, type }) {
  if (active) { toast('You are already in a call.'); return; }
  active = true;
  let info;
  try { info = await api.calls.create(match.id, type); } catch (e) {
    active = null;
    toast(e.code === 'call_limit' ? e.message : friendlyError(e), { type: 'error' });
    return;
  }
  active = new CallSession({ ...info, type, peer: match.user, matchId: match.id, role: 'caller' });
  await active.run();
}

/** Incoming call ring screen (live mode: pushed by the server as "call:incoming"). */
export function handleIncoming(d) {
  if (active) { realtime.send('call:signal', { callId: d.callId, kind: 'decline' }); return; }
  active = true;
  let answered = false;
  const timeout = setTimeout(() => decline(), 30000);
  const root = h('div', { class: 'call-overlay calling', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': `Incoming ${d.type} call from ${d.peer.firstName}` },
    h('div', { class: 'call-center' }, avatar(d.peer, 104), h('h2', d.peer.firstName), h('p', CONFIG.MODE === 'mock' ? `Demo incoming ${d.type} call · 1 minute` : `Incoming ${d.type} call · 1 minute`)),
    h('div', { class: 'call-controls' },
      h('button', { class: 'cbtn end', type: 'button', 'aria-label': 'Decline', onClick: () => decline() }, icon('hangup', 30)),
      h('button', { class: 'cbtn ok', type: 'button', 'aria-label': 'Accept', onClick: () => accept() }, icon(d.type === 'video' ? 'video' : 'phone', 30))));
  function cleanup() { clearTimeout(timeout); root.remove(); }
  function decline() { if (answered) return; cleanup(); active = null; realtime.send('call:signal', { callId: d.callId, kind: 'decline' }); api.calls.end(d.callId, 'declined'); document.body.classList.remove('no-scroll'); }
  function accept() { answered = true; cleanup(); active = new CallSession({ ...d, role: 'callee' }); active.run(); }
  document.getElementById('modal-root').append(root);
  document.body.classList.add('no-scroll');
  root.querySelector('.ok').focus();
}
