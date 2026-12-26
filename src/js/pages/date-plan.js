// A first-date safety checklist, and a short plan to send to someone you trust.
// Nothing typed here is saved or sent to us.
import { h, icon } from '../utils.js';
import { field, toast } from '../ui.js';
import { withShell } from '../components/shell.js';

const CHECKLIST = [
  'We have chatted and had a video call, and the face matches the photos.',
  'We are meeting in a busy public place.',
  'I arranged my own way there and back.',
  'Someone is looking after the children, and my date does not know where.',
  'My phone is charged and I have airtime and data.',
  'I will not send or lend money, and I will leave if I feel uneasy.',
];

export default function datePlanPage() {
  const who = field({ label: 'Who are you meeting?', name: 'who', maxlength: 60, required: false, autocomplete: 'off' });
  const where = field({ label: 'Where?', name: 'where', maxlength: 100, required: false, autocomplete: 'off' });
  const when = field({ label: 'When?', name: 'when', type: 'datetime-local', required: false });
  const back = field({ label: 'When should they hear from you?', name: 'back', type: 'time', required: false });

  const message = () => [
    'Safety plan: I am going on a first date.',
    who.input.value && `Meeting: ${who.input.value}`,
    where.input.value && `Place: ${where.input.value}`,
    when.input.value && `Time: ${when.input.value.replace('T', ' ')}`,
    back.input.value && `If you have not heard from me by ${back.input.value}, please call me.`,
  ].filter(Boolean).join('\n');

  async function share() {
    try {
      if (navigator.share) { await navigator.share({ text: message() }); return; }
      await navigator.clipboard.writeText(message());
      toast('Plan copied. Send it to someone you trust.', { type: 'success' });
    } catch (e) { if (e?.name !== 'AbortError') toast('Could not share on this device.', { type: 'error' }); }
  }

  const content = h('div', null,
    h('div', { class: 'page-head' }, h('h1', 'Safe first date')),
    h('div', { class: 'card' }, h('h2', 'Before you go'), CHECKLIST.map((text) => h('label', { class: 'check-row' }, h('input', { type: 'checkbox' }), h('span', text)))),
    h('div', { class: 'card' }, h('h2', 'Tell someone you trust'), h('p', { class: 'muted small' }, 'This stays on your phone until you send it yourself.'),
      who.el, where.el, when.el, back.el, h('button', { class: 'btn btn-primary btn-block', type: 'button', onClick: share }, icon('send', 18), 'Share my plan')),
    h('p', { class: 'muted small center' }, 'In danger in Nigeria? Call 112.'));
  return withShell(content, { active: 'settings', title: 'Safe first date' });
}
