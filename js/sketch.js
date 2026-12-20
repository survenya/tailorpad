// Full-screen sketch pad for design notes (works with Apple Pencil or finger).
import { $, openSheet, closeSheet } from './ui.js';

const COLORS = ['#111111', '#c0392b', '#2f5fb3', '#2e7d4f', '#d9821a'];
const TEMPLATES = [
  ['blank', 'Blank'],
  ['top', 'Top front / back'],
  ['pant', 'Pant'],
  ['lines', 'Lined paper'],
];

// Returns a Promise<dataURL|null>. `existing` is a previous sketch image to keep drawing on.
export function openSketch({ title = 'Design notes', existing = null, template = 'top' } = {}) {
  return new Promise(resolve => {
    const sheet = openSheet(`
      <div class="sketch-bar">
        <button class="tool" data-a="cancel">✕</button>
        <strong style="margin-right:6px">${title}</strong>
        ${COLORS.map((c, i) => `<span class="swatch ${i === 0 ? 'on' : ''}" data-color="${c}" style="background:${c}"></span>`).join('')}
        <button class="tool" data-w="2">Thin</button>
        <button class="tool on" data-w="4">Pen</button>
        <button class="tool" data-w="9">Thick</button>
        <button class="tool" data-a="eraser">Eraser</button>
        <button class="tool" data-a="undo">↶ Undo</button>
        <button class="tool" data-a="clear">Clear</button>
        <select class="tool" data-a="tpl" ${existing ? 'disabled' : ''}>${TEMPLATES.map(([k, l]) => `<option value="${k}" ${k === template ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <button class="tool" data-a="pencil" title="Only Apple Pencil draws; finger is ignored">Pencil only</button>
        <span class="spacer"></span>
        <button class="btn btn-primary btn-sm" data-a="save">Save drawing</button>
      </div>
      <div class="sketch-area"><canvas class="bg"></canvas><canvas class="ink"></canvas></div>
    `, { cls: 'full', scrimClose: false });

    const area = $('.sketch-area', sheet);
    const bg = $('canvas.bg', sheet), ink = $('canvas.ink', sheet);
    const bctx = bg.getContext('2d'), ictx = ink.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let W = 0, H = 0;
    let color = COLORS[0], width = 4, erasing = false, pencilOnly = false, tpl = template;
    const strokes = [];
    let cur = null;
    let baseImg = null;

    function size() {
      const r = area.getBoundingClientRect();
      W = r.width; H = r.height;
      for (const c of [bg, ink]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ictx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawBg(); redraw();
    }

    function drawBg() {
      bctx.fillStyle = '#fff'; bctx.fillRect(0, 0, W, H);
      if (baseImg) {
        const s = Math.min(W / baseImg.width, H / baseImg.height);
        bctx.drawImage(baseImg, (W - baseImg.width * s) / 2, (H - baseImg.height * s) / 2, baseImg.width * s, baseImg.height * s);
        return;
      }
      bctx.strokeStyle = '#c9c2b6'; bctx.lineWidth = 2; bctx.setLineDash([8, 6]);
      bctx.fillStyle = '#b5ad9f'; bctx.font = '600 16px -apple-system, sans-serif';
      if (tpl === 'top') {
        const bw = Math.min(W * 0.36, H * 0.62), bh = bw * 1.25, y = (H - bh) / 2;
        torso(W * 0.27 - bw / 2, y, bw, bh, 0.15); torso(W * 0.73 - bw / 2, y, bw, bh, 0.07);
        bctx.setLineDash([]);
        bctx.fillText('FRONT', W * 0.27 - 26, y - 12); bctx.fillText('BACK', W * 0.73 - 22, y - 12);
      } else if (tpl === 'pant') {
        const bh = H * 0.8, bw = bh * 0.55, x = (W - bw) / 2, y = H * 0.1;
        const p = (u, v) => [x + u * bw, y + v * bh];
        bctx.beginPath();
        bctx.moveTo(...p(0.2, 0)); bctx.lineTo(...p(0.8, 0)); bctx.lineTo(...p(0.88, 1)); bctx.lineTo(...p(0.56, 1));
        bctx.lineTo(...p(0.5, 0.33)); bctx.lineTo(...p(0.44, 1)); bctx.lineTo(...p(0.12, 1)); bctx.closePath(); bctx.stroke();
        bctx.beginPath(); bctx.moveTo(...p(0.205, 0.06)); bctx.lineTo(...p(0.795, 0.06)); bctx.stroke();
      } else if (tpl === 'lines') {
        bctx.setLineDash([]); bctx.strokeStyle = '#e6e0d6'; bctx.lineWidth = 1;
        for (let yy = 60; yy < H; yy += 44) { bctx.beginPath(); bctx.moveTo(30, yy); bctx.lineTo(W - 30, yy); bctx.stroke(); }
      }
      bctx.setLineDash([]);
    }

    function torso(x, y, w, h, neckDepth) {
      const p = (u, v) => [x + u * w, y + v * h];
      bctx.beginPath();
      bctx.moveTo(...p(0.36, 0.04));
      bctx.quadraticCurveTo(...p(0.5, 0.04 + neckDepth * 1.6), ...p(0.64, 0.04));
      bctx.lineTo(...p(0.94, 0.12));
      bctx.quadraticCurveTo(...p(0.8, 0.22), ...p(0.83, 0.4));
      bctx.lineTo(...p(0.8, 0.96)); bctx.lineTo(...p(0.2, 0.96)); bctx.lineTo(...p(0.17, 0.4));
      bctx.quadraticCurveTo(...p(0.2, 0.22), ...p(0.06, 0.12));
      bctx.closePath(); bctx.stroke();
    }

    function drawStroke(s) {
      const pts = s.points;
      if (!pts.length) return;
      ictx.save();
      ictx.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over';
      ictx.strokeStyle = s.color; ictx.fillStyle = s.color;
      ictx.lineCap = 'round'; ictx.lineJoin = 'round';
      if (pts.length === 1) {
        ictx.beginPath(); ictx.arc(pts[0][0], pts[0][1], s.width / 2, 0, Math.PI * 2); ictx.fill();
      }
      for (let i = 1; i < pts.length; i++) {
        const [x0, y0, p0] = pts[i - 1], [x1, y1, p1] = pts[i];
        ictx.lineWidth = s.erase ? s.width * 4 : s.width * (0.55 + ((p0 + p1) / 2) * 0.9);
        ictx.beginPath(); ictx.moveTo(x0, y0); ictx.lineTo(x1, y1); ictx.stroke();
      }
      ictx.restore();
    }
    function redraw() { ictx.clearRect(0, 0, W, H); strokes.forEach(drawStroke); }

    function pt(e) {
      const r = ink.getBoundingClientRect();
      const p = e.pointerType === 'pen' ? (e.pressure || 0.5) : 0.5;
      return [e.clientX - r.left, e.clientY - r.top, p];
    }
    ink.addEventListener('pointerdown', e => {
      if (e.pointerType === 'pen' && !pencilOnly) { pencilOnly = true; $('[data-a="pencil"]', sheet).classList.add('on'); }
      if (pencilOnly && e.pointerType === 'touch') return;
      ink.setPointerCapture(e.pointerId);
      cur = { color, width, erase: erasing, points: [pt(e)], id: e.pointerId };
      strokes.push(cur); drawStroke(cur);
      e.preventDefault();
    });
    ink.addEventListener('pointermove', e => {
      if (!cur || e.pointerId !== cur.id) return;
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      const start = cur.points.length - 1;
      for (const ev of evs) cur.points.push(pt(ev));
      drawStroke({ ...cur, points: cur.points.slice(start) });
      e.preventDefault();
    });
    const end = e => { if (cur && e.pointerId === cur.id) cur = null; };
    ink.addEventListener('pointerup', end);
    ink.addEventListener('pointercancel', end);
    // Block page scroll / zoom gestures while drawing.
    area.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

    sheet.addEventListener('click', e => {
      const sw = e.target.closest('[data-color]');
      if (sw) {
        color = sw.dataset.color; erasing = false;
        sheet.querySelectorAll('[data-color]').forEach(x => x.classList.toggle('on', x === sw));
        $('[data-a="eraser"]', sheet).classList.remove('on');
        return;
      }
      const wb = e.target.closest('[data-w]');
      if (wb) {
        width = Number(wb.dataset.w);
        sheet.querySelectorAll('[data-w]').forEach(x => x.classList.toggle('on', x === wb));
        return;
      }
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'eraser') { erasing = !erasing; e.target.classList.toggle('on', erasing); }
      else if (a === 'undo') { strokes.pop(); redraw(); }
      else if (a === 'clear') { strokes.length = 0; if (baseImg) { baseImg = null; drawBg(); } redraw(); }
      else if (a === 'pencil') { pencilOnly = !pencilOnly; e.target.classList.toggle('on', pencilOnly); }
      else if (a === 'cancel') { done(null); }
      else if (a === 'save') { done(exportImage()); }
    });
    $('[data-a="tpl"]', sheet).addEventListener('change', e => { tpl = e.target.value; drawBg(); });

    function exportImage() {
      if (!strokes.length && !baseImg) return null;
      const maxW = 1600;
      const s = Math.min(1, maxW / bg.width);
      const c = document.createElement('canvas');
      c.width = Math.round(bg.width * s); c.height = Math.round(bg.height * s);
      const x = c.getContext('2d');
      x.drawImage(bg, 0, 0, c.width, c.height);
      x.drawImage(ink, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.82);
    }

    function done(result) {
      window.removeEventListener('resize', size);
      closeSheet();
      resolve(result);
    }

    window.addEventListener('resize', size);
    if (existing) {
      const img = new Image();
      img.onload = () => { baseImg = img; size(); };
      img.src = existing;
    }
    requestAnimationFrame(size);
  });
}
