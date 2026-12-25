/* 呼宅旅行｜簡報區塊：每一頁投影片由 blocks 組成，新行程只要寫資料、不用改程式
   文字一律先跳脫；**粗體** 是唯一支援的標記 */
(function () {
'use strict';
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rich = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const C = { ink: '#10252c', muted: '#5e6f73', line: '#d8e0dc', green: '#0f8f70', coral: '#d4503a', amber: '#f2ab2e', grey: '#b9c5c1', soft: '#eef3f0' };
const TAG = { '實際': 'g', '計畫': 'n', '推論': 'a', '待補': 'c', '首選': 'g', '可選': 'n' };
const tag = (t) => (t ? `<span class="tag ${TAG[t] || 'n'}">${esc(t)}</span>` : '');
const KIND = { move: '移動', eat: '吃', play: '玩', rest: '休息', shop: '買' };
const T = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size || 14}" fill="${o.fill || C.ink}" text-anchor="${o.anchor || 'start'}" font-weight="${o.weight || 400}">${esc(s)}</text>`;
const svg = (w, h, title, inner) => `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">${inner}</svg>`;

const B = {
  lead: (b) => `<p class="lead">${rich(b.text)}</p>`,
  callout: (b) => `<div class="callout">${b.label ? `<span>${esc(b.label)}</span>` : ''}<p>${rich(b.text)}</p></div>`,
  kpis: (b) => `<div class="kpis">${b.items.map((k) => `<div class="kpi ${esc(k.tone || '')}"><b>${esc(k.value)}</b><span>${esc(k.label)}</span></div>`).join('')}</div>`,
  list: (b) => `${b.title ? `<h3>${esc(b.title)}</h3>` : ''}<ul class="list">${b.items.map((i) => (typeof i === 'string' ? `<li>${rich(i)}</li>` : `<li>${tag(i.tag)}${rich(i.text)}</li>`)).join('')}</ul>`,
  table: (b) => `${b.title ? `<h3>${esc(b.title)}</h3>` : ''}<div class="table-wrap" tabindex="0" role="region" aria-label="${esc(b.title || '表格')}"><table><thead><tr>${b.head.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${rich(c)}</td>` : `<th scope="row">${rich(c)}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>`,
  cards: (b) => `<div class="cards">${b.items.map((c) => `<article class="card"><h3>${esc(c.title)}${tag(c.tag)}</h3><p>${rich(c.text)}</p></article>`).join('')}</div>`,
  /* 一天的時間表 */
  day: (b) => `<section class="day"><h3>${esc(b.title)}${tag(b.tag)}</h3>${b.sub ? `<p class="muted small">${rich(b.sub)}</p>` : ''}<ol class="tl">${b.items.map((i) => `<li class="k-${esc(i.k)}"><time>${esc(i.t)}</time><div><b>${esc(i.title)}</b>${tag(i.tag)}${i.note ? `<p>${rich(i.note)}</p>` : ''}</div></li>`).join('')}</ol></section>`,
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
  /* 時間分配：由大到小，只強調第一條 */
  bars: (b) => {
    const W = 480, x0 = 108, max = Math.max(...b.items.map((i) => i.v)), rh = 34;
    const g = b.items.map((i, n) => { const y = 6 + n * rh, w = Math.max(3, i.v / max * (W - x0 - 84)); return T(0, y + 16, i.label, { weight: i.focus ? 700 : 400 }) + `<rect x="${x0}" y="${y}" width="${w}" height="22" rx="4" fill="${i.focus ? C.coral : C.grey}"/>` + T(x0 + w + 8, y + 16, i.text || i.v, { weight: i.focus ? 700 : 400 }); }).join('');
    return `<figure>${svg(W, 8 + b.items.length * rh, b.title, g)}<figcaption>${esc(b.title)}</figcaption></figure>`;
  },
  /* 路線示意：站點一路串下來 */
  flow: (b) => {
    const n = b.items.length, W = 480, gap = (W - 60) / Math.max(1, n - 1);
    const g = `<line x1="30" y1="34" x2="${W - 30}" y2="34" stroke="${C.green}" stroke-width="4" stroke-linecap="round"/>` + b.items.map((i, k) => { const x = 30 + gap * k; return `<circle cx="${x}" cy="34" r="${i.focus ? 13 : 9}" fill="${i.focus ? C.coral : '#fff'}" stroke="${i.focus ? C.coral : C.green}" stroke-width="4"/>` + T(x, 70, i.label, { anchor: k === 0 ? 'start' : k === n - 1 ? 'end' : 'middle', weight: 700, size: 13 }).replace(`x="${x}"`, `x="${k === 0 ? 6 : k === n - 1 ? W - 6 : x}"`) + T(k === 0 ? 6 : k === n - 1 ? W - 6 : x, 88, i.sub || '', { anchor: k === 0 ? 'start' : k === n - 1 ? 'end' : 'middle', size: 12, fill: C.muted }); }).join('');
    return `<figure>${svg(W, 96, b.title, g)}<figcaption>${esc(b.title)}</figcaption></figure>`;
  },
};
function render(b, ctx) { return B[b.type] ? B[b.type](b, ctx) : ''; }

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

/* 投影片的純文字，給搜尋用 */
function plain(v) {
  if (v == null) return '';
  if (Array.isArray(v)) return v.map(plain).join(' ');
  if (typeof v === 'object') return Object.entries(v).filter(([k]) => !['type', 'k', 'tone', 'focus', 'min'].includes(k)).map(([, x]) => plain(x)).join(' ');
  return String(v).replace(/\*\*/g, '');
}
window.HT = { esc, rich, tag, render, cover, plain, KIND, BLOCKS: Object.keys(B) };
})();
