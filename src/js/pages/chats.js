// Conversations list + chat thread. Text and voice notes ONLY: there is deliberately
// no attachment button, and the backend must reject any other message type.
import { h, icon, bus, uid, timeAgo, clockTime, fmtTime } from '../utils.js';
import { CONFIG } from '../config.js';
import { api } from '../api.js';
import { navigate } from '../router.js';
import { avatar, toast, emptyState, openModal, confirmDialog, friendlyError, spinner } from '../ui.js';
import { withShell } from '../components/shell.js';
import { voiceBubble, VoiceRecorder, voiceSupported } from '../components/voice.js';
import { startCall } from '../components/call.js';
import { openProfile, openReport, blockUser } from '../components/profile-sheet.js';
import { presenceLabel } from '../components/presence.js';
import { scamWarning } from '../shared/scam.js';
import { icebreakers } from '../components/icebreakers.js';
import { t } from '../i18n.js';

const preview = (m) => (!m ? 'Say hello' : m.type === 'voice' ? 'Voice note' : `${m.from === 'me' ? 'You: ' : ''}${m.text}`);

export function chatsPage(ctx) { return build(ctx, null); }
export function threadPage(ctx) { return build(ctx, ctx.params.id); }

async function build({ user }, activeId) {
  const listEl = h('div', { class: 'chat-list' }, spinner());
  const pane = h('section', { class: 'chat-pane' });
  const layout = h('div', { class: `chat-layout ${activeId ? 'has-thread' : 'list-only'}` }, listEl, pane);
  let matches = [];
  const cleanups = [];

  // ------------------------------------------------------------ list
  async function loadList() {
    try { ({ items: matches } = await api.matches.list()); } catch (e) { listEl.replaceChildren(h('p', { class: 'muted' }, friendlyError(e))); return; }
    paintList();
  }
  function paintList() {
    const fresh = matches.filter((m) => !m.lastMessage);
    const convos = matches.filter((m) => m.lastMessage);
    listEl.replaceChildren(
      h('div', { class: 'page-head' }, h('h1', t('Chats'))),
      fresh.length ? h('div', null, h('p', { class: 'label' }, 'New matches'), h('div', { class: 'new-matches' }, fresh.map((m) => h('button', { class: 'nm', type: 'button', onClick: () => navigate(`/chats/${m.id}`) }, avatar(m.user, 60), m.user.firstName)))) : null,
      convos.length || fresh.length ? h('div', null, convos.map((m) => h('a', { class: `chat-item ${m.unread ? 'unread' : ''}`, href: `#/chats/${m.id}`, 'aria-current': m.id === activeId ? 'true' : null },
        avatar(m.user, 52), h('div', { class: 'grow' }, h('div', { class: 'meta' }, h('span', { class: 'name' }, m.user.firstName), h('span', { class: 'muted small' }, timeAgo(m.lastMessage.createdAt))), h('div', { class: 'prev' }, preview(m.lastMessage))), m.unread ? h('span', { class: 'unread-dot', 'aria-label': 'Unread' }) : null)))
        : emptyState({ iconName: 'message', title: 'No matches yet', text: 'Like a few profiles in Discover. When it is mutual, your chat opens here.', action: h('a', { class: 'btn btn-primary', href: '#/discover' }, 'Go to Discover') }));
  }

  // ------------------------------------------------------------ thread
  async function openThread() {
    pane.replaceChildren(spinner());
    await loadList();
    const match = matches.find((m) => m.id === activeId);
    if (!match) { pane.replaceChildren(emptyState({ iconName: 'message', title: 'Conversation not found', text: 'It may have been removed.', action: h('a', { class: 'btn btn-primary', href: '#/chats' }, 'Back to chats') })); return; }
    const peer = match.user;
    const msgsEl = h('div', { class: 'msgs', role: 'log', 'aria-live': 'polite', 'aria-label': `Conversation with ${peer.firstName}` });
    const seen = new Set();
    let recorder = null;

    const addMsg = (m, { scroll = true } = {}) => {
      if (seen.has(m.id)) return;
      seen.add(m.id);
      msgsEl.append(bubble(m));
      if (scroll) msgsEl.scrollTop = msgsEl.scrollHeight;
    };
    function bubble(m) {
      const mine = m.from === 'me';
      // Only the receiver is warned about risky wording.
      const risk = !mine && m.type === 'text' ? scamWarning(m.text) : null;
      const el = h('div', { class: `bubble ${mine ? 'me' : ''} ${m.status || ''}`, 'data-id': m.id },
        m.type === 'voice' ? voiceBubble(m) : m.text, // plain text node: no HTML, no auto-links
        h('span', { class: 'bubble-meta' },
          h('time', { datetime: m.createdAt }, clockTime(m.createdAt)),
          mine ? h('small', { class: 'delivery-state', 'aria-label': m.status || 'sent' }, ({ sending: 'Sending…', sent: 'Sent', delivered: 'Delivered ✓', read: 'Read ✓✓', failed: 'Not sent · tap to retry' })[m.status] || 'Sent') : null),
        risk ? h('div', { class: 'scam-warning', role: 'note' }, icon('shield', 14), h('span', risk.message),
          h('button', { class: 'link-btn', type: 'button', onClick: () => openReport(peer) }, t('Report'))) : null);
      return el;
    }

    let olderCursor = null;
    const olderBtn = h('button', { class: 'btn btn-ghost btn-sm load-earlier', type: 'button', hidden: true }, 'Load earlier messages');
    const setOlder = (c) => { olderCursor = c || null; olderBtn.hidden = !olderCursor; };
    olderBtn.addEventListener('click', async () => {
      olderBtn.disabled = true;
      try {
        const { items, nextCursor } = await api.matches.messages(activeId, olderCursor);
        const height = msgsEl.scrollHeight;
        olderBtn.after(...items.filter((m) => !seen.has(m.id)).map((m) => { seen.add(m.id); return bubble(m); }));
        msgsEl.scrollTop += msgsEl.scrollHeight - height;
        setOlder(nextCursor);
      } catch (e) { toast(friendlyError(e), { type: 'error' }); }
      olderBtn.disabled = false;
    });
    msgsEl.append(olderBtn);

    try {
      const { items, nextCursor } = await api.matches.messages(activeId);
      setOlder(nextCursor);
      items.forEach((m) => addMsg(m, { scroll: false }));
      msgsEl.scrollTop = msgsEl.scrollHeight;
      api.matches.markRead(activeId).catch(() => {});
    } catch (e) { msgsEl.append(h('p', { class: 'muted center' }, friendlyError(e))); }

    cleanups.push(bus.on('message:new', ({ matchId, message }) => {
      if (matchId !== activeId) return;
      addMsg(message); api.matches.markRead(activeId).catch(() => {});
    }));
    // After a lost connection, fetch whatever arrived while we were away.
    cleanups.push(bus.on('resync', async () => {
      try {
        const { items } = await api.matches.messages(activeId);
        items.forEach((m) => addMsg(m));
        api.matches.markRead(activeId).catch(() => {});
      } catch { /* the next resync will try again */ }
    }));
    cleanups.push(bus.on('message:status', ({ matchId, messageId, status }) => {
      if (matchId !== activeId) return;
      const el = msgsEl.querySelector(`[data-id="${messageId}"]`);
      if (!el) return;
      el.classList.remove('sending', 'sent', 'delivered', 'read', 'failed');
      el.classList.add(status);
      const state = el.querySelector('.delivery-state');
      if (state) {
        state.textContent = ({ sending: 'Sending…', sent: 'Sent', delivered: 'Delivered ✓', read: 'Read ✓✓', failed: 'Not sent · tap to retry' })[status] || status;
        state.setAttribute('aria-label', status);
      }
    }));

    // header
    const menu = () => {
      const row = (label, ic, fn, danger) => h('button', { class: 'list-link', type: 'button', style: danger ? { color: 'var(--danger)' } : null, onClick: fn }, h('span', { class: 'row gap-sm' }, icon(ic, 18), label), icon('chevron', 16));
      const m = openModal({ title: peer.firstName, variant: 'sheet', content: h('div', null,
        row('View profile', 'user', () => { m.close(); openProfile(peer); }),
        row(t('Report'), 'flag', () => { m.close(); openReport(peer); }),
        row(t('Block'), 'lock', async () => { m.close(); if (await blockUser(peer)) navigate('/chats'); }, true),
        row('Unmatch', 'x', async () => {
          m.close();
          if (await confirmDialog({ title: `Unmatch ${peer.firstName}?`, message: 'The conversation will be deleted for both of you.', confirmText: 'Unmatch', danger: true })) {
            try { await api.matches.unmatch(activeId); navigate('/chats'); } catch (e) { toast(friendlyError(e), { type: 'error' }); }
          }
        }, true)) });
    };

    const head = h('div', { class: 'thread-head' },
      h('a', { class: 'btn-icon back-btn', href: '#/chats', 'aria-label': 'Back to chats' }, icon('back', 22)),
      h('button', { class: 'who', type: 'button', onClick: () => openProfile(peer), 'aria-label': `View ${peer.firstName}'s profile` }, avatar(peer, 42), h('span', null, h('b', peer.firstName), h('small', { class: 'muted' }, presenceLabel(peer) || peer.state))),
      h('button', { class: 'btn-icon', type: 'button', 'aria-label': 'Start a 1-minute voice call', onClick: () => startCall({ match, type: 'voice' }) }, icon('phone', 22)),
      h('button', { class: 'btn-icon', type: 'button', 'aria-label': 'Start a 1-minute video call', onClick: () => startCall({ match, type: 'video' }) }, icon('video', 22)),
      h('button', { class: 'btn-icon', type: 'button', 'aria-label': 'More options', onClick: menu }, icon('more', 22)));

    // safety tip (dismissible, remembered)
    let tipSeen = false; try { tipSeen = localStorage.getItem('smd_chat_tip') === '1'; } catch { /* ignore */ }
    if (!tipSeen) {
      const tip = h('div', { class: 'tip' }, icon('shield', 18), h('span', 'Stay safe: never send money or share OTP codes. Photos and videos cannot be sent in chat, and links appear as plain text.'),
        h('button', { class: 'btn-icon', type: 'button', 'aria-label': 'Dismiss', onClick: () => { tip.remove(); try { localStorage.setItem('smd_chat_tip', '1'); } catch { /* ignore */ } } }, icon('x', 16)));
      msgsEl.prepend(tip);

    }

    // composer
    const ta = h('textarea', { class: 'input', rows: '1', maxlength: String(CONFIG.LIMITS.MESSAGE_MAX), placeholder: t('Type a message'), 'aria-label': 'Message' });
    const sendBtn = h('button', { class: 'btn-icon send', type: 'button', 'aria-label': 'Send message' }, icon('send', 20));
    const micBtn = voiceSupported() ? h('button', { class: 'btn-icon', type: 'button', 'aria-label': 'Record a voice note' }, icon('mic', 22)) : null;
    const composer = h('div', { class: 'composer' }, ta, micBtn, sendBtn);

    ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = `${Math.min(120, ta.scrollHeight)}px`; });
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendText(); } });
    sendBtn.addEventListener('click', () => sendText());

    async function sendText(retryMsg) {
      const text = retryMsg?.text ?? ta.value.trim();
      if (!text) return;
      const clientId = retryMsg?.id || uid();
      const temp = { id: clientId, from: 'me', type: 'text', text, createdAt: new Date().toISOString(), status: 'sending' };
      if (retryMsg) msgsEl.querySelector(`[data-id="${clientId}"]`)?.remove(); else { ta.value = ''; ta.style.height = 'auto'; }
      seen.delete(clientId); addMsg(temp);
      try {
        const { message } = await api.matches.sendText(activeId, text, clientId);
        seen.add(message.id);
        msgsEl.querySelector(`[data-id="${clientId}"]`)?.replaceWith(bubble(message));
        loadList();
      } catch (e) {
        const el = msgsEl.querySelector(`[data-id="${clientId}"]`);
        if (el) { el.classList.remove('sending'); el.classList.add('failed'); el.title = 'Tap to retry'; el.addEventListener('click', () => sendText(temp), { once: true }); }
        toast(e.code === 'validation' ? e.message : 'Message not sent. Tap it to retry.', { type: 'error' });
      }
    }

    // ---- voice notes
    function recordingUi() {
      const timer = h('span', { class: 'small', style: { 'font-variant-numeric': 'tabular-nums', 'min-width': '40px' } }, '0:00');
      const bars = Array.from({ length: 16 }, () => h('i'));
      const cancelBtn = h('button', { class: 'btn-icon', type: 'button', 'aria-label': 'Cancel recording' }, icon('trash', 20));
      const doneBtn = h('button', { class: 'btn-icon send', type: 'button', 'aria-label': 'Send voice note' }, icon('send', 20));
      const bar = h('div', { class: 'rec-bar', role: 'status' }, h('span', { class: 'rec-dot' }), timer, h('div', { class: 'levels', 'aria-hidden': 'true' }, bars), cancelBtn);
      const restore = () => composer.replaceChildren(ta, micBtn, sendBtn);
      recorder = new VoiceRecorder({
        onTick: (s) => { timer.textContent = fmtTime(s); },
        onLevels: (lv) => bars.forEach((b, i) => { b.style.height = `${Math.max(12, (lv[i] || 0) * 100)}%`; }),
        onLimit: () => finish(),
      });
      cancelBtn.addEventListener('click', () => { recorder?.cancel(); recorder = null; restore(); });
      doneBtn.addEventListener('click', finish);
      async function finish() {
        if (!recorder) return;
        const r = recorder; recorder = null;
        const { blob, durationSec } = await r.stop();
        restore();
        if (durationSec < CONFIG.LIMITS.VOICE_NOTE_MIN_SECONDS) { toast('Hold a little longer to record a voice note.'); return; }
        if (blob.size > CONFIG.LIMITS.VOICE_NOTE_MAX_MB * 1048576) { toast('That voice note is too large. Try a shorter one.', { type: 'error' }); return; }
        const url = URL.createObjectURL(blob);
        const temp = { id: uid(), from: 'me', type: 'voice', durationSec: Math.round(durationSec), audioUrl: url, createdAt: new Date().toISOString(), status: 'sending' };
        addMsg(temp);
        try {
          const { message } = await api.matches.sendVoice(activeId, blob, durationSec, url);
          seen.add(message.id);
          msgsEl.querySelector(`[data-id="${temp.id}"]`)?.replaceWith(bubble({ ...message, audioUrl: message.audioUrl || url }));
          loadList();
        } catch (e) {
          msgsEl.querySelector(`[data-id="${temp.id}"]`)?.classList.replace('sending', 'failed');
          toast(friendlyError(e), { type: 'error' });
        }
      }
      composer.replaceChildren(bar, doneBtn);
    }
    micBtn?.addEventListener('click', async () => {
      try {
        recordingUi();
        await recorder.start();
      } catch (e) {
        recorder = null; composer.replaceChildren(ta, micBtn, sendBtn);
        toast(e?.name === 'NotAllowedError' ? 'Microphone access is blocked. Allow it in your browser settings.' : 'Could not start recording on this device.', { type: 'error' });
      }
    });
    cleanups.push(() => recorder?.cancel());

    // First-message ideas, only while the conversation is empty.
    const ideas = match.lastMessage ? null : icebreakers(peer, (text) => { ta.value = text; ta.focus(); ta.dispatchEvent(new Event('input')); });
    if (ideas) sendBtn.addEventListener('click', () => ideas.remove(), { once: true });
    const free = peer.availability?.length ? h('p', { class: 'free-note' }, icon('clock', 14), `${peer.firstName} is usually free: ${peer.availability.join(', ')}`) : null;

    pane.replaceChildren(head, ...[free].filter(Boolean), msgsEl, ...[ideas].filter(Boolean), h('p', { class: 'no-media-note' }, 'Text and voice notes only. Photos and videos cannot be shared in chat.'), composer);
    cleanups.push(bus.on('message:new', () => loadList()));
    cleanups.push(bus.on('resync', () => loadList()));
  }

  if (activeId) openThread();
  else { loadList(); pane.replaceChildren(h('div', { class: 'chat-placeholder' }, icon('message', 40), h('p', 'Select a conversation to start chatting.'))); cleanups.push(bus.on('message:new', loadList), bus.on('resync', loadList)); }

  return withShell(layout, { active: 'chats', noNav: !!activeId, flush: true, title: 'Chats', cleanup: () => cleanups.forEach((c) => c()) });
}
