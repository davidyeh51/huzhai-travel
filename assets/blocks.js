/* 呼宅旅行｜攻略區塊：每個分頁由 blocks 組成，新行程只要寫資料、不用改程式
   文字一律先跳脫；**粗體** 是唯一支援的標記 */
(function () {
'use strict';
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rich = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const C = { ink: '#10252c', muted: '#5e6f73', line: '#d8e0dc', green: '#0f8f70', coral: '#d4503a', amber: '#f2ab2e', grey: '#b9c5c1', soft: '#eef3f0' };
const TAG = { '實際': 'g', '計畫': 'n', '推論': 'a', '待補': 'c', '首選': 'g', '可選': 'n' };
const tag = (t) => (t ? `<span class="tag ${TAG[t] || 'n'}">${esc(t)}</span>` : '');
const KIND = { see: '景點', move: '交通', eat: '餐飲', play: '放電', rest: '休息', shop: '購物' };
const KC = { see: '#0b7a5f', move: '#5e7f8c', eat: '#f2ab2e', play: '#e25f48', rest: '#7fbcc4', shop: '#a8568a' };
const gmap = (q) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
const gnav = (q) => 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(q);
const mapBtn = (q, l = '地圖') => (q ? `<a class="map-btn" href="${esc(gmap(q))}" target="_blank" rel="noopener">${esc(l)}</a>` : '');
const navBtn = (q) => (q ? `<a class="map-btn nav" href="${esc(gnav(q))}" target="_blank" rel="noopener">導航</a>` : '');
const telBtn = (t) => (t ? `<a class="map-btn" href="tel:${esc(t.replace(/[^+\d]/g, ''))}">打電話</a>` : '');
const T = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size || 14}" fill="${o.fill || C.ink}" text-anchor="${o.anchor || 'start'}" font-weight="${o.weight || 400}">${esc(s)}</text>`;
const svg = (w, h, title, inner) => `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">${inner}</svg>`;

const B = {
  h: (b) => `<div class="sec"><h2>${esc(b.text)}</h2>${b.sub ? `<p>${rich(b.sub)}</p>` : ''}</div>`,
  note: (b) => `<p class="tip ${esc(b.tone || '')}">${rich(b.text)}</p>`,
  /* 每日／景點卡：n 有值就連到那個分頁 */
  tiles: (b, ctx) => `<div class="tiles">${b.items.map((c) => { const el = c.n ? 'a' : 'article'; return `<${el} class="tile"${c.n ? ` href="${esc(ctx.url(c.n))}"` : ''}>${c.art ? art(c.art) : ''}<div class="tile-b">${c.over ? `<p class="over">${esc(c.over)}</p>` : ''}<h3>${esc(c.title)}${tag(c.tag)}</h3>${c.text ? `<p>${rich(c.text)}</p>` : ''}${c.facts ? `<dl>${c.facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${rich(v)}</dd></div>`).join('')}</dl>` : ''}${c.gq ? `<p class="btns">${mapBtn(c.gq)}${navBtn(c.gq)}</p>` : ''}${c.foot ? `<p class="foot">${rich(c.foot)}</p>` : ''}</div></${el}>`; }).join('')}</div>`,
  /* 當日時間分配：a、b 是小時（13.5＝13:30） */
  timeline: (b) => {
    const lo = Math.floor(Math.min(...b.items.map((i) => i.a))), hi = Math.ceil(Math.max(...b.items.map((i) => i.b))), W = 960, x = (v) => 10 + (v - lo) / (hi - lo) * (W - 20);
    const step = hi - lo > 10 ? 2 : 1, ticks = []; for (let v = lo; v <= hi; v += step) ticks.push(v);
    const g = b.items.map((i) => { const w = x(i.b) - x(i.a), wide = [...i.label].reduce((n, c) => n + (c.charCodeAt(0) < 256 ? 9 : 16), 0) + 8;
      return `<g><title>${esc(i.label)}</title><rect x="${x(i.a) + 1}" y="8" width="${Math.max(3, w - 2)}" height="46" rx="6" fill="${KC[i.k]}"/>${wide < w ? T((x(i.a) + x(i.b)) / 2, 37, i.label, { anchor: 'middle', size: 16, weight: 700, fill: i.k === 'eat' || i.k === 'rest' ? C.ink : '#fff' }) : ''}</g>`; }).join('')
      + ticks.map((v, n) => `<line x1="${x(v)}" x2="${x(v)}" y1="58" y2="64" stroke="${C.grey}"/>` + T(x(v), 82, String(v).padStart(2, '0') + ':00', { anchor: n === 0 ? 'start' : v === hi ? 'end' : 'middle', size: 14, fill: C.muted })).join('');
    const ks = [...new Set(b.items.map((i) => i.k))];
    return `<figure class="tlbox"><figcaption>${esc(b.title || '當日時間分配')}</figcaption><div class="xscroll" tabindex="0" role="region" aria-label="時間分配圖"><svg viewBox="0 0 ${W} 90" role="img" aria-label="${esc(b.items.map((i) => i.label).join('、'))}">${g}</svg></div><p class="legend">${ks.map((k) => `<span><i style="background:${KC[k]}"></i>${KIND[k]}</span>`).join('')}</p></figure>`;
  },
  /* 移動路線：n＝地點、m＝交通方式 */
  route: (b) => `<ol class="route">${b.items.map((i) => (i.n ? `<li class="node"><b>${esc(i.n)}</b>${i.t ? `<span>${esc(i.t)}</span>` : ''}</li>` : `<li class="leg"><b>${esc(i.m)}</b><span>${esc(i.d || '')}</span></li>`)).join('')}</ol>`,
  schedule: (b) => `<ol class="sch">${b.items.map((i) => `<li style="--k:${KC[i.k]}"><time>${esc(i.t)}</time><div><b>${esc(i.title)}</b>${tag(i.tag)}${i.text ? `<p>${rich(i.text)}</p>` : ''}${i.kid ? `<p class="kid"><span>小孩</span>${rich(i.kid)}</p>` : ''}</div><p class="btns">${mapBtn(i.gq)}${navBtn(i.go)}</p></li>`).join('')}</ol>`,
  /* 餐廳：先總表、再逐家詳列 */
  restos: (b) => `<div class="table-wrap" tabindex="0" role="region" aria-label="餐廳總表"><table class="rt"><thead><tr><th scope="col">餐廳</th><th scope="col">Google 評價</th><th scope="col">每人</th><th scope="col">招牌菜</th><th scope="col">地點</th></tr></thead><tbody>${b.items.map((r) => `<tr><th scope="row">${esc(r.name)}${tag(r.tag)}</th><td><span class="star">★ ${esc(r.rating)}</span><br>${esc(r.count)} 則</td><td>${esc(r.price)}</td><td>${esc(r.dishes.slice(0, 3).map((d) => d[0]).join('、'))}</td><td>${esc(r.area)}</td></tr>`).join('')}</tbody></table></div>
    ${b.items.map((r) => `<article class="resto"><header><div><h3>${esc(r.name)}${tag(r.tag)}</h3><p class="muted">${esc(r.kind)}</p></div><p class="score"><b>${esc(r.rating)}</b><span>${stars(r.rating)}<br>${esc(r.count)} 則評論</span></p></header>
      <div class="resto-b"><div><h4>招牌菜</h4><ul class="dishes">${r.dishes.map(([n, d, p]) => `<li><b>${esc(n)}</b>${p ? `<em>${esc(p)}</em>` : ''}${d ? `<span>${esc(d)}</span>` : ''}</li>`).join('')}</ul></div>
      <div><h4>地點與資訊</h4><dl>${r.facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${rich(v)}</dd></div>`).join('')}</dl><p class="btns">${mapBtn(r.gq, 'Google 地圖')}${navBtn(r.gq)}${telBtn(r.tel)}</p></div>
      <div class="wide"><h4>評論重點</h4><ul class="rev">${(r.good || []).map((x) => `<li class="up">${rich(x)}</li>`).join('')}${(r.bad || []).map((x) => `<li class="dn">${rich(x)}</li>`).join('')}</ul></div></div></article>`).join('')}`,
  callout: (b) => `<div class="callout">${b.label ? `<span>${esc(b.label)}</span>` : ''}<p>${rich(b.text)}</p></div>`,
  kpis: (b) => `<div class="kpis">${b.items.map((k) => `<div class="kpi ${esc(k.tone || '')}"><b>${esc(k.value)}</b><span>${esc(k.label)}</span></div>`).join('')}</div>`,
  list: (b) => `${b.title ? `<h3>${esc(b.title)}</h3>` : ''}<ul class="list">${b.items.map((i) => (typeof i === 'string' ? `<li>${rich(i)}</li>` : `<li>${tag(i.tag)}${rich(i.text)}</li>`)).join('')}</ul>`,
  table: (b) => `${b.title ? `<h3>${esc(b.title)}</h3>` : ''}<div class="table-wrap" tabindex="0" role="region" aria-label="${esc(b.title || '表格')}"><table><thead><tr>${b.head.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${rich(c)}</td>` : `<th scope="row">${rich(c)}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>`,
  cards: (b) => `<div class="cards">${b.items.map((c) => `<article class="card"><h3>${esc(c.title)}${tag(c.tag)}</h3><p>${rich(c.text)}</p></article>`).join('')}</div>`,
  columns: (b, ctx) => `<div class="cols">${b.cols.map((c) => `<div>${c.map((x) => render(x, ctx)).join('')}</div>`).join('')}</div>`,
  map: (b, ctx) => { const id = 'map' + (ctx.maps.length + 1); ctx.maps.push({ id, day: b.day || null }); return `<div class="mapbox"><div class="daychips" id="${id}-chips"></div><div class="map" id="${id}"></div><div class="maplist" id="${id}-list"></div></div>`; },
  source: (b) => `<p class="src">資料：${rich(b.text)}</p>`,

  /* ── SVG 圖 ── */
  /* 前後對照長條：灰＝原本，焦點色＝後來 */
  pairbars: (b) => {
    const max = Math.max(...b.items.flatMap((i) => [i.a, i.b])), W = 480, x0 = 74, w = (v) => Math.max(3, v / max * (W - x0 - 40)), rh = 50;
    const rows = b.items.map((i, n) => { const y = 34 + n * rh; const drop = i.b < i.a;
      return T(0, y + 23, i.label, { weight: 700 }) + `<rect x="${x0}" y="${y}" width="${w(i.a)}" height="16" rx="3" fill="${C.grey}"/>` + T(x0 + w(i.a) + 7, y + 13, i.a, { fill: C.muted })
        + `<rect x="${x0}" y="${y + 19}" width="${w(i.b)}" height="16" rx="3" fill="${drop ? C.coral : C.muted}"/>` + T(x0 + w(i.b) + 7, y + 32, i.b, { weight: 700, fill: drop ? C.coral : C.ink }); }).join('');
    const lg = `<rect x="${x0}" y="4" width="12" height="12" rx="2" fill="${C.grey}"/>` + T(x0 + 18, 15, b.a) + `<rect x="${x0 + 130}" y="4" width="12" height="12" rx="2" fill="${C.coral}"/>` + T(x0 + 148, 15, b.b);
    return `<figure>${svg(W, 34 + b.items.length * rh, b.title, lg + rows)}<figcaption>${esc(b.title)}</figcaption></figure>`;
  },
  /* 高低溫區間＋降雨機率 */
  temps: (b) => {
    const W = 480, x0 = 12, step = (W - 24) / b.items.length, hi = Math.max(...b.items.map((i) => i.hi)), lo = Math.min(...b.items.map((i) => i.lo)), y = (v) => 30 + (hi - v) / (hi - lo || 1) * 110;
    const g = b.items.map((i, n) => { const cx = x0 + step * n + step / 2, wet = i.rain >= 60, col = i.focus ? C.coral : C.grey;
      return `<rect x="${cx - 9}" y="${y(i.hi)}" width="18" height="${Math.max(4, y(i.lo) - y(i.hi))}" rx="9" fill="${col}"/>` + T(cx, y(i.hi) - 7, i.hi + '°', { anchor: 'middle', weight: 700 }) + T(cx, y(i.lo) + 18, i.lo + '°', { anchor: 'middle', fill: C.muted })
        + T(cx, 184, i.label, { anchor: 'middle', weight: 700, size: 13 }) + (i.rain == null ? '' : T(cx, 204, '雨 ' + i.rain + '%', { anchor: 'middle', size: 13, fill: wet ? C.coral : C.muted, weight: wet ? 700 : 400 })); }).join('');
    return `<figure>${svg(W, 212, b.title, g)}<figcaption>${esc(b.title)}</figcaption></figure>`;
  },
};
const stars = (v) => { const p = Math.round(parseFloat(v) / 5 * 100); return `<i class="stars" style="--p:${p}%" aria-hidden="true">★★★★★</i>`; };
function render(b, ctx) { return B[b.type] ? B[b.type](b, ctx) : ''; }

/* ── 小插圖（200×96）── */
const A = {
  car: ['#dcebe6', '<path d="M0 78h200v18H0z" fill="#8fa3a6"/><path d="M8 87h30M60 87h30M112 87h30M164 87h30" stroke="#fff" stroke-width="3"/><path d="M48 66l14-24h52l22 24h18v14H42V66z" fill="#d4503a"/><path d="M66 48h20v18H56zM91 48h20l16 18H91z" fill="#d9f0f0"/><circle cx="66" cy="80" r="9" fill="#10252c"/><circle cx="130" cy="80" r="9" fill="#10252c"/>'],
  meal: ['#fdf0d3', '<ellipse cx="100" cy="80" rx="74" ry="9" fill="#e3cf9f"/><path d="M52 46h96c0 22-16 36-36 36H88c-20 0-36-14-36-36z" fill="#d4503a"/><ellipse cx="100" cy="46" rx="48" ry="10" fill="#fff3e2"/><path d="M66 45c10-8 18 6 28-2s18 6 28-2" stroke="#f2ab2e" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M84 26c-5-7 5-9 0-16M106 26c-5-7 5-9 0-16" stroke="#b9c5c1" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M150 18l-30 30M160 22l-34 28" stroke="#7a5638" stroke-width="4" stroke-linecap="round"/>'],
  museum: ['#e6ecea', '<path d="M0 82h200v14H0z" fill="#a9c7b6"/><path d="M36 40L100 14l64 26z" fill="#4b6472"/><path d="M44 40h112v42H44z" fill="#f7efe0"/><path d="M54 46h9v36h-9zM76 46h9v36h-9zM115 46h9v36h-9zM137 46h9v36h-9z" fill="#c9b891"/><path d="M91 54h18v28H91z" fill="#7a5638"/>'],
  lake: ['#cfe8e6', '<circle cx="164" cy="20" r="10" fill="#f2ab2e"/><path d="M0 56l44-34 34 26 36-32 40 34 46-20v66H0z" fill="#2f7a63"/><path d="M0 60h200v36H0z" fill="#7fbcc4"/><path d="M20 72h34M84 82h40M144 70h30" stroke="#d9f0f0" stroke-width="3" stroke-linecap="round"/>'],
  play: ['#fbe7e2', '<path d="M0 80h200v16H0z" fill="#ecd29a"/><path d="M52 80V34h26v46" stroke="#0b7a5f" stroke-width="6" fill="none"/><path d="M78 38c26 0 30 40 62 40" stroke="#f2ab2e" stroke-width="11" fill="none" stroke-linecap="round"/><path d="M52 50h26M52 64h26" stroke="#0b7a5f" stroke-width="4"/><path d="M42 32l23-18 23 18z" fill="#e25f48"/><path d="M158 80l5-14h14l5 14z" fill="#177f8f"/>'],
  umbrella: ['#fdeee0', '<path d="M100 18v66" stroke="#6b4a2f" stroke-width="5" stroke-linecap="round"/><path d="M40 54c4-26 30-42 60-42s56 16 60 42c-12-8-28-8-40 0-12-8-28-8-40 0-12-8-28-8-40 0z" fill="#e25f48"/><path d="M80 54c1-20 10-34 20-42 10 8 19 22 20 42-12-8-28-8-40 0z" fill="#f7b09f"/>'],
  plane: ['#d6e8f2', '<path d="M20 74c40-8 60 6 100 0s50-4 80 0v22H0V78z" fill="#fff"/><path d="M34 56l100-22c14-3 26-1 28 5s-8 12-22 15l-28 6-34 26-12 2 18-24-30 6-14 12-8 1 8-20z" fill="#0b7a5f"/><path d="M96 42L70 20l12-2 38 18z" fill="#12414a"/>'],
  tower: ['#17324a', '<g fill="#2b4a5e"><path d="M0 60h40v36H0zM44 48h28v48H44zM128 54h32v42h-32zM164 44h36v52h-36z"/></g><path d="M100 6v16" stroke="#fff3e2" stroke-width="3"/><path d="M96 22h8l5 74H91z" fill="#cfe3ea"/><path d="M88 40h24v7H88zM91 28h18v5H91z" fill="#7fbcc4"/><path d="M52 58h5v6h-5zM140 62h5v6h-5zM176 54h5v6h-5zM16 70h5v6h-5z" fill="#f7d58d"/>'],
  butterfly: ['#e7eef5', '<path d="M0 74c40-16 72-6 104-10s60-18 96-8v40H0z" fill="#8fbf9d"/><g transform="rotate(-12 100 46)"><path d="M98 46C84 14 52 10 50 30c-1 14 20 22 48 16z" fill="#5b4a9c"/><path d="M102 46c14-32 46-36 48-16 1 14-20 22-48 16z" fill="#5b4a9c"/><path d="M98 48c-22 0-36 10-30 22 6 10 24 2 30-22zM102 48c22 0 36 10 30 22-6 10-24 2-30-22z" fill="#3b2f6e"/><g fill="#e8e4f7"><circle cx="60" cy="28" r="2.500"/><circle cx="70" cy="24" r="2"/><circle cx="140" cy="28" r="2.500"/><circle cx="130" cy="24" r="2"/><circle cx="76" cy="66" r="2"/><circle cx="124" cy="66" r="2"/></g><path d="M100 36v32M100 37c-3-8-8-11-12-12M100 37c3-8 8-11 12-12" stroke="#10252c" stroke-width="3" fill="none" stroke-linecap="round"/></g><path d="M34 88v-14M168 86V70" stroke="#4f8a66" stroke-width="3"/><circle cx="34" cy="72" r="5" fill="#e2a33b"/><circle cx="168" cy="68" r="5" fill="#d9694f"/>'],
  zoo: ['#e2f1ec', '<path d="M0 82h200v14H0z" fill="#8fbf9d"/><path d="M62 44c0-14 16-22 40-22s42 10 42 32v28h-16V66H88v16H72V66c-6-4-10-10-10-22z" fill="#7d929b"/><circle cx="68" cy="42" r="20" fill="#8fa3ab"/><path d="M52 48c-10 8-6 24-14 28" stroke="#8fa3ab" stroke-width="9" fill="none" stroke-linecap="round"/><ellipse cx="82" cy="42" rx="11" ry="15" fill="#6d828b"/><circle cx="60" cy="38" r="2.500" fill="#10252c"/>'],
  train: ['#dfe9f0', '<path d="M0 82h200v4H0z" fill="#5e6f73"/><path d="M0 40h112c30 0 52 18 66 36 2 4 0 6-4 6H0z" fill="#fff"/><path d="M0 62h162l14 14c2 4 0 6-4 6H0z" fill="#177f8f"/><path d="M10 48h18v10H10zM36 48h18v10H36zM62 48h18v10H62zM88 48h18v10H88zM118 47c14 1 24 6 32 13h-32z" fill="#12414a"/>'],
  shop: ['#f5e6f0', '<path d="M46 38h52v46H46z" fill="#a8568a"/><path d="M58 44V30c0-16 28-16 28 0v14" stroke="#7a3b63" stroke-width="4" fill="none"/><path d="M104 50h44v34h-44z" fill="#f2ab2e"/><path d="M114 56V46c0-13 24-13 24 0v10" stroke="#8a5a00" stroke-width="4" fill="none"/><path d="M72 54l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z" fill="#fff"/>'],
};
const art = (k) => (A[k] ? `<svg class="art" viewBox="0 0 200 96" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="200" height="96" fill="${A[k][0]}"/>${A[k][1]}</svg>` : '');

/* ── 封面插圖 ── */
const sky = (a, b) => `<defs><linearGradient id="ID" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="480" height="240" fill="url(#ID)"/>`;
const tree = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0-62 22-28H10L30 2H-30L-10-28H-22z" fill="#0f6f58"/><rect x="-5" y="2" width="10" height="12" fill="#7a5638"/><circle cx="-8" cy="-22" r="3.500" fill="#f2ab2e"/><circle cx="9" cy="-10" r="3.500" fill="#e25f48"/><circle cx="-2" cy="-42" r="3" fill="#f2ab2e"/></g>`;
const COVER = {
  tokyo: () => sky('#17324a', '#e58a6b') + '<circle cx="392" cy="54" r="20" fill="#fbe9c6"/><g fill="#203c4d"><rect x="0" y="150" width="64" height="90"/><rect x="58" y="126" width="42" height="114"/><rect x="104" y="162" width="58" height="78"/><rect x="292" y="140" width="48" height="100"/><rect x="344" y="118" width="38" height="122"/><rect x="386" y="156" width="94" height="84"/></g><g fill="#f7d58d"><rect x="68" y="138" width="7" height="8"/><rect x="82" y="156" width="7" height="8"/><rect x="354" y="132" width="7" height="8"/><rect x="354" y="160" width="7" height="8"/><rect x="306" y="156" width="7" height="8"/><rect x="18" y="168" width="7" height="8"/><rect x="410" y="174" width="7" height="8"/></g><g stroke="#e25f48" stroke-width="7" fill="none" stroke-linecap="round"><path d="M226 62 186 230M226 62 266 230"/><path d="M212 122h28M203 160h46M194 196h64" stroke="#fff3e2" stroke-width="5"/></g><path d="M226 26v38" stroke="#fff3e2" stroke-width="5"/><rect x="211" y="106" width="30" height="13" rx="3" fill="#fff3e2"/>' + tree(140, 222, 1) + tree(322, 226, .8),
  lake: () => sky('#cfe8e6', '#f8e6c4') + '<circle cx="86" cy="58" r="22" fill="#f2ab2e"/><path d="M0 150 70 84l52 46 66-74 78 88 60-50 74 62 80-40v90H0z" fill="#5d9c85"/><path d="M0 168 92 118l80 46 96-52 96 58 116-46v60H0z" fill="#2f7a63"/><rect y="168" width="480" height="72" fill="#7fbcc4"/><g stroke="#d9f0f0" stroke-width="4" stroke-linecap="round"><path d="M40 190h60M150 208h84M300 192h70M390 214h52"/></g><g transform="translate(338 178)"><path d="M0-68V38" stroke="#6b4a2f" stroke-width="5" stroke-linecap="round"/><path d="M-62 0C-58-40-30-62 0-62S58-40 62 0C50-10 34-10 21 0 10-10-10-10-21 0-34-10-50-10-62 0z" fill="#e25f48"/><path d="M-21 0C-20-30-10-52 0-62 10-52 20-30 21 0 10-10-10-10-21 0z" fill="#f7b09f"/></g>',
  generic: () => sky('#d9ece6', '#f6f1e4') + '<path d="M0 190c80-60 150 20 230-20s150-60 250-20v90H0z" fill="#0f8f70" opacity=".85"/><path d="M60 170C140 60 260 190 400 70" stroke="#e25f48" stroke-width="5" stroke-dasharray="2 13" stroke-linecap="round" fill="none"/><circle cx="60" cy="170" r="9" fill="#10252c"/><path d="M400 34c-14 0-24 10-24 23 0 17 24 38 24 38s24-21 24-38c0-13-10-23-24-23z" fill="#e25f48"/><circle cx="400" cy="57" r="8" fill="#fff"/>',
};
let coverN = 0;
const cover = (k, title) => `<svg class="cover" viewBox="0 0 480 240" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${esc(title)} 插圖">${(COVER[k] || COVER.generic)().replace(/ID(?=["\)])/g, 'cv' + (++coverN))}</svg>`;

/* 分頁的純文字，給搜尋用 */
function plain(v) {
  if (v == null || typeof v === 'number' || typeof v === 'boolean') return '';
  if (Array.isArray(v)) return v.map(plain).join(' ');
  if (typeof v === 'object') return Object.entries(v).filter(([k]) => !['type', 'k', 'tone', 'gq', 'go', 'art', 'tel'].includes(k)).map(([, x]) => plain(x)).join(' ');
  return String(v).replace(/\*\*/g, '');
}
window.HT = { esc, rich, tag, render, cover, plain, KIND, BLOCKS: Object.keys(B) };
})();
