import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

// Загрузка при публикации: квадрат со скруглениями, как в логотипе, по краю бегают радужные блики.
const S = 340, TAU = Math.PI * 2, N = 512;

// Где точка находится вдоль контура (0…1), по часовой стрелке от начала верхней стороны.
function along(dx, dy, half, rc) {
  const e = half - rc, side = 2 * e, arc = rc * Math.PI / 2, total = 4 * (side + arc);
  const cl = (v) => Math.max(-e, Math.min(e, v));
  let s;
  if (Math.abs(dx) > e && Math.abs(dy) > e) { // угол
    const a = Math.atan2(dy - Math.sign(dy) * e, dx - Math.sign(dx) * e);
    if (dx > 0 && dy < 0) s = side + (a + Math.PI / 2) * rc;
    else if (dx > 0) s = 2 * side + arc + a * rc;
    else if (dy > 0) s = 3 * side + 2 * arc + (a - Math.PI / 2) * rc;
    else s = 4 * side + 3 * arc + (a + Math.PI) * rc;
  } else if (Math.abs(dy) >= Math.abs(dx)) s = dy < 0 ? cl(dx) + e : 2 * side + 2 * arc + e - cl(dx);
  else s = dx > 0 ? side + arc + cl(dy) + e : 3 * side + 3 * arc + e - cl(dy);
  return s / total;
}

function prepare() {
  const half = S * 0.25, rc = half * 0.62, c = S / 2, px = [];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = x + 0.5 - c, dy = y + 0.5 - c;
    const qx = Math.abs(dx) - half + rc, qy = Math.abs(dy) - half + rc;
    const sd = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rc; // расстояние до контура
    const fade = Math.max(0, Math.min(1, (c - Math.hypot(dx, dy)) / (c * 0.3)));
    const inside = sd < 0 ? 0.072 + 0.07 * Math.max(0, 1 - Math.hypot(dx + half * 0.35, dy + half * 0.6) / (half * 1.6)) : 0;
    if (!inside && (!fade || sd > S * 0.22)) continue;
    px.push((y * S + x) * 4, Math.min(N - 1, Math.max(0, (along(dx, dy, half, rc) * N) | 0)), sd, fade, inside);
  }
  return Float32Array.from(px);
}

function draw(ctx, img, px, t) {
  const d = img.data;
  const amp = [new Float32Array(N), new Float32Array(N), new Float32Array(N)];
  const breathe = 0.75 + 0.25 * Math.sin(t);
  for (let i = 0; i < N; i++) {
    const a = i / N * TAU - Math.PI;
    for (let k = 0; k < 3; k++) {
      const p = a + (k - 1) * 0.11; // сдвиг цветов даёт радугу по краям
      // свет бежит по часовой стрелке (фаза p - t), контур не шевелится
      const main = Math.pow(0.5 + 0.5 * Math.cos(p - t), 5) * 1.5 * breathe;
      const second = Math.pow(0.5 + 0.5 * Math.cos(p - t * 2 - 2.2), 9) * 0.9;
      const fine = 0.16 + 0.34 * Math.pow(0.5 + 0.5 * Math.sin(7 * p - t * 3 + k * 1.3), 3);
      amp[k][i] = main + second + fine * (0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.cos(p * 2 - t), 2));
    }
  }
  const v = [0, 0, 0];
  for (let j = 0; j < px.length; j += 5) {
    const o = px[j], i = px[j + 1], sd = px[j + 2], fade = px[j + 3], base = px[j + 4];
    let m = 0;
    for (let k = 0; k < 3; k++) {
      const q = sd - (k - 1) * S * 0.0018, A = amp[k][i], w = S * 0.0075;
      v[k] = (q * q < 9 * w * w ? Math.exp(-(q * q) / (w * w)) * A * 1.25 : 0) + Math.exp(-Math.abs(q) / (S * 0.016)) * 0.07 * A * A * (q > 0 ? 1 : 0.6);
      if (v[k] > m) m = v[k];
    }
    const white = m > 1.05 ? (m - 1.05) * 0.5 : 0;
    d[o] = ((v[0] + white) * fade + base) * 255; d[o + 1] = ((v[1] + white) * fade + base) * 255; d[o + 2] = ((v[2] + white) * fade + base) * 255; d[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

export default function PublishOrb({ done }) {
  const ref = useRef(null);
  useEffect(() => {
    const ctx = ref.current.getContext('2d'), img = ctx.createImageData(S, S), px = prepare();
    for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let id; const t0 = performance.now();
    const loop = (now) => { draw(ctx, img, px, (now - t0) / 2400 * TAU); if (!still) id = requestAnimationFrame(loop); };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);
  return createPortal(
    <div className={'publish-orb' + (done ? ' done' : '')} role="status" aria-label="Публикую">
      <div className="orb-box">
        <canvas ref={ref} width={S} height={S} />
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 18L18 6M9 6h9v9" /></svg>
      </div>
    </div>, document.body);
}
