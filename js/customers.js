// Customers: one phone number = one family. Each member keeps sizes per dress type.
import { G, GARMENTS, CATS } from './garments.js';
import { esc, rupees, toast, keypad, fmtNum, openSheet, closeSheet, confirmSheet, prettyDate } from './ui.js';
import { state, mount, go, getFamilies, getFamily, saveFamily, newFamily, newMember, normPhone, findFamilyByPhone, getOrders, STATUS, askText } from './core.js';
import { db } from './db.js';
import { totals } from './share.js';
import { itemsSummary } from './orders.js';

let query = '';

export async function renderCustomers() {
  const fams = await getFamilies();
  const orders = await getOrders();
  const count = {};
  orders.forEach(o => { count[o.familyId] = (count[o.familyId] || 0) + 1; });
  const q = query.toLowerCase().trim();
  const list = fams.filter(f => !q || (f.name || '').toLowerCase().includes(q) || (f.phone || '').includes(q)
      || f.members.some(m => m.name.toLowerCase().includes(q)))
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  mount(`
    <div class="page-head"><h1>Customers</h1>
      <div class="row"><input class="input" style="width:300px" data-q placeholder="🔍 Name or phone" value="${esc(query)}">
        <button class="btn btn-primary" data-act="add">＋ Add customer</button></div></div>
    <p class="muted" style="margin-top:-8px">${fams.length} families · ${fams.reduce((s, f) => s + f.members.length, 0)} people with saved sizes</p>
    <div class="list">${list.slice(0, 300).map(f => `
      <div class="list-row" data-act="open" data-id="${f.id}">
        <div class="main"><div class="t">${esc(f.name)}</div>
          <div class="s">${esc(f.phone || 'no phone')} · ${f.members.map(m => esc(m.name)).join(', ')}</div></div>
        <span class="badge b-delivered">${count[f.id] || 0} orders</span></div>`).join('') || '<div class="empty">No customers yet. They are added when you take an order.</div>'}
    </div>`, {
    open: (el) => go('#/customer/' + el.dataset.id),
    add: addCustomer,
  }, {
    onInput: (el) => {
      if (!el.matches('[data-q]')) return;
      query = el.value;
      clearTimeout(renderCustomers._t);
      renderCustomers._t = setTimeout(async () => {
        await renderCustomers();
        const inp = document.querySelector('[data-q]');
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
      }, 250);
    },
  });
}

async function addCustomer() {
  const phone = await askText('Mobile number', '', { type: 'tel', placeholder: '10 digits' });
  if (phone == null) return;
  const existing = await findFamilyByPhone(phone);
  if (existing) { toast('Already saved — opening'); return go('#/customer/' + existing.id); }
  const name = await askText('Name');
  if (!name) return;
  const f = newFamily(phone, name.trim());
  f.members.push(newMember(name.trim(), 'women', 'Self'));
  await saveFamily(f);
  go('#/customer/' + f.id);
}

export async function renderCustomer(id) {
  const f = await getFamily(id);
  if (!f) return go('#/customers');
  const orders = (await getOrders()).filter(o => o.familyId === id).sort((a, b) => b.createdAt - a.createdAt);
  const due = orders.reduce((s, o) => s + totals(o).balance, 0);
  mount(`
    <div class="page-head">
      <div class="row"><button class="btn btn-sm" data-act="back">‹ Customers</button>
        <div><h1>${esc(f.name)}</h1><div class="muted">${esc(f.phone || 'no phone')}${f.address ? ' · ' + esc(f.address) : ''}</div></div></div>
      <div class="row">
        <button class="btn btn-sm" data-act="editInfo">✎ Edit details</button>
        <a class="btn btn-primary" href="#/new?family=${f.id}">＋ New order</a>
      </div>
    </div>
    ${due > 0 ? `<div class="banner">Balance pending across orders: <b>${rupees(due)}</b></div>` : ''}
    <div class="section-label">Family members & saved sizes</div>
    <div class="stack">
      ${f.members.map(m => memberCard(f, m)).join('')}
      <button class="btn" data-act="addMember">＋ Add family member</button>
    </div>
    <div class="section-label">Orders (${orders.length})</div>
    <div class="list">${orders.map(o => `<div class="list-row" data-act="order" data-id="${o.id}"><span class="ordno">${o.no}</span>
      <div class="main"><div class="t">${esc(itemsSummary(o))}</div><div class="s">${new Date(o.createdAt).toLocaleDateString('en-IN')} · delivery ${prettyDate(o.dueDate)}</div></div>
      <span class="badge ${STATUS[o.status].badge}">${STATUS[o.status].label}</span></div>`).join('') || '<div class="empty">No orders yet</div>'}</div>
    <button class="btn btn-sm btn-danger" style="margin-top:20px" data-act="delFamily">Delete customer</button>
  `, {
    back: () => go('#/customers'),
    order: (el) => go('#/order/' + el.dataset.id),
    editInfo: () => editInfo(f),
    addMember: () => editMember(f, null),
    editMember: (el) => editMember(f, f.members.find(m => m.id === el.dataset.id)),
    editSize: (el) => editSize(f, el.dataset.m, el.dataset.g),
    addSize: (el) => pickGarment(f, el.dataset.m),
    newOrderFor: (el) => go(`#/new?family=${f.id}&member=${el.dataset.m}`),
    async delFamily() {
      if (orders.length) return toast('This customer has orders — delete those first');
      if (!(await confirmSheet('Delete customer?', `${esc(f.name)} and all saved sizes will be removed.`, 'Delete', true))) return;
      await db.del('families', f.id); go('#/customers');
    },
  }, { keepScroll: true });
}

function memberCard(f, m) {
  const sizes = Object.entries(m.measurements || {}).filter(([gk]) => G[gk]);
  return `<div class="card">
    <div class="card-title">
      <div><h2>${esc(m.name)}</h2><div class="small muted">${esc(m.relation || '')} · ${CATS.find(c => c.key === m.category)?.label || ''}</div></div>
      <div class="row"><button class="btn btn-sm" data-act="editMember" data-id="${m.id}">✎</button>
        <button class="btn btn-sm" data-act="newOrderFor" data-m="${m.id}">＋ Order</button></div></div>
    ${sizes.map(([gk, s]) => `<div class="mcell" style="margin-bottom:8px" data-act="editSize" data-m="${m.id}" data-g="${gk}">
      <div class="row"><b>${G[gk].icon} ${esc(G[gk].name)}</b><span class="small muted">updated ${new Date(s.updatedAt).toLocaleDateString('en-IN')}</span><span class="spacer"></span><span class="small" style="color:var(--accent)">tap to edit</span></div>
      <div class="small" style="margin-top:6px">${G[gk].fields.filter(([k]) => s.values[k] !== undefined).map(([k, l]) => `${esc(l)} <b>${fmtNum(s.values[k])}</b>`).join(' · ')}</div>
    </div>`).join('') || '<p class="muted small">No sizes saved yet. They save automatically when you take an order.</p>'}
    <button class="btn btn-sm" data-act="addSize" data-m="${m.id}">＋ Add size for a dress</button>
  </div>`;
}

function editSize(f, memberId, gk) {
  const m = f.members.find(x => x.id === memberId);
  const g = G[gk];
  const cur = m.measurements[gk]?.values || {};
  const fields = g.fields.map(([k, l]) => ({ k, label: l, value: cur[k] ?? '', prev: cur[k] }));
  keypad({
    fields, title: `${m.name} · ${g.name}`,
    onClose: async () => {
      const vals = Object.fromEntries(fields.filter(x => x.value !== '' && x.value != null).map(x => [x.k, x.value]));
      if (Object.keys(vals).length) m.measurements[gk] = { values: vals, updatedAt: Date.now() };
      else delete m.measurements[gk];
      await saveFamily(f); toast('Size saved'); renderCustomer(f.id);
    },
  });
}

function pickGarment(f, memberId) {
  const m = f.members.find(x => x.id === memberId);
  const list = GARMENTS.filter(g => g.fields.length);
  const sheet = openSheet(`<div class="sheet-head"><h2>Which dress? (${esc(m.name)})</h2></div>
    <div class="tiles">${list.map(g => `<button class="tile" data-g="${g.key}"><span class="ic">${g.icon}</span><span class="tn">${esc(g.name)}</span></button>`).join('')}</div>`, { cls: 'wide' });
  sheet.addEventListener('click', e => {
    const t = e.target.closest('[data-g]'); if (!t) return;
    closeSheet(); editSize(f, memberId, t.dataset.g);
  });
}

function editInfo(f) {
  const sheet = openSheet(`<div class="sheet-head"><h2>Customer details</h2></div>
    <div class="stack">
      <div class="field"><label>Family / customer name</label><input class="input" id="fName" value="${esc(f.name)}"></div>
      <div class="field"><label>Mobile number</label><input class="input" id="fPhone" type="tel" value="${esc(f.phone)}"></div>
      <div class="field"><label>Second number (optional)</label><input class="input" id="fAlt" type="tel" value="${esc(f.altPhone || '')}"></div>
      <div class="field"><label>Address / area</label><input class="input" id="fAddr" value="${esc(f.address || '')}"></div>
      <div class="field"><label>Notes</label><textarea class="input" id="fNotes">${esc(f.notes || '')}</textarea></div>
    </div>
    <div class="sheet-foot"><button class="btn" data-r="0">Cancel</button><button class="btn btn-primary" data-r="1">Save</button></div>`);
  sheet.addEventListener('click', async e => {
    const b = e.target.closest('[data-r]'); if (!b) return;
    if (b.dataset.r === '1') {
      const phone = normPhone(sheet.querySelector('#fPhone').value);
      const other = phone && phone !== f.phone ? await findFamilyByPhone(phone) : null;
      if (other && other.id !== f.id) { toast('That number belongs to ' + other.name); return; }
      Object.assign(f, { name: sheet.querySelector('#fName').value.trim() || f.name, phone, altPhone: normPhone(sheet.querySelector('#fAlt').value),
        address: sheet.querySelector('#fAddr').value, notes: sheet.querySelector('#fNotes').value });
      await saveFamily(f);
    }
    closeSheet(); renderCustomer(f.id);
  });
}

function editMember(f, m) {
  const isNew = !m;
  m = m || newMember('', 'women', 'Other');
  let cat = m.category;
  const seg = () => `<div class="seg">${CATS.map(c => `<button class="${c.key === cat ? 'on' : ''}" data-cat="${c.key}">${c.label}</button>`).join('')}</div>`;
  const sheet = openSheet(`<div class="sheet-head"><h2>${isNew ? 'Add family member' : 'Edit ' + esc(m.name)}</h2></div>
    <div class="stack">
      <div class="field"><label>Name</label><input class="input" id="mName" value="${esc(m.name)}"></div>
      <div class="field"><label>Relation</label><input class="input" id="mRel" value="${esc(m.relation || '')}" placeholder="Wife, son…"></div>
      <div class="field"><label>Men / Women / Kids</label><div id="mCat">${seg()}</div></div>
    </div>
    <div class="sheet-foot">${!isNew && f.members.length > 1 ? '<button class="btn btn-danger" data-r="del">Remove</button><span class="spacer"></span>' : ''}
      <button class="btn" data-r="0">Cancel</button><button class="btn btn-primary" data-r="1">Save</button></div>`);
  sheet.addEventListener('click', async e => {
    const c = e.target.closest('[data-cat]');
    if (c) { cat = c.dataset.cat; sheet.querySelector('#mCat').innerHTML = seg(); return; }
    const b = e.target.closest('[data-r]'); if (!b) return;
    if (b.dataset.r === '1') {
      const name = sheet.querySelector('#mName').value.trim();
      if (!name) { toast('Type a name'); return; }
      Object.assign(m, { name, relation: sheet.querySelector('#mRel').value.trim(), category: cat });
      if (isNew) f.members.push(m);
      await saveFamily(f);
    } else if (b.dataset.r === 'del') {
      f.members = f.members.filter(x => x.id !== m.id); await saveFamily(f);
    }
    closeSheet(); renderCustomer(f.id);
  });
}
