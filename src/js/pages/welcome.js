import { h, icon } from '../utils.js';
import { CONFIG } from '../config.js';

const FEATURES = [
  ['shield', 'Single parents only', 'Every member confirms they are a single mom or dad, so nobody has to explain their story twice.'],
  ['pin', 'Nigerians only', 'Built for Nigeria: all 36 states and the FCT, with Nigerian phone number verification.'],
  ['lock', 'Verified and private', 'Phone OTP on sign-up, no phone numbers shown, and one-tap report and block.'],
  ['mic', 'Voice notes', 'Say it in your own voice. Short voice notes make chats warmer and more real.'],
  ['video', 'One-minute calls', 'Voice and video calls last exactly one minute, a safe first hello before you share more.'],
  ['image', 'Real photos & videos', 'Up to 3 photos and 2 short videos on your profile. Photos are never shared in chat.'],
];
const FAQ = [
  ['Who can join?', 'Single moms and single dads who live in Nigeria or are Nigerian citizens, aged 18 or over. You can be widowed, divorced, separated or never married.'],
  ['Is it free to join?', 'Creating a profile, browsing and chatting is free to start. Any paid options will always be clearly shown before you pay.'],
  ['Why can I not send photos or videos in chat?', 'This is a safety choice. It protects members from unwanted or harmful images. You share photos and videos on your profile, and talk by text, voice notes and one-minute calls.'],
  ['Why are calls only one minute?', 'A short call lets you hear and see each other before sharing more, and keeps the experience safe and comfortable for everyone.'],
  ['I forgot my email or phone number. What now?', 'Use "Forgot your email or phone?" on the login page. We will help you recover your account securely.'],
];

export default function welcomePage() {
  const reveal = [];
  const R = (el) => { el.classList.add('reveal'); reveal.push(el); return el; };
  const cardArt = (name, role, hue) => h('div', { class: 'hero-card', style: { '--hue': hue } }, h('div', { class: 'pic' }, name[0]), h('p', { class: 'mb0', style: { 'margin-top': '10px' } }, h('b', name), ` · ${role}`));

  const el = h('div', null,
    h('div', { class: 'container' },
      h('section', { class: 'hero' },
        h('div', null,
          h('h1', 'Love again, with someone who ', h('em', 'understands your family.')),
          h('p', { class: 'lead' }, 'Starting again takes courage, and your privacy comes first. A community made only for Nigerian single moms and single dads. Meet kind people, chat by text or voice note, and say hello on a one-minute call.'),
          h('div', { class: 'row gap wrap mt' }, h('a', { class: 'btn btn-primary btn-lg', href: '#/register' }, 'Create my profile'), h('a', { class: 'btn btn-outline btn-lg', href: '#/login' }, 'I have an account')),
          h('div', { class: 'trust' }, ['Single parents only', 'Nigerians only', 'Phone verified'].map((t) => h('span', icon('check', 16), t)))),
        h('div', { class: 'hero-art', 'aria-hidden': 'true' }, cardArt('Adaeze', 'Single mom, Lagos', 340), h('div', { class: 'hero-heart' }, icon('heart', 34)), cardArt('Tunde', 'Single dad, Ibadan', 210)))),
    h('section', { class: 'section' }, h('div', { class: 'container' }, h('h2', { class: 'title' }, 'You decide who sees you'),
      h('div', { class: 'grid-3' }, [['Blurred photos', 'Your photos stay blurred until you both like each other.'], ['Private mode', 'Switch it on and only people you have liked can find you.'], ['Your area stays private', 'Others see your state, not your town. Your phone number and email are never shown.']]
        .map(([t, d]) => h('div', { class: 'card step-card' }, h('h3', t), h('p', { class: 'muted mb0' }, d)))))),
    h('section', { class: 'section alt' }, h('div', { class: 'container' }, h('h2', { class: 'title' }, 'How it works'),
      h('div', { class: 'grid-3' }, [['Create your profile', 'Sign up with your Nigerian phone number, verify with a code, and add a few photos.'], ['Meet and match', 'Browse single parents near you. Like someone, and if they like you back, it is a match.'], ['Chat and connect', 'Send messages and voice notes, then share a one-minute call when you are both ready.']]
        .map(([t, d], i) => R(h('div', { class: 'card step-card' }, h('div', { class: 'step-num' }, i + 1), h('h3', t), h('p', { class: 'muted mb0' }, d))))))),
    h('section', { class: 'section' }, h('div', { class: 'container' }, h('h2', { class: 'title' }, 'Made for single parents'),
      h('div', { class: 'grid-3' }, FEATURES.map(([ic, t, d]) => R(h('div', { class: 'feature' }, h('div', { class: 'ico' }, icon(ic, 22)), h('div', null, h('h3', { class: 'mb0' }, t), h('p', { class: 'muted' }, d)))))))),
    h('section', { class: 'section alt' }, h('div', { class: 'container', style: { 'max-width': '720px' } }, h('h2', { class: 'title' }, 'Questions'),
      FAQ.map(([q, a]) => h('details', { class: 'faq' }, h('summary', q), h('p', a))))),
    h('section', { class: 'section center' }, h('div', { class: 'container' }, h('h2', 'Your next chapter can start today.'), h('a', { class: 'btn btn-primary btn-lg', href: '#/register' }, 'Join single mom&dad'))),
    h('footer', { class: 'container site-foot' }, h('span', `© ${new Date().getFullYear()} ${CONFIG.APP_NAME}. For adults 18+ in Nigeria.`),
      h('nav', null, h('a', { href: '#/terms' }, 'Terms'), h('a', { href: '#/privacy' }, 'Privacy'), h('a', { href: '#/safety' }, 'Safety tips'), h('a', { href: `mailto:${CONFIG.SUPPORT_EMAIL}` }, 'Contact'))));

  const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.15 }) : null;
  requestAnimationFrame(() => reveal.forEach((r, i) => { r.style.transitionDelay = `${(i % 3) * 90}ms`; if (io) io.observe(r); else r.classList.add('in'); }));
  return { el, title: 'Love again', cleanup: () => io?.disconnect() };
}
