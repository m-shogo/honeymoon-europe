export const weights = {
  '価格・コスパ': 25, '客室・清潔感・水まわり': 25, '観光・移動アクセス': 20,
  '新婚旅行らしい高級感': 15, '予約条件・ベッド確約': 10, '朝食': 5
};

export function amount(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 999999999 ? value : null;
}

export function restore(raw, data) {
  const safe = raw && typeof raw === 'object' ? raw : {};
  const state = { selections: {}, plans: {}, notes: {}, statuses: {}, budget: {}, checks: [], weights: { ...weights } };
  const statuses = ['候補', '保留', '選択済み', '予約済み', '見送り'];
  for (const h of data.hotels) {
    const plans = data.plans.filter(p => p.hotel === h.id);
    if (plans.some(p => p.id === safe.plans?.[h.id])) state.plans[h.id] = safe.plans[h.id];
    if (h.city !== 'venice' && plans.some(p => p.id === safe.selections?.[h.city])) state.selections[h.city] = safe.selections[h.city];
    if (statuses.includes(safe.statuses?.[h.id]) && h.city !== 'venice') state.statuses[h.id] = safe.statuses[h.id];
    const notes = safe.notes?.[h.id];
    if (notes) state.notes[h.id] = [0, 1].map(i => ({
      favorite: notes[i]?.favorite === true,
      rating: [1, 2, 3, 4, 5].includes(notes[i]?.rating) ? notes[i].rating : null,
      comment: typeof notes[i]?.comment === 'string' ? notes[i].comment.slice(0, 1000) : ''
    }));
  }
  for (const k of ['venice', 'breakfast', 'tax', 'flight', 'rail', 'sights', 'food']) {
    if (amount(safe.budget?.[k]) !== null) state.budget[k] = safe.budget[k];
  }
  for (const k of Object.keys(weights)) {
    const w = amount(safe.weights?.[k]);
    if (w !== null && w <= 100) state.weights[k] = w;
  }
  state.checks = [0, 1, 2, 3, 4, 5].filter(i => Array.isArray(safe.checks) && safe.checks.includes(i));
  state.selections.venice = 'venice-booked';
  return state;
}

export function budgetFor(data, state) {
  const rows = Object.entries(data.cities).map(([city, c]) => {
    const plan = data.plans.find(p => p.id === state.selections[city]);
    const hotel = data.hotels.find(h => h.id === plan?.hotel);
    const price = city === 'venice' ? state.budget.venice ?? null : plan?.price ?? null;
    const prices = data.plans.filter(p => p.price !== null && data.hotels.some(h => h.id === p.hotel && h.city === city)).map(p => p.price);
    return { city, ...c, hotel, plan, price, minimum: prices.length ? Math.min(...prices) : null };
  });
  const counted = rows.filter(r => r.price !== null);
  return {
    rows, missing: rows.length - counted.length,
    subtotal: counted.reduce((total, r) => total + r.price, 0),
    nights: counted.reduce((total, r) => total + r.nights, 0),
    difference: counted.reduce((total, r) => total + (r.minimum === null ? 0 : r.price - r.minimum), 0)
  };
}

export function matches(hotel, plan, filters, selected, notes = []) {
  const values = { breakfast: plan.breakfast === true, twin: plan.twinConfirmed === true,
    bathtub: plan.bathtub === true, cancellable: plan.cancellable === true, areaM2: plan.areaM2 >= 20,
    selected, favorite: notes.some(n => n.favorite), both: notes.filter(n => n.favorite).length === 2 };
  return filters.every(key => values[key]);
}

export function score(h, plan, minimum, preferences) {
  const marks = { '◎+': 100, '◎': 85, '◯': 65, '△〜◯': 50, '△': 35 };
  const average = values => {
    const known = values.filter(Number.isFinite);
    return known.length ? known.reduce((a, b) => a + b, 0) / known.length : null;
  };
  const r = key => marks[h.ratings[key]];
  const values = [
    minimum && plan.price ? 100 * minimum / plan.price : null,
    average([r('客室の快適さ'), r('客室の広さ'), r('清潔感'), r('水まわり')]),
    average([r('観光のしやすさ'), r('移動のしやすさ'), r('徒歩観光の利便性'), r('駅へのアクセス')]),
    average([r('高級感'), r('新婚旅行向き')]),
    average([plan.cancellable == null ? null : plan.cancellable ? 100 : 0, plan.twinConfirmed == null ? null : plan.twinConfirmed ? 100 : 0]),
    plan.breakfast == null ? null : plan.breakfast ? r('朝食') ?? 75 : 0
  ];
  const active = Object.values(preferences);
  const known = values.map((v, i) => Number.isFinite(v) && active[i] > 0 ? i : -1).filter(i => i >= 0);
  const used = known.reduce((sum, i) => sum + active[i], 0);
  const total = active.reduce((a, b) => a + b, 0);
  return { value: used && used >= total / 2 && known.length >= 2 ? Math.round(known.reduce((sum, i) => sum + values[i] * active[i], 0) / used) : null,
    missing: values.filter(v => !Number.isFinite(v)).length, coverage: total ? Math.round(100 * used / total) : 0 };
}
