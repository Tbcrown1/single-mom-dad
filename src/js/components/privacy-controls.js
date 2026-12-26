// The three "who sees me" switches, shared by onboarding and Settings.
import { h } from '../utils.js';
import { toggle } from '../ui.js';

export function privacyControls(privacy, onChange) {
  const rows = [
    ['blurPhotos', 'Blur my photos', 'People see them clearly only after you both like each other. Videos stay hidden until then.', privacy.blurPhotos !== false],
    ['privateMode', 'Private mode', 'Only people you have liked can find your profile.', privacy.privateMode === true],
    ['hideArea', 'Hide my exact area', 'Others see your state, not your town.', privacy.hideArea !== false],
  ];
  return h('div', null, rows.map(([key, title, desc, on]) => h('div', { class: 'setting' },
    h('div', { class: 'grow' }, title, h('small', desc)),
    toggle({ checked: on, label: title, onChange: (v) => onChange({ [key]: v }) }))));
}
