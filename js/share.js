// Bills, WhatsApp messages, UPI QR codes, worker job cards and printing.
import { G } from './garments.js';
import { esc, rupees, prettyDate, fmtNum, toast, dataUrlToFile } from './ui.js';

// ---------- Money ----------
export function totals(o) {
  const subtotal = (o.items || []).reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.price) || 0), 0);
  const discount = Number(o.discount) || 0;
  const total = Math.max(0, subtotal - discount);
  const paid = (o.payments || []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
  return { subtotal, discount, total, paid, balance: Math.max(0, total - paid) };
}

export const pieces = (o) => (o.items || []).reduce((s, it) => s + (Number(it.qty) || 0), 0);

export function itemTitle(it) {
  const g = G[it.garment];
  return (it.garment === 'other' && it.customName) ? it.customName : (g ? g.name : it.garment);
}

// ---------- UPI ----------
export function upiUrl(settings, amount, note) {
  if (!settings.upiId) return '';
  const p = new URLSearchParams({ pa: settings.upiId, pn: settings.upiName || settings.shopName || 'Tailor', cu: 'INR' });
  if (amount) p.set('am', Number(amount).toFixed(2));
  if (note) p.set('tn', note);
  return 'upi://pay?' + p.toString().replace(/\+/g, '%20');
}

function makeQR(text) {
  // global `qrcode` from vendor/qrcode.js
  const q = window.qrcode(0, 'M');
  q.addData(text);
  q.make();
  return q;
}
export function qrSvg(text) {
  return makeQR(text).createSvgTag({ cellSize: 6, margin: 2, scalable: true });
}
function drawQR(ctx, text, x, y, size) {
  const q = makeQR(text);
  const n = q.getModuleCount();
  const cell = size / n;
  ctx.fillStyle = '#fff'; ctx.fillRect(x - 8, y - 8, size + 16, size + 16);
  ctx.fillStyle = '#000';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (q.isDark(r, c)) ctx.fillRect(x + c * cell, y + r * cell, Math.ceil(cell), Math.ceil(cell));
  }
}

// ---------- WhatsApp ----------
export function waNumber(settings, phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  const cc = String(settings.countryCode || '91');
  return digits.length <= 10 ? cc + digits : digits;
}
export function openWhatsApp(settings, phone, text) {
  const n = waNumber(settings, phone);
  const url = `https://api.whatsapp.com/send?phone=${n}&text=${encodeURIComponent(text)}`;
  window.open(url, '_blank');
}

function measurementLines(it) {
  const g = G[it.garment];
  const out = [];
  if (it.fitSource === 'sample') out.push('Size: copy from OLD DRESS given by customer');
  if (g && it.measurements) {
    const m = g.fields.filter(([k]) => it.measurements[k] !== '' && it.measurements[k] != null)
      .map(([k, l]) => `${l}: ${fmtNum(it.measurements[k])}`);
    if (m.length) out.push(m.join(' | '));
  }
  if (g && it.options) {
    const o = g.options.filter(([k]) => it.options[k]).map(([k, l]) => `${l}: ${it.options[k]}`);
    if (o.length) out.push(o.join(' | '));
  }
  if (it.notes) out.push('Note: ' + it.notes);
  return out;
}

export function billText(o, settings) {
  const t = totals(o);
  const lines = [];
  lines.push(`*${settings.shopName || 'Tailor Shop'}*`);
  if (settings.shopPhone) lines.push(`Ph: ${settings.shopPhone}`);
  lines.push('');
  lines.push(`*No. ${o.no}*  (${pieces(o)} pcs)   Date: ${new Date(o.createdAt).toLocaleDateString('en-IN')}`);
  lines.push(`Customer: ${o.customerName}`);
  lines.push(`DL Date: *${prettyDate(o.dueDate)}*`);
  lines.push('');
  o.items.forEach((it, i) => {
    lines.push(`${i + 1}. ${itemTitle(it)}${it.memberName && it.memberName !== o.customerName ? ' (' + it.memberName + ')' : ''} × ${it.qty} = ${rupees(it.qty * it.price)}`);
  });
  lines.push('');
  if (t.discount) lines.push(`Discount: -${rupees(t.discount)}`);
  lines.push(`*Total: ${rupees(t.total)}*`);
  if (t.paid) lines.push(`Advance / paid: ${rupees(t.paid)}`);
  lines.push(`*Balance: ${rupees(t.balance)}*`);
  if (settings.upiId && t.balance > 0) { lines.push(''); lines.push(`Pay by UPI: ${settings.upiId}`); }
  lines.push('');
  lines.push(`Please show bill No. ${o.no} when collecting.`);
  if (settings.billFooter) lines.push(settings.billFooter);
  return lines.join('\n');
}

export function readyText(o, settings) {
  const t = totals(o);
  return [
    `Hello ${o.customerName},`,
    `Your order *No. ${o.no}* is *ready* at ${settings.shopName || 'our shop'}.`,
    t.balance > 0 ? `Balance to pay: *${rupees(t.balance)}*${settings.upiId ? ' (UPI: ' + settings.upiId + ')' : ''}` : 'Fully paid — thank you!',
    'Please come and collect it at your convenience.',
  ].join('\n');
}

export function workerText(o, worker, settings) {
  const lines = [`*JOB No. ${o.no}*  — ${settings.shopName || ''}`, `Give back by: *${prettyDate(o.workerDue || o.dueDate)}*`, ''];
  o.items.forEach((it, i) => {
    lines.push(`*${i + 1}. ${itemTitle(it)} × ${it.qty}*${it.memberName ? ' — ' + it.memberName : ''}`);
    measurementLines(it).forEach(l => lines.push('   ' + l));
    lines.push('');
  });
  if (o.notes) lines.push('Order note: ' + o.notes);
  return lines.join('\n');
}

export function ownerSummaryText(alerts, settings) {
  const lines = [`*${settings.shopName || 'Shop'} — today ${new Date().toLocaleDateString('en-IN')}*`];
  for (const a of alerts) {
    if (!a.orders.length) continue;
    lines.push('', `*${a.title} (${a.orders.length})*`);
    a.orders.slice(0, 25).forEach(o => lines.push(`- No. ${o.no} ${o.customerName} — due ${prettyDate(o.dueDate)}${a.extra ? ' — ' + a.extra(o) : ''}`));
  }
  return lines.join('\n');
}

// ---------- Bill image (to send on WhatsApp like the paper bill) ----------
function wrap(ctx, text, maxW) {
  const words = String(text).split(' ');
  const lines = []; let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

export function billImage(o, settings) {
  const t = totals(o);
  const W = 900, pad = 50;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const font = (w, s) => `${w} ${s}px -apple-system, "Segoe UI", Roboto, sans-serif`;
  // measure height first
  const qr = settings.upiId && t.balance > 0;
  const H = 520 + o.items.length * 56 + (t.discount ? 40 : 0) + (qr ? 380 : 0);
  c.width = W; c.height = H;
  ctx.fillStyle = '#fffdf9'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#0e6b63'; ctx.fillRect(0, 0, W, 120);
  ctx.fillStyle = '#fff'; ctx.font = font(800, 40); ctx.fillText(settings.shopName || 'Tailor Shop', pad, 62);
  ctx.font = font(500, 22); ctx.fillText([settings.shopPhone, settings.address].filter(Boolean).join('  ·  ').slice(0, 70), pad, 98);
  let y = 175;
  ctx.fillStyle = '#1f2430'; ctx.font = font(800, 34); ctx.fillText(`No. ${o.no}   (${pieces(o)} pcs)`, pad, y);
  ctx.font = font(500, 22); ctx.textAlign = 'right';
  ctx.fillText(new Date(o.createdAt).toLocaleDateString('en-IN'), W - pad, y); ctx.textAlign = 'left';
  y += 44; ctx.font = font(600, 26); ctx.fillText(o.customerName + (o.phone ? '  ·  ' + o.phone : ''), pad, y);
  y += 38; ctx.font = font(700, 24); ctx.fillStyle = '#c0392b'; ctx.fillText('DL Date: ' + prettyDate(o.dueDate), pad, y);
  y += 30; ctx.strokeStyle = '#e4dccf'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(W - pad, y); ctx.stroke();
  ctx.fillStyle = '#1f2430';
  for (const it of o.items) {
    y += 46;
    ctx.font = font(600, 25);
    const name = `${itemTitle(it)}${it.memberName && it.memberName !== o.customerName ? ' (' + it.memberName + ')' : ''}`;
    ctx.fillText(name.slice(0, 40), pad, y);
    ctx.font = font(500, 23); ctx.fillStyle = '#5b6170'; ctx.fillText(`${it.qty} × ${rupees(it.price)}`, W - 330, y);
    ctx.fillStyle = '#1f2430'; ctx.font = font(700, 25); ctx.textAlign = 'right'; ctx.fillText(rupees(it.qty * it.price), W - pad, y); ctx.textAlign = 'left';
    y += 10;
  }
  y += 24; ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(W - pad, y); ctx.stroke();
  const row = (label, val, bold, color) => {
    y += 42; ctx.font = font(bold ? 800 : 500, bold ? 30 : 24); ctx.fillStyle = color || '#1f2430';
    ctx.fillText(label, W - 420, y); ctx.textAlign = 'right'; ctx.fillText(val, W - pad, y); ctx.textAlign = 'left';
  };
  if (t.discount) row('Discount', '-' + rupees(t.discount));
  row('Total', rupees(t.total), true);
  row('Advance', rupees(t.paid), false, '#2e7d4f');
  row('Balance', rupees(t.balance), true, t.balance > 0 ? '#c0392b' : '#2e7d4f');
  if (qr) {
    y += 40;
    const url = upiUrl(settings, t.balance, `Bill ${o.no}`);
    drawQR(ctx, url, (W - 280) / 2, y, 280);
    y += 310; ctx.font = font(600, 22); ctx.fillStyle = '#1f2430'; ctx.textAlign = 'center';
    ctx.fillText(`Scan to pay ${rupees(t.balance)} · UPI: ${settings.upiId}`, W / 2, y); ctx.textAlign = 'left';
  }
  ctx.font = font(500, 20); ctx.fillStyle = '#5b6170'; ctx.textAlign = 'center';
  ctx.fillText((settings.billFooter || 'Thank you! Visit again.').slice(0, 90), W / 2, H - 30); ctx.textAlign = 'left';
  return c.toDataURL('image/png');
}

// ---------- Job card image for workers ----------
export function jobCardImage(o, settings) {
  const W = 1000, pad = 46;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const font = (w, s) => `${w} ${s}px -apple-system, "Segoe UI", Roboto, sans-serif`;
  // Pre-compute lines
  ctx.font = font(500, 24);
  const blocks = o.items.map(it => ({ it, lines: measurementLines(it).flatMap(l => wrap(ctx, l, W - pad * 2 - 20)) }));
  const H = 240 + blocks.reduce((s, b) => s + 70 + b.lines.length * 34, 0) + (o.notes ? 80 : 0);
  c.width = W; c.height = H;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#1f2430'; ctx.fillRect(0, 0, W, 150);
  ctx.fillStyle = '#fff'; ctx.font = font(900, 84); ctx.fillText(String(o.no), pad, 110);
  ctx.font = font(700, 26); ctx.fillText(`${pieces(o)} pcs`, pad + 30 + String(o.no).length * 52, 108);
  ctx.font = font(700, 30); ctx.textAlign = 'right';
  ctx.fillText('Give back by ' + prettyDate(o.workerDue || o.dueDate), W - pad, 70);
  ctx.font = font(500, 24); ctx.fillText(`${o.customerName} · ${settings.shopName || ''}`, W - pad, 112); ctx.textAlign = 'left';
  let y = 200;
  for (const b of blocks) {
    ctx.fillStyle = '#0e6b63'; ctx.font = font(800, 30);
    ctx.fillText(`${itemTitle(b.it)} × ${b.it.qty}${b.it.memberName ? '  —  ' + b.it.memberName : ''}`, pad, y);
    y += 40; ctx.fillStyle = '#1f2430'; ctx.font = font(500, 24);
    for (const l of b.lines) { ctx.fillText(l, pad + 20, y); y += 34; }
    y += 30;
  }
  if (o.notes) { ctx.font = font(700, 24); ctx.fillText('Note: ' + o.notes.slice(0, 80), pad, y); }
  return c.toDataURL('image/png');
}

// ---------- Native share sheet (WhatsApp, AirDrop, Save image…) ----------
export async function shareFiles(files, text) {
  try {
    if (navigator.canShare && navigator.canShare({ files })) {
      await navigator.share({ files, text });
      return true;
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return false;
    console.warn(e);
  }
  // Fallback: open first image in a new tab so it can be saved.
  const f = files[0];
  if (f) { const u = URL.createObjectURL(f); window.open(u, '_blank'); }
  toast('Sharing not supported here — image opened instead');
  return false;
}

export async function shareBillImage(o, settings) {
  const file = dataUrlToFile(billImage(o, settings), `Bill-${o.no}.png`);
  return shareFiles([file], `Bill No. ${o.no} — ${settings.shopName || ''}`);
}

export async function shareJobCard(o, settings) {
  const files = [dataUrlToFile(jobCardImage(o, settings), `Job-${o.no}.png`)];
  o.items.forEach((it, i) => {
    if (it.sketch) files.push(dataUrlToFile(it.sketch, `Job-${o.no}-${i + 1}-design.jpg`));
    (it.photos || []).forEach((p, j) => files.push(dataUrlToFile(p, `Job-${o.no}-${i + 1}-ref${j + 1}.jpg`)));
  });
  return shareFiles(files, `Job No. ${o.no}`);
}

// ---------- Print: two copies like the carbon bill book ----------
export function printOrder(o, settings) {
  const t = totals(o);
  const items = o.items.map((it, i) => `<tr><td>${i + 1}</td><td>${esc(itemTitle(it))}${it.memberName ? ' — ' + esc(it.memberName) : ''}</td>
      <td class="r">${it.qty}</td><td class="r">${rupees(it.price)}</td><td class="r">${rupees(it.qty * it.price)}</td></tr>`).join('');
  const head = (copy) => `<span class="copy">${copy}</span><h2>${esc(settings.shopName || 'Tailor Shop')}</h2>
    <div>${esc(settings.shopPhone || '')} ${esc(settings.address || '')}</div><hr>
    <div><span class="bigno">${o.no}</span> &nbsp; ${esc(o.customerName)} · ${esc(o.phone || '')}</div>
    <div>Date: ${new Date(o.createdAt).toLocaleDateString('en-IN')} &nbsp; <b>DL Date: ${prettyDate(o.dueDate)}</b> &nbsp; (${pieces(o)} pcs)</div>`;
  const money = `<table><tr><th>#</th><th>Item</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr>${items}
      ${t.discount ? `<tr><td></td><td>Discount</td><td></td><td></td><td class="r">-${rupees(t.discount)}</td></tr>` : ''}
      <tr><td></td><td><b>Total</b></td><td></td><td></td><td class="r"><b>${rupees(t.total)}</b></td></tr>
      <tr><td></td><td>Advance / paid</td><td></td><td></td><td class="r">${rupees(t.paid)}</td></tr>
      <tr><td></td><td><b>Balance</b></td><td></td><td></td><td class="r"><b>${rupees(t.balance)}</b></td></tr></table>`;
  const work = o.items.map((it, i) => `<div><b>${i + 1}. ${esc(itemTitle(it))} × ${it.qty}</b> ${it.memberName ? '— ' + esc(it.memberName) : ''}
      <div>${measurementLines(it).map(esc).join('<br>')}</div>
      ${it.sketch ? `<img class="sk" src="${it.sketch}">` : ''}${(it.photos || []).map(p => `<img class="sk" src="${p}">`).join('')}</div>`).join('<hr>');
  let root = document.getElementById('print-root');
  if (!root) { root = document.createElement('div'); root.id = 'print-root'; document.body.appendChild(root); }
  root.innerHTML = `<div class="pdoc">${head('CUSTOMER COPY')}${money}<p class="small">${esc(settings.billFooter || '')}</p></div>
    <div class="pdoc">${head('SHOP / WORKER COPY')}${money}<h3>Work details</h3>${work}</div>`;
  setTimeout(() => window.print(), 50);
}
