// Voice notes: recording (MediaRecorder) and playback bubble.
import { h, icon, fmtTime, hashHue } from '../utils.js';
import { CONFIG } from '../config.js';

export function pickMime() {
  if (!window.MediaRecorder) return '';
  return ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
}
export const voiceSupported = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);

export class VoiceRecorder {
  constructor({ onTick, onLevels, onLimit }) {
    this.onTick = onTick; this.onLevels = onLevels; this.onLimit = onLimit;
    this.chunks = []; this.startedAt = 0; this.cancelled = false;
  }

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const mime = pickMime();
    this.rec = new MediaRecorder(this.stream, mime ? { mimeType: mime } : undefined);
    this.rec.ondataavailable = (e) => { if (e.data.size) this.chunks.push(e.data); };
    this.rec.start(250);
    this.startedAt = performance.now();
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      const src = this.ctx.createMediaStreamSource(this.stream);
      this.an = this.ctx.createAnalyser(); this.an.fftSize = 64; src.connect(this.an);
      const data = new Uint8Array(this.an.frequencyBinCount);
      const loop = () => {
        if (!this.an) return;
        this.an.getByteFrequencyData(data);
        this.onLevels?.([...data].slice(0, 16).map((v) => v / 255));
        this.raf = requestAnimationFrame(loop);
      };
      loop();
    } catch { /* visualiser is optional */ }
    this.timer = setInterval(() => {
      const s = (performance.now() - this.startedAt) / 1000;
      this.onTick?.(s);
      if (s >= CONFIG.LIMITS.VOICE_NOTE_MAX_SECONDS) this.onLimit?.();
    }, 200);
  }

  cleanup() {
    clearInterval(this.timer); cancelAnimationFrame(this.raf); this.an = null;
    this.ctx?.close?.().catch(() => {});
    this.stream?.getTracks().forEach((t) => t.stop());
  }

  /** Stops and resolves with {blob, durationSec}. */
  stop() {
    return new Promise((resolve) => {
      const durationSec = Math.min(CONFIG.LIMITS.VOICE_NOTE_MAX_SECONDS, (performance.now() - this.startedAt) / 1000);
      this.rec.onstop = () => {
        const type = this.rec.mimeType || pickMime() || 'audio/webm';
        this.cleanup();
        resolve({ blob: new Blob(this.chunks, { type: type.split(';')[0] }), durationSec });
      };
      if (this.rec.state !== 'inactive') this.rec.stop(); else this.rec.onstop();
    });
  }

  cancel() {
    this.cancelled = true;
    try { if (this.rec && this.rec.state !== 'inactive') { this.rec.onstop = null; this.rec.stop(); } } catch { /* ignore */ }
    this.cleanup();
  }
}

// ---- playback ------------------------------------------------------------------
let playing = null; // only one voice note plays at a time

export function voiceBubble(msg) {
  const bars = 28;
  const seed = hashHue(msg.id || '') + 7;
  const wave = h('div', { class: 'wave', role: 'slider', 'aria-label': 'Voice note position', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0', tabindex: '0' },
    Array.from({ length: bars }, (_, i) => h('i', { style: { height: `${25 + ((seed * (i + 3) * 37) % 70)}%` } })));
  const label = h('span', { class: 'small' }, fmtTime(msg.durationSec || 0));
  const btn = h('button', { class: 'vbtn', type: 'button', 'aria-label': 'Play voice note' }, icon('play', 18));
  let audio = null;

  const paint = (ratio) => {
    [...wave.children].forEach((b, i) => b.classList.toggle('on', i / bars < ratio));
    wave.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
  };
  const setIcon = (name) => btn.replaceChildren(icon(name, 18));
  function stop() { audio?.pause(); setIcon('play'); btn.setAttribute('aria-label', 'Play voice note'); }

  btn.addEventListener('click', () => {
    if (!msg.audioUrl) { label.textContent = 'Unavailable'; return; }
    if (!audio) {
      audio = new Audio(msg.audioUrl);
      audio.preload = 'metadata';
      audio.ontimeupdate = () => { const d = audio.duration || msg.durationSec || 1; paint(audio.currentTime / d); label.textContent = fmtTime(audio.currentTime); };
      audio.onended = () => { paint(0); setIcon('play'); label.textContent = fmtTime(msg.durationSec || 0); playing = null; };
    }
    if (!audio.paused) { stop(); return; }
    if (playing && playing !== stop) playing();
    playing = stop;
    audio.play().then(() => { setIcon('pause'); btn.setAttribute('aria-label', 'Pause voice note'); }).catch(() => { label.textContent = 'Cannot play'; });
  });
  wave.addEventListener('click', (e) => {
    if (!audio) return;
    const r = wave.getBoundingClientRect();
    audio.currentTime = ((e.clientX - r.left) / r.width) * (audio.duration || msg.durationSec || 0);
  });
  return h('div', { class: 'voice' }, btn, wave, label);
}
