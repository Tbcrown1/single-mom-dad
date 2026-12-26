// Tap-to-use first messages built from what the other person chose to share.
import { h } from '../utils.js';

export function ideasFor(peer) {
  const out = [];
  const p = peer.prompts?.[0];
  if (p) out.push(`I liked your answer to "${p.prompt}". Tell me more?`);
  if (peer.interests?.[0]) out.push(`I see you like ${peer.interests[0].toLowerCase()}. What do you enjoy most about it?`);
  if (peer.kids) out.push('What is a fun thing you and your children did lately?');
  out.push('Hello! How has your week been?');
  return out.slice(0, 3);
}

export function icebreakers(peer, pick) {
  const el = h('div', { class: 'ideas' }, h('small', { class: 'muted' }, 'Not sure what to say? Tap one and edit it.'),
    ideasFor(peer).map((text) => h('button', { class: 'idea', type: 'button', onClick: () => { pick(text); el.remove(); } }, text)));
  return el;
}
