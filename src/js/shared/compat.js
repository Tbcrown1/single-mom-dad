// Compatibility between two members, from answers both actually gave.
// Returns null when there is too little in common to say anything honest.
export function compatibility(a, b) {
  let got = 0;
  let possible = 0;
  const shared = [];
  const weigh = (weight, known, fit, reason) => {
    if (!known) return;
    possible += weight;
    got += weight * fit;
    if (fit === 1 && reason) shared.push(reason);
  };
  const same = (x, y) => (x && y ? (x === y ? 1 : 0) : 0);
  const near = (order, x, y) => {
    const d = Math.abs(order.indexOf(x) - order.indexOf(y));
    return d === 0 ? 1 : d === 1 ? 0.5 : 0;
  };
  const answers = (u) => u.answers || {};

  weigh(3, a.intent && b.intent, same(a.intent, b.intent), `Both looking for ${String(a.intent || '').toLowerCase()}`);
  weigh(3, a.openToMoreKids && b.openToMoreKids, near(['Yes', 'Maybe', 'No'], a.openToMoreKids, b.openToMoreKids), 'Agree about more children');

  const faithMatters = answers(a).faithImportance === 'Very important' || answers(b).faithImportance === 'Very important';
  const known = (r) => r && r !== 'Prefer not to say';
  weigh(faithMatters ? 3 : 1, known(a.religion) && known(b.religion), same(a.religion, b.religion), 'Same faith');

  for (const [key, weight, order, reason] of [
    ['pace', 2, ['Take it slowly', 'Steady', 'Ready to settle down'], 'Same pace'],
    ['partnerRole', 2, ['Actively co-parenting', 'We will see', 'Supportive friend first'], 'Similar view on parenting'],
    ['relocate', 1, ['Yes', 'Maybe', 'No'], 'Agree about relocating'],
  ]) weigh(weight, answers(a)[key] && answers(b)[key], near(order, answers(a)[key], answers(b)[key]), reason);

  weigh(1, a.state && b.state, same(a.state, b.state), 'Live in the same state');
  const mine = new Set(a.interests || []);
  const common = (b.interests || []).filter((i) => mine.has(i));
  weigh(2, mine.size && (b.interests || []).length, Math.min(1, common.length / 2), common.length ? `Shared interests: ${common.slice(0, 2).join(', ')}` : '');

  if (possible < 5) return null;
  return { score: Math.round((got / possible) * 100), shared: shared.slice(0, 3) };
}
