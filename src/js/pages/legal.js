// Terms, Privacy and Safety pages. The legal pages are STARTER TEMPLATES:
// have a Nigerian lawyer review them (NDPA 2023) before launch. See docs/SECURITY.md.
import { h, icon } from '../utils.js';
import { logo } from '../ui.js';
import { CONFIG } from '../config.js';
import { navigate } from '../router.js';

function frame(title, ...children) {
  return { title, el: h('div', { class: 'container', style: { 'max-width': '760px' } },
    h('header', { class: 'site-head' }, logo(), h('button', { class: 'btn btn-ghost', type: 'button', onClick: () => navigate('/') }, icon('back', 18), 'Back')),
    h('article', { class: 'legal card' }, h('h1', title), ...children), h('p', { class: 'muted small center mt' }, `Last updated: ${new Date().toLocaleDateString('en-NG', { month: 'long', year: 'numeric' })}`)) };
}

export function termsPage() {
  return frame('Terms of Use',
    h('p', 'Welcome to single mom&dad. By creating an account you agree to these terms.'),
    h('h2', '1. Who can use the service'), h('p', 'You must be 18 or older, be a single parent (widowed, divorced, separated or never married with at least one child), and be a Nigerian citizen or live in Nigeria. You must give truthful information.'),
    h('h2', '2. Your account'), h('p', 'Keep your password and OTP codes private. You are responsible for activity on your account. We may suspend accounts that break these terms.'),
    h('h2', '3. Behaviour'), h('p', 'Be respectful. Do not harass, scam, ask for money, impersonate anyone, or post unlawful, sexual or violent content. Photos and videos belong on your profile only; they cannot be sent in chat.'),
    h('h2', '4. Your content'), h('p', 'You keep ownership of your photos and videos but give us permission to host and display them on the service. Content that breaks the rules may be removed.'),
    h('h2', '5. Safety'), h('p', 'We cannot guarantee who people are. Meet in public places, tell a friend, and never send money.'),
    h('h2', '6. Contact'), h('p', `Questions? Email ${CONFIG.SUPPORT_EMAIL}.`));
}

export function privacyPage() {
  return frame('Privacy Policy',
    h('p', 'We take your privacy seriously and process personal data in line with the Nigeria Data Protection Act 2023.'),
    h('h2', 'What we collect'), h('p', 'Account details (name, email, phone number, date of birth, location), profile content (photos, videos, bio), messages and voice notes, and technical data needed to keep the service secure.'),
    h('h2', 'How we use it'), h('p', 'To run the service, show your profile to other members, keep the community safe, and send verification codes and important notices.'),
    h('h2', 'What others can see'), h('p', 'Your first name, age, state, children details you choose to share and bio. Your town is shown only if you switch off Hide my exact area. Photos are blurred and videos hidden until you match, unless you switch blurring off. Your optional income range is never shown. Your phone number, email and exact location are never shown to other members.'),
    h('h2', 'Online status'), h('p', 'Other members can see when you are online or were last active. You can switch this off in Settings.'),
    h('h2', 'Sharing and service providers'), h('p', 'We do not sell personal data. Companies that send our SMS codes, host our servers and files, and deliver notifications process data only to provide those services. Some may be outside Nigeria, under appropriate safeguards. We disclose data to authorities only where the law requires it.'),
    h('h2', 'How long we keep it'), h('p', 'While your account is open. When you delete it, your profile, media and messages are erased. Safety reports and security logs are kept for a limited period where needed to protect members or meet legal duties.'),
    h('h2', 'Security'), h('p', 'Passwords are stored only as one-way hashes. Access by staff is restricted, protected by two-step sign-in and recorded.'),
    h('h2', 'Your rights'), h('p', 'You can edit your profile, delete your photos and videos, download a copy of your data and delete your account at any time in Settings. You may object to processing, withdraw consent, ask us to correct your data, or complain to the Nigeria Data Protection Commission.'),
    h('h2', 'Contact'), h('p', `Email ${CONFIG.SUPPORT_EMAIL}.`));
}

export function safetyPage() {
  const tips = [
    ['Never send money', 'Nobody on single mom&dad should ask you for money, airtime, gifts, "fees" or investments. Report anyone who does.'],
    ['Guard your codes', 'We will never ask for your password or OTP code. Do not share them with anyone, not even someone you trust.'],
    ['Keep chats on the app at first', 'Take your time before sharing your phone number, address, workplace or your children\'s school.'],
    ['Use the one-minute call', 'A short voice or video call is a good way to check that the person matches their profile.'],
    ['Meet safely', 'Meet in a busy public place, tell a friend or relative where you are going, and arrange your own transport.'],
    ['Protect your children', 'Be careful about sharing details and photos of your children, and introduce them only when you are sure.'],
    ['Report and block', 'If something feels wrong, use Report or Block on any profile or chat. It is private.'],
  ];
  return frame('Stay safe', h('p', 'Most members are genuine. These habits keep you safe.'), ...tips.map(([t, d]) => h('div', { class: 'feature', style: { 'margin-bottom': '16px' } }, h('div', { class: 'ico' }, icon('shield', 22)), h('div', null, h('h3', { class: 'mb0' }, t), h('p', { class: 'muted' }, d)))));
}

export function guidelinesPage() {
  const rules = [
    ['Be real', 'Use your own name and recent photos of yourself. One account per person.'],
    ['Protect children', 'Do not post photos or videos of children, their school or where they live.'],
    ['Respect each other', 'No insults, threats, hate or pressure. A no means no.'],
    ['Never ask for money', 'No requests for money, airtime, gifts, loans or investments.'],
    ['Keep it decent', 'No nudity or sexual content in profiles, messages or voice notes.'],
    ['Report problems', 'Use Report or Block. Our team reviews reports and may warn, suspend or ban.'],
  ];
  return frame('Community guidelines', h('p', 'These keep the community safe for parents and their children.'), ...rules.map(([t, d]) => h('div', null, h('h2', t), h('p', d))),
    h('h2', 'Appeals'), h('p', `If you think we made a mistake, email ${CONFIG.SUPPORT_EMAIL}.`));
}

export function childSafetyPage() {
  return frame('Child safety standards',
    h('p', 'single mom&dad is for adults aged 18 and over. We do not tolerate child sexual abuse or exploitation (CSAE) of any kind.'),
    h('h2', 'What is prohibited'), h('p', 'Any sexual content involving a child; grooming; soliciting, offering or linking to abuse material; using the service to get access to another member\'s children; and any account held by someone under 18.'),
    h('h2', 'What we do'), h('p', 'We remove the content, ban the account, preserve evidence and report to the appropriate authorities as the law requires. Reports involving a child are handled first.'),
    h('h2', 'How to report'), h('p', 'Use Report on any profile or chat inside the app, choosing "Looks under 18" or "Harassment or abuse".'),
    h('p', `Child safety contact: ${CONFIG.SUPPORT_EMAIL}. If a child is in immediate danger in Nigeria, call 112.`));
}
