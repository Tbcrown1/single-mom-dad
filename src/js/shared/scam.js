// Flags messages that commonly appear in romance scams. It warns the receiver; it never
// blocks, and it runs on the text already in front of them.
const RULES = [
  ['code', /\b(otp|one[- ]time (code|password|pin)|verification code|send (me )?(the )?code|your (atm )?pin)\b/i, 'Never share a code or PIN. No genuine person needs it.'],
  ['money', /\b(send (me )?(some )?(money|cash)|lend me|borrow me|urgent(ly)? need|transfer (the )?(money|funds)|hospital bill|school fees|gift ?cards?|recharge card|send (me )?(airtime|data)|western union)\b|(₦|\bn)\s?\d{3,}|\b\d{2,3}k\b/i, 'Be careful: this mentions money. Do not send money to someone you have not met.'],
  ['bank', /\b(account (number|no\.?)|acct|bvn|bank details|opay|palmpay|moniepoint|kuda)\b|\b\d{10}\b/i, 'This looks like bank details. Do not send or receive money for a stranger.'],
  ['invest', /\b(crypto|bitcoin|usdt|forex|invest(ment)? (with|platform)|double your|guaranteed (profit|return))\b/i, 'Investment offers from a match are a common scam.'],
  ['offapp', /https?:\/\/|\bwww\.|\b(whatsapp|telegram) (me|number)\b|\+?234\d{10}|\b0[789][01]\d{8}\b/i, 'Take care before moving to another app or opening a link.'],
];

export function scamWarning(text = '') {
  for (const [kind, re, message] of RULES) if (re.test(text)) return { kind, message };
  return null;
}
