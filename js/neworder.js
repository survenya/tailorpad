// New order / edit order: 3 simple steps — Customer → Dresses → Delivery & payment.
import { db, uid, saveImage, deleteImage, loadImage } from './db.js';
import { GARMENTS, G, CATS, FIT_SOURCES } from './garments.js';
import { esc, rupees, $, toast, keypad, askAmount, pickPhotos, viewImage, openSheet, closeSheet, confirmSheet, todayStr, prettyDate, fmtNum, daysUntil } from './ui.js';
import { openSketch } from './sketch.js';
import { state, mount, go, priceFor, findFamilyByPhone, getFamily, saveFamily, newFamily, newMember, normPhone, getOrder, saveOrder, takeOrderNo, setStatus, addPayment, paymentSheet } from './core.js';
import { totals, itemTitle } from './share.js';

const RELATIONS = ['Self', 'Wife', 'Husband', 'Son', 'Daughter', 'Mother', 'Father', 'Sister', 'Brother', 'Other'];

let saveTimer;
function persistDraft() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => db.setKV('draft', state.draft), 400);
}

function freshDraft() {
  return {
    editingId: null, step: 1, phone: '', family: null, isNewFamily: false, noPhone: false,
    newName: '', newCat: 'women', activeMemberId: null, items: [],
    dueDate: todayStr(state.settings.defaultDays || 7), urgent: false, discount: 0,
    advance: { kind: 'none', amount: 0, mode: 'upi' }, notes: '', newImages: [], removedImages: [],
  };
}

export async function startNew(params) {
  if (params.get('family')) {
    const fam = await getFamily(params.get('family'));
    if (fam) {
      state.draft = freshDraft();
      state.draft.family = fam; state.draft.phone = fam.phone;
      state.draft.activeMemberId = params.get('member') || fam.members[0]?.id;
      state.draft.step = 2;
      persistDraft();
      history.replaceState(null, '', '#/new');
    }
  }
  if (!state.draft) state.draft = (await db.getKV('draft', null)) || freshDraft();
  render();
}

export async function startEdit(orderId) {
  const o = await getOrder(orderId);
  if (!o) return go('#/orders');
  const fam = await getFamily(o.familyId);
  const d = freshDraft();
  Object.assign(d, {
    editingId: o.id, step: 2, phone: o.phone, family: fam || newFamily(o.phone, o.customerName),
    items: JSON.parse(JSON.stringify(o.items)), dueDate: o.dueDate, urgent: !!o.urgent,
    discount: o.discount || 0, notes: o.notes || '', activeMemberId: o.items[0]?.memberId,
  });
  state.draft = d;
  persistDraft();
  history.replaceState(null, '', '#/new');
  render();
}

const member = (d, id) => d.family?.members.find(m => m.id === id);

// ---------------- Rendering ----------------
function stepsBar(step) {
  const names = ['Customer', 'Dresses & sizes', 'Delivery & payment'];
  return `<div class="steps">${names.map((n, i) => `<div class="step ${i + 1 === step ? 'on' : i + 1 < step ? 'done' : ''}"><span class="sn">${i + 1 < step ? '✓' : i + 1}</span>${n}</div>`).join('')}</div>`;
}

function render(keepScroll = false) {
  const d = state.draft;
  const title = d.editingId ? 'Edit order' : 'New order';
  let body = '';
  if (d.step === 1) body = step1(d);
  if (d.step === 2) body = step2(d);
  if (d.step === 3) body = step3(d);
  mount(`
    <div class="page-head"><h1>${title}</h1>
      <button class="btn btn-sm btn-ghost" data-act="discard">${d.editingId ? 'Cancel edit' : 'Start over'}</button></div>
    ${stepsBar(d.step)}
    ${body}
  `, handlers, { keepScroll, onInput });
}

// ---- Step 1: customer ----
function step1(d) {
  return `
    <div class="card">
      <div class="field"><label>Customer mobile number</label>
        <input class="input big" data-in="phone" type="tel" inputmode="numeric" autocomplete="off" maxlength="14" placeholder="98765 43210" value="${esc(d.phone)}">
      </div>
      <div id="cust-zone" style="margin-top:16px">${custZone(d)}</div>
    </div>
    <div class="wizard-foot"><span class="spacer"></span>
      <button class="btn btn-lg btn-primary" data-act="next1" id="next1" ${canNext1(d) ? '' : 'disabled'}>Next: add dresses ›</button>
    </div>`;
}

function canNext1(d) {
  if (d.family && !d.isNewFamily) return true;
  return (d.isNewFamily || d.noPhone) && d.newName.trim().length > 0;
}

function custZone(d) {
  if (d.family && !d.isNewFamily) {
    const f = d.family;
    return `
      <div class="row"><span class="badge b-ready">Old customer</span><h2>${esc(f.name)}</h2><span class="muted">${f.members.length} in family</span></div>
      <div class="section-label">Family members (sizes saved under this number)</div>
      <div class="chips">${f.members.map(m => memberPill(m, false)).join('')}
        <button class="member-pill" data-act="addMember"><span class="mn">＋ Add member</span><span class="mc">wife, son, daughter…</span></button></div>`;
  }
  if (d.isNewFamily || d.noPhone) {
    return `
      <div class="row" style="margin-bottom:12px"><span class="badge b-warn">New customer</span>
        <span class="muted">${d.noPhone ? 'No phone number' : 'This number is not saved yet'}</span></div>
      <div class="grid-2">
        <div class="field"><label>Customer name</label><input class="input" data-in="newName" value="${esc(d.newName)}" placeholder="Name" autocomplete="off"></div>
        <div class="field"><label>Who is it?</label>${catSeg(d.newCat, 'newCat')}</div>
      </div>`;
  }
  return `<p class="muted">Type the 10-digit number. Old customers and their family's sizes come up by themselves.</p>
    <button class="btn btn-sm btn-ghost" data-act="noPhone">Customer has no phone number</button>`;
}

function catSeg(val, act) {
  return `<div class="seg">${CATS.map(c => `<button class="${c.key === val ? 'on' : ''}" data-act="${act}" data-v="${c.key}">${c.label}</button>`).join('')}</div>`;
}

function memberPill(m, on, act = '') {
  const saved = Object.keys(m.measurements || {}).map(k => G[k]?.name).filter(Boolean);
  return `<button class="member-pill ${on ? 'on' : ''}" ${act ? `data-act="${act}" data-id="${m.id}"` : ''}>
    <span class="mn">${esc(m.name)}</span>
    <span class="mc">${esc(m.relation || '')} · ${CATS.find(c => c.key === m.category)?.label || ''}${saved.length ? ' · ' + saved.length + ' size' + (saved.length > 1 ? 's' : '') : ''}</span></button>`;
}

// ---- Step 2: dresses ----
function step2(d) {
  const f = d.family;
  const active = member(d, d.activeMemberId) || f.members[0];
  const cat = active?.category || 'women';
  const tiles = [...GARMENTS].sort((a, b) => (b.cats.includes(cat) ? 1 : 0) - (a.cats.includes(cat) ? 1 : 0));
  return `
    <div class="card">
      <div class="row"><strong>${esc(f.name)}</strong><span class="muted">${esc(f.phone || '')}</span></div>
      <div class="section-label" style="margin-top:14px">Who is this dress for?</div>
      <div class="chips">${f.members.map(m => memberPill(m, m.id === active?.id, 'pickMember')).join('')}
        <button class="member-pill" data-act="addMember"><span class="mn">＋ Add member</span><span class="mc">same phone number</span></button></div>
      <div class="section-label">Add a dress for ${esc(active?.name || '')}</div>
      <div class="tiles">${tiles.map(g => `<button class="tile" data-act="addItem" data-g="${g.key}" style="${g.cats.includes(cat) ? '' : 'opacity:.6'}">
        <span class="ic">${g.icon}</span><span class="tn">${esc(g.name)}</span></button>`).join('')}</div>
    </div>
    <div class="section-label">${d.items.length ? `On this bill (${d.items.length})` : 'Nothing added yet'}</div>
    ${d.items.map((it, i) => itemCard(d, it, i)).join('')}
    <div class="wizard-foot">
      <button class="btn btn-lg" data-act="back">‹ Back</button>
      <span class="spacer"></span>
      <span class="money" style="font-size:1.3rem">${rupees(totals(d).subtotal)}</span>
      <button class="btn btn-lg btn-primary" data-act="next2" ${d.items.length ? '' : 'disabled'}>Next: delivery ›</button>
    </div>`;
}

function itemCard(d, it, idx) {
  const g = G[it.garment];
  const f = d.family;
  const fields = g.fields;
  const fitOpts = FIT_SOURCES.filter(s => fields.length || s.key !== 'measure');
  let fit = '';
  if (it.fitSource === 'measure' && fields.length) {
    fit = `
      ${it.fromSaved ? `<div class="small" style="color:var(--blue);margin-bottom:8px">Blue = saved size from ${new Date(it.fromSaved).toLocaleDateString('en-IN')}. Tap any box to change it.</div>` : ''}
      <div class="mgrid">${fields.map(([k, l], fi) => {
        const v = it.measurements?.[k];
        const prev = it.prev?.[k];
        const same = prev != null && prev !== '' && String(prev) === String(v);
        return `<button class="mcell ${same ? 'prev' : ''}" data-act="measure" data-id="${it.id}" data-i="${fi}">
          <div class="ml">${esc(l)}</div><div class="mv ${v === '' || v == null ? 'empty-v' : ''}">${v === '' || v == null ? '—' : fmtNum(v)}</div></button>`;
      }).join('')}</div>`;
  } else if (it.fitSource === 'sample') {
    fit = `<div class="banner">👕 Customer gave an old dress for size. Keep it with the cloth and tick “returned” at delivery.
      <br><span class="small muted">Tip: take a photo of the old dress below so the worker knows which one it is.</span></div>`;
  }
  const opts = g.options.map(([k, l, choices]) => `
    <div class="opt-group"><div class="ol">${esc(l)}</div>
      ${choices.length ? `<div class="chips">${choices.map(c => `<button class="chip ${it.options?.[k] === c ? 'on' : ''}" data-act="opt" data-id="${it.id}" data-k="${k}" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>`
        : `<input class="input" data-in="optText" data-id="${it.id}" data-k="${k}" value="${esc(it.options?.[k] || '')}" placeholder="${esc(l)}">`}
    </div>`).join('');
  const tplFor = ['chudiBottom', 'pant', 'uniBottom', 'lehenga'].includes(it.garment) ? 'pant' : (['saree', 'alteration', 'other'].includes(it.garment) ? 'lines' : 'top');
  return `
    <div class="item-card" id="item-${it.id}">
      <div class="item-head">
        <span class="ic">${g.icon}</span>
        <div>
          ${it.garment === 'other' ? `<input class="input" style="min-height:46px" data-in="customName" data-id="${it.id}" value="${esc(it.customName || '')}" placeholder="What dress?">` : `<div class="nm">${idx + 1}. ${esc(g.name)}</div>`}
          <div class="muted small">for ${esc(it.memberName || '')}</div>
        </div>
        <span class="spacer"></span>
        <div class="stepper"><button data-act="qty" data-id="${it.id}" data-v="-1">−</button><span>${it.qty}</span><button data-act="qty" data-id="${it.id}" data-v="1">＋</button></div>
        <button class="tap-field" style="min-width:120px" data-act="price" data-id="${it.id}"><span class="muted small">₹/pc&nbsp;</span><b>${rupees(it.price)}</b></button>
        <button class="btn btn-sm btn-danger" data-act="removeItem" data-id="${it.id}">Remove</button>
      </div>
      ${f.members.length > 1 ? `<div class="chips" style="margin-top:12px">${f.members.map(m => `<button class="chip ${m.id === it.memberId ? 'on' : ''}" data-act="itemMember" data-id="${it.id}" data-m="${m.id}">${esc(m.name)}</button>`).join('')}</div>` : ''}
      <hr class="sep">
      <div class="row" style="margin-bottom:12px"><strong>Size</strong>
        <div class="seg">${fitOpts.map(s => `<button class="${it.fitSource === s.key ? 'on' : ''}" data-act="fit" data-id="${it.id}" data-v="${s.key}">${s.icon} ${s.label}</button>`).join('')}</div>
        ${it.fitSource === 'measure' && fields.length ? `<button class="btn btn-sm" data-act="measure" data-id="${it.id}" data-i="${Math.max(0, fields.findIndex(([k]) => it.measurements?.[k] === '' || it.measurements?.[k] == null))}">📏 Enter sizes one by one</button>` : ''}
      </div>
      ${fit}
      ${opts ? `<hr class="sep"><strong>Style</strong>${opts}` : ''}
      <hr class="sep">
      <strong>Design, photos & cloth</strong>
      <div class="thumbs" style="margin-top:10px">
        ${it.sketch ? `<div class="thumb sketch-thumb"><img data-img="${it.sketch}" data-act="sketch" data-id="${it.id}" data-tpl="${tplFor}"><button class="x" data-act="rmImg" data-id="${it.id}" data-kind="sketch">✕</button></div>`
          : `<button class="thumb-add sketch-thumb" data-act="sketch" data-id="${it.id}" data-tpl="${tplFor}">✏️<br>Draw design<br>(neck, sleeve…)</button>`}
        ${(it.photos || []).map((p, pi) => `<div class="thumb"><img data-img="${p}" data-act="viewImg"><button class="x" data-act="rmImg" data-id="${it.id}" data-kind="photo" data-pi="${pi}">✕</button></div>`).join('')}
        <button class="thumb-add" data-act="photo" data-id="${it.id}">📷<br>Reference<br>photo</button>
        ${it.clothPhoto ? `<div class="thumb"><img data-img="${it.clothPhoto}" data-act="viewImg"><button class="x" data-act="rmImg" data-id="${it.id}" data-kind="cloth">✕</button></div>`
          : `<button class="thumb-add" data-act="cloth" data-id="${it.id}">🧵<br>Cloth<br>photo</button>`}
      </div>
      <div class="field" style="margin-top:12px"><label>Notes for worker</label>
        <textarea class="input" data-in="notes" data-id="${it.id}" rows="2" placeholder="e.g. lining from customer's cloth, 2 inch margin…">${esc(it.notes || '')}</textarea></div>
    </div>`;
}

// ---- Step 3: delivery & payment ----
function step3(d) {
  const t = totals(d);
  const adv = advanceAmount(d, t);
  const days = [2, 3, 5, 7, 10, 15];
  return `
    <div class="grid-2">
      <div class="card">
        <h2>Delivery date</h2>
        <div class="chips" style="margin-top:12px">
          ${days.map(n => { const ds = todayStr(n); return `<button class="chip ${d.dueDate === ds ? 'on' : ''}" data-act="due" data-v="${ds}">${n} days · ${prettyDate(ds)}</button>`; }).join('')}
        </div>
        <div class="field" style="margin-top:14px"><label>Or pick a date</label>
          <input class="input" type="date" data-in="dueDate" value="${esc(d.dueDate)}" min="${todayStr(0)}"></div>
        <div class="row" style="margin-top:14px">
          <button class="chip ${d.urgent ? 'on' : ''}" data-act="urgent">🔥 Urgent order</button>
          <span class="muted small">Worker must return by ${prettyDate(workerDue(d))}</span>
        </div>
        <div class="field" style="margin-top:16px"><label>Order note (optional)</label>
          <textarea class="input" data-in="orderNotes" rows="2" placeholder="e.g. function on Sunday">${esc(d.notes)}</textarea></div>
      </div>
      <div class="card">
        <h2>Bill</h2>
        <div class="totals" style="margin-top:12px">
          ${d.items.map(it => `<span>${esc(itemTitle(it))} × ${it.qty} <span class="muted small">${esc(it.memberName || '')}</span></span><span class="money">${rupees(it.qty * it.price)}</span>`).join('')}
          <span>Discount</span><button class="btn btn-sm" data-act="discount">${t.discount ? '-' + rupees(t.discount) : 'Add'}</button>
          <span class="g">Total</span><span class="g money">${rupees(t.total)}</span>
        </div>
        <hr class="sep">
        <h3>Advance payment now</h3>
        <div class="chips" style="margin-top:10px">
          <button class="chip ${d.advance.kind === 'none' ? 'on' : ''}" data-act="adv" data-v="none">No advance</button>
          <button class="chip ${d.advance.kind === 'half' ? 'on' : ''}" data-act="adv" data-v="half">Half ${rupees(Math.round(t.total / 2))}</button>
          <button class="chip ${d.advance.kind === 'full' ? 'on' : ''}" data-act="adv" data-v="full">Full ${rupees(t.total)}</button>
          <button class="chip ${d.advance.kind === 'other' ? 'on' : ''}" data-act="adv" data-v="other">${d.advance.kind === 'other' ? rupees(d.advance.amount) : 'Other amount'}</button>
        </div>
        ${adv > 0 ? `
          <div class="row" style="margin-top:12px">
            <div class="seg"><button class="${d.advance.mode === 'upi' ? 'on' : ''}" data-act="advMode" data-v="upi">UPI</button><button class="${d.advance.mode === 'cash' ? 'on' : ''}" data-act="advMode" data-v="cash">Cash</button></div>
            ${d.advance.mode === 'upi' ? `<button class="btn btn-sm" data-act="advQR">Show QR for ${rupees(adv)}</button>` : ''}
          </div>` : ''}
        <div class="totals" style="margin-top:14px">
          <span>Balance at delivery</span><span class="g money" style="color:var(--bad)">${rupees(Math.max(0, t.total - adv))}</span>
        </div>
      </div>
    </div>
    <div class="wizard-foot">
      <button class="btn btn-lg" data-act="back">‹ Back</button>
      <span class="spacer"></span>
      <button class="btn btn-lg btn-primary" data-act="save">${d.editingId ? 'Save changes' : '✓ Save order'}</button>
    </div>`;
}

function advanceAmount(d, t = totals(d)) {
  if (d.editingId) return 0;
  const a = d.advance;
  if (a.kind === 'half') return Math.round(t.total / 2);
  if (a.kind === 'full') return t.total;
  if (a.kind === 'other') return Math.min(t.total, a.amount || 0);
  return 0;
}
function workerDue(d) {
  const buf = state.settings.workerBufferDays ?? 1;
  const n = daysUntil(d.dueDate);
  return todayStr(Math.max(0, (n ?? 0) - buf));
}

// ---------------- Item helpers ----------------
function applySaved(d, it) {
  const m = member(d, it.memberId);
  const saved = m?.measurements?.[it.garment];
  it.prev = saved ? { ...saved.values } : null;
  if (saved) { it.measurements = { ...saved.values }; it.fromSaved = saved.updatedAt; }
  else { it.measurements = {}; it.fromSaved = null; }
}
const findItem = (id) => state.draft.items.find(i => i.id === id);

// ---------------- Events ----------------
async function onInput(el, e) {
  const d = state.draft; if (!d) return;
  const k = el.dataset.in; if (!k) return;
  if (k === 'phone') {
    if (d.step !== 1) return;
    const digits = el.value.replace(/\D/g, '');
    d.phone = digits;
    if (normPhone(digits).length === 10) {
      const fam = await findFamilyByPhone(digits);
      d.family = fam; d.isNewFamily = !fam; d.noPhone = false;
      if (fam) { d.activeMemberId = fam.members[0]?.id; toast(`Welcome back, ${fam.name}`); }
    } else if (d.family || d.isNewFamily) {
      d.family = null; d.isNewFamily = false;
    }
    if (d.step !== 1 || !$('#cust-zone')) return; // screen already moved on
    $('#cust-zone').innerHTML = custZone(d);
    $('#next1').disabled = !canNext1(d);
  } else if (k === 'newName') {
    d.newName = el.value; if ($('#next1')) $('#next1').disabled = !canNext1(d);
  } else if (k === 'notes' || k === 'customName') {
    const it = findItem(el.dataset.id); if (it) it[k] = el.value;
  } else if (k === 'optText') {
    const it = findItem(el.dataset.id); if (it) { it.options = it.options || {}; it.options[el.dataset.k] = el.value; }
  } else if (k === 'dueDate') {
    if (e.type === 'change' && el.value) { d.dueDate = el.value; render(true); }
  } else if (k === 'orderNotes') {
    d.notes = el.value;
  }
  persistDraft();
}

const handlers = {
  async discard() {
    const d = state.draft;
    if ((d.items.length || d.phone) && !(await confirmSheet(d.editingId ? 'Cancel edit?' : 'Start over?', 'Everything typed on this screen will be cleared.', 'Yes, clear', true))) return;
    for (const id of d.newImages || []) await deleteImage(id);
    const wasEdit = d.editingId;
    state.draft = null; await db.setKV('draft', null);
    if (wasEdit) go('#/order/' + wasEdit); else { state.draft = freshDraft(); render(); }
  },
  noPhone() { const d = state.draft; d.noPhone = true; d.isNewFamily = true; $('#cust-zone').innerHTML = custZone(d); },
  newCat(el) { state.draft.newCat = el.dataset.v; $('#cust-zone').innerHTML = custZone(state.draft); $('#next1').disabled = !canNext1(state.draft); },
  next1() {
    const d = state.draft;
    if (d.isNewFamily || d.noPhone) {
      d.family = newFamily(d.noPhone ? '' : d.phone, d.newName.trim());
      const m = newMember(d.newName.trim(), d.newCat, 'Self');
      d.family.members.push(m);
      d.activeMemberId = m.id;
      d.isNewFamily = false; d.noPhone = false;
    }
    if (!d.family.members.length) { const m = newMember(d.family.name || 'Customer', 'women'); d.family.members.push(m); }
    if (!member(d, d.activeMemberId)) d.activeMemberId = d.family.members[0].id;
    d.step = 2; persistDraft(); render();
  },
  addMember() { addMemberSheet(); },
  pickMember(el) { state.draft.activeMemberId = el.dataset.id; persistDraft(); render(true); },
  addItem(el) {
    const d = state.draft;
    const g = G[el.dataset.g];
    const m = member(d, d.activeMemberId) || d.family.members[0];
    const it = {
      id: uid('it_'), garment: g.key, customName: '', memberId: m.id, memberName: m.name,
      qty: 1, price: priceFor(g.key), fitSource: g.fields.length ? 'measure' : 'none',
      measurements: {}, options: {}, notes: '', sketch: null, photos: [], clothPhoto: null,
    };
    applySaved(d, it);
    d.items.push(it); persistDraft(); render(true);
    setTimeout(() => document.getElementById('item-' + it.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    toast(it.fromSaved ? `${g.name} added — saved size filled in` : `${g.name} added for ${m.name}`);
  },
  removeItem: async (el) => {
    const d = state.draft; const it = findItem(el.dataset.id);
    if (!(await confirmSheet('Remove this dress?', esc(G[it.garment].name) + ' will be taken off the bill.', 'Remove', true))) return;
    d.items = d.items.filter(x => x !== it); persistDraft(); render(true);
  },
  itemMember(el) {
    const d = state.draft; const it = findItem(el.dataset.id); const m = member(d, el.dataset.m);
    it.memberId = m.id; it.memberName = m.name; applySaved(d, it); persistDraft(); render(true);
  },
  qty(el) { const it = findItem(el.dataset.id); it.qty = Math.max(1, it.qty + Number(el.dataset.v)); persistDraft(); render(true); },
  async price(el) {
    const it = findItem(el.dataset.id);
    const v = await askAmount(`Price per piece — ${G[it.garment].name}`, it.price);
    if (v != null) { it.price = v; persistDraft(); }
    render(true);
  },
  fit(el) { const it = findItem(el.dataset.id); it.fitSource = el.dataset.v; persistDraft(); render(true); },
  measure(el) {
    const it = findItem(el.dataset.id); const g = G[it.garment];
    const fields = g.fields.map(([k, l]) => ({ k, label: l, value: it.measurements?.[k] ?? '', prev: it.prev?.[k] }));
    keypad({
      fields, start: Number(el.dataset.i) || 0, title: `${g.name} · ${it.memberName}`,
      onChange: (i, v) => { it.measurements[fields[i].k] = v; },
      onClose: () => { persistDraft(); render(true); },
    });
  },
  opt(el) {
    const it = findItem(el.dataset.id); it.options = it.options || {};
    it.options[el.dataset.k] = it.options[el.dataset.k] === el.dataset.v ? '' : el.dataset.v;
    persistDraft(); render(true);
  },
  async sketch(el) {
    const d = state.draft; const it = findItem(el.dataset.id);
    const existing = it.sketch ? await loadImage(it.sketch) : null;
    const img = await openSketch({ title: `${G[it.garment].name} — ${it.memberName}`, existing, template: el.dataset.tpl });
    if (img) {
      const old = it.sketch;
      it.sketch = await saveImage(img); d.newImages.push(it.sketch);
      if (old) dropImage(d, old);
      persistDraft();
    }
    render(true);
  },
  async photo(el) {
    const d = state.draft; const it = findItem(el.dataset.id);
    const imgs = await pickPhotos({ multiple: true });
    for (const im of imgs) { const id = await saveImage(im); d.newImages.push(id); it.photos.push(id); }
    persistDraft(); render(true);
  },
  async cloth(el) {
    const d = state.draft; const it = findItem(el.dataset.id);
    const [im] = await pickPhotos({ multiple: false, maxSide: 900 });
    if (im) { it.clothPhoto = await saveImage(im); d.newImages.push(it.clothPhoto); persistDraft(); }
    render(true);
  },
  rmImg(el) {
    const d = state.draft; const it = findItem(el.dataset.id); const kind = el.dataset.kind;
    if (kind === 'sketch') { dropImage(d, it.sketch); it.sketch = null; }
    if (kind === 'cloth') { dropImage(d, it.clothPhoto); it.clothPhoto = null; }
    if (kind === 'photo') { const [id] = it.photos.splice(Number(el.dataset.pi), 1); dropImage(d, id); }
    persistDraft(); render(true);
  },
  viewImg(el) { if (el.src) viewImage(el.src); },
  back() { state.draft.step = Math.max(1, state.draft.step - 1); persistDraft(); render(); },
  next2() {
    const d = state.draft;
    const missing = d.items.filter(it => it.fitSource === 'measure' && G[it.garment].fields.length && !Object.values(it.measurements || {}).some(v => v !== '' && v != null));
    if (missing.length) toast(`Note: no sizes entered for ${missing.map(i => G[i.garment].name).join(', ')}`);
    d.step = 3; persistDraft(); render();
  },
  due(el) { state.draft.dueDate = el.dataset.v; persistDraft(); render(true); },
  urgent() { state.draft.urgent = !state.draft.urgent; persistDraft(); render(true); },
  async discount() {
    const v = await askAmount('Discount (₹)', state.draft.discount || '');
    state.draft.discount = v || 0; persistDraft(); render(true);
  },
  async adv(el) {
    const d = state.draft;
    if (el.dataset.v === 'other') {
      const v = await askAmount('Advance amount (₹)', d.advance.amount || '');
      if (v == null || v <= 0) { render(true); return; }
      d.advance.amount = v;
    }
    d.advance.kind = el.dataset.v; persistDraft(); render(true);
  },
  advMode(el) { state.draft.advance.mode = el.dataset.v; persistDraft(); render(true); },
  async advQR() {
    const d = state.draft;
    const r = await paymentSheet(advanceAmount(d), 'Advance');
    if (r) { d.advance.mode = r; d.advance.confirmed = true; persistDraft(); render(true); toast('Advance noted — tap Save order'); }
  },
  save: () => saveDraftAsOrder(),
};

function dropImage(d, id) {
  if (!id) return;
  if (d.newImages.includes(id)) { deleteImage(id); d.newImages = d.newImages.filter(x => x !== id); }
  else d.removedImages.push(id);
}

function addMemberSheet() {
  const d = state.draft;
  let cat = 'women', rel = 'Wife';
  const sheet = openSheet(`
    <div class="sheet-head"><h2>Add family member</h2></div>
    <p class="muted small">Saved under ${esc(d.family?.phone || d.phone || 'this customer')} — no separate registration needed.</p>
    <div class="stack">
      <div class="field"><label>Name</label><input class="input" id="mName" placeholder="Name" autocomplete="off"></div>
      <div class="field"><label>Men / Women / Kids</label><div id="mCat">${catSeg(cat, 'c')}</div></div>
      <div class="field"><label>Relation</label><div class="chips" id="mRel">${RELATIONS.map(r => `<button class="chip ${r === rel ? 'on' : ''}" data-rel="${r}">${r}</button>`).join('')}</div></div>
    </div>
    <div class="sheet-foot"><button class="btn" data-r="0">Cancel</button><button class="btn btn-primary" data-r="1">Add</button></div>`);
  setTimeout(() => $('#mName', sheet).focus(), 50);
  sheet.addEventListener('click', e => {
    const c = e.target.closest('[data-act="c"]');
    if (c) { cat = c.dataset.v; $('#mCat', sheet).innerHTML = catSeg(cat, 'c'); if (cat === 'kids' && rel === 'Wife') rel = 'Son'; return; }
    const r = e.target.closest('[data-rel]');
    if (r) { rel = r.dataset.rel; sheet.querySelectorAll('[data-rel]').forEach(x => x.classList.toggle('on', x === r)); return; }
    const b = e.target.closest('[data-r]'); if (!b) return;
    if (b.dataset.r === '1') {
      const name = $('#mName', sheet).value.trim();
      if (!name) { toast('Type a name'); return; }
      const m = newMember(name, cat, rel);
      d.family.members.push(m);
      d.activeMemberId = m.id;
      persistDraft();
    }
    closeSheet(); render(true);
  });
}

async function saveDraftAsOrder() {
  const d = state.draft;
  const t = totals(d);
  const fam = d.family;
  // 1. Remember sizes for next time (per family member, per dress type)
  for (const it of d.items) {
    const m = member(d, it.memberId);
    if (m) it.memberName = m.name;
    if (m && it.fitSource === 'measure') {
      const vals = Object.fromEntries(Object.entries(it.measurements || {}).filter(([, v]) => v !== '' && v != null));
      if (Object.keys(vals).length) m.measurements[it.garment] = { values: vals, updatedAt: Date.now() };
    }
  }
  if (!fam.name) fam.name = fam.members[0]?.name || 'Customer';
  await saveFamily(fam);

  const items = d.items.map(({ prev, fromSaved, ...rest }) => rest);
  let o;
  if (d.editingId) {
    o = await getOrder(d.editingId);
    Object.assign(o, { items, dueDate: d.dueDate, workerDue: workerDue(d), urgent: d.urgent, discount: d.discount, notes: d.notes, familyId: fam.id, phone: fam.phone, customerName: fam.name });
    o.history.push({ status: 'edited', at: Date.now(), note: 'Order changed' });
  } else {
    o = {
      id: uid('ord_'), no: await takeOrderNo(), familyId: fam.id, phone: fam.phone, customerName: fam.name,
      createdAt: Date.now(), dueDate: d.dueDate, workerDue: workerDue(d), urgent: d.urgent,
      items, discount: d.discount, notes: d.notes, payments: [], history: [],
      status: 'received', location: state.settings.racks[0] || '', workerId: null, sampleReturned: false,
    };
    setStatus(o, 'received', 'Order taken');
    const adv = advanceAmount(d, t);
    if (adv > 0) addPayment(o, adv, d.advance.mode, 'Advance');
  }
  await saveOrder(o);
  for (const id of d.removedImages || []) await deleteImage(id);
  state.draft = null; await db.setKV('draft', null);
  go('#/order/' + o.id + (d.editingId ? '' : '?new=1'));
}
