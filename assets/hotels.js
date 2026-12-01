import { amount, budgetFor, matches, restore, score, weights, recommendHotels, valueForMoney, bookingChecks } from './hotels-core.mjs?v=20261201-booking-checks';

const $ = id => document.getElementById(id);
const yen = value => value == null ? '未確認' : Math.round(value).toLocaleString('ja-JP') + '円';
const text = value => String(value ?? '未確認').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const link = (url, label) => url ? `<a href="${text(url)}" target="_blank" rel="noopener noreferrer">${text(label)} ↗</a>` : '';
const pick = (label, value, current) => `<option value="${text(value)}"${current === value ? ' selected' : ''}>${text(label)}</option>`;
const filterLabels = { breakfast: '朝食付き', twin: 'ツイン確約', bathtub: 'バスタブあり',
  cancellable: '取消・変更可能', areaM2: '客室20㎡以上', selected: '選択済み・予約済み', favorite: 'お気に入り', both: 'ふたり共通' };
const extras = { venice: 'ヴェネツィアの予約額', breakfast: '追加朝食', tax: '宿泊税', flight: '航空券', rail: '鉄道・交通', sights: '観光', food: '食事' };
const questions = [
  'ツインの確約と客室面積', '大型スーツケース2個を広げられるか',
  '冬の暖房・バスタブ・防音', 'エレベーターと荷物預かり',
  '朝食の内容・時間と宿泊税', '割引の期限・取消と変更の条件'
];
const statusLabels = ['候補', '保留', '選択済み', '予約済み', '見送り'];
const key = 'techo:hotel-planning:v1';
const mapBase = 'https://www.google.com/maps/';
const searchMap = query => mapBase + 'search/?api=1&query=' + encodeURIComponent(query);
let data, state, hotelById, planById, plansByHotel, minByCity, city, mapHotel;
const compared = new Set();
let quizSelection = [];

function saved(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function save() {
  try { localStorage.setItem(key, JSON.stringify(state)); }
  catch { $('notice').textContent = 'ブラウザに保存できません。内容はJSONで書き出せます。'; }
}
function addressCard(h) {
  const addressKey = 'techo:hotel:' + h.city;
  const current = saved(addressKey);
  const record = current?.name === h.local ? { ...current, addr: current.addr || h.addr || '' } : { name: h.local, addr: h.addr ?? '', tel: '', source: 'hotel-planning' };
  try { localStorage.setItem(addressKey, JSON.stringify(record)); }
  catch { $('notice').textContent = '旅程の住所カードに保存できませんでした。'; }
}
function activePlan(h) {
  const selected = planById.get(state.selections[h.city]);
  return planById.get(state.plans[h.id]) ?? (selected?.hotel === h.id ? selected : plansByHotel.get(h.id)[0]);
}
function isSelected(h) { return planById.get(state.selections[h.city])?.hotel === h.id; }
function status(h) { return h.status ?? state.statuses[h.id] ?? (isSelected(h) ? '選択済み' : '候補'); }
function meal(p) { return p.breakfast == null ? '朝食未確認' : p.breakfast ? '朝食付き' : '朝食なし'; }
function conditions(p) { return p.cancellable == null ? '未確認' : p.cancellable ? '変更・取消可' : '取消・変更不可'; }
function rate(h) { return h.review ? Number.parseFloat(h.review) : null; }
function room(p) { return p.areaM2 == null ? '未確認' : p.areaM2 + '㎡'; }
function query(h) { return [h.local, h.addr ?? data.cities[h.city].label].join(', '); }
function price(p) { return p.id === 'venice-booked' ? state.budget.venice ?? null : p.price; }
function rating(h, p) {
  const min = minByCity.get(h.city);
  return score(h, p, min, state.weights);
}
function gallery(h, compact = false) {
  const photo = h.photos[0] ?? h.areaPhoto ?? data.cityPhotos?.[h.city];
  const nearby = !h.photos.length;
  const action = `<button type="button" class="photo-open" data-hotel-photos="${h.id}"
    aria-haspopup="dialog" aria-label="${text(h.name)}の写真を見る">📷 写真${compact ? '' : 'を見る'}</button>`;
  if (!photo) return `<div class="gallery">${action}</div>`;
  const caption = nearby ? `街の写真 · ${photo.subject}` : photo.subject;
  return `<figure class="hotel-photo${compact ? ' compact-photo' : ''}">
    <img src="${text(photo.url)}" alt="${text(nearby ? caption : h.name + 'の' + caption)}" loading="lazy">
    <figcaption><span class="photo-label">${text(caption)}</span>${action}</figcaption>
  </figure>`;
}

let photoHotel, photoIndex = 0, photoTrigger;
function paintPhotoPosition(index) {
  if (index === photoIndex && $('photo-position').textContent) return;
  photoIndex = index;
  $('photo-position').textContent = `${index + 1} / ${photoHotel.photos.length}`;
  $('photo-prev').disabled = index === 0;
  $('photo-next').disabled = index === photoHotel.photos.length - 1;
  $('photo-thumbs').querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.photoIndex) === index)));
}
function scrollToHotelPhoto(index) {
  const strip = $('hotel-photo-strip');
  const slide = strip.children[index];
  if (!slide) return;
  const left = slide.getBoundingClientRect().left - strip.getBoundingClientRect().left + strip.scrollLeft;
  strip.scrollTo({ left, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
function openHotelPhotos(button) {
  photoHotel = hotelById.get(button.dataset.hotelPhotos);
  photoTrigger = button;
  const photos = photoHotel.photos;
  const strip = $('hotel-photo-strip');
  $('photo-position').textContent = '';
  $('photo-dialog-title').textContent = photoHotel.name;
  $('photo-viewer').hidden = !photos.length;
  $('photo-swipe-hint').hidden = photos.length < 2;
  strip.innerHTML = photos.map(photo => `<figure class="photo-stage">
    <img src="${text(photo.url)}" alt="${text(photoHotel.name + '・' + photo.subject)}" loading="lazy">
    <figcaption><strong>${text(photo.subject)}</strong> · ${link(photo.source, photo.author)} · ${link(photo.licenseUrl, photo.license)}</figcaption>
  </figure>`).join('');
  $('photo-thumbs').innerHTML = photos.length > 1 ? photos.map((photo, index) => `
    <button type="button" data-photo-index="${index}"><img src="${text(photo.url)}" alt="" loading="lazy"><span>${text(photo.subject)}</span></button>`).join('') : '';
  $('photo-thumbs').hidden = photos.length < 2;
  $('photo-prev').hidden = photos.length < 2;
  $('photo-next').hidden = photos.length < 2;
  if (photos.length) paintPhotoPosition(0);
  const galleries = photoHotel.photoLinks ?? [{ label: 'ホテル公式サイト', url: photoHotel.gallery ?? photoHotel.official ?? photoHotel.url }];
  $('photo-links').innerHTML = galleries.map(({url, label, preview}, index) => preview
    ? `<button type="button" data-photo-preview="${index}" aria-pressed="false">${text(label)} <small>この画面で見る</small></button>`
    : link(url, label)).join('');
  const dialog = $('hotel-photo-dialog');
  dialog.showModal();
  strip.scrollLeft = 0;
  dialog.querySelector('.photo-dialog-scroll').scrollTop = 0;
}
function bindHotelPhotos() {
  const dialog = $('hotel-photo-dialog');
  const strip = $('hotel-photo-strip');
  const preview = $('photo-preview');
  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-hotel-photos]');
    if (trigger) openHotelPhotos(trigger);
  });
  $('photo-dialog-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    preview.removeAttribute('src');
    $('photo-preview-panel').hidden = true;
    photoTrigger?.focus({ preventScroll: true });
  });
  strip.addEventListener('scroll', () => {
    if (!dialog.open || !strip.children.length) return;
    const left = strip.getBoundingClientRect().left;
    let nearest = 0;
    for (let index = 1; index < strip.children.length; index++) {
      if (Math.abs(strip.children[index].getBoundingClientRect().left - left) <
          Math.abs(strip.children[nearest].getBoundingClientRect().left - left)) nearest = index;
    }
    paintPhotoPosition(nearest);
  }, { passive: true });
  $('photo-prev').addEventListener('click', () => scrollToHotelPhoto(photoIndex - 1));
  $('photo-next').addEventListener('click', () => scrollToHotelPhoto(photoIndex + 1));
  $('photo-thumbs').addEventListener('click', event => {
    const button = event.target.closest('[data-photo-index]');
    if (button) scrollToHotelPhoto(Number(button.dataset.photoIndex));
  });
  $('photo-links').addEventListener('click', event => {
    const button = event.target.closest('[data-photo-preview]');
    if (!button) return;
    const source = photoHotel.photoLinks[Number(button.dataset.photoPreview)];
    $('photo-links').querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    $('photo-preview-label').textContent = source.label + ' · ホテル公式サイト';
    $('photo-preview-source').href = source.url;
    preview.src = source.url;
    $('photo-preview-panel').hidden = false;
    $('photo-preview-panel').scrollIntoView({ block: 'nearest' });
  });
  dialog.addEventListener('keydown', event => {
    if ($('photo-viewer').hidden || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
    event.preventDefault();
    scrollToHotelPhoto(photoIndex + (event.key === 'ArrowLeft' ? -1 : 1));
  });
}
const cityIcons = { venice: '🛶', rome: '🏛', barcelona: '☀', paris: '🗼' };
const ratingIcons = {
  '清潔感': '✦', '客室の快適さ': '🛏', '水まわり': '🚿', '朝食': '☕', '観光のしやすさ': '📷',
  '移動のしやすさ': '🚆', '新婚旅行向き': '♡', '立地': '📍', '高級感': '✧', '客室の広さ': '▣',
  '防音性': '◔', '設備の新しさ': '✧', '徒歩観光の利便性': '📷', '駅へのアクセス': '🚆'
};
const gradeStars = { '◎+': 5, '◎': 5, '◯': 4, '△〜◯': 3, '△': 2 };
function stars(value, standout = false) {
  if (!Number.isFinite(value)) return '未確認';
  const label = standout ? '5段階の5・特に高評価' : `5段階の${value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')}`;
  const tone = standout ? 'standout' : value >= 4.5 ? 'yellow' : value >= 4 ? 'teal' : 'slate';
  return `<span class="stars stars--${tone}" role="img" aria-label="${label}" title="${label}">
    <span aria-hidden="true">★★★★★</span><span aria-hidden="true" style="width:${value * 20}%">★★★★★</span>
  </span>`;
}
function gradeRating(grade) {
  return stars(gradeStars[grade], grade === '◎+');
}
function ratingGrid(entries) {
  if (!entries.length) return '';
  return `<dl class="ratings">${entries.map(([label, value]) => `<div><dt><span aria-hidden="true">${ratingIcons[label] ?? '•'}</span> ${text(label)}</dt><dd>${gradeRating(value)}</dd></div>`).join('')}</dl>`;
}
function reviewLinks(review) {
  return review.sources.map(source => link(source.url, source.label)).join(' · ');
}
function cleanlinessRating(value) {
  return `<span class="cleanliness-score">${stars(value / 2)} <span>${value.toFixed(1)} / 10</span></span>`;
}
function hotelValue(h, p) {
  return valueForMoney(price(p), minByCity.get(h.city), h.guestReview.cleanliness);
}
function fivePointScore(value) {
  return value == null ? '算出なし' : `<span class="hotel-score-value">${stars(value)} <b>${value.toFixed(1)}</b><small> / 5</small></span>`;
}
function sightLinks(h) {
  const origin = encodeURIComponent(query(h));
  return data.cities[h.city].sights.map(sight =>
    link(`${mapBase}dir/?api=1&origin=${origin}&destination=${encodeURIComponent(sight.query)}&travelmode=walking`, sight.label)
  ).join(' ');
}
function hotelHighlights(h, p) {
  return `<div class="hotel-highlights">
    <div><strong>🧾 コスパ</strong>${fivePointScore(hotelValue(h, p))}</div>
    <div><strong>📍 観光・立地</strong>${fivePointScore(h.guestReview.location / 2)}</div>
  </div>
  <div class="sight-routes"><strong>${text(h.locationArea)}</strong>
    <div>ホテルから徒歩で ${sightLinks(h)}</div>
  </div>`;
}
function guestReviewCard(review, hotel) {
  return `<section class="guest-review${review.firstChoice ? ' guest-review--pick' : ''}">
    <div class="guest-review-heading"><strong>✦ 口コミの清潔さ</strong>${cleanlinessRating(review.cleanliness)}</div>
    <p class="guest-verdict">${text(review.verdict)}</p>
    <p><b>良かった声</b> ${text(review.good)}</p>
    <p><b>気になる声・条件</b> ${text(review.caution)}</p>
    <p class="small">${reviewLinks(review)}</p>
    <details data-details="overseas-reviews">
      <summary>海外の原文・新婚旅行での確認ポイント</summary>
      <p>${text(review.honeymoon)}</p>
      <ul class="review-sources">
        ${review.moreSources.map(source => `<li>${link(source.url, source.label)}</li>`).join('')}
        ${hotel.official ? `<li>${link(hotel.official, 'ホテル公式サイト')}</li>` : ''}
      </ul>
    </details>
  </section>`;
}
function checkCount(plan) {
  return state.planChecks[plan.id]?.length ?? 0;
}
function checkButton(plan) {
  return `<button type="button" class="plan-check-open" data-plan-check="${plan.id}" aria-haspopup="dialog">✓ 予約前チェック <span data-plan-check-count="${plan.id}">${checkCount(plan)}/${Object.keys(bookingChecks).length}</span></button>`;
}
function renderCityProgress() {
  for (const button of $('cities').querySelectorAll('button')) {
    const plan = planById.get(state.selections[button.dataset.city]);
    const hotel = hotelById.get(plan?.hotel);
    const label = !hotel ? '未選択' : status(hotel) === '予約済み' ? '予約済み' : '見積もり選択済み';
    const badge = button.querySelector('.city-booking-status');
    badge.textContent = label;
    badge.dataset.bookingStatus = !hotel ? 'empty' : label === '予約済み' ? 'booked' : 'selected';
  }
  if (!city) return;
  const plan = planById.get(state.selections[city]);
  const hotel = hotelById.get(plan?.hotel);
  const summary = $('city-plan-summary');
  summary.hidden = !plan;
  if (!plan) return;
  const booked = status(hotel) === '予約済み';
  summary.innerHTML = `<div><small>${booked ? '予約済みのホテル' : '比較中の選択プラン'}</small><strong>${text(hotel.name)}</strong>
    <span>${price(plan) == null ? '予約額未入力' : yen(price(plan)) + (plan.id === 'venice-booked' ? '' : ' · 見積もり')}</span></div>${checkButton(plan)}`;
}

let checkedPlan, checkTrigger;
function updateCheckProgress() {
  const total = Object.keys(bookingChecks).length;
  $('plan-check-progress').textContent = `${checkCount(checkedPlan)} / ${total} 項目を確認済み`;
  $('plan-check-copy').disabled = checkCount(checkedPlan) === total;
  document.querySelectorAll(`[data-plan-check-count="${checkedPlan.id}"]`).forEach(el => {
    el.textContent = `${checkCount(checkedPlan)}/${total}`;
  });
}
function openPlanCheck(trigger) {
  checkedPlan = planById.get(trigger.dataset.planCheck);
  checkTrigger = trigger;
  const hotel = hotelById.get(checkedPlan.hotel);
  const stay = data.cities[hotel.city].stay.map(date => date.replace('-', '/')).join('〜');
  $('plan-check-title').textContent = hotel.name;
  $('plan-check-summary').textContent = `2027年 ${stay} · ${checkedPlan.bed ?? 'ベッド未確認'} · ${price(checkedPlan) == null ? '予約額未入力' : yen(price(checkedPlan))}`;
  const checked = state.planChecks[checkedPlan.id] ?? [];
  $('plan-check-list').innerHTML = Object.entries(bookingChecks).map(([id, label]) =>
    `<label><input type="checkbox" value="${id}" ${checked.includes(id) ? 'checked' : ''}> ${label}</label>`).join('');
  $('plan-check-notice').textContent = '';
  $('plan-check-text').hidden = true;
  updateCheckProgress();
  $('plan-check-dialog').showModal();
}
function bindPlanChecks() {
  const dialog = $('plan-check-dialog');
  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-plan-check]');
    if (trigger) openPlanCheck(trigger);
  });
  $('plan-check-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => checkTrigger?.focus({ preventScroll: true }));
  $('plan-check-list').addEventListener('change', () => {
    state.planChecks[checkedPlan.id] = Array.from($('plan-check-list').querySelectorAll('input:checked'), input => input.value);
    save();
    updateCheckProgress();
    $('plan-check-text').hidden = true;
    $('plan-check-notice').textContent = '';
  });
  $('plan-check-copy').addEventListener('click', async () => {
    const checked = state.planChecks[checkedPlan.id] ?? [];
    const missing = Object.entries(bookingChecks).filter(([id]) => !checked.includes(id)).map(([, label]) => '・' + label);
    const enquiry = ['ホテルの宿泊プランについて、次の項目を教えてください。', $('plan-check-title').textContent, $('plan-check-summary').textContent, ...missing].join('\n');
    try {
      await navigator.clipboard.writeText(enquiry);
      $('plan-check-notice').textContent = '未確認の質問をコピーしました。';
    } catch {
      const field = $('plan-check-text');
      field.value = enquiry;
      field.hidden = false;
      field.select();
      $('plan-check-notice').textContent = '下の文を選んでコピーできます。';
    }
  });
}
function renderBudget() {
  const b = budgetFor(data, state);
  renderCityProgress();
  $('budget-total').textContent = b.nights ? `${b.missing ? '計上済み ' : '合計 '}${yen(b.subtotal)}` : '金額未計上';
  $('quick-total').textContent = b.nights
    ? `${b.missing ? '小計' : '合計'} ${yen(b.subtotal)}`
    : '宿泊費を見る';
  $('budget-stats').textContent = [
    b.missing ? `${b.missing}都市が未計上` : '全都市を計上',
    b.nights ? `1人 ${yen(b.subtotal / 2)} ／ 1泊平均 ${yen(b.subtotal / b.nights)}` : '',
    b.rows.some(r => r.price !== null && r.minimum !== null) ? `選択済み都市の最安見積もりとの差 +${yen(b.difference)}（ヴェネツィア除く）` : ''
  ].filter(Boolean).join(' · ');
  $('budget-cities').innerHTML = b.rows.map(r => `<button data-city="${r.city}"><strong>${r.label} · ${r.nights}泊</strong><span>${text(r.hotel?.name ?? '未選択')}</span><span>${r.price == null ? '未計上' : yen(r.price)}${r.city === 'venice' ? ' · 予約済み' : ''}</span></button>`).join('');
  const entries = Object.keys(extras).filter(k => k !== 'venice');
  const additional = entries.reduce((sum, k) => sum + (state.budget[k] ?? 0), 0);
  const missing = entries.filter(k => state.budget[k] == null).map(k => extras[k]);
  if (b.missing) missing.unshift('未計上の宿泊費');
  $('trip-total').textContent = `旅行全体の${missing.length ? '入力済み小計' : '予算合計'} ${b.nights || entries.some(k => state.budget[k] != null) ? yen(b.subtotal + additional) : '―'}${missing.length ? ' ／ 未計上：' + missing.join('・') : ''}`;
}
function renderInputs() {
  $('extras').innerHTML = Object.entries(extras).map(([k, label]) => `<label>${label}（円）<input data-extra="${k}" type="number" inputmode="numeric" min="0" max="999999999" step="1" value="${state.budget[k] ?? ''}"></label>`).join('');
  $('weights').innerHTML = Object.keys(weights).map(k => `<label>${k}<input data-weight="${k}" type="number" min="0" max="100" step="1" value="${state.weights[k]}"></label>`).join('');
  $('questions').innerHTML = questions.map((q, i) => `<p><label><input type="checkbox" data-question="${i}" ${state.checks.includes(i) ? 'checked' : ''}> ${q}</label></p>`).join('');
}
function hotelCard(h, p) {
  const info = data.cities[h.city];
  const total = price(p);
  const shown = total == null ? null : $('price-mode').value === 'night' ? total / info.nights : total;
  const current = isSelected(h);
  const notes = state.notes[h.id] ?? [];
  const weighted = rating(h, p);
  const review = h.review ? h.review + (h.reviewCount ? '' : '・件数未確認') : '未確認';
  const planOptions = plansByHotel.get(h.id).map(plan => pick(`${yen(price(plan))} · ${meal(plan)} · ${plan.bed ?? 'ベッド未確認'}`, plan.id, p.id)).join('');
  const entries = Object.entries(h.ratings);
  const statusOptions = statusLabels.map(s => pick(s, s, status(h))).join('');
  return `<article id="hotel-${h.id}" class="card${current ? ' selected' : ''}">
    <div class="card-media">${gallery(h)}${h.rank ? `<span class="rank">おすすめ <b>${h.rank}</b> 位</span>` : ''}
${h.city !== 'venice' ? `<label class="compare-toggle"><input type="checkbox" data-compare="${h.id}" ${compared.has(h.id) ? 'checked' : ''}> 比較に追加</label>` : ''}</div>
    <div class="card-content">
    <div class="card-meta"><span class="status">${status(h)}${notes.filter(n => n.favorite).length === 2 ? ' · 共通の♡' : ''}</span>${h.review ? `<span title="${text(review)}">★ ${text(rate(h))}${h.reviewCount ? `（${h.reviewCount}件）` : ''}</span>` : ''}</div>
    <h3>${text(h.name)}</h3>
    <p class="price">${shown == null ? '金額未計上' : yen(shown)}</p>
    <p class="small">${shown == null ? '予約額は宿泊費の内訳から入力' : `1室 · ${$('price-mode').value === 'night' ? '1泊平均' : info.nights + '泊分'} · ${h.city === 'venice' ? '入力した予約額' : '提供見積もり'}`}</p>
    ${hotelHighlights(h, p)}
    <ul class="facts"><li>☕ ${text(meal(p))}</li><li>🛏 ${text(p.bed ?? 'ベッド未確認')}</li></ul>
    ${h.access ? `<p class="small">📍 ${text(h.access.split('・').slice(0, 2).join('・'))}${h.city !== 'venice' ? '（目安）' : ''}</p>` : ''}
    ${p.note ? `<p class="small plan-note">${text(p.note)}</p>` : ''}
    ${plansByHotel.get(h.id).length > 1 ? `<label>宿泊プラン<select data-plan="${h.id}">${planOptions}</select></label>` : ''}
    <div class="row">
    ${h.city !== 'venice' ? `<button class="primary" data-select="${h.id}">${state.selections[h.city] === p.id ? '選択を解除' : 'このプランを宿泊費に追加'}</button>` : ''}
    </div>
    ${checkButton(p)}
    ${guestReviewCard(h.guestReview, h)}
    <details data-details="room-care"><summary>🪞 アメニティ・身支度</summary>
      ${h.roomCare ? `<p>${text(h.roomCare.note)} ${link(h.roomCare.url, '出典')}</p>` : '<p>この見積もりで使えるアメニティは未確認です。</p>'}
      <p>確認したいもの：ドライヤーの風量、コンディショナー、鏡と照明、浴室の扉・鍵、必要なものを買える店。</p>
    </details>
    ${ratingGrid(entries.slice(0, 7))}
    <details data-details="facts"><summary>客室・立地・評価の詳細</summary>
      <dl><dt>メリット</dt><dd>${text(h.pros)}</dd><dt>気になる点</dt><dd>${text(h.cons)}</dd>
      <dt>住所</dt><dd>${text(h.addr)}</dd><dt>アクセス${h.city === 'venice' ? '（公式）' : '（目安）'}</dt><dd>${text(h.access)}</dd><dt>取消・変更</dt><dd>${conditions(p)}</dd>
      <dt>面積・バスタブ・ツイン確約</dt><dd>${room(p)} ／ ${p.bathtub === true ? 'あり' : '未確認'} ／ ${p.twinConfirmed === true ? '確約' : '未確認'}</dd>
      <dt>重み付き評価</dt><dd>${weighted.value ?? '採点保留'}${weighted.value == null ? '' : '点'} · 根拠のある重み ${weighted.coverage}% · 未確認 ${weighted.missing}項目</dd>

      ${h.facilityNotes ? `<dt>公式の施設情報</dt><dd>${text(h.facilityNotes)} ${link(h.official, '出典')}</dd>` : ''}
      <dt>口コミの出典</dt><dd>${text(h.ratingSource)}${h.reviewAsOf ? ' · ' + text(h.reviewAsOf) : ''}</dd></dl>
      ${ratingGrid(entries.slice(7))}
      ${h.city !== 'venice' ? `<label>検討状況<select data-status="${h.id}">${statusOptions}</select></label>` : ''}
    </details>
    <details data-details="notes"><summary>ふたりの評価・メモ</summary>
    ${[0, 1].map(i => `<fieldset><legend>${i + 1}人目</legend>
      <label><input type="checkbox" data-note="favorite" data-person="${i}" ${notes[i]?.favorite ? 'checked' : ''}> お気に入り</label>
      <label>評価<select data-note="rating" data-person="${i}">${pick('未評価', '', notes[i]?.rating ?? '')}${[1,2,3,4,5].map(n => pick(n + ' / 5', n, notes[i]?.rating)).join('')}</select></label>
      <label>コメント<textarea data-note="comment" data-person="${i}" maxlength="1000" rows="2">${text(notes[i]?.comment ?? '')}</textarea></label>
    </fieldset>`).join('')}</details>
    <div class="row">${link(h.url, 'HIS')}${link(h.gallery ?? h.official, '公式写真')}${link(searchMap(query(h)), 'Googleマップ')}<button data-map="${h.id}">周辺の経路</button></div>
    </div>
  </article>`;
}
function renderCards(focus) {
  const currentDetails = Array.from($('cards').querySelectorAll('details[open]'), el => [el.closest('article').id, el.dataset.details]);
  const filters = Array.from($('filters').querySelectorAll('input:checked'), el => el.value);
  const sort = $('sort').value;
  const cards = data.hotels.filter(h => h.city === city).map(h => ({ h, p: activePlan(h) }));
  const order = {
    rank: ({ h }) => h.rank ?? Infinity, price: ({ p }) => price(p) ?? Infinity,
    cleanliness: ({ h }) => -h.guestReview.cleanliness,
    value: ({ h, p }) => -(hotelValue(h, p) ?? -1),
    location: ({ h }) => -h.guestReview.location,
    review: ({ h }) => -(rate(h) ?? -Infinity), areaM2: ({ p }) => -(p.areaM2 ?? -Infinity),
    weighted: ({ h, p }) => -(rating(h, p).value ?? -Infinity)
  }[sort];
  const visible = cards.filter(({h,p}) => matches(h, p, filters, isSelected(h), state.notes[h.id]))
    .sort((a, b) => order(a) - order(b) || (sort === 'cleanliness' ? Number(b.h.guestReview.firstChoice) - Number(a.h.guestReview.firstChoice) : 0)
      || a.h.name.localeCompare(b.h.name, 'ja'));
  $('cards').innerHTML = visible.length ? visible.map(({ h, p }) => hotelCard(h, p)).join('') : '<p>条件に合う確認済みプランがありません。</p>';
  for (const [id, section] of currentDetails) {
    const detail = $(id)?.querySelector(`[data-details="${section}"]`);
    if (detail) detail.open = true;
  }
  if (focus) {
    const [id, selector] = focus;
    $('hotel-' + id)?.querySelector(selector)?.focus({ preventScroll: true });
  }
  setCompareCount();
}
function setCompareCount() {
  $('compare-count').textContent = compared.size ? `比較中 ${compared.size}件 / 4件` : '比較したいホテルを選択';
  $('compare-open').disabled = compared.size < 2;
}
function setCity(next) {
  if (!data.cities[next]) return;
  if (city !== next) {
    compared.clear();
    mapHotel = null;
  }
  city = next;
  $('city-quiz-cta').innerHTML = `💌 ${text(data.cities[next].label)}のホテル診断 <span aria-hidden="true">→</span>`;
  $('mobile-quiz-city').textContent = data.cities[next].label;
  if (lastQuizCity && lastQuizCity !== next) $('mobile-quiz-label').textContent = 'この街のホテル診断を開く';
  document.body.dataset.city = next;
  const c = data.cities[city];
  $('city-name').textContent = c.label;
  $('city-stay').textContent = c.stay.map(d => d.replace(/^(0)(\d)-(0?)(\d+)$/, '$2/$4')).join('〜') + ` · ${c.nights}泊`;
  $('cities').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.city === city)));
  renderCityProgress();
  renderCards();
  renderMap();
}
function renderMap() {
  if (!$('area-map').open) return;
  const list = data.hotels.filter(h => h.city === city);
  const hotel = hotelById.get(mapHotel) ?? list.find(isSelected) ?? list[0];
  $('map-controls').innerHTML = list.map(h => `<button type="button" data-map="${h.id}" aria-pressed="${h === hotel}">${text(h.name)}${isSelected(h) ? ' ✓' : ''}</button>`).join('');
  const src = mapBase + '?q=' + encodeURIComponent(query(hotel)) + '&output=embed';
  if ($('hotel-map').getAttribute('src') !== src) $('hotel-map').src = src;
  $('directions').innerHTML = data.cities[city].landmarks.map((spot, i) => {
    const route = mapBase + 'dir/?api=1&origin=' + encodeURIComponent(query(hotel)) + '&destination=' + encodeURIComponent(spot);
    return link(route + '&travelmode=' + (i === 1 ? 'transit' : 'walking'), spot + (i === 1 ? '（公共交通）' : '（徒歩）'));
  }).join('');
}
function comparison() {
  const items = Array.from(compared, id => hotelById.get(id)).map(h => ({ h, p: activePlan(h) }));
  const priced = items.map(({p}) => price(p)).filter(n => n != null);
  const min = priced.length ? Math.min(...priced) : null;
  const get = key => h => h[key];
  const rows = [
    ['コスパ', (h,p) => hotelValue(h, p), 'score5'],
    ['観光・立地', h => h.guestReview.location / 2, 'score5'],
    ['ホテルの場所', h => h.locationArea],
    ['口コミの清潔さ', h => h.guestReview.cleanliness, 'cleanliness'],
    ['清潔さ重視の判断', h => h.guestReview.verdict],
    ['良かった声', h => h.guestReview.good],
    ['気になる声・条件', h => h.guestReview.caution],
    ['口コミの出典', h => h.guestReview.sources.map(source => source.url).join(' · '), 'sources'],
    ['新婚旅行での確認ポイント', h => h.guestReview.honeymoon],
    ['全泊分', (h,p) => yen(price(p))],
    ['最安との差', (h,p) => price(p) == null ? '未確認' : '+' + yen(price(p) - min)],
    ['1泊平均', (h,p) => price(p) == null ? '未確認' : yen(price(p) / data.cities[h.city].nights)],
    ['朝食', (h,p) => meal(p)], ['ベッド', (h,p) => p.bed], ['ツイン確約', (h,p) => p.twinConfirmed === true ? '確約' : null],
    ['広さ', (h,p) => room(p)], ['バスタブ', (h,p) => p.bathtub === true ? 'あり' : null],
    ['取消・変更', (h,p) => conditions(p)], ['見積もり条件', (h,p) => p.note], ['アクセス', get('access')],
    ['口コミ', h => h.review ? `${h.review}／件数 ${h.reviewCount ?? '未確認'}／${h.ratingSource}` : null],
    ['総合評価（提供資料）', get('score')], ['おすすめ順位（提供資料）', get('rank')],
    ['重み付き評価', (h,p) => { const s = rating(h,p); return `${s.value == null ? '採点保留' : s.value + '点'}（確認済みの重み ${s.coverage}%・未確認 ${s.missing}項目）`; }],
    ['公式の施設情報', get('facilityNotes')], ['メリット', get('pros')], ['気になる点', get('cons')],
    ...Array.from(new Set(items.flatMap(({h}) => Object.keys(h.ratings))), k => [k, h => h.ratings[k], 'grade'])
  ];
  return { items, rows: rows.map(([label, value, kind]) => [label, items.map(({h,p}) => value(h,p) ?? '未確認'), kind]) };
}
function renderComparison() {
  const { items, rows } = comparison();
  const visible = rows.filter(([, values]) => !$('differences').checked || new Set(values).size > 1);
  const cell = (value, kind, hotel) => {
    if (kind === 'cleanliness') return cleanlinessRating(value);
    if (kind === 'grade') return gradeRating(value);
    if (kind === 'score5') return fivePointScore(typeof value === 'number' ? value : null);
    if (kind === 'sources') return reviewLinks(hotel.guestReview);
    return text(value);
  };
  $('compare-table').innerHTML = `<table><thead><tr><th scope="col">比較項目</th>${items.map(({h,p}) => `<th scope="col">${gallery(h, true)}<span class="compare-name">${text(h.name)}</span>
      <strong class="compare-price">${yen(price(p))}</strong>
      <button class="primary" data-comparison-pick="${h.id}" ${state.selections[h.city] === p.id ? 'disabled' : ''}>${state.selections[h.city] === p.id ? '宿泊費に追加済み' : 'このプランを追加'}</button></th>`).join('')}</tr></thead>
    <tbody>${visible.map(([label, values, kind]) => `<tr><th scope="row">${text(label)}</th>${values.map((value, i) => `<td>${cell(value, kind, items[i].h)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
function choose(h, p, selectedStatus = '選択済み') {
  const previous = hotelById.get(planById.get(state.selections[h.city])?.hotel);
  if (previous && previous !== h) state.statuses[previous.id] = '候補';
  state.selections[h.city] = p.id;
  state.plans[h.id] = p.id;
  state.statuses[h.id] = selectedStatus;
  addressCard(h);
}
function unchoose(h) {
  delete state.selections[h.city];
  state.statuses[h.id] = '候補';
  const address = saved('techo:hotel:' + h.city);
  if (address?.name === h.local && address.source === 'hotel-planning') {
    try { localStorage.removeItem('techo:hotel:' + h.city); } catch { /* The budget can still be updated. */ }
  }
}
function update(focus) { save(); renderBudget(); renderCards(focus); renderMap(); }
function showMap(id) {
  mapHotel = id;
  const map = $('area-map');
  map.open = true;
  renderMap();
  map.querySelector('summary').focus({ preventScroll: true });
  map.scrollIntoView({ block: 'nearest' });
}
function saveNote(target) {
  const id = target.closest('article').id.slice(6);
  const notes = state.notes[id] ??= [{}, {}];
  const n = notes[Number(target.dataset.person)];
  const k = target.dataset.note;
  n[k] = k === 'favorite' ? target.checked : k === 'rating' ? Number(target.value) || null : target.value;
  save();
}
const quizCountries = [
  ['italy', '🇮🇹 イタリア', '街を巡って、部屋でひと息タイプ'],
  ['spain', '🇪🇸 スペイン', '街歩きと心地よい休息タイプ'],
  ['france', '🇫🇷 フランス', '観光もふたり時間も楽しむタイプ']
];
const moodTitles = { arrival: '身軽に街を楽しむタイプ', quiet: '静かな部屋で充電するタイプ', stay: 'ホテル時間も楽しむタイプ' };

const quizCityCountry = { venice: 'italy', rome: 'italy', barcelona: 'spain', paris: 'france' };
const quizDimensions = [
  ['clean', '🧼 浴室・寝具の清潔さ'],
  ['quiet', '🤫 静かに眠れる部屋'],
  ['arrival', '🌙 夜の帰りやすさ'],
  ['amenities', '🪞 アメニティ・身支度'],
  ['price', '🧾 宿泊費を抑える']
];
let quizCountry = 'italy';
let lastQuizCity;
let quizTrigger;

function showQuizCountry(id, focus = false) {
  quizCountry = id;
  const tabs = $('quiz-country-tabs').querySelectorAll('button');
  tabs.forEach(tab => tab.setAttribute('aria-pressed', String(tab.dataset.quizCountry === id)));
  $('quiz-country-panels').querySelectorAll('section').forEach(panel => { panel.hidden = panel.dataset.quizPanel !== id; });
  $('quiz-next').hidden = id === 'france';
  if (focus) $('quiz-country-panels').querySelector('section:not([hidden]) h3').focus({ preventScroll: true });
}

function buildQuiz() {
  $('quiz-country-tabs').innerHTML = quizCountries.map(([id, country]) =>
    `<button type="button" data-quiz-country="${id}">${country}</button>`).join('');
  $('quiz-country-panels').innerHTML = quizCountries.map(([id, country]) =>
    `<section class="quiz-panel" data-quiz-panel="${id}"><h3 tabindex="-1">${country}で大切にしたいこと</h3>
      <div class="quiz-rating-grid">${quizDimensions.map(([dimension, label]) =>
        `<fieldset class="quiz-rating"><legend>${label}</legend><div class="quiz-levels">${[1, 2, 3, 4, 5].map(level =>
          `<label><input type="radio" name="${id}-${dimension}" value="${level}" ${level === (dimension === 'clean' ? 4 : 3) ? 'checked' : ''}><span>${level}</span></label>`).join('')}</div></fieldset>`).join('')}
      <label class="quiz-mood">旅の気分<select name="${id}">
        <option value="balanced">街歩きとホテルの両方</option><option value="arrival">移動を身軽に</option>
        <option value="quiet">静かな部屋でひと休み</option><option value="stay">ホテル時間も楽しむ</option>
      </select></label></div></section>`).join('');
  showQuizCountry(quizCityCountry[city] ?? 'italy');
}

function runQuiz(event) {
  event.preventDefault();
  const form = new FormData(event.target);
  const priorities = form.getAll('priority');
  const answers = Object.fromEntries(form.entries());
  answers.priorities = priorities;
  answers.levels = Object.fromEntries(quizCountries.map(([id]) => [id, Object.fromEntries(quizDimensions.map(([dimension]) =>
    [dimension, Number(form.get(`${id}-${dimension}`))]))]));
  const highlyRated = dimension => Object.values(answers.levels).some(levels => levels[dimension] >= 4);
  quizSelection = recommendHotels(data, answers);
  const total = quizSelection.reduce((sum, item) => sum + (item.plan?.price ?? 0), 0);
  const selectedCount = quizSelection.filter(item => item.plan).length;
  const venice = hotelById.get('VCE00570');
  const venicePrice = state.budget.venice;
  const checks = [
    (priorities.includes('arrival') || highlyRated('arrival')) && '夜に到着する日は、駅やタクシー降車地点から入口までの道と、遅い時間の受付を確認。行きやすさはルートの目安です。',
    (priorities.includes('quiet') || highlyRated('quiet') || quizCountries.some(([id]) => answers[id] === 'quiet')) && '通り側・中庭側、エレベーターやバーからの距離、客室の防音を確認。',
    priorities.includes('privacy') && '客室写真で浴室の扉・鍵、すりガラスや透け方、着替えのスペース、鏡・照明を確認。',
    priorities.includes('pharmacy') && '日中・夜間の薬局やスーパー、必要な生理用品の在庫と営業を確認。肌に合うものは日本から持参する選択肢も。',
    (priorities.includes('amenities') || highlyRated('amenities')) && 'ドライヤーの風量、コンディショナー、拡大鏡、バスローブが希望の客室で提供されるか確認。'
  ].filter(Boolean);
  const result = $('quiz-results');
  result.innerHTML = `<div class="quiz-results-head"><h3>ふたりの旅に合いそうなプラン</h3>
    <button type="button" id="quiz-edit">回答を見直す</button></div>
    <div class="quiz-country-grid">${quizCountries.map(([id, country, fallback], index) => {
      const { city, hotel, plan } = quizSelection[index];
      const focus = quizDimensions.filter(([dimension]) => answers.levels[id][dimension] >= 4).map(([, label]) => label);
      return `<article class="quiz-country"><p class="eyebrow">${country}</p><h4>${moodTitles[answers[id]] ?? fallback}</h4>
        ${focus.length ? `<p class="quiz-focus">${focus.map(text).join(' · ')}</p>` : ''}
        ${id === 'italy' ? `<p><strong>ヴェネツィア・予約済み</strong> ${text(venice.name)}</p><p class="small">${text(venice.roomCare.note)} ${link(venice.roomCare.url, '公式客室案内')}</p>` : ''}
        ${hotel ? `<p><strong>${text(data.cities[city].label)} · ${text(hotel.name)}</strong></p>
          <p class="quiz-amount">${yen(plan.price)} <small>ふたり分・見積もり</small></p>
          <p>清潔さ ${cleanlinessRating(hotel.guestReview.cleanliness)} · ${text(meal(plan))} · ${text(plan.bed ?? 'ベッド未確認')}</p>
          <p>${text(hotel.guestReview.good)}</p>
          <p class="small">${text(hotel.guestReview.caution)}</p>
          ${priorities.includes('twin') && plan.twinConfirmed !== true ? '<p class="small">ツイン希望の場合は確約を確認。</p>' : ''}
          ${plan.cancellable === null ? '<p class="small">取消条件は未確認。</p>' : plan.cancellable === false ? '<p class="small">この見積もりは取消変更不可。</p>' : ''}
          ${priorities.includes('amenities') || answers.levels[id].amenities >= 4 ? `<p class="small">${text(hotel.roomCare?.note ?? '客室のアメニティは未確認。')} ${link(hotel.roomCare?.url, '出典')}</p>` : ''}
          <p class="small">${link(hotel.url ?? hotel.official, 'ホテルの詳細')} · ${reviewLinks(hotel.guestReview)}</p>`
          : '<p>選んだ条件に合う見積もりがありません。</p>'}
      </article>`;
    }).join('')}</div>
    ${checks.length ? `<h4>予約前にふたりで確認</h4><ul>${checks.map(check => `<li>${text(check)}</li>`).join('')}</ul>` : ''}
    <p class="small">口コミの清潔さ、選んだ条件、旅の気分、見積もり価格を使った候補です。${priorities.includes('clean') || highlyRated('clean') ? ' 清潔さを重視した国では、口コミ評価が8点未満の候補を外しています。' : ''}口コミは宿泊者の体験で、客室や周辺の状況は確認が必要です。</p>
    <div class="quiz-result-footer">
    <p class="quiz-amount">${selectedCount === quizSelection.length && venicePrice != null ? '見積もり合計' : '見積もり小計'} ${yen(total + (venicePrice ?? 0))}</p>
    ${venicePrice == null ? '<p class="small">ヴェネツィアの予約額は未入力。上の小計に含まれません。</p>' : ''}

    <button type="button" class="primary" id="quiz-apply" ${selectedCount ? '' : 'disabled'}>この候補を宿泊費に入れる</button> <a href="#budget" id="quiz-budget">宿泊費を見る ↑</a>
    <p id="quiz-applied" role="status"></p></div>`;
  $('quiz-form').hidden = true;
  result.hidden = false;
  $('mobile-quiz-label').textContent = 'ホテル診断の結果を見る';
  $('quiz-scroll').scrollTop = 0;
  result.focus({ preventScroll: true });
}

function applyQuiz() {
  const choices = quizSelection.filter(({plan}) => plan);
  if (choices.some(({city, plan}) => {
    const current = planById.get(state.selections[city]);
    return current && current.id !== plan.id && status(hotelById.get(current.hotel)) === '予約済み';
  }) && !confirm('予約済みとして入力した都市のプランを変更しますか？')) return;
  for (const { city, hotel, plan } of choices) {
    if (state.selections[city] !== plan.id) choose(hotel, plan);
  }
  update();
  $('quiz-applied').textContent = '宿泊費に反映しました。';
}

function openQuiz(event) {
  const dialog = $('hotel-quiz');
  if (dialog.open) return;
  if (lastQuizCity !== city) {
    // Changing cities opens that country's questions while keeping all answers.
    $('quiz-form').hidden = false;
    $('quiz-results').hidden = true;
    showQuizCountry(quizCityCountry[city]);
  }
  lastQuizCity = city;
  quizTrigger = event?.currentTarget;
  dialog.showModal();
  $('quiz-scroll').scrollTop = 0;
  if (!$('quiz-results').hidden) $('quiz-results').focus({ preventScroll: true });
  else showQuizCountry(quizCountry, true);
}

function bind() {
  buildQuiz();
  bindHotelPhotos();
  bindPlanChecks();
  document.querySelectorAll('[data-open-quiz]').forEach(button => button.addEventListener('click', openQuiz));
  $('hotel-quiz').addEventListener('close', () => quizTrigger?.focus({ preventScroll: true }));
  $('quiz-close').addEventListener('click', () => $('hotel-quiz').close());
  $('hotel-quiz').addEventListener('click', event => {
    if (event.target === $('hotel-quiz')) {
      const bounds = event.target.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) event.target.close();
    }
  });
  if (location.hash === '#hotel-quiz') openQuiz();
  $('quiz-country-tabs').addEventListener('click', event => {
    const button = event.target.closest('[data-quiz-country]');
    if (button) showQuizCountry(button.dataset.quizCountry);
  });
  $('quiz-next').addEventListener('click', () => {
    const next = quizCountries.findIndex(([id]) => id === quizCountry) + 1;
    if (next < quizCountries.length) {
      showQuizCountry(quizCountries[next][0], true);
      $('quiz-country-tabs').scrollIntoView({ block: 'nearest' });
    }
  });
  $('quiz-form').addEventListener('submit', runQuiz);
  $('quiz-form').addEventListener('change', () => {
    $('quiz-results').hidden = true;
    quizSelection = [];
    $('mobile-quiz-label').textContent = 'ホテル診断を続ける';
  });
  $('quiz-results').addEventListener('click', event => {
    if (event.target.closest('#quiz-apply')) applyQuiz();
    if (event.target.closest('#quiz-budget')) $('hotel-quiz').close();
    if (event.target.closest('#quiz-edit')) {
      $('quiz-results').hidden = true;
      $('quiz-form').hidden = false;
      $('quiz-scroll').scrollTop = 0;
      showQuizCountry(quizCountry, true);
    }
  });
  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.city) {
      setCity(button.dataset.city);
      if (button.closest('#budget-cities')) {
        $('list-title').scrollIntoView({ block: 'start' });
        $('cities').querySelector('[aria-pressed=true]').focus({ preventScroll: true });
      }
    }
    if (button.dataset.map) showMap(button.dataset.map);
    if (button.dataset.comparisonPick) {
      const h = hotelById.get(button.dataset.comparisonPick);
      const current = hotelById.get(planById.get(state.selections[h.city])?.hotel);
      if (current && status(current) === '予約済み' && !confirm('予約済みのプランの記録を変更しますか？')) return;
      choose(h, activePlan(h));
      $('comparison').close();
      update([h.id, '[data-select]']);
    }
    if (button.dataset.select) {
      const h = hotelById.get(button.dataset.select);
      const p = activePlan(h);
      const current = hotelById.get(planById.get(state.selections[h.city])?.hotel);
      if (current && status(current) === '予約済み' && !confirm('予約済みのプランの記録を変更しますか？')) return;
      if (state.selections[h.city] === p.id) unchoose(h);
      else choose(h, p);
      update([h.id, '[data-select]']);
    }
    if (button.dataset.preset) {
      const plans = data.presets[button.dataset.preset];
      if (plans.some(id => {
        const h = hotelById.get(planById.get(id).hotel);
        const current = hotelById.get(planById.get(state.selections[h.city])?.hotel);
        return current && status(current) === '予約済み' && state.selections[h.city] !== id;
      }) && !confirm('予約済みとして記録した都市をプリセットで置き換えますか？')) return;
      plans.forEach(id => {
        const p = planById.get(id), h = hotelById.get(p.hotel);
        if (state.selections[h.city] !== id) choose(h, p);
      });
      update();
    }
  });
  $('cards').addEventListener('input', ({target}) => {
    if (target.dataset.note === 'comment') saveNote(target);
  });
  $('cards').addEventListener('change', ({target}) => {
    const { plan, status: id, compare, note } = target.dataset;
    if (plan) {
      const h = hotelById.get(plan);
      state.plans[plan] = target.value;
      if (isSelected(h) && status(h) !== '予約済み') choose(h, planById.get(target.value));
      update([plan, '[data-plan]']);
    }
    if (id) {
      const h = hotelById.get(id);
      const current = hotelById.get(planById.get(state.selections[h.city])?.hotel);
      if (current && status(current) === '予約済み' && !confirm('予約済みのプランの記録を変更しますか？')) {
        target.value = status(h);
        return;
      }
      if (['選択済み', '予約済み'].includes(target.value)) choose(h, activePlan(h), target.value);
      else {
        if (isSelected(h)) unchoose(h);
        state.statuses[id] = target.value;
      }
      update([id, '[data-status]']);
    }
    if (compare) {
      if (!target.checked) compared.delete(compare);
      else if (compared.size < 4) compared.add(compare);
      else {
        target.checked = false;
        $('compare-count').textContent = '比較できるのは4件までです';
        return;
      }
      setCompareCount();
    }
    if (note && note !== 'comment') {
      saveNote(target);
      if (note === 'favorite') renderCards([target.closest('article').id.slice(6), `[data-note="favorite"][data-person="${target.dataset.person}"]`]);
    }
  });
  ['sort', 'price-mode', 'filters'].forEach(id => $(id).addEventListener('change', () => renderCards()));
  $('area-map').addEventListener('toggle', renderMap);
  $('compare-open').addEventListener('click', () => { renderComparison(); $('comparison').showModal(); });
  $('differences').addEventListener('change', renderComparison);
  $('compare-budget').addEventListener('click', () => $('comparison').close());
  $('extras').addEventListener('input', ({target}) => {
    if (!target.validity.valid) return;
    if (target.value === '') delete state.budget[target.dataset.extra];
    else state.budget[target.dataset.extra] = target.valueAsNumber;
    update();
  });
  $('sight-estimate').addEventListener('click', async () => {
    try {
      const response = await fetch(new URL('../data/spot-prices-2027-af-jan31.json', import.meta.url));
      if (!response.ok) throw Error();
      const estimate = await response.json();
      const value = Math.round(estimate.approx_fx_eur_jpy * estimate.budget.core_one_park_high_and_mont_mybus_bus_plus_abbey_eur);
      if (amount(value) === null) throw Error();
      const input = $('extras').querySelector('[data-extra=sights]');
      if (input.value && !confirm('いまの観光費を旧1/31案の参考額に置き換えますか？')) return;
      state.budget.sights = value;
      input.value = value;
      update();
      $('notice').textContent = '旧1/31案の観光費の概算を反映しました。';
    } catch { $('notice').textContent = '既存の観光費を読み込めませんでした。'; }
  });
  $('weights').addEventListener('input', ({target}) => {
    if (amount(target.valueAsNumber) === null || target.valueAsNumber > 100) return;
    state.weights[target.dataset.weight] = target.valueAsNumber;
    update();
  });
  $('questions').addEventListener('change', ({target}) => {
    const i = Number(target.dataset.question);
    state.checks = target.checked ? [...state.checks, i] : state.checks.filter(q => q !== i);
    save();
  });
  $('export').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, state }, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'honeymoon-hotels.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  $('import').addEventListener('change', async ({target}) => {
    try {
      if (!target.files.length) return;
      const incoming = JSON.parse(await target.files[0].text());
      if (incoming.version !== 1 || !incoming.state || typeof incoming.state !== 'object' || Array.isArray(incoming.state)) throw Error();
      if (!confirm('このブラウザのホテル選択とメモを、ファイルの内容に置き換えますか？')) return;
      for (const id of Object.values(state.selections)) {
        const h = hotelById.get(planById.get(id)?.hotel);
        if (h && h.city !== 'venice') unchoose(h);
      }
      state = restore(incoming.state, data);
      Object.values(state.selections).forEach(id => addressCard(hotelById.get(planById.get(id).hotel)));
      renderInputs(); update();
      $('notice').textContent = 'ホテルの選択とメモを読み込みました。';
    } catch { $('notice').textContent = '対応するホテルのJSONファイルを読み込めませんでした。'; }
    finally { target.value = ''; }
  });
  $('copy').addEventListener('click', async () => {
    const b = budgetFor(data, state);
    const {items, rows} = comparison();
    const summary = b.rows.map(r => `${r.label}：${r.hotel?.name ?? '未選択'} / ${r.plan ? meal(r.plan) + ' / ' : ''}${r.price == null ? '未計上' : yen(r.price)}`);
    const details = items.length >= 2 ? ['', items.map(({h}) => h.name).join(' | '), ...rows.map(([label, values]) => label + '：' + values.join(' | '))] : [];
    try {
      await navigator.clipboard.writeText(['宿泊費・1室ふたり分', ...summary, $('budget-total').textContent, ...details].join('\n'));
      $('notice').textContent = '選択と比較結果をコピーしました。';
    } catch { $('notice').textContent = 'クリップボードを利用できませんでした。JSONで書き出せます。'; }
  });
}

async function load() {
  const dataUrl = new URL('../data/hotels.json', import.meta.url);
  dataUrl.search = new URL(import.meta.url).search;
  const result = await fetch(dataUrl);
  if (!result.ok) throw Error('Hotel data unavailable');
  data = await result.json();
  hotelById = new Map(data.hotels.map(h => [h.id, h]));
  planById = new Map(data.plans.map(p => [p.id, p]));
  plansByHotel = new Map(data.hotels.map(h => [h.id, data.plans.filter(p => p.hotel === h.id)]));
  state = restore(saved(key), data);
  minByCity = new Map(budgetFor(data, state).rows.map(r => [r.city, r.minimum]));
  $('cities').innerHTML = Object.entries(data.cities).map(([id, c]) => `<button data-city="${id}"><span aria-hidden="true">${cityIcons[id]}</span> ${c.label}<small class="city-booking-status"></small></button>`).join('');
  $('presets').innerHTML = Object.entries(data.presets).map(([name, plans]) => {
    const total = plans.reduce((acc, id) => acc + planById.get(id).price, 0);
    return `<button data-preset="${name}" title="ヴェネツィアを除く3都市の見積もり">${name} · ${yen(total)}</button>`;
  }).join('') + '<span>プリセットはヴェネツィアを除く3都市の候補です。</span>';
  $('filters').innerHTML = Object.entries(filterLabels).map(([k, label]) => `<label><input type="checkbox" value="${k}"> ${label}</label>`).join('');
  const credits = [
    { subject: '表紙・ヴェネツィアの大運河', author: 'Didier Descouens', license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/', source: 'https://commons.wikimedia.org/wiki/File:View_of_the_Grand_Canal_from_Rialto_to_Ca%27Foscari.jpg' },
    ...Object.values(data.cityPhotos ?? {}),
    ...data.hotels.flatMap(h => h.areaPhoto ? [h.areaPhoto] : []),
    ...data.hotels.flatMap(h => h.photos.map(photo => ({ ...photo, subject: h.name + '・' + photo.subject })))
  ];
  $('photo-credit-list').innerHTML = credits.map(photo => `<li>${link(photo.source, photo.subject + ' ／ ' + photo.author)} · ${link(photo.licenseUrl, photo.license)}（表示用に縮小・トリミング）</li>`).join('');
  renderInputs(); renderBudget();
  setCity(new URLSearchParams(location.search).get('city') ?? 'rome');
  if (!city) setCity('venice');
  bind();
  $('load-status').hidden = true;
}

load().catch(error => {
  $('load-status').textContent = 'ホテル候補を読み込めませんでした。再読み込みしてください。';
  console.error(error);
});
