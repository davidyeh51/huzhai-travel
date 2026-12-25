/* 呼宅旅行 — 外殼程式（行程內容不在這個 repo）
   門禁：Google 身分憑證 → signInWithIdToken → ht_role() 查成員名單；RLS：管理者看全部，家人只看「家庭可看」
   路由：#/ 首頁｜#/map 足跡｜#/t/<id>/<頁>?q= 簡報｜#/search?q=｜#/admin（管理者） */
(function () {
'use strict';
const SB_URL = 'https://cowljafosekwvxithwjd.supabase.co';
const SB_KEY = 'sb_publishable_YP57cbbDJSP7-PvBgtKivA_25uDcp5n';  // 公開金鑰，權限由資料庫 RLS 管
const GOOGLE_CLIENT_ID = '383996846126-nnif0oek12u5iat0j61tst9hfsulv2t4.apps.googleusercontent.com';
const DEV = window.HT_DEV || null;  // 本機預覽：直接吃內容檔，不連資料庫
const sb = DEV ? null : supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'huzhai-travel-auth' } });
const { esc, tag, render, cover, plain } = window.HT;
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const app = $('#app');
const REGION = { domestic: '國內', overseas: '國外' }, STATUS = { plan: '規劃版', done: '已完成' };
const S = { role: null, email: '', trips: [], f: { year: '', region: '', stay: '' }, maps: [], notes: false };
const isOwner = () => S.role === 'owner';
const days = (t) => Math.round((Date.parse(t.end_date) - Date.parse(t.start_date)) / 864e5) + 1;
const dateText = (t) => t.start_date.replace(/-/g, '/') + (t.end_date !== t.start_date ? '–' + t.end_date.slice(5).replace('-', '/') : '');
const slidesOf = (t) => (t.deck && t.deck.slides) || [];
const minutes = (t) => Math.round(slidesOf(t).reduce((n, s) => n + (s.min || 1), 0));

/* ── 搜尋工具 ── */
const terms = (q) => (q || '').toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function hl(text, ts) {
  if (!ts.length) return esc(text);
  const re = new RegExp('(' + ts.map(reEsc).join('|') + ')', 'gi');
  return String(text).split(re).map((p, i) => (i % 2 ? `<mark>${esc(p)}</mark>` : esc(p))).join('');
}
function snippet(text, ts) {
  const low = text.toLowerCase(), i = Math.min(...ts.map((t) => low.indexOf(t)).filter((x) => x >= 0));
  if (!isFinite(i)) return esc(text.slice(0, 90));
  const a = Math.max(0, i - 24), b = Math.min(text.length, i + 80);
  return (a ? '…' : '') + hl(text.slice(a, b), ts) + (b < text.length ? '…' : '');
}
function markIn(root, ts) {
  const re = new RegExp(ts.map(reEsc).join('|'), 'i'), w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
  while (w.nextNode()) if (re.test(w.currentNode.nodeValue) && !w.currentNode.parentElement.closest('svg,.map')) nodes.push(w.currentNode);
  for (const n of nodes) { const s = document.createElement('span'); s.innerHTML = hl(n.nodeValue, ts); n.replaceWith(s); }
}

/* ── 資料 ── */
async function loadAll() {
  if (DEV) { S.role = DEV.role || 'owner'; S.email = 'preview@local'; S.trips = DEV.trips.filter((t) => isOwner() || t.audience === 'family'); }
  else { const { data, error } = await sb.from('ht_trips').select('*'); if (error) throw error; S.trips = data; }
  S.trips.sort((a, b) => b.start_date.localeCompare(a.start_date));
}

/* ── 門禁 ── */
function gate(msg, canLogin = true) {
  $('#top').hidden = true;
  app.innerHTML = `<div class="gate"><div class="gate-art">${cover('generic', '呼宅旅行')}</div><div class="gate-body"><h1>呼宅旅行</h1>
    <p>我們家每一趟旅行，一趟一份簡報：去了哪、吃了什麼、下次怎麼做。</p>
    <p class="muted" role="status">${msg || '請用 Google 帳號登入。管理者加入名單的帳號才看得到。'}</p>
    ${canLogin ? '<div id="g-box"><span class="muted small">正在載入 Google 登入按鈕…</span></div><p id="g-err" class="err small" role="alert"></p>' : '<button id="g-out" class="ghost" type="button">換一個帳號</button>'}</div></div>`;
  if (canLogin) initGoogle(); else $('#g-out').onclick = signOut;
}
async function makeNonce() {  // Google 拿雜湊值、Supabase 拿原值，兩邊對得上才收
  const b = new Uint8Array(32); crypto.getRandomValues(b);
  const raw = btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  return { raw, hashed: Array.from(new Uint8Array(h)).map((x) => x.toString(16).padStart(2, '0')).join('') };
}
async function initGoogle(n = 0) {
  const box = $('#g-box'); if (!box) return;
  if (!(window.google && google.accounts && google.accounts.id)) {
    if (n < 50) return void setTimeout(() => initGoogle(n + 1), 200);
    box.innerHTML = '<button id="g-retry" type="button">登入按鈕沒載入，重新整理</button>'; $('#g-retry').onclick = () => location.reload(); return;
  }
  const nonce = await makeNonce();
  google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, nonce: nonce.hashed, callback: (r) => onGoogle(r, nonce.raw) });
  box.innerHTML = '';
  google.accounts.id.renderButton(box, { theme: 'filled_blue', size: 'large', text: 'signin_with', width: 280, locale: 'zh_TW' });
}
async function onGoogle(r, nonce) {
  const { error } = await sb.auth.signInWithIdToken({ provider: 'google', token: r.credential, nonce });
  if (error) { const e = $('#g-err'); if (e) e.textContent = '登入失敗：' + error.message; return initGoogle(); }
  enter();
}
async function signOut() {
  if (window.google && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect();
  if (sb) await sb.auth.signOut();
  history.replaceState(null, '', location.pathname); location.reload();
}
async function enter() {
  if (!DEV) {
    const { data: { session } } = await sb.auth.getSession(); if (!session) return gate();
    S.email = (session.user.email || '').toLowerCase();
    const { data: role, error } = await sb.rpc('ht_role');
    if (error) return gate('讀取權限失敗：' + esc(error.message));
    if (!role) return gate(`${esc(S.email)} 還不在成員名單裡。請管理者加入後再登入。`, false);
    S.role = role;
  }
  try { await loadAll(); } catch (e) { return gate('載入行程失敗：' + esc(e.message || e)); }
  $('#top').hidden = false; $('#nav-admin').hidden = !isOwner();
  window.addEventListener('hashchange', route); route();
}

/* ── 路由 ── */
function parse() {
  const [path, qs] = (location.hash.replace(/^#/, '') || '/').split('?');
  return { p: path.split('/').filter(Boolean).map(decodeURIComponent), q: new URLSearchParams(qs || '').get('q') || '' };
}
const swap = (h) => { history.replaceState(null, '', h); route(); };
function route() {
  const { p, q } = parse();
  S.maps.forEach((m) => m.remove()); S.maps = [];
  $$('nav a').forEach((a) => { const on = a.dataset.nav === (p[0] || ''); a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (document.activeElement !== $('#q')) $('#q').value = q;
  document.title = '呼宅旅行';
  if (!p[0]) return home();
  if (p[0] === 'map') return mapPage();
  if (p[0] === 'search') return search(q);
  if (p[0] === 'admin' && isOwner()) return admin();
  if (p[0] === 't') { const t = S.trips.find((x) => x.id === p[1]); if (t) return trip(t, parseInt(p[2], 10) || 1, q); }
  app.innerHTML = '<p class="empty">找不到這一頁，或你沒有權限看。<a href="#/">回首頁</a></p>';
}

/* ── 首頁 ── */
function tripCard(t) {
  return `<a class="trip" href="#/t/${esc(t.id)}/1">${cover(t.cover, t.title)}<div class="trip-b">
    <p class="meta">${esc(dateText(t))}・${days(t)} 天</p><h3>${esc(t.title)}</h3><p>${esc(t.summary)}</p>
    <p class="chips"><span class="chip">${REGION[t.region]}</span><span class="chip">${t.overnight ? '過夜' : '一日'}</span><span class="chip ${t.status === 'done' ? 'g' : 'a'}">${STATUS[t.status]}</span>${isOwner() && t.audience === 'owner' ? '<span class="chip c">只有我看得到</span>' : ''}<span class="chip">${slidesOf(t).length} 頁・約 ${minutes(t)} 分鐘</span></p></div></a>`;
}
function home() {
  const years = [...new Set(S.trips.map((t) => t.start_date.slice(0, 4)))].sort().reverse();
  const places = new Set(S.trips.flatMap((t) => (t.points || []).map((p) => p.name))).size;
  app.innerHTML = `<section class="hero"><h1>我們家去過的地方，下次出門先翻這裡</h1>
      <p class="lead">${S.trips.length} 趟旅行、${places} 個地點。每趟一份 15 分鐘簡報，先看結論，再看路線和踩過的雷。</p></section>
    <div class="filters" role="group" aria-label="篩選行程">
      <label>年份<select id="f-year"><option value="">全部</option>${years.map((y) => `<option>${y}</option>`).join('')}</select></label>
      <label>地區<select id="f-region"><option value="">全部</option><option value="domestic">國內</option><option value="overseas">國外</option></select></label>
      <label>天數<select id="f-stay"><option value="">全部</option><option value="night">過夜</option><option value="day">一日</option></select></label></div>
    <div id="trips" class="trips"></div>
    <h2>足跡地圖</h2><div class="map tall" id="foot"></div>`;
  const draw = () => {
    const f = S.f, list = S.trips.filter((t) => (!f.year || t.start_date.startsWith(f.year)) && (!f.region || t.region === f.region) && (!f.stay || t.overnight === (f.stay === 'night')));
    $('#trips').innerHTML = list.map(tripCard).join('') || '<p class="empty">沒有符合的行程，換個條件試試。</p>';
  };
  for (const k of ['year', 'region', 'stay']) { const el = $('#f-' + k); el.value = S.f[k]; el.onchange = () => { S.f[k] = el.value; draw(); }; }
  draw(); footprint('foot'); window.scrollTo(0, 0);
}

/* ── 地圖 ── */
const gmap = (p) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.gq || `${p.lat},${p.lng}`);
const gdir = (ps, mode) => { const s = (p) => p.gq || `${p.lat},${p.lng}`, m = ps.slice(1, -1).slice(0, 8);
  return 'https://www.google.com/maps/dir/?api=1&origin=' + encodeURIComponent(s(ps[0])) + '&destination=' + encodeURIComponent(s(ps[ps.length - 1])) + (m.length ? '&waypoints=' + encodeURIComponent(m.map(s).join('|')) : '') + '&travelmode=' + (mode || 'driving'); };
const COLORS = ['#0f8f70', '#d4503a', '#177f8f', '#b87400', '#7a4e9c', '#4b6472'];
function newMap(id) {
  const m = L.map(id, { scrollWheelZoom: false });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> 貢獻者' }).addTo(m);
  S.maps.push(m); return m;
}
function pin(p, label, color) {
  return L.marker([p.lat, p.lng], { title: p.name, icon: L.divIcon({ className: 'pin', html: `<span style="background:${color}">${esc(label)}</span>`, iconSize: [28, 28], iconAnchor: [14, 14] }) })
    .bindPopup(`<b>${esc(p.name)}</b>${p.note ? `<br>${esc(p.note)}` : ''}<br><a href="${esc(gmap(p))}" target="_blank" rel="noopener">在 Google 地圖開啟</a>`);
}
function footprint(id) {
  const ts = S.trips.filter((t) => t.center); if (!ts.length) { $('#' + id).outerHTML = '<p class="empty">還沒有地點。</p>'; return; }
  const m = newMap(id);
  ts.forEach((t, i) => L.marker(t.center, { title: t.title, icon: L.divIcon({ className: 'pin big', html: `<span style="background:${COLORS[i % 6]}">${esc(t.place.slice(0, 4))}</span>`, iconSize: [64, 30], iconAnchor: [32, 15] }) }).addTo(m)
    .bindPopup(`<b>${esc(t.title)}</b><br>${esc(dateText(t))}<br><a href="#/t/${esc(t.id)}/1">看簡報</a>`));
  if (ts.length > 1) m.fitBounds(ts.map((t) => t.center), { padding: [50, 50], maxZoom: 9 }); else m.setView(ts[0].center, 10);
}
function mapPage() {
  app.innerHTML = `<h1>足跡地圖</h1><p class="lead">點地名看那一趟的簡報。</p><div class="map full" id="foot"></div>`;
  footprint('foot'); window.scrollTo(0, 0);
}
function dayMap(t, spec) {
  const pts = t.points || [], ds = [...new Set(pts.map((p) => p.day))].sort((a, b) => a - b);
  const m = newMap(spec.id), layer = L.layerGroup().addTo(m), chips = $(`#${spec.id}-chips`), list = $(`#${spec.id}-list`);
  const draw = (d) => {
    layer.clearLayers();
    const use = d ? pts.filter((p) => p.day === d) : pts, color = (x) => COLORS[(x - 1) % 6];
    const bounds = [];
    for (const dd of d ? [d] : ds) {
      const own = pts.filter((p) => p.day === dd), tr = (t.tracks || []).filter((x) => x.day === dd);
      if (tr.length) tr.forEach((x) => { L.polyline(x.line, { color: color(dd), weight: 4, opacity: .8 }).addTo(layer); });
      else if (own.length > 1) L.polyline(own.map((p) => [p.lat, p.lng]), { color: color(dd), weight: 3, dashArray: '6 8', opacity: .8 }).addTo(layer);
      own.forEach((p, i) => pin(p, d || ds.length < 2 ? i + 1 : dd, color(dd)).addTo(layer));
    }
    const near = use.filter((p) => !p.far); (near.length ? near : use).forEach((p) => bounds.push([p.lat, p.lng]));
    if (bounds.length) m.fitBounds(bounds, { padding: [34, 34], maxZoom: 16 });
    $$('button', chips).forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.d === (d || 0))));
    list.innerHTML = (d || ds.length < 2) ? `<ol>${use.map((p) => `<li><a href="${esc(gmap(p))}" target="_blank" rel="noopener">${esc(p.name)}</a>${tag(p.tag)}</li>`).join('')}</ol>${use.length > 1 ? `<p><a class="btn" href="${esc(gdir(use, t.travelmode || (t.region === 'overseas' ? 'transit' : 'driving')))}" target="_blank" rel="noopener">在 Google 地圖看${ds.length > 1 ? '這一天的' : ''}路線</a></p>` : ''}` : '<p class="muted small">選一天，看當天的順序和導航連結。</p>';
  };
  if (ds.length > 1) { chips.innerHTML = [0, ...ds].map((d) => `<button type="button" data-d="${d}">${d ? 'Day ' + d : '全部'}</button>`).join(''); $$('button', chips).forEach((b) => (b.onclick = () => draw(+b.dataset.d))); }
  draw(spec.day || (ds.length > 1 ? 0 : ds[0]));
}

/* ── 簡報 ── */
function trip(t, n, q) {
  const sl = slidesOf(t), k = Math.min(Math.max(1, n), sl.length || 1), s = sl[k - 1];
  if (!s) { app.innerHTML = `<h1>${esc(t.title)}</h1><p class="empty">這趟還沒有簡報內容。</p>`; return; }
  const url = (i) => `#/t/${t.id}/${i}`, ctx = { maps: [] }, ts = terms(q);
  document.title = `${s.title}｜${t.title}`;
  const body = s.blocks.map((b) => render(b, ctx)).join('');
  const first = k === 1;
  app.innerHTML = `<div class="deck" id="deck"><div class="deck-bar"><a href="#/" class="back">← 所有行程</a><b>${esc(t.title)}</b>
      <label class="toc">跳到<select id="toc">${sl.map((x, i) => `<option value="${i + 1}"${i + 1 === k ? ' selected' : ''}>${i + 1}. ${esc(x.title)}</option>`).join('')}</select></label>
      <button type="button" class="ghost small" id="b-note" aria-pressed="${S.notes}">講稿</button><button type="button" class="ghost small" id="b-full">全螢幕</button></div>
    <article class="slide${first ? ' first' : ''}" id="slide" tabindex="-1">${first ? cover(t.cover, t.title) : ''}
      <header><p class="eyebrow">${esc(s.sec || '')}</p>${first ? `<h1>${esc(s.title)}</h1><p class="meta">${esc(t.title)}｜${esc(dateText(t))}｜${days(t)} 天｜${STATUS[t.status]}</p>` : `<h2>${esc(s.title)}</h2>`}</header>
      <div class="slide-body">${body}</div></article>
    ${s.note ? `<aside class="note" id="note"${S.notes ? '' : ' hidden'}><b>講稿（約 ${s.min || 1} 分鐘）</b><p>${esc(s.note)}</p></aside>` : ''}
    <div class="deck-nav"><button type="button" id="prev"${k === 1 ? ' disabled' : ''}>上一頁</button><div class="prog" role="progressbar" aria-valuemin="1" aria-valuemax="${sl.length}" aria-valuenow="${k}" aria-label="簡報進度"><i style="width:${k / sl.length * 100}%"></i></div><span class="count">${k} / ${sl.length}</span><button type="button" id="next"${k === sl.length ? ' disabled' : ''}>下一頁</button></div></div>`;
  const turn = (i) => { if (i < 1 || i > sl.length) return; const fs = document.fullscreenElement; history.replaceState(null, '', url(i)); if (fs) S.keepFull = true; route(); };
  S.turn = (d) => turn(k + d);
  $('#prev').onclick = () => turn(k - 1); $('#next').onclick = () => turn(k + 1); $('#toc').onchange = (e) => turn(+e.target.value);
  $('#b-note').onclick = () => { S.notes = !S.notes; const x = $('#note'); if (x) x.hidden = !S.notes; $('#b-note').setAttribute('aria-pressed', String(S.notes)); };
  $('#b-full').onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else if (app.requestFullscreen) app.requestFullscreen(); };
  let sx = null, sy = 0; const el = $('#slide');
  el.addEventListener('touchstart', (e) => { sx = e.target.closest('.map,.table-wrap') || e.touches.length > 1 ? null : e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  el.addEventListener('touchend', (e) => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null; if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) turn(k + (dx < 0 ? 1 : -1)); });
  ctx.maps.forEach((x) => dayMap(t, x));
  window.scrollTo(0, 0);
  if (ts.length) { markIn(el, ts); const m = $('mark', el); if (m) m.scrollIntoView({ block: 'center' }); }
}
document.addEventListener('keydown', (e) => {
  if (!$('#deck') || e.altKey || e.ctrlKey || e.metaKey || e.target.closest('input,select,textarea,.map')) return;
  if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); S.turn(1); }
  if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); S.turn(-1); }
});

/* ── 搜尋：命中直接連到那一頁 ── */
function search(q) {
  const ts = terms(q); if (!ts.length) { app.innerHTML = '<h1>搜尋</h1><p class="empty">在上面輸入地點、餐廳或任何關鍵字。</p>'; return; }
  const has = (x) => { const l = x.toLowerCase(); return ts.every((t) => l.includes(t)); };
  const res = S.trips.map((t) => {
    const hits = slidesOf(t).map((s, i) => ({ n: i + 1, title: s.title, txt: [s.sec, s.title, plain(s.blocks), s.note].filter(Boolean).join(' ') })).filter((h) => has(h.txt));
    const pts = (t.points || []).filter((p) => has(p.name + ' ' + (p.note || '')));
    const self = has([t.title, t.place, t.summary, dateText(t), REGION[t.region]].join(' '));
    return { t, hits, pts, self };
  }).filter((r) => r.hits.length || r.pts.length || r.self);
  const total = res.reduce((n, r) => n + r.hits.length, 0), np = res.reduce((n, r) => n + r.pts.length, 0);
  app.innerHTML = `<h1>「${esc(q)}」：${res.length} 趟行程、${total} 頁簡報、${np} 個地點</h1><p class="muted small">用空格分開多個關鍵字，會找同時包含的內容。</p>
    ${res.map((r) => `<section class="res"><h2><a href="#/t/${esc(r.t.id)}/1">${hl(r.t.title, ts)}</a> <span class="muted small">${esc(dateText(r.t))}</span></h2>
      ${r.pts.length ? `<p class="chips">${r.pts.map((p) => `<a class="chip" href="${esc(gmap(p))}" target="_blank" rel="noopener">${hl(p.name, ts)}</a>`).join('')}</p>` : ''}
      ${r.hits.map((h) => `<a class="hit" href="#/t/${esc(r.t.id)}/${h.n}?q=${encodeURIComponent(q)}"><b>${h.n}. ${hl(h.title, ts)}</b><span>${snippet(h.txt, ts)}</span></a>`).join('')}</section>`).join('') || '<p class="empty">找不到。試試少打幾個字，或換個說法。</p>'}`;
}

/* ── 管理 ── */
const REQ = ['id', 'title', 'place', 'region', 'start_date', 'end_date', 'deck'];
const FIELDS = ['id', 'title', 'place', 'region', 'overnight', 'status', 'start_date', 'end_date', 'summary', 'cover', 'center', 'deck', 'points', 'tracks', 'audience'];
function checkTrip(t) {
  const bad = REQ.filter((k) => !t || !t[k]); if (bad.length) return '缺少欄位：' + bad.join('、');
  if (!/^[a-z0-9-]{3,60}$/.test(t.id)) return 'id 只能用小寫英文、數字和連字號';
  if (!REGION[t.region]) return 'region 要是 domestic 或 overseas';
  if (!(t.end_date >= t.start_date)) return '結束日期早於開始日期';
  if (!Array.isArray(t.deck.slides) || !t.deck.slides.length) return '沒有投影片';
  const types = new Set(HT.BLOCKS); let err = '';
  const walk = (bs, n) => (bs || []).forEach((b) => { if (!types.has(b.type)) err = err || `第 ${n} 頁有不認得的區塊：${b.type}`; if (b.type === 'columns') b.cols.forEach((c) => walk(c, n)); });
  t.deck.slides.forEach((s, i) => { if (!s.title || !Array.isArray(s.blocks)) err = err || `第 ${i + 1} 頁缺標題或內容`; walk(s.blocks, i + 1); });
  if ((t.points || []).some((p) => !p.name || !isFinite(p.lat) || !isFinite(p.lng) || !p.day)) err = err || '地點要有 name、lat、lng、day';
  return err;
}
const BLANK = { id: '2027-place', title: '行程名稱', place: '地名', region: 'domestic', overnight: false, status: 'plan', start_date: '2027-01-01', end_date: '2027-01-01', summary: '一句話結論', cover: 'generic', center: [22.63, 120.3], audience: 'owner', points: [{ day: 1, name: '地點', lat: 22.63, lng: 120.3, note: '' }], tracks: [],
  deck: { slides: ['結論', '為什麼去', '行程總覽', '軌跡地圖', '吃住玩', '花費', '做對與踩雷', '下次怎麼做'].map((x) => ({ sec: x, title: x + '：寫成一句結論', min: 1.5, note: '', blocks: x === '軌跡地圖' ? [{ type: 'map' }] : [{ type: 'list', items: [{ tag: '待補', text: '內容' }] }] })) } };
function download(name, obj) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
async function admin() {
  app.innerHTML = `<h1>管理</h1>
    <section class="box"><h2>成員</h2><p class="muted small">加入 Gmail 後，對方就能用 Google 登入。家人只看得到「家庭可看」的行程。</p><div id="m-list"><p class="loading">載入中…</p></div>
      <form id="m-form" class="row"><label>Gmail<input id="m-email" type="email" required></label><label>稱呼<input id="m-name"></label><button>加入成員</button></form></section>
    <section class="box"><h2>行程</h2><div id="t-list"></div></section>
    <section class="box"><h2>匯入行程</h2><p class="muted small">一趟一個 JSON 檔。id 相同會覆蓋內容，可見範圍維持網站上的設定。</p>
      <div class="row"><label>選擇檔案<input id="i-file" type="file" accept=".json,application/json"></label><button type="button" class="ghost" id="i-blank">下載空白範本</button></div><p id="i-msg" role="status"></p></section>`;
  window.scrollTo(0, 0); drawTrips();
  $('#i-blank').onclick = () => download('行程範本.json', BLANK);
  $('#i-file').onchange = async (e) => {
    const say = (m, bad) => { $('#i-msg').textContent = m; $('#i-msg').className = bad ? 'err' : 'ok'; };
    try {
      const raw = JSON.parse(await e.target.files[0].text()), err = checkTrip(raw); if (err) return say('沒有匯入。' + err, true);
      const row = Object.fromEntries(FIELDS.filter((k) => raw[k] !== undefined).map((k) => [k, raw[k]])), old = S.trips.find((x) => x.id === row.id);
      if (old) { if (!confirm(`「${old.title}」已存在，要用檔案內容覆蓋嗎？`)) return say('已取消，沒有變更。'); row.audience = old.audience; }
      row.updated_at = new Date().toISOString();
      if (!DEV) { const { error } = await sb.from('ht_trips').upsert(row); if (error) throw error; await loadAll(); }
      say(`已匯入「${row.title}」。`); drawTrips();
    } catch (x) { say('匯入失敗：' + (x.message || x), true); } finally { e.target.value = ''; }
  };
  $('#m-form').onsubmit = async (e) => {
    e.preventDefault(); if (DEV) return;
    const { error } = await sb.from('ht_members').insert({ email: $('#m-email').value.trim().toLowerCase(), name: $('#m-name').value.trim() || null });
    if (error) return alert(error.code === '23505' ? '這個帳號已經在名單裡。' : '加入失敗：' + error.message);
    e.target.reset(); drawMembers();
  };
  drawMembers();
}
async function drawMembers() {
  if (DEV) { $('#m-list').innerHTML = '<p class="muted small">本機預覽不連資料庫。</p>'; return; }
  const { data, error } = await sb.from('ht_members').select('*').order('created_at');
  if (error) { $('#m-list').innerHTML = `<p class="err">${esc(error.message)}</p>`; return; }
  $('#m-list').innerHTML = `<div class="table-wrap"><table><thead><tr><th>帳號</th><th>稱呼</th><th>角色</th><th>狀態</th></tr></thead><tbody>${data.map((m) => `<tr><td>${esc(m.email)}</td><td>${esc(m.name || '')}</td><td>${m.role === 'owner' ? '管理者' : '使用者'}</td><td>${m.role === 'owner' ? '啟用' : `<button type="button" class="ghost small" data-m="${esc(m.email)}">${m.active ? '啟用中，點此停用' : '已停用，點此啟用'}</button>`}</td></tr>`).join('')}</tbody></table></div>`;
  $$('[data-m]').forEach((b) => (b.onclick = async () => { const m = data.find((x) => x.email === b.dataset.m); const { error: e } = await sb.from('ht_members').update({ active: !m.active }).eq('email', m.email); if (e) alert(e.message); drawMembers(); }));
}
function drawTrips() {
  $('#t-list').innerHTML = `<div class="table-wrap"><table><thead><tr><th>行程</th><th>日期</th><th>狀態</th><th>誰看得到</th><th>備份</th></tr></thead><tbody>${S.trips.map((t) => `<tr><td><a href="#/t/${esc(t.id)}/1">${esc(t.title)}</a></td><td>${esc(dateText(t))}</td>
    <td><select data-f="status" data-t="${esc(t.id)}" aria-label="${esc(t.title)} 狀態">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}"${t.status === k ? ' selected' : ''}>${v}</option>`).join('')}</select></td>
    <td><select data-f="audience" data-t="${esc(t.id)}" aria-label="${esc(t.title)} 可見範圍"><option value="owner"${t.audience === 'owner' ? ' selected' : ''}>只有我</option><option value="family"${t.audience === 'family' ? ' selected' : ''}>家庭可看</option></select></td>
    <td><button type="button" class="ghost small" data-dl="${esc(t.id)}">下載</button></td></tr>`).join('')}</tbody></table></div>`;
  $$('select[data-t]').forEach((s) => (s.onchange = async () => {
    const t = S.trips.find((x) => x.id === s.dataset.t), k = s.dataset.f;
    if (!DEV) { const { error } = await sb.from('ht_trips').update({ [k]: s.value }).eq('id', t.id); if (error) { alert('更新失敗：' + error.message); s.value = t[k]; return; } }
    t[k] = s.value;
  }));
  $$('[data-dl]').forEach((b) => (b.onclick = () => { const t = S.trips.find((x) => x.id === b.dataset.dl); download(t.id + '.json', Object.fromEntries(FIELDS.map((k) => [k, t[k]]))); }));
}

/* ── 啟動 ── */
$('#logout').onclick = signOut;
$('#qform').onsubmit = (e) => { e.preventDefault(); location.hash = '#/search?q=' + encodeURIComponent($('#q').value.trim()); };
let timer; $('#q').oninput = () => { clearTimeout(timer); timer = setTimeout(() => { const v = $('#q').value.trim(); if (!v) return; const h = '#/search?q=' + encodeURIComponent(v); if (parse().p[0] === 'search') swap(h); else location.hash = h; }, 300); };
enter().catch((e) => gate('啟動失敗：' + esc(e.message || e)));
})();
