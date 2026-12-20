// TailorPad — entry point: routing, Today (owner alerts) and Settings.
import { db, uid, saveImage } from './db.js';
import { GARMENTS } from './garments.js';
import { esc, rupees, toast, askAmount, confirmSheet, prettyDate, todayStr, dueLabel } from './ui.js';
import { state, loadSettings, saveSettings, mount, go, getOrders, computeAlerts, priceFor, DEFAULT_SETTINGS, newFamily, newMember, saveFamily, saveOrder, setStatus, addPayment, takeOrderNo } from './core.js';
import { startNew, startEdit } from './neworder.js';
import { renderOrders, renderOrder, itemsSummary } from './orders.js';
import { renderCustomers, renderCustomer } from './customers.js';
import { ownerSummaryText, openWhatsApp, totals } from './share.js';

// ---------------- Router ----------------
async function route() {
  const raw = location.hash.replace(/^#\/?/, '') || 'home';
  const [path, qs] = raw.split('?');
  const [name, id] = path.split('/');
  const params = new URLSearchParams(qs || '');
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('active', a.dataset.nav === (name === 'order' || name === 'edit' ? 'orders' : name === 'customer' ? 'customers' : name)));
  document.getElementById('overlay').classList.remove('show');
  try {
    if (name === 'home') await renderHome();
    else if (name === 'new') await startNew(params);
    else if (name === 'edit') await startEdit(id);
    else if (name === 'orders') await renderOrders();
    else if (name === 'order') await renderOrder(id, params);
    else if (name === 'customers') await renderCustomers();
    else if (name === 'customer') await renderCustomer(id);
    else if (name === 'settings') await renderSettings();
    else go('#/home');
  } catch (e) {
    console.error(e);
    mount(`<div class="card"><h2>Something went wrong</h2><p class="muted">${esc(e.message)}</p><a class="btn" href="#/home">Go to Today</a></div>`);
  }
}

// ---------------- Today ----------------
async function renderHome() {
  const s = state.settings;
  const orders = await getOrders();
  const alerts = computeAlerts(orders);
  const A = Object.fromEntries(alerts.map(a => [a.key, a]));
  const today = todayStr(0);
  const todayPays = orders.flatMap(o => (o.payments || []).filter(p => new Date(p.at).toDateString() === new Date().toDateString()));
  const upi = todayPays.filter(p => p.mode === 'upi').reduce((x, p) => x + p.amount, 0);
  const cash = todayPays.filter(p => p.mode === 'cash').reduce((x, p) => x + p.amount, 0);
  const takenToday = orders.filter(o => new Date(o.createdAt).toDateString() === new Date().toDateString()).length;
  const pending = orders.reduce((x, o) => x + totals(o).balance, 0);
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const setupNeeded = !s.shopName || !s.upiId;

  mount(`
    <div class="page-head">
      <div><h1>${hello}${s.shopName ? ' · ' + esc(s.shopName) : ''}</h1>
        <div class="muted">${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</div></div>
      <div class="row">
        ${s.ownerPhone ? `<button class="btn btn-wa" data-act="sendOwner">Send today's list to my WhatsApp</button>` : ''}
        <a class="btn btn-lg btn-primary" href="#/new">＋ New order</a>
      </div>
    </div>
    ${setupNeeded ? `<div class="banner">👋 First, add your shop name and UPI ID in <a href="#/settings">Settings</a> so bills and payment QR codes work.</div>` : ''}

    <div class="grid-3">
      ${stat('bad', A.overdue.orders.length + A.today.orders.length, 'Late or due today', 'overdue')}
      ${stat('warn', A.notsent.orders.length, 'Not given to worker', 'notsent')}
      ${stat('good', A.ready.orders.length, 'Ready — call customer', 'ready')}
      ${stat('blue', A.tomorrow.orders.length, 'Due tomorrow', 'tomorrow')}
      ${stat('', takenToday, 'Orders taken today', '')}
      <div class="stat"><div class="n">${rupees(upi + cash)}</div><div class="l">Collected today · UPI ${rupees(upi)} · Cash ${rupees(cash)}</div></div>
    </div>

    ${alerts.filter(a => a.orders.length).map(a => `
      <div class="section-label" id="al-${a.key}">${esc(a.title)} · ${a.orders.length}</div>
      ${a.orders.slice(0, 12).map(o => {
        const d = dueLabel(o.dueDate);
        return `<div class="alert-row" data-act="open" data-id="${o.id}">
          <span class="dot" style="background:${a.color}"></span><span class="ordno">${o.no}</span>
          <div style="flex:1;min-width:0"><b>${esc(o.customerName)}</b> <span class="muted small">${esc(itemsSummary(o))}</span></div>
          ${a.extra ? `<span class="small"><b>${esc(a.extra(o))}</b></span>` : ''}
          <span class="due ${d.cls}">${d.text}</span></div>`;
      }).join('')}
      ${a.orders.length > 12 ? `<a class="small" href="#/orders">+ ${a.orders.length - 12} more in Orders</a>` : ''}
    `).join('') || `<div class="card" style="margin-top:20px;text-align:center"><h2>All clear ✓</h2><p class="muted">No late orders, nothing waiting. Take a new order to get started.</p></div>`}

    <p class="small muted" style="margin-top:28px">Total balance to collect from customers: <b>${rupees(pending)}</b> · Next bill no. <b>${s.nextNo}</b></p>
  `, {
    open: (el) => go('#/order/' + el.dataset.id),
    jump: (el) => document.getElementById('al-' + el.dataset.k)?.scrollIntoView({ behavior: 'smooth' }),
    sendOwner: () => openWhatsApp(s, s.ownerPhone, ownerSummaryText(alerts, s)),
  });
}
const stat = (cls, n, label, key) => `<button class="stat ${n ? cls : ''}" ${key ? `data-act="jump" data-k="${key}"` : ''}><div class="n">${n}</div><div class="l">${label}</div></button>`;

// ---------------- Settings ----------------
async function renderSettings() {
  const s = state.settings;
  const persisted = navigator.storage?.persisted ? await navigator.storage.persisted() : false;
  const est = navigator.storage?.estimate ? await navigator.storage.estimate() : null;
  const f = (k, label, type = 'text', ph = '') => `<div class="field"><label>${label}</label><input class="input" data-s="${k}" type="${type}" value="${esc(s[k] ?? '')}" placeholder="${esc(ph)}"></div>`;
  mount(`
    <div class="page-head"><h1>Settings</h1></div>
    <div class="grid-2">
      <div class="card stack"><h2>Shop</h2>
        ${f('shopName', 'Shop name (on bills)', 'text', 'e.g. Sri Lakshmi Tailors')}
        ${f('shopPhone', 'Shop phone', 'tel')}
        ${f('address', 'Address (short)')}
        ${f('gstin', 'GSTIN (optional)')}
        ${f('billFooter', 'Note at bottom of bill (any language)')}
      </div>
      <div class="card stack"><h2>Payments & WhatsApp</h2>
        ${f('upiId', 'UPI ID for QR (e.g. shopname@okaxis)', 'text', 'name@bank')}
        ${f('upiName', 'Name shown in UPI app')}
        ${f('ownerPhone', "Owner's WhatsApp number (for daily alerts)", 'tel')}
        ${f('countryCode', 'Country code', 'tel')}
      </div>
    </div>

    <div class="grid-2" style="margin-top:14px">
      <div class="card"><div class="card-title"><h2>Workers</h2><button class="btn btn-sm" data-act="addWorker">＋ Add</button></div>
        <div class="list">${s.workers.map(w => `<div class="list-row" style="cursor:default"><div class="main"><div class="t">${esc(w.name)}</div><div class="s">${esc(w.phone || 'no phone')}</div></div>
          <button class="btn btn-sm btn-danger" data-act="rmWorker" data-id="${w.id}">Remove</button></div>`).join('') || '<div class="empty">No workers added</div>'}</div>
      </div>
      <div class="card"><div class="card-title"><h2>Shelves / racks</h2><button class="btn btn-sm" data-act="addRack">＋ Add</button></div>
        <p class="small muted" style="margin-top:0">Where finished dresses are kept — you pick one when marking “ready”, so they are easy to find.</p>
        <div class="chips">${s.racks.map((r, i) => `<span class="chip">${esc(r)} <button class="btn-ghost" style="border:none;background:none;font-size:1rem" data-act="rmRack" data-i="${i}">✕</button></span>`).join('')}</div>
      </div>
    </div>

    <div class="card" style="margin-top:14px"><div class="card-title"><h2>Usual prices</h2><span class="small muted">Tap to change. You can still change the price on each bill.</span></div>
      <div class="mgrid">${GARMENTS.map(g => `<button class="mcell" data-act="price" data-g="${g.key}"><div class="ml">${g.icon} ${esc(g.name)}</div><div class="mv">${rupees(priceFor(g.key))}</div></button>`).join('')}</div>
      <div class="grid-2" style="margin-top:16px">
        ${f('defaultDays', 'Usual delivery time (days)', 'number')}
        ${f('workerBufferDays', 'Worker returns how many days before delivery', 'number')}
      </div>
      <div style="margin-top:12px">${f('nextNo', 'Next bill number', 'number')}</div>
    </div>

    <div class="card" style="margin-top:14px"><h2>Backup — important</h2>
      <p class="muted">All data is saved only on this iPad${persisted ? ' (protected storage ✓)' : ''}. ${est ? `Using ${(est.usage / 1048576).toFixed(1)} MB.` : ''}
        Make a backup every week and keep it in Files / Google Drive / WhatsApp to yourself.</p>
      <div class="row">
        <button class="btn btn-primary" data-act="export">⬇ Make backup file</button>
        <button class="btn" data-act="import">⬆ Restore from backup</button>
        <span class="spacer"></span>
        <button class="btn" data-act="demo">Load sample data</button>
        <button class="btn btn-danger" data-act="wipe">Erase everything</button>
      </div>
    </div>
    <p class="small muted" style="margin-top:20px">TailorPad v1 · works offline · Add to Home Screen from Safari’s share menu for a full-screen app.</p>
  `, {
    async addWorker() {
      const name = prompt('Worker name'); if (!name) return;
      const phone = prompt('WhatsApp number (optional)') || '';
      s.workers.push({ id: uid('wk_'), name: name.trim(), phone: phone.replace(/\D/g, '') });
      await saveSettings(); renderSettings();
    },
    async rmWorker(el) {
      if (!(await confirmSheet('Remove worker?', 'Old orders keep their history.', 'Remove', true))) return;
      s.workers = s.workers.filter(w => w.id !== el.dataset.id); await saveSettings(); renderSettings();
    },
    async addRack() { const r = prompt('Shelf / rack name'); if (r) { s.racks.push(r.trim()); await saveSettings(); renderSettings(); } },
    async rmRack(el) { s.racks.splice(Number(el.dataset.i), 1); await saveSettings(); renderSettings(); },
    async price(el) {
      const g = el.dataset.g;
      const v = await askAmount('Usual price — ' + GARMENTS.find(x => x.key === g).name, priceFor(g));
      if (v != null) { s.prices[g] = v; await saveSettings(); }
      renderSettings();
    },
    export: exportBackup,
    import: importBackup,
    demo: loadDemo,
    async wipe() {
      if (!(await confirmSheet('Erase everything?', 'All orders, customers, sizes and settings on this iPad will be deleted. Make a backup first!', 'Erase', true))) return;
      if (prompt('Type ERASE to confirm') !== 'ERASE') return;
      for (const st of ['families', 'orders', 'images', 'kv']) await db.clear(st);
      await loadSettings(); state.draft = null; toast('Everything erased'); go('#/home');
    },
  }, {
    keepScroll: true,
    onInput: async (el, e) => {
      const k = el.dataset.s; if (!k || e.type !== 'change') return;
      let v = el.value.trim();
      if (['defaultDays', 'workerBufferDays', 'nextNo'].includes(k)) v = Math.max(0, parseInt(v, 10) || 0);
      if (k === 'nextNo' && v < 1) v = 1;
      s[k] = v; await saveSettings(); toast('Saved');
    },
  });
}

async function exportBackup() {
  const data = {
    app: 'tailorpad', version: 1, at: new Date().toISOString(),
    settings: state.settings,
    families: await db.all('families'), orders: await db.all('orders'), images: await db.all('images'),
  };
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const name = `tailorpad-backup-${todayStr(0)}.json`;
  const file = new File([blob], name, { type: 'application/json' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  toast('Backup saved');
}

function importBackup() {
  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'application/json,.json';
  input.onchange = async () => {
    const file = input.files[0]; if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (data.app !== 'tailorpad') throw new Error('Not a TailorPad backup');
      if (!(await confirmSheet('Restore backup?', `From ${new Date(data.at).toLocaleString('en-IN')}: ${data.orders.length} orders, ${data.families.length} customers. Current data on this iPad will be replaced.`, 'Restore', true))) return;
      for (const st of ['families', 'orders', 'images']) await db.clear(st);
      for (const x of data.families) await db.put('families', x);
      for (const x of data.orders) await db.put('orders', x);
      for (const x of data.images || []) await db.put('images', x);
      state.settings = { ...DEFAULT_SETTINGS, ...data.settings }; await saveSettings();
      toast('Backup restored'); go('#/home');
    } catch (e) { toast('Could not restore: ' + e.message); }
  };
  input.click();
}

// ---------------- Sample data (to try the app) ----------------
async function loadDemo() {
  if (!(await confirmSheet('Load sample data?', 'Adds 3 sample families and 6 orders so you can try everything. You can delete them later.', 'Add samples'))) return;
  const s = state.settings;
  if (!s.workers.length) s.workers.push({ id: uid('wk_'), name: 'Murugan (contract)', phone: '' }, { id: uid('wk_'), name: 'Selvi', phone: '' });
  if (!s.shopName) s.shopName = 'Sample Tailors';
  await saveSettings();
  const mk = (phone, name, members) => { const f = newFamily(phone, name); members.forEach(([n, c, r, ms]) => { const m = newMember(n, c, r); if (ms) m.measurements = ms; f.members.push(m); }); return f; };
  const now = Date.now();
  const f1 = mk('9840012345', 'Priya Raman', [
    ['Priya', 'women', 'Self', { blouse: { values: { length: 14.5, shoulder: 14, bust: 34, waist: 30, armhole: 16, sleeveLen: 10, sleeveRound: 11, frontNeck: 7, backNeck: 9 }, updatedAt: now - 9e9 } }],
    ['Anu', 'kids', 'Daughter', null],
  ]);
  const f2 = mk('9944055667', 'Karthik S', [
    ['Karthik', 'men', 'Self', { shirt: { values: { length: 29, shoulder: 18, chest: 40, stomach: 38, sleeveLen: 24, collar: 15.5 }, updatedAt: now - 5e9 } }],
    ['Meena', 'women', 'Wife', null], ['Arun', 'kids', 'Son', null],
  ]);
  const f3 = mk('9003098765', 'Lakshmi Devi', [['Lakshmi', 'women', 'Self', null]]);
  for (const f of [f1, f2, f3]) await saveFamily(f);
  const item = (f, mi, garment, extra = {}) => ({
    id: uid('it_'), garment, customName: '', memberId: f.members[mi].id, memberName: f.members[mi].name, qty: 1, price: priceFor(garment),
    fitSource: 'measure', measurements: f.members[mi].measurements[garment]?.values || {}, options: {}, notes: '', sketch: null, photos: [], clothPhoto: null, ...extra,
  });
  const order = async (f, items, dueOff, status, paidPart, extra = {}) => {
    const o = { id: uid('ord_'), no: await takeOrderNo(), familyId: f.id, phone: f.phone, customerName: f.name, createdAt: now - 3 * 864e5,
      dueDate: todayStr(dueOff), workerDue: todayStr(dueOff - 1), urgent: false, items, discount: 0, notes: '', payments: [], history: [],
      status: 'received', location: 'Front shelf', workerId: null, sampleReturned: false, ...extra };
    setStatus(o, 'received', 'Order taken');
    if (status === 'worker' || status === 'ready') { o.workerId = s.workers[0].id; setStatus(o, 'worker', 'Given to ' + s.workers[0].name); o.location = 'With ' + s.workers[0].name; }
    if (status === 'ready') { setStatus(o, 'ready', 'Kept at Rack A'); o.location = 'Rack A'; }
    const t = totals(o);
    if (paidPart) addPayment(o, Math.round(t.total * paidPart), 'upi', 'Advance');
    await saveOrder(o);
  };
  await order(f1, [item(f1, 0, 'blouse', { qty: 2, options: { frontNeck: 'Boat', backNeck: 'Deep U', sleeve: 'Elbow', work: 'Aari' } })], -1, 'worker', 0.5, { urgent: true });
  await order(f1, [item(f1, 1, 'frock', { fitSource: 'sample' })], 0, 'received', 0);
  await order(f2, [item(f2, 0, 'shirt', { qty: 3 }), item(f2, 0, 'pant', { fitSource: 'sample' })], 4, 'received', 0.5);
  await order(f2, [item(f2, 2, 'uniShirt', { qty: 2, options: { school: 'St. Joseph' } }), item(f2, 2, 'uniBottom', { qty: 2 })], 1, 'worker', 1);
  await order(f3, [item(f3, 0, 'chudiTop'), item(f3, 0, 'chudiBottom', { options: { style: 'Salwar', waistband: 'Elastic + nada' } })], 2, 'ready', 0.5);
  await order(f3, [item(f3, 0, 'saree', { fitSource: 'none', options: { work: 'Fall + pico' } })], 6, 'received', 0);
  toast('Sample data added'); go('#/home');
}

// ---------------- Start ----------------
async function init() {
  await loadSettings();
  db.persist();
  window.addEventListener('hashchange', route);
  await route();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW', e));
  }
}
init();
