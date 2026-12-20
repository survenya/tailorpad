// Shared UI helpers: escaping, formatting, toasts, sheets, number keypad, photos.

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export const rupees = (n) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');

// ---------- Dates (all as YYYY-MM-DD local strings for due dates) ----------
export function todayStr(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return ymd(d);
}
export function ymd(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function daysUntil(dateStr) {
  if (!dateStr) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const a = new Date(y, m - 1, d);
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.round((a - t) / 86400000);
}
export function prettyDate(dateStr) {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}
export function prettyTime(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}
export function dueLabel(dateStr) {
  const n = daysUntil(dateStr);
  if (n === null) return { text: 'No date', cls: 'ok' };
  if (n < 0) return { text: `${-n}d late`, cls: 'bad' };
  if (n === 0) return { text: 'Due today', cls: 'bad' };
  if (n === 1) return { text: 'Tomorrow', cls: 'warn' };
  if (n <= 3) return { text: `In ${n} days`, cls: 'warn' };
  return { text: prettyDate(dateStr), cls: 'ok' };
}

// ---------- Toast ----------
let toastTimer;
export function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}

// ---------- Overlay sheets ----------
const overlay = () => $('#overlay');
export function openSheet(html, { cls = '', onClose, scrimClose = true } = {}) {
  const o = overlay();
  o.innerHTML = `<div class="scrim"></div><div class="sheet ${cls}">${html}</div>`;
  o.classList.add('show');
  const sheet = $('.sheet', o);
  if (scrimClose) $('.scrim', o).addEventListener('click', () => closeSheet());
  o._onClose = onClose;
  return sheet;
}
export function closeSheet() {
  const o = overlay();
  o.classList.remove('show');
  o.innerHTML = '';
  const cb = o._onClose; o._onClose = null;
  if (cb) cb();
}

export function confirmSheet(title, body, okLabel = 'Yes', danger = false) {
  return new Promise(resolve => {
    const s = openSheet(`
      <div class="sheet-head"><h2>${esc(title)}</h2></div>
      <p class="muted">${body}</p>
      <div class="sheet-foot">
        <button class="btn" data-r="0">Cancel</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-r="1">${esc(okLabel)}</button>
      </div>`, { onClose: () => resolve(false) });
    s.addEventListener('click', e => {
      const b = e.target.closest('[data-r]');
      if (!b) return;
      const ok = b.dataset.r === '1';
      overlay()._onClose = null;
      closeSheet();
      resolve(ok);
    });
  });
}

// ---------- Number keypad (for measurements & money) ----------
// fields: [{label, value, prev}] ; onChange(index, value) ; returns when closed.
export function keypad({ fields, start = 0, unit = 'in', onChange, onClose, allowFractions = true, title = '' }) {
  let i = start;
  let buf = fields[i] ? String(fields[i].value ?? '') : '';
  let fresh = true; // first key replaces existing value
  const o = overlay();
  o.innerHTML = `<div class="scrim"></div><div class="keypad-wrap">
      <div class="keypad-top">
        <div><div class="kl"></div><div class="kp small"></div></div>
        <div class="spacer"></div>
        <div class="kv"></div><div class="muted">${esc(unit)}</div>
      </div>
      <div class="keypad">
        <button data-k="7">7</button><button data-k="8">8</button><button data-k="9">9</button>
        <button class="k-fn" data-k="${allowFractions ? '.25' : '00'}">${allowFractions ? '¼' : '00'}</button>
        <button class="k-fn" data-k="back">⌫</button>
        <button data-k="4">4</button><button data-k="5">5</button><button data-k="6">6</button>
        <button class="k-fn" data-k="${allowFractions ? '.5' : '000'}">${allowFractions ? '½' : '000'}</button>
        <button class="k-fn" data-k="clear">Clear</button>
        <button data-k="1">1</button><button data-k="2">2</button><button data-k="3">3</button>
        <button class="k-fn" data-k="${allowFractions ? '.75' : '.'}">${allowFractions ? '¾' : '.'}</button>
        <button class="k-fn" data-k="prev">‹ Back</button>
        <button class="k-fn" data-k="done">Done</button><button data-k="0">0</button><button data-k=".">.</button>
        <button class="k-fn" data-k="prevval">Same as last</button>
        <button class="k-next" data-k="next">Next ›</button>
      </div></div>`;
  o.classList.add('show');
  const kl = $('.kl', o), kv = $('.kv', o), kp = $('.kp', o);

  function paint() {
    const f = fields[i];
    kl.textContent = (title ? title + ' · ' : '') + f.label + `  (${i + 1}/${fields.length})`;
    kv.textContent = buf === '' ? '—' : fmtNum(buf);
    kp.textContent = f.prev != null && f.prev !== '' ? `Last time: ${fmtNum(f.prev)}` : '';
    $('[data-k="prevval"]', o).style.visibility = f.prev != null && f.prev !== '' ? 'visible' : 'hidden';
    $('[data-k="next"]', o).textContent = i === fields.length - 1 ? 'Finish ✓' : 'Next ›';
  }
  function commit() {
    const v = buf === '' ? '' : String(parseFloat(buf));
    fields[i].value = v === 'NaN' ? '' : v;
    onChange && onChange(i, fields[i].value);
  }
  function go(n) {
    commit();
    i = n;
    buf = String(fields[i].value ?? '');
    fresh = true;
    paint();
  }
  function finish() {
    commit();
    o.classList.remove('show'); o.innerHTML = '';
    onClose && onClose();
  }
  $('.scrim', o).addEventListener('click', finish);
  $('.keypad', o).addEventListener('click', e => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    const k = b.dataset.k;
    if (k === 'next') { if (i < fields.length - 1) go(i + 1); else finish(); return; }
    if (k === 'prev') { if (i > 0) go(i - 1); return; }
    if (k === 'done') { finish(); return; }
    if (k === 'back') { buf = buf.slice(0, -1); fresh = false; }
    else if (k === 'clear') { buf = ''; fresh = false; }
    else if (k === 'prevval') { buf = String(fields[i].prev ?? ''); fresh = false; }
    else if (k === '.25' || k === '.5' || k === '.75') {
      const whole = Math.floor(parseFloat(fresh ? '0' : buf) || 0);
      buf = String(whole + parseFloat(k)); fresh = false;
    } else {
      if (fresh) buf = '';
      if (k === '.' && buf.includes('.')) return;
      if (buf.length > 7) return;
      buf += k; fresh = false;
    }
    paint();
  });
  paint();
}

export function fmtNum(v) {
  if (v === '' || v == null) return '';
  const n = parseFloat(v);
  if (isNaN(n)) return String(v);
  const whole = Math.floor(n), frac = Math.round((n - whole) * 100) / 100;
  const map = { 0.25: '¼', 0.5: '½', 0.75: '¾' };
  if (map[frac]) return (whole ? whole : '') + map[frac];
  return String(n);
}

// Money entry via keypad. Resolves with number or null.
export function askAmount(label, initial = '') {
  return new Promise(resolve => {
    const fields = [{ label, value: initial }];
    let done = false;
    keypad({
      fields, unit: '₹', allowFractions: false,
      onClose: () => { if (!done) { done = true; resolve(fields[0].value === '' ? null : Number(fields[0].value)); } },
    });
  });
}

// ---------- Photos ----------
// Opens camera / photo library, returns compressed JPEG data URLs.
export function pickPhotos({ multiple = true, maxSide = 1400, quality = 0.72 } = {}) {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = multiple;
    input.style.display = 'none';
    document.body.appendChild(input);
    input.addEventListener('change', async () => {
      const files = Array.from(input.files || []);
      const out = [];
      for (const f of files) {
        try { out.push(await compressImage(f, maxSide, quality)); } catch (e) { console.warn(e); }
      }
      input.remove();
      resolve(out);
    });
    input.click();
  });
}

export function compressImage(file, maxSide, quality) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = (e) => { URL.revokeObjectURL(url); reject(e); };
    img.src = url;
  });
}

export function viewImage(src) {
  const s = openSheet(`<img src="${src}" style="width:100%;border-radius:12px;display:block">
    <div class="sheet-foot"><button class="btn" data-close>Close</button></div>`, { cls: 'wide' });
  s.querySelector('[data-close]').onclick = closeSheet;
}

export function dataUrlToFile(dataUrl, name) {
  const [head, b64] = dataUrl.split(',');
  const mime = head.match(/:(.*?);/)[1];
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new File([arr], name, { type: mime });
}
