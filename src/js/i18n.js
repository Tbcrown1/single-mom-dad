// Core interface words in Nigerian Pidgin, Yoruba, Hausa and Igbo. English is the
// fallback for anything not listed. These translations need a native speaker's review.
import { bus } from './utils.js';

export const LANGUAGES = [['en', 'English'], ['pcm', 'Naija Pidgin'], ['yo', 'Yorùbá'], ['ha', 'Hausa'], ['ig', 'Igbo']];

const WORDS = {
  Discover: { pcm: 'Find People', yo: 'Ṣàwárí', ha: 'Bincika', ig: 'Chọpụta' },
  Chats: { pcm: 'Gist', yo: 'Ìfọ̀rọ̀wérọ̀', ha: 'Hira', ig: 'Mkparịta ụka' },
  Profile: { pcm: 'My Profile', yo: 'Ìròyìn mi', ha: 'Bayanaina', ig: 'Profaịlụ m' },
  Settings: { pcm: 'Settings', yo: 'Ètò', ha: 'Saituna', ig: 'Ntọala' },
  Filters: { pcm: 'Filter', yo: 'Àṣàyàn', ha: 'Tacewa', ig: 'Nhọrọ' },
  Online: { pcm: 'Dey online', yo: 'Wà lórí ayélujára', ha: 'Yana kan layi', ig: 'Nọ na ntanetị' },
  'Last seen': { pcm: 'Last seen', yo: 'A rí kẹ́yìn', ha: 'An gan shi', ig: 'Ahụrụ ikpeazụ' },
  Like: { pcm: 'I like am', yo: 'Fẹ́ràn', ha: 'So', ig: 'Masịrị' },
  Pass: { pcm: 'Skip', yo: 'Fò ó', ha: 'Tsallake', ig: 'Gafere' },
  Report: { pcm: 'Report', yo: 'Fi ẹ̀sùn kàn', ha: 'Kai rahoto', ig: 'Kọọ' },
  Block: { pcm: 'Block', yo: 'Dènà', ha: 'Toshe', ig: 'Gbochie' },
  'Type a message': { pcm: 'Write your message', yo: 'Kọ ọ̀rọ̀ rẹ', ha: 'Rubuta saƙo', ig: 'Dee ozi' },
  'For today': { pcm: 'Today own', yo: 'Fún òní', ha: 'Na yau', ig: 'Maka taa' },
  Browse: { pcm: 'See all', yo: 'Wo gbogbo', ha: 'Duba duka', ig: 'Lee niile' },
  'Likes you': { pcm: 'Who like you', yo: 'Ó fẹ́ràn rẹ', ha: 'Suna sonka', ig: 'Ndị hụrụ gị' },
  Safety: { pcm: 'Safety', yo: 'Ààbò', ha: 'Tsaro', ig: 'Nchekwa' },
  'Log out': { pcm: 'Comot', yo: 'Jáde', ha: 'Fita', ig: 'Pụọ' },
  'You are offline. We will catch up when you reconnect.': {
    pcm: 'Network no dey. We go update when e come back.', yo: 'O kò sí lórí ayélujára. A ó mú un bá ìgbà mu tí o bá padà.',
    ha: 'Ba ka kan layi. Za mu sabunta idan ka dawo.', ig: 'Ị nọghị na ntanetị. Anyị ga-emelite mgbe ị lọtara.' },
};

export function language() {
  try { const l = localStorage.getItem('smd_lang'); return LANGUAGES.some(([c]) => c === l) ? l : 'en'; } catch { return 'en'; }
}
export function setLanguage(code) {
  try { localStorage.setItem('smd_lang', code); } catch { /* private mode */ }
  document.documentElement.lang = code === 'en' ? 'en-NG' : code;
  bus.emit('language', code);
}
export const t = (text) => WORDS[text]?.[language()] || text;
