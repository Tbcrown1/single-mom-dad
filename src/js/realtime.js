// WebSocket client for live mode: new messages, matches, incoming calls, call signalling.
// Mock mode does not use it (the mock backend emits the same events on the bus directly).
import { CONFIG } from './config.js';
import { api } from './api.js';
import { bus } from './utils.js';

let ws = null;
let retry = 0;
let stopped = true;
let timer = null;
let hadConnection = false;

export function connect() {
  if (CONFIG.MODE !== 'live' || !stopped) return;
  stopped = false;
  open();
}

const incomingEvents = {
  'message:new': (d) => typeof d?.matchId === 'string' && d.message && typeof d.message.id === 'string',
  'message:status': (d) => typeof d?.matchId === 'string' && typeof d.messageId === 'string' && ['sent', 'delivered', 'read', 'failed'].includes(d.status),
  'match:new': (d) => typeof d?.id === 'string' && d.user && typeof d.user.id === 'string',
  'call:incoming': (d) => typeof d?.callId === 'string' && typeof d.matchId === 'string' && ['voice', 'video'].includes(d.type) && d.peer && typeof d.peer.id === 'string',
  'call:signal': (d) => typeof d?.callId === 'string' && ['accept', 'decline', 'offer', 'answer', 'ice', 'end'].includes(d.kind),
  'session-expired': (d) => d === undefined || d === null,
};

async function open() {
  if (stopped) return;
  try {
    const { ticket } = await api.realtime.ticket(); // short-lived, single-use
    // A logout can happen while the ticket request is in flight.
    if (stopped) return;
    const socket = new WebSocket(`${CONFIG.WS_URL}?ticket=${encodeURIComponent(ticket)}`);
    ws = socket;
    socket.onopen = () => {
      if (stopped || ws !== socket) { socket.close(); return; }
      if (hadConnection) bus.emit('realtime:reconnected');
      hadConnection = true;
      retry = 0;
    };
    socket.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      if (!m || typeof m.type !== 'string' || !incomingEvents[m.type]?.(m.data)) return;
      bus.emit(m.type, m.data);
    };
    socket.onclose = () => {
      if (ws !== socket) return;
      ws = null;
      schedule();
    };
    socket.onerror = () => socket.close();
  } catch {
    schedule();
  }
}

function schedule() {
  if (stopped) return;
  clearTimeout(timer);
  timer = setTimeout(open, Math.min(30000, 1000 * 2 ** retry++) + Math.random() * 500); // exponential backoff + jitter
}

export function send(type, data) {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type, data }));
}

export function disconnect() {
  stopped = true;
  hadConnection = false;
  clearTimeout(timer);
  ws?.close();
  ws = null;
}
