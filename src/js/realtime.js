// WebSocket client for live mode: new messages, matches, incoming calls, call signalling.
// Mock mode does not use it (the mock backend emits the same events on the bus directly).
import { CONFIG } from './config.js';
import { api } from './api.js';
import { bus } from './utils.js';

let ws = null;
let retry = 0;
let stopped = true;
let timer = null;

export function connect() {
  if (CONFIG.MODE !== 'live' || !stopped) return;
  stopped = false;
  open();
}

async function open() {
  if (stopped) return;
  try {
    const { ticket } = await api.realtime.ticket(); // short-lived, single-use
    ws = new WebSocket(`${CONFIG.WS_URL}?ticket=${encodeURIComponent(ticket)}`);
    ws.onopen = () => { retry = 0; };
    ws.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m && typeof m.type === 'string') bus.emit(m.type, m.data);
    };
    ws.onclose = schedule;
    ws.onerror = () => ws.close();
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
  clearTimeout(timer);
  ws?.close();
  ws = null;
}
