// Shared "about you" form used in onboarding and the profile editor.
import { h } from '../utils.js';
import { CONFIG } from '../config.js';
import { field, selectField, textareaField, chipGroup } from '../ui.js';
import { INTERESTS, KID_AGE_BANDS, RELIGIONS, INTENTS, MORE_KIDS, NG_STATES } from '../data.js';

export function profileForm(user, { includeLocation = false } = {}) {
  const bio = textareaField({ label: 'About you', name: 'bio', maxlength: CONFIG.LIMITS.BIO_MAX, value: user.bio || '', placeholder: 'A few honest lines about you, your children and what you are looking for.', required: true });
  const occupation = field({ label: 'What do you do?', name: 'occupation', value: user.occupation || '', maxlength: 60, required: false, placeholder: 'e.g. Teacher, Trader, Engineer' });
  const kids = selectField({ label: 'Number of children', name: 'kids', options: Array.from({ length: 8 }, (_, i) => String(i + 1)), value: String(user.kids || 1) });
  const kidsAges = selectField({ label: 'Children\'s ages', name: 'kidsAges', options: KID_AGE_BANDS, value: user.kidsAges || '', placeholder: 'Select', required: false });
  const religion = selectField({ label: 'Faith', name: 'religion', options: RELIGIONS, value: user.religion || '', placeholder: 'Select', required: false });
  const intent = selectField({ label: 'I am looking for', name: 'intent', options: INTENTS, value: user.intent || '', placeholder: 'Select', required: false });
  const more = selectField({ label: 'Open to more children?', name: 'openToMoreKids', options: MORE_KIDS, value: user.openToMoreKids || '', placeholder: 'Select', required: false });
  const state = includeLocation ? selectField({ label: 'State', name: 'state', options: NG_STATES, value: user.state || '' }) : null;
  const city = includeLocation ? field({ label: 'City / town', name: 'city', value: user.city || '', maxlength: 60, required: false }) : null;
  const interests = chipGroup({ options: INTERESTS, selected: user.interests || [], max: CONFIG.LIMITS.MAX_INTERESTS, label: 'Interests' });

  const el = h('div', null,
    bio.el, h('div', { class: 'row gap wrap' }, h('div', { class: 'grow' }, kids.el), h('div', { class: 'grow' }, kidsAges.el)),
    occupation.el, h('div', { class: 'row gap wrap' }, h('div', { class: 'grow' }, intent.el), h('div', { class: 'grow' }, more.el)), religion.el,
    state?.el, city?.el,
    h('p', { class: 'label' }, `Interests (up to ${CONFIG.LIMITS.MAX_INTERESTS})`), interests.el);

  return {
    el,
    validate() {
      bio.setError('');
      if (bio.value.length < 20) { bio.setError('Write at least a sentence about yourself (20+ characters).'); bio.focus(); return false; }
      if (state && !state.value) { state.setError('Choose your state.'); return false; }
      return true;
    },
    values() {
      return {
        bio: bio.value, occupation: occupation.value, kids: Number(kids.value), kidsAges: kidsAges.value, religion: religion.value, intent: intent.value,
        openToMoreKids: more.value, interests: interests.values, ...(state ? { state: state.value, city: city.value } : {}),
      };
    },
  };
}
