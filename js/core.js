// App state, data access and shared screens used by several views.
import { db, uid, loadImage, hydrateImages, deleteImage } from './db.js';
import { esc, rupees, openSheet, closeSheet, todayStr, daysUntil, toast } from './ui.js';
import { G } from './garments.js';
import { totals, upiUrl, qrSvg } from './share.js';

export const DEFAULT_SETTINGS = {
  shopName: '', shopPhone: '', address: '', gstin: '',
  upiId: '', upiName: '', ownerPhone: '', countryCode: '91',
  nextNo: 1, defaultDays: 7, workerBufferDays: 1,
  billFooter: 'Clothes not collected within 3 months — shop is not responsible. Visit again! Thank you.',
  workers: [],
  racks: ['Front shelf', 'Rack A', 'Rack B', 'Rack C', 'Ready shelf', 'Ironing'],
  prices: {},
};

export const state = { settings: { ...DEFAULT_SETTINGS }, draft: null };

export async function loadSettings() {
  const s = await db.getKV('settings', null);
  state.settings = { ...DEFAULT_SETTINGS, ...(s || {}) };
  return state.settings;
}
export async function saveSettings() { await db.setKV('settings', state.settings); }
export const priceFor = (gk) => state.settings.prices[gk] ?? G[gk]?.price ?? 0;

// ---------- Status ----------
export const STATUS = {
  received: { label: 'At shop', badge: 'b-received', hint: 'Not yet given to worker' },
  worker: { label: 'With worker', badge: 'b-worker', hint: 'Being stitched' },
  ready: { label: 'Ready', badge: 'b-ready', hint: 'Waiting for customer' },
  delivered: { label: 'Delivered', badge: 'b-delivered', hint: 'Done' },
};
export const STATUS_ORDER = ['received', 'worker', 'ready', 'delivered'];

// ---------- Families (one phone number = one family) ----------
export const normPhone = (p) => String(p || '').replace(/\D/g, '').slice(-10);

export const getFamilies = () => db.all('families');
export const getFamily = (id) => db.get('families', id);
export async function saveFamily(f) { f.updatedAt = Date.now(); return db.put('families', f); }
export async function findFamilyByPhone(phone) {
  const p = normPhone(phone);
  if (p.length < 10) return null;
  const all = await getFamilies();
  return all.find(f => f.phone === p || f.altPhone === p) || null;
}
export function newFamily(phone, name) {
  return { id: uid('fam_'), phone: normPhone(phone), name: name || '', address: '', notes: '', members: [], createdAt: Date.now() };
}
export function newMember(name, category = 'women', relation = 'Self') {
  return { id: uid('mem_'), name, category, relation, measurements: {}, createdAt: Date.now() };
}

// ---------- Orders ----------
export const getOrders = () => db.all('orders');
export const getOrder = (id) => db.get('orders', id);
export async function saveOrder(o) { o.updatedAt = Date.now(); return db.put('orders', o); }
export async function deleteOrder(o) {
  for (const it of o.items || []) {
    await deleteImage(it.sketch); await deleteImage(it.clothPhoto);
    for (const p of it.photos || []) await deleteImage(p);
  }
  await db.del('orders', o.id);
}
export async function takeOrderNo() {
  const n = state.settings.nextNo || 1;
  state.settings.nextNo = n + 1;
  await saveSettings();
  return n;
}
export function setStatus(o, status, note) {
  o.status = status;
  o.history = o.history || [];
  o.history.push({ status, at: Date.now(), note: note || '' });
  if (status === 'worker') o.sentToWorkerAt = Date.now();
  if (status === 'ready') o.readyAt = Date.now();
  if (status === 'delivered') o.deliveredAt = Date.now();
}
export function addPayment(o, amount, mode, note = '') {
  o.payments = o.payments || [];
  o.payments.push({ id: uid('pay_'), amount: Number(amount), mode, note, at: Date.now() });
  o.history = o.history || [];
  o.history.push({ status: 'payment', at: Date.now(), note: `${rupees(amount)} by ${mode.toUpperCase()}${note ? ' · ' + note : ''}` });
}

// Copy of the order with image ids replaced by data URLs (for sharing / printing).
export async function withImages(o) {
  const c = JSON.parse(JSON.stringify(o));
  for (const it of c.items) {
    it.sketch = await loadImage(it.sketch);
    it.clothPhoto = await loadImage(it.clothPhoto);
    it.photos = (await Promise.all((it.photos || []).map(loadImage))).filter(Boolean);
  }
  return c;
}

// ---------- Owner alerts ----------
export function computeAlerts(orders) {
  const open = orders.filter(o => o.status !== 'delivered');
  const byDue = (a, b) => (a.dueDate || '').localeCompare(b.dueDate || '');
  const notReady = open.filter(o => o.status === 'received' || o.status === 'worker');
  const list = [
    { key: 'overdue', title: 'Late — delivery date passed', color: 'var(--bad)', orders: notReady.filter(o => daysUntil(o.dueDate) < 0) },
    { key: 'today', title: 'Due today — not ready yet', color: 'var(--bad)', orders: notReady.filter(o => daysUntil(o.dueDate) === 0) },
    { key: 'tomorrow', title: 'Due tomorrow — not ready yet', color: 'var(--warn)', orders: notReady.filter(o => daysUntil(o.dueDate) === 1) },
    {
      key: 'notsent', title: 'Still at shop — not given to worker', color: 'var(--warn)',
      orders: open.filter(o => o.status === 'received' && (Date.now() - o.createdAt > 86400000 || daysUntil(o.dueDate) <= 3)),
    },
    {
      key: 'workerlate', title: 'Worker late — not returned', color: 'var(--bad)',
      orders: open.filter(o => o.status === 'worker' && o.workerDue && daysUntil(o.workerDue) < 0),
      extra: (o) => workerName(o.workerId),
    },
    { key: 'ready', title: 'Ready — customer not collected', color: 'var(--good)', orders: open.filter(o => o.status === 'ready'), extra: (o) => o.location || '' },
    {
      key: 'balance', title: 'Delivered but balance pending', color: 'var(--blue)',
      orders: orders.filter(o => o.status === 'delivered' && totals(o).balance > 0), extra: (o) => rupees(totals(o).balance),
    },
  ];
  list.forEach(a => a.orders.sort(byDue));
  return list;
}
export const workerName = (id) => state.settings.workers.find(w => w.id === id)?.name || '';

// ---------- Mounting views ----------
// Renders html into #view and routes clicks on [data-act] to handlers[act](el, event).
export function mount(html, handlers = {}, { keepScroll = false, onInput } = {}) {
  const v = document.getElementById('view');
  const top = keepScroll ? v.scrollTop : 0;
  v.innerHTML = html;
  v.scrollTop = top;
  v.onclick = (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || !v.contains(el)) return;
    const fn = handlers[el.dataset.act];
    if (fn) fn(el, e);
  };
  v.oninput = onInput ? (e) => onInput(e.target, e) : null;
  v.onchange = onInput ? (e) => onInput(e.target, e) : null;
  hydrateImages(v);
}
export const go = (hash) => { if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = hash; };

// ---------- UPI QR payment sheet ----------
// Resolves to 'upi' | 'cash' | null
export function paymentSheet(amount, note) {
  return new Promise(resolve => {
    const s = state.settings;
    const url = upiUrl(s, amount, note);
    const sheet = openSheet(`
      <div class="sheet-head"><h2>Collect payment</h2><button class="btn btn-sm" data-r="x">Close</button></div>
      <div class="qr-box">
        <div class="qr-amt">${rupees(amount)}</div>
        ${url ? `<div class="qr">${qrSvg(url)}</div><div class="muted">Customer scans with GPay / PhonePe / Paytm · UPI: <b>${esc(s.upiId)}</b></div>`
               : `<div class="banner">Add your UPI ID in Settings to show a payment QR here.</div>`}
      </div>
      <div class="sheet-foot" style="justify-content:center">
        <button class="btn btn-lg" data-r="cash">💵 Paid by cash</button>
        <button class="btn btn-lg btn-good" data-r="upi" ${url ? '' : 'disabled'}>✓ UPI payment received</button>
      </div>
      <p class="small muted" style="text-align:center">Check the payment arrived on your phone before tapping “received”.</p>
    `, { onClose: () => resolve(null) });
    sheet.addEventListener('click', e => {
      const b = e.target.closest('[data-r]'); if (!b) return;
      const r = b.dataset.r;
      document.getElementById('overlay')._onClose = null;
      closeSheet();
      resolve(r === 'x' ? null : r);
    });
  });
}

// Simple sheet with a text field. Resolves to string or null.
export function askText(title, value = '', { placeholder = '', type = 'text' } = {}) {
  return new Promise(resolve => {
    const sheet = openSheet(`
      <div class="sheet-head"><h2>${esc(title)}</h2></div>
      <input class="input" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}">
      <div class="sheet-foot"><button class="btn" data-r="0">Cancel</button><button class="btn btn-primary" data-r="1">OK</button></div>
    `, { onClose: () => resolve(null) });
    const inp = sheet.querySelector('input');
    setTimeout(() => inp.focus(), 50);
    const finish = (ok) => { const v = inp.value; document.getElementById('overlay')._onClose = null; closeSheet(); resolve(ok ? v : null); };
    sheet.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) finish(b.dataset.r === '1'); });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') finish(true); });
  });
}

export { todayStr, toast };
