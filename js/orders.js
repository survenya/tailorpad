// Orders board, search, and order detail with its next-step actions.
import { G } from './garments.js';
import { esc, rupees, $, toast, prettyDate, prettyTime, dueLabel, fmtNum, openSheet, closeSheet, confirmSheet, askAmount, viewImage, todayStr, daysUntil } from './ui.js';
import { state, mount, go, STATUS, STATUS_ORDER, getOrders, getOrder, saveOrder, deleteOrder, setStatus, addPayment, paymentSheet, withImages, workerName, askText, saveSettings } from './core.js';
import { uid } from './db.js';
import { totals, pieces, itemTitle, billText, readyText, workerText, openWhatsApp, shareBillImage, shareJobCard, printOrder } from './share.js';

let mode = 'board';
let query = '';
let statusFilter = 'open';

export function itemsSummary(o) {
  return o.items.map(it => `${itemTitle(it)}${it.qty > 1 ? ' ×' + it.qty : ''}`).join(', ');
}

export function orderCard(o) {
  const due = dueLabel(o.dueDate);
  const t = totals(o);
  const showDue = o.status !== 'delivered';
  return `<div class="ocard" data-act="open" data-id="${o.id}">
    <div class="top"><span class="ordno">${o.no}</span>
      <div style="min-width:0"><div class="nm">${esc(o.customerName)}</div><div class="small muted">${esc(o.phone || '')}</div></div></div>
    <div class="it">${esc(itemsSummary(o))}</div>
    <div class="ft">
      ${showDue ? `<span class="due ${due.cls}">${due.text}</span>` : `<span class="small muted">${prettyDate(o.dueDate)}</span>`}
      <span class="row" style="gap:4px">
        ${o.urgent && showDue ? '<span class="badge b-urgent">Urgent</span>' : ''}
        ${o.status === 'worker' && o.workerId ? `<span class="badge b-worker">${esc(workerName(o.workerId))}</span>` : ''}
        ${o.status === 'ready' && o.location ? `<span class="badge b-ready">📍${esc(o.location)}</span>` : ''}
        ${t.balance > 0 ? `<span class="badge b-bad">${rupees(t.balance)} due</span>` : '<span class="badge b-ready">Paid</span>'}
      </span>
    </div></div>`;
}

function matches(o, q) {
  if (!q) return true;
  q = q.toLowerCase().trim();
  if (/^\d+$/.test(q) && String(o.no) === q) return true;
  return String(o.no).includes(q) || (o.customerName || '').toLowerCase().includes(q) || (o.phone || '').includes(q)
    || o.items.some(it => (it.memberName || '').toLowerCase().includes(q));
}

export async function renderOrders() {
  const all = await getOrders();
  const list = all.filter(o => matches(o, query));
  const byDue = (a, b) => (a.dueDate || '').localeCompare(b.dueDate || '') || a.no - b.no;
  let body;
  if (mode === 'board') {
    body = `<div class="board">${STATUS_ORDER.map(s => {
      let col = list.filter(o => o.status === s);
      col = s === 'delivered' ? col.sort((a, b) => (b.deliveredAt || 0) - (a.deliveredAt || 0)).slice(0, 20) : col.sort(byDue);
      return `<div class="col"><div class="col-head"><span>${STATUS[s].label}</span><span class="badge ${STATUS[s].badge}">${list.filter(o => o.status === s).length}</span></div>
        ${col.map(orderCard).join('') || `<div class="small muted" style="padding:8px">${STATUS[s].hint}</div>`}</div>`;
    }).join('')}</div>`;
  } else {
    let rows = list.filter(o => statusFilter === 'all' ? true : statusFilter === 'open' ? o.status !== 'delivered' : o.status === statusFilter);
    rows = statusFilter === 'delivered' || statusFilter === 'all' ? rows.sort((a, b) => b.no - a.no) : rows.sort(byDue);
    body = `<div class="chips" style="margin-bottom:14px">
        ${[['open', 'All open'], ...STATUS_ORDER.map(s => [s, STATUS[s].label]), ['all', 'Everything']].map(([k, l]) =>
          `<button class="chip ${statusFilter === k ? 'on' : ''}" data-act="filter" data-v="${k}">${l}</button>`).join('')}</div>
      <div class="list">${rows.slice(0, 300).map(o => {
        const due = dueLabel(o.dueDate); const t = totals(o);
        return `<div class="list-row" data-act="open" data-id="${o.id}"><span class="ordno">${o.no}</span>
          <div class="main"><div class="t">${esc(o.customerName)} <span class="badge ${STATUS[o.status].badge}">${STATUS[o.status].label}</span></div>
          <div class="s">${esc(itemsSummary(o))}</div></div>
          <div style="text-align:right">${o.status !== 'delivered' ? `<div class="due ${due.cls}">${due.text}</div>` : `<div class="small muted">${prettyDate(o.dueDate)}</div>`}
          <div class="small ${t.balance > 0 ? '' : 'muted'}">${t.balance > 0 ? rupees(t.balance) + ' due' : 'Paid'}</div></div></div>`;
      }).join('') || '<div class="empty">No orders here</div>'}</div>`;
  }
  mount(`
    <div class="page-head"><h1>Orders</h1>
      <div class="row">
        <input class="input" style="width:280px" data-q placeholder="🔍 Bill no, name or phone" value="${esc(query)}" inputmode="search">
        <div class="seg"><button class="${mode === 'board' ? 'on' : ''}" data-act="mode" data-v="board">Board</button><button class="${mode === 'list' ? 'on' : ''}" data-act="mode" data-v="list">List</button></div>
        <a class="btn btn-primary" href="#/new">＋ New order</a>
      </div></div>
    ${body}
  `, {
    open: (el) => go('#/order/' + el.dataset.id),
    mode: (el) => { mode = el.dataset.v; renderOrders(); },
    filter: (el) => { statusFilter = el.dataset.v; renderOrders(); },
  }, {
    keepScroll: true,
    onInput: (el) => {
      if (!el.matches('[data-q]')) return;
      query = el.value;
      clearTimeout(renderOrders._t);
      renderOrders._t = setTimeout(async () => {
        await renderOrders();
        const inp = document.querySelector('[data-q]');
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
      }, 250);
    },
  });
}

// ---------------- Order detail ----------------
let shareCopy = null; // order with image data, prepared so share buttons work instantly on tap

export async function renderOrder(id, params) {
  const o = await getOrder(id);
  if (!o) { go('#/orders'); return; }
  const s = state.settings;
  const t = totals(o);
  const due = dueLabel(o.dueDate);
  const isNew = params.get('new') === '1';
  const hasSample = o.items.some(it => it.fitSource === 'sample');
  const next = {
    received: `<button class="btn btn-lg btn-primary btn-block" data-act="toWorker">🧵 Give to worker</button>`,
    worker: `<button class="btn btn-lg btn-good btn-block" data-act="ready">✓ Stitched — mark ready</button>`,
    ready: `<button class="btn btn-lg btn-primary btn-block" data-act="deliver">🛍 Hand over to customer${t.balance > 0 ? ' · collect ' + rupees(t.balance) : ''}</button>`,
    delivered: `<div class="banner" style="background:var(--good-2);border-color:#bfe0cb">Delivered ${prettyTime(o.deliveredAt)}${t.balance > 0 ? ` — <b>${rupees(t.balance)} still to collect</b>` : ''}</div>`,
  }[o.status];

  mount(`
    <div class="page-head">
      <div class="row"><button class="btn btn-sm" data-act="backList">‹ Orders</button>
        <span class="ordno huge">${o.no}</span>
        <div><h1>${esc(o.customerName)}</h1>
          <div class="row" style="gap:8px;margin-top:4px">
            <span class="badge ${STATUS[o.status].badge}">${STATUS[o.status].label}</span>
            ${o.urgent ? '<span class="badge b-urgent">Urgent</span>' : ''}
            <a class="muted" href="#/customer/${o.familyId}">${esc(o.phone || 'no phone')}</a>
          </div></div></div>
      <div class="row">
        <button class="btn btn-sm" data-act="edit">✎ Edit</button>
        <button class="btn btn-sm" data-act="status">Change status</button>
      </div>
    </div>

    ${isNew ? `<div class="card" style="background:var(--accent-2);border-color:#b8dcd7;margin-bottom:16px">
      <h2>Order saved ✓</h2>
      <p style="margin:8px 0 14px">Write <b style="font-size:1.4rem">No. ${o.no}</b> (${pieces(o)} pcs) on the tag and pin the cloth bits to it, same as the paper bill. Now send the bill to the customer:</p>
      <div class="row">
        <button class="btn btn-wa" data-act="waBill">WhatsApp bill (text)</button>
        <button class="btn" data-act="billImg">Share bill picture</button>
        <button class="btn" data-act="print">🖨 Print 2 copies</button>
        <a class="btn btn-primary" href="#/new">＋ Next customer</a>
      </div></div>` : ''}

    <div class="grid-2">
      <div class="stack">
        <div class="card">
          <div class="kv">
            <span class="k">Delivery</span><span><b class="due ${o.status === 'delivered' ? 'ok' : due.cls}" style="font-size:1.1rem">${prettyDate(o.dueDate)}</b>
              ${o.status !== 'delivered' && due.cls !== 'ok' ? `<span class="due ${due.cls}"> · ${due.text}</span>` : ''} <button class="btn btn-sm btn-ghost" data-act="changeDue">change</button></span>
            <span class="k">Worker</span><span>${o.workerId ? esc(workerName(o.workerId)) + ` · return by ${prettyDate(o.workerDue)}` : '<span class="muted">Not given yet</span>'}</span>
            <span class="k">Kept at</span><span>${o.location ? '📍 <b>' + esc(o.location) + '</b>' : '<span class="muted">—</span>'} <button class="btn btn-sm btn-ghost" data-act="location">change</button></span>
            ${hasSample ? `<span class="k">Old dress</span><span>${o.sampleReturned ? '✓ Returned to customer' : '<b style="color:var(--warn)">With us — return at delivery</b>'} <button class="btn btn-sm btn-ghost" data-act="sample">${o.sampleReturned ? 'undo' : 'mark returned'}</button></span>` : ''}
            <span class="k">Pieces</span><span><b>${pieces(o)}</b></span>
            <span class="k">Taken</span><span>${prettyTime(o.createdAt)}</span>
            ${o.notes ? `<span class="k">Note</span><span>${esc(o.notes)}</span>` : ''}
          </div>
          <div style="margin-top:16px">${next}</div>
        </div>

        <div class="card">
          <div class="card-title"><h2>Bill</h2><span class="money" style="font-size:1.3rem">${rupees(t.total)}</span></div>
          <div class="totals">
            ${o.items.map(it => `<span>${esc(itemTitle(it))} × ${it.qty}</span><span class="money">${rupees(it.qty * it.price)}</span>`).join('')}
            ${t.discount ? `<span>Discount</span><span class="money">-${rupees(t.discount)}</span>` : ''}
            <span>Advance / paid</span><span class="money" style="color:var(--good)">${rupees(t.paid)}</span>
            <span class="g">Balance</span><span class="g money" style="color:${t.balance > 0 ? 'var(--bad)' : 'var(--good)'}">${rupees(t.balance)}</span>
          </div>
          ${(o.payments || []).length ? `<div class="small muted" style="margin-top:10px">${o.payments.map(p => `${prettyTime(p.at)} · ${rupees(p.amount)} ${p.mode.toUpperCase()}${p.note ? ' · ' + esc(p.note) : ''}`).join('<br>')}</div>` : ''}
          <div class="row" style="margin-top:14px">
            ${t.balance > 0 ? `<button class="btn btn-good" data-act="pay">₹ Collect payment / QR</button>` : ''}
            <button class="btn btn-wa" data-act="waBill">WhatsApp bill</button>
            <button class="btn" data-act="billImg">Bill picture</button>
            <button class="btn" data-act="print">🖨 Print</button>
          </div>
        </div>

        <div class="card">
          <h2>Messages</h2>
          <div class="row" style="margin-top:12px">
            <button class="btn btn-wa" data-act="waReady">“Ready to collect” to customer</button>
            ${o.workerId ? `<button class="btn btn-wa" data-act="waWorker">Job details to worker</button>` : ''}
            <button class="btn" data-act="jobCard">Share job card + designs</button>
          </div>
        </div>

        <div class="card"><h2>History</h2><div class="timeline" style="margin-top:12px">
          ${(o.history || []).slice().reverse().map(h => `<div><b>${esc(STATUS[h.status]?.label || h.status)}</b> · <span class="muted">${prettyTime(h.at)}</span>${h.note ? ' — ' + esc(h.note) : ''}</div>`).join('')}
        </div>
        <button class="btn btn-sm btn-danger" style="margin-top:10px" data-act="del">Delete order</button></div>
      </div>

      <div class="stack">
        ${o.items.map((it, i) => itemDetail(it, i)).join('')}
      </div>
    </div>
  `, actions(o), { keepScroll: !isNew });

  shareCopy = null;
  withImages(o).then(c => { shareCopy = c; });
}

function itemDetail(it, i) {
  const g = G[it.garment];
  const ms = g ? g.fields.filter(([k]) => it.measurements?.[k] !== '' && it.measurements?.[k] != null) : [];
  const os = g ? g.options.filter(([k]) => it.options?.[k]) : [];
  return `<div class="card">
    <div class="item-head"><span class="ic">${g?.icon || '🧵'}</span><div><div class="nm">${i + 1}. ${esc(itemTitle(it))} × ${it.qty}</div><div class="small muted">for ${esc(it.memberName || '')}</div></div></div>
    ${it.fitSource === 'sample' ? '<div class="banner" style="margin:12px 0 0">👕 Size from customer\'s old dress</div>' : ''}
    ${ms.length ? `<div class="mgrid" style="margin-top:12px">${ms.map(([k, l]) => `<div class="mcell" style="cursor:default"><div class="ml">${esc(l)}</div><div class="mv">${fmtNum(it.measurements[k])}</div></div>`).join('')}</div>` : ''}
    ${os.length ? `<div class="chips" style="margin-top:12px">${os.map(([k, l]) => `<span class="chip" style="cursor:default">${esc(l)}: <b>${esc(it.options[k])}</b></span>`).join('')}</div>` : ''}
    ${it.notes ? `<p style="margin:12px 0 0"><b>Note:</b> ${esc(it.notes)}</p>` : ''}
    ${(it.sketch || it.photos?.length || it.clothPhoto) ? `<div class="thumbs" style="margin-top:12px">
      ${it.sketch ? `<div class="thumb sketch-thumb"><img data-img="${it.sketch}" data-act="viewImg"></div>` : ''}
      ${(it.photos || []).map(p => `<div class="thumb"><img data-img="${p}" data-act="viewImg"></div>`).join('')}
      ${it.clothPhoto ? `<div class="thumb" title="Cloth"><img data-img="${it.clothPhoto}" data-act="viewImg"></div>` : ''}
    </div>` : ''}
  </div>`;
}

function chipsSheet(title, options, current, { allowCustom = true, extra = '' } = {}) {
  return new Promise(resolve => {
    const sheet = openSheet(`
      <div class="sheet-head"><h2>${esc(title)}</h2></div>
      ${extra}
      <div class="chips">${options.map(o => `<button class="chip ${o === current ? 'on' : ''}" data-v="${esc(o)}">${esc(o)}</button>`).join('')}
      ${allowCustom ? '<button class="chip" data-custom>＋ Other…</button>' : ''}</div>
      <div class="sheet-foot"><button class="btn" data-cancel>Cancel</button></div>`, { onClose: () => resolve(null) });
    sheet.addEventListener('click', async e => {
      const ov = document.getElementById('overlay');
      if (e.target.closest('[data-cancel]')) { ov._onClose = null; closeSheet(); resolve(null); return; }
      if (e.target.closest('[data-custom]')) { ov._onClose = null; closeSheet(); resolve(await askText(title)); return; }
      const c = e.target.closest('[data-v]');
      if (c) { ov._onClose = null; const extraVals = readExtra(sheet); closeSheet(); resolve({ value: c.dataset.v, ...extraVals }); }
    });
  });
}
function readExtra(sheet) {
  const out = {};
  sheet.querySelectorAll('[data-extra]').forEach(el => { out[el.dataset.extra] = el.type === 'checkbox' ? el.checked : el.value; });
  return out;
}
const val = (r) => (r && typeof r === 'object') ? r.value : r;

function actions(o) {
  const s = state.settings;
  const reload = () => renderOrder(o.id, new URLSearchParams());
  const save = async () => { await saveOrder(o); reload(); };
  return {
    backList: () => go('#/orders'),
    viewImg: (el) => el.src && viewImage(el.src),
    edit: () => go('#/edit/' + o.id),
    waBill: () => { if (!o.phone) return toast('No phone number for this customer'); openWhatsApp(s, o.phone, billText(o, s)); },
    billImg: () => shareBillImage(o, s),
    print: () => printOrder(shareCopy || o, s),
    jobCard: () => { if (!shareCopy) return toast('Preparing… tap again'); shareJobCard(shareCopy, s); },
    waReady: () => { if (!o.phone) return toast('No phone number for this customer'); openWhatsApp(s, o.phone, readyText(o, s)); },
    waWorker: () => {
      const w = s.workers.find(x => x.id === o.workerId);
      if (!w?.phone) return toast('Add this worker\'s phone in Settings');
      openWhatsApp(s, w.phone, workerText(o, w, s));
    },
    async toWorker() { await giveToWorker(o); reload(); },
    async ready() {
      const r = await chipsSheet('Stitched! Where are you keeping it?', s.racks, o.location, {
        extra: o.phone ? `<label class="row" style="margin-bottom:14px;font-weight:600"><input type="checkbox" data-extra="notify" checked style="width:26px;height:26px"> Send “ready to collect” WhatsApp to ${esc(o.customerName)}</label>` : '',
      });
      if (!r) return;
      o.location = val(r);
      setStatus(o, 'ready', 'Kept at ' + o.location);
      if (r.notify) openWhatsApp(s, o.phone, readyText(o, s)); // open first, while the tap still counts
      await save();
      toast(`No. ${o.no} is ready · 📍 ${o.location}`);
    },
    async deliver() {
      const t = totals(o);
      if (t.balance > 0) {
        const mode = await paymentSheet(t.balance, `Bill ${o.no}`);
        if (mode) addPayment(o, t.balance, mode, 'Balance at delivery');
        else if (!(await confirmSheet('Deliver without full payment?', `${rupees(t.balance)} will stay pending and show in your alerts.`, 'Deliver anyway'))) return;
      }
      if (o.items.some(it => it.fitSource === 'sample') && !o.sampleReturned) {
        o.sampleReturned = await confirmSheet('Old dress returned?', 'Did you give back the old dress the customer gave for size?', 'Yes, returned');
      }
      setStatus(o, 'delivered', 'Handed over');
      o.location = '';
      await save();
      toast(`No. ${o.no} delivered ✓`);
    },
    async pay() {
      const t = totals(o);
      const amt = await askAmount(`Amount to collect (balance ${rupees(t.balance)})`, t.balance);
      if (!amt) return;
      const mode = await paymentSheet(amt, `Bill ${o.no}`);
      if (!mode) return;
      addPayment(o, amt, mode);
      await save();
      toast(`${rupees(amt)} received`);
    },
    async status() {
      const r = await chipsSheet('Move order to…', STATUS_ORDER.map(k => STATUS[k].label), STATUS[o.status].label, { allowCustom: false });
      if (!r) return;
      const key = STATUS_ORDER.find(k => STATUS[k].label === val(r));
      if (key && key !== o.status) { setStatus(o, key, 'Changed by hand'); await save(); }
    },
    async location() {
      const r = await chipsSheet('Where is it kept?', s.racks, o.location);
      const v = val(r);
      if (v) { o.location = v; o.history.push({ status: 'moved', at: Date.now(), note: 'Kept at ' + v }); await save(); }
    },
    async changeDue() {
      const v = await askText('New delivery date', o.dueDate, { type: 'date' });
      if (v) { o.history.push({ status: 'edited', at: Date.now(), note: `Delivery ${prettyDate(o.dueDate)} → ${prettyDate(v)}` }); o.dueDate = v; await save(); }
    },
    async sample() { o.sampleReturned = !o.sampleReturned; await save(); },
    async del() {
      if (!(await confirmSheet(`Delete order No. ${o.no}?`, 'This cannot be undone.', 'Delete', true))) return;
      await deleteOrder(o); toast('Order deleted'); go('#/orders');
    },
  };
}

async function giveToWorker(o) {
  const s = state.settings;
  return new Promise(resolve => {
    let pick = o.workerId || s.workers[0]?.id || null;
    let ret = o.workerDue || todayStr(Math.max(0, (daysUntil(o.dueDate) ?? 1) - (s.workerBufferDays ?? 1)));
    const paint = () => `
      <div class="sheet-head"><h2>Give No. ${o.no} to worker</h2></div>
      ${s.workers.length ? '' : '<div class="banner">No workers yet — add one below (name and WhatsApp number).</div>'}
      <div class="chips">${s.workers.map(w => `<button class="chip ${w.id === pick ? 'on' : ''}" data-w="${w.id}">${esc(w.name)}</button>`).join('')}
        <button class="chip" data-addw>＋ New worker</button></div>
      <div class="field" style="margin-top:16px"><label>Worker must return by (customer delivery ${prettyDate(o.dueDate)})</label>
        <input class="input" type="date" id="wRet" value="${ret}"></div>
      ${o.urgent ? '<div class="banner" style="margin-top:12px">🔥 Urgent order — tell the worker</div>' : ''}
      <div class="sheet-foot"><button class="btn" data-cancel>Cancel</button>
        <button class="btn btn-wa" data-go="wa" ${pick ? '' : 'disabled'}>Give & WhatsApp worker</button>
        <button class="btn btn-primary" data-go="ok" ${pick ? '' : 'disabled'}>Give to worker</button></div>`;
    const sheet = openSheet(paint(), { onClose: () => resolve(false) });
    sheet.addEventListener('click', async e => {
      const ov = document.getElementById('overlay');
      const w = e.target.closest('[data-w]');
      if (w) { ret = $('#wRet', sheet).value || ret; pick = w.dataset.w; sheet.innerHTML = paint(); return; }
      if (e.target.closest('[data-addw]')) {
        const name = prompt('Worker name');
        if (!name) return;
        const phone = prompt('Worker WhatsApp number (optional)') || '';
        const nw = { id: uid('wk_'), name: name.trim(), phone: phone.replace(/\D/g, '') };
        s.workers.push(nw); await saveSettings();
        ret = $('#wRet', sheet).value || ret; pick = nw.id; sheet.innerHTML = paint(); return;
      }
      if (e.target.closest('[data-cancel]')) { ov._onClose = null; closeSheet(); resolve(false); return; }
      const g = e.target.closest('[data-go]');
      if (g && pick) {
        o.workerId = pick; o.workerDue = $('#wRet', sheet).value || ret;
        const worker = s.workers.find(x => x.id === pick);
        setStatus(o, 'worker', `Given to ${worker?.name || ''}, return by ${prettyDate(o.workerDue)}`);
        o.location = 'With ' + (worker?.name || 'worker');
        if (g.dataset.go === 'wa') {
          if (worker?.phone) openWhatsApp(s, worker.phone, workerText(o, worker, s));
          else toast('No phone saved for this worker');
        }
        ov._onClose = null; closeSheet();
        await saveOrder(o);
        toast(`No. ${o.no} given to ${worker?.name}. Tap “Share job card” to send designs.`);
        resolve(true);
      }
    });
  });
}
