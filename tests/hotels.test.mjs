import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { amount, budgetFor, matches, restore, score, weights, recommendHotels, valueForMoney } from '../assets/hotels-core.mjs';

const data = JSON.parse(readFileSync(new URL('../data/hotels.json', import.meta.url)));
const hotel = id => data.hotels.find(h => h.id === id);
const plan = id => data.plans.find(p => p.id === id);

test('全都市のホテル・宿泊プランと泊数がそろい、IDが一意', () => {
  assert.deepEqual(Object.keys(data.cities).map(city => data.hotels.filter(h => h.city === city).length), [1, 4, 7, 3]);
  assert.deepEqual(Object.keys(data.cities).map(city => data.plans.filter(p => hotel(p.hotel).city === city).length), [1, 7, 10, 3]);
  for (const entries of [data.hotels, data.plans]) assert.equal(new Set(entries.map(x => x.id)).size, entries.length);
  for (const c of Object.values(data.cities)) {
    assert.equal((Date.parse('2027-' + c.stay[1]) - Date.parse('2027-' + c.stay[0])) / 86400000, c.nights);
  }
});

test('各プリセットの合計、差額、未計上と入力済みの泊数', () => {
  const expected = { 最安: 188993, コスパ: 228411, バランス: 260411, 高級感: 343098 };
  for (const [name, ids] of Object.entries(data.presets)) {
    const selections = Object.fromEntries(ids.map(id => [hotel(plan(id).hotel).city, id]));
    const state = restore({ selections }, data);
    const b = budgetFor(data, state);
    assert.deepEqual([b.subtotal, b.difference, b.missing, b.nights], [expected[name], expected[name] - expected.最安, 1, 8]);
    state.budget.venice = 54000;
    const full = budgetFor(data, state);
    assert.deepEqual([full.subtotal, full.missing, full.nights], [expected[name] + 54000, 0, 10]);
  }
  assert.equal(budgetFor(data, restore(null, data)).missing, 4);
});

test('部屋条件をプラン単位で絞り、希望と確約を区別', () => {
  const h = hotel('ROM00800');
  assert.equal(matches(h, plan('santina-bf'), ['breakfast'], false), true);
  assert.equal(matches(h, plan('santina-base'), ['breakfast'], false), false);
  assert.equal(matches(h, plan('santina-his'), ['twin'], false), false);
  assert.equal(matches(h, plan('santina-bf'), ['cancellable'], false), false);
  assert.equal(matches(h, plan('santina-bf'), ['favorite', 'both'], false, [{ favorite: true }, { favorite: true }]), true);
});

test('欠けた情報は保留し、重みで結果が変わる', () => {
  assert.equal(score(hotel('PAR00862'), plan('victoria'), 65000, weights).value, null);
  const h = hotel('ROM00800');
  assert.notEqual(score(h, plan('santina-bf'), 48683, weights).value, score(h, plan('santina-base'), 48683, weights).value);
});

test('保存した選択・メモを復元し、不正な選択や金額を除く', () => {
  const raw = {
    selections: { venice: 'victoria', rome: 'santina-bf', paris: 'metropole-bf' },
    plans: { ROM00800: 'santina-bf' }, statuses: { ROM00800: '選択済み' },
    notes: { ROM00800: [{ favorite: true, rating: 4, comment: '候補' }] },
    budget: { venice: 0, tax: -1, food: '1000' }, checks: [1, 99]
  };
  const state = restore(raw, data);
  assert.deepEqual(state.selections, { venice: 'venice-booked', rome: 'santina-bf' });
  assert.deepEqual(state.budget, { venice: 0 });
  assert.deepEqual(state.checks, [1]);
  assert.deepEqual(restore(JSON.parse(JSON.stringify(state)), data), state);
  assert.equal(amount(Number.NaN), null);
});

test('診断は都市ごとに提案し、清潔さと予約条件の希望を反映', () => {
  const answers = { priorities: ['clean'], budget: 'balance', italy: 'balanced', spain: 'balanced', france: 'balanced' };
  const base = recommendHotels(data, answers);
  assert.deepEqual(base.map(({city, plan}) => [city, plan.id]), [['rome', 'santina-base'], ['barcelona', 'moritz'], ['paris', 'horset']]);
  const flexible = recommendHotels(data, { ...answers, avoidFixed: true });
  assert.equal(flexible[1].plan.id, 'grupotel');
  assert.ok(flexible.every(({plan}) => plan.cancellable !== false));
  assert.equal(recommendHotels(data, { ...answers, priorities: ['clean', 'breakfast'] })[2].plan.id, 'horset');
  assert.equal(recommendHotels(data, { ...answers, italy: 'stay' })[0].plan.id, 'metropole-his');
});

test('国別の5段階評価は同じ国のおすすめだけを変える', () => {
  const answers = { priorities: [], budget: 'balance', levels: { italy: { clean: 4 }, spain: { clean: 4 }, france: { clean: 4 } } };
  const ids = input => recommendHotels(data, input).map(({plan}) => plan.id);
  assert.deepEqual(ids(answers), ['santina-base', 'moritz', 'horset']);
  assert.deepEqual(ids({ ...answers, levels: { ...answers.levels, italy: { clean: 4, quiet: 5 } } }),
    ['metropole-his', 'moritz', 'horset']);
  assert.deepEqual(ids({ ...answers, levels: { ...answers.levels, spain: { clean: 4, price: 5 } } }),
    ['santina-base', 'grupotel', 'horset']);
});

test('コスパは同じ都市の価格と清潔さで比較し、未入力は算出しない', () => {
  assert.equal(valueForMoney(48683, 48683, 9.1), 4.8);
  assert.ok(valueForMoney(66200, 48683, 9.1) < valueForMoney(48683, 48683, 9.1));
  assert.equal(valueForMoney(null, 48683, 9.1), null);
  assert.equal(valueForMoney(48683, 48683, 11), null);
});

test('予約前チェックはプランごとに復元し、未知の項目と重複を除く', () => {
  const state = restore({ planChecks: { 'santina-base': ['bed', 'bed', 'missing'], 'santina-his': ['cancel'], invented: ['bed'] } }, data);
  assert.deepEqual(state.planChecks, { 'santina-base': ['bed'], 'santina-his': ['cancel'] });
  assert.deepEqual(restore(null, data).planChecks, {});
});
