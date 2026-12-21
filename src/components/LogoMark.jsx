import { useEffect, useRef } from 'react';

// Логотип ProofDay: стрелка облетает обводку по орбите, влетает внутрь, застывает вправо-вверх и один раз вспыхивает.
// Проигрывается один раз, дальше — статичный знак.
const C = [160, 160], ANG = -0.62, RX = 122, RY = 34, ca = Math.cos(ANG), sa = Math.sin(ANG);
const E = (th) => [C[0] + RX * Math.cos(th) * ca - RY * Math.sin(th) * sa, C[1] + RX * Math.cos(th) * sa + RY * Math.sin(th) * ca];
const S = [138, 182], T = [184, 136];
const P = [], F = [];
(() => {
  const th0 = Math.PI * 0.95, th1 = th0 - 2 * Math.PI - 0.55;
  for (let k = 0; k <= 400; k++) { const th = th0 + (th1 - th0) * k / 400; P.push(E(th)); F.push(Math.sin(th) > 0); }
  const a = P[P.length - 1], b = E(th1 - 0.01); const dv = [b[0] - a[0], b[1] - a[1]], dl = Math.hypot(...dv);
  const c1 = [a[0] + dv[0] / dl * 40, a[1] + dv[1] / dl * 40], c2 = [S[0] - 28, S[1] + 28];
  for (let k = 1; k <= 60; k++) { const u = k / 60, q = 1 - u; P.push([q * q * q * a[0] + 3 * q * q * u * c1[0] + 3 * q * u * u * c2[0] + u * u * u * S[0], q * q * q * a[1] + 3 * q * q * u * c1[1] + 3 * q * u * u * c2[1] + u * u * u * S[1]]); F.push(true); }
  for (let k = 1; k <= 30; k++) { const u = k / 30; P.push([S[0] + (T[0] - S[0]) * u, S[1] + (T[1] - S[1]) * u]); F.push(true); }
})();
const A = [0]; for (let i = 1; i < P.length; i++) A.push(A[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
const LT = A[A.length - 1], TRAIL = Math.hypot(T[0] - S[0], T[1] - S[1]);
const idx = (s) => { let lo = 0, hi = A.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (A[m] < s) lo = m + 1; else hi = m; } return lo; };
const FLY = 3.2, END = FLY + 1.2;
const seg = (a, b, o, w, cap = 'butt') => `<path stroke-linecap="${cap}" d="M${a[0].toFixed(1)} ${a[1].toFixed(1)} L${b[0].toFixed(1)} ${b[1].toFixed(1)}" stroke="currentColor" stroke-opacity="${o.toFixed(3)}" stroke-width="${w}"/>`;

function frame(t) {
  const u = Math.min(1, t / FLY), s = LT * (1 - Math.pow(1 - u, 1.7)), landed = t >= FLY;
  const i1 = idx(s), i0 = idx(Math.max(0, s - TRAIL));
  const flash = landed ? Math.exp(-Math.pow((t - FLY - 0.15) / 0.18, 2)) : 0, after = landed ? Math.min(1, (t - FLY) / 0.3) : 0;
  let fr = '', bk = '';
  if (!landed) for (let i = i0; i < i1; i++) {
    const k = (i1 - i) / Math.max(1, i1 - i0); const str = seg(P[i], P[i + 1], (1 - 0.85 * k) * (F[i] ? 1 : 0.35), (3.6 - 2.2 * k).toFixed(2));
    if (F[i]) fr += str; else bk += str;
  }
  const hd = P[i1], pv = P[Math.max(0, i1 - 3)], th = Math.atan2(hd[1] - pv[1], hd[0] - pv[0]), L = 13;
  const ar = `<path stroke-linecap="round" d="M ${hd[0] - L * Math.cos(th - 0.6)} ${hd[1] - L * Math.sin(th - 0.6)} L ${hd[0]} ${hd[1]} L ${hd[0] - L * Math.cos(th + 0.6)} ${hd[1] - L * Math.sin(th + 0.6)}" stroke="currentColor" stroke-opacity="${F[i1] ? 1 : 0.35}" stroke-width="3.6"/>`;
  if (F[i1]) fr += ar; else bk += ar;
  if (landed) fr += seg(S, T, 1, 3.6, 'round');
  return { fr, bk, glow: 5 + 16 * flash + 3 * after, ga: 0.45 + 0.5 * flash, border: 0.25 + 0.55 * flash };
}

export default function LogoMark({ size = 150 }) {
  const front = useRef(null), back = useRef(null), rect = useRef(null);
  useEffect(() => {
    const paint = (t) => {
      const f = frame(t);
      front.current.innerHTML = f.fr; back.current.innerHTML = f.bk;
      front.current.style.filter = `drop-shadow(0 0 ${f.glow}px rgba(255,255,255,${f.ga}))`;
      rect.current.setAttribute('stroke-opacity', f.border);
    };
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { paint(END); return; }
    let raf = 0; const t0 = performance.now();
    const loop = (n) => { const t = (n - t0) / 1000; paint(Math.min(t, END)); if (t < END) raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="30 30 260 260" aria-label="ProofDay" role="img" style={{ color: 'var(--text)', overflow: 'visible' }}>
      <g ref={back} fill="none" />
      <rect ref={rect} x="110" y="110" width="100" height="100" rx="28" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1.5" />
      <g ref={front} fill="none" />
    </svg>
  );
}

// Тот же знак в финальном (статичном) виде + огонёк, который один раз пробегает по контуру плитки.
// Показываем ~0,9 с перед открытием камеры.
const HEAD = (() => { const th = Math.atan2(T[1] - S[1], T[0] - S[0]), L = 13;
  return `M ${T[0] - L * Math.cos(th - 0.6)} ${T[1] - L * Math.sin(th - 0.6)} L ${T[0]} ${T[1]} L ${T[0] - L * Math.cos(th + 0.6)} ${T[1] - L * Math.sin(th + 0.6)}`; })();
export function LogoSpark({ size = 200 }) {
  return (
    <svg className="logo-spark" width={size} height={size} viewBox="30 30 260 260" aria-hidden="true" style={{ overflow: 'visible' }}>
      <rect x="110" y="110" width="100" height="100" rx="28" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1.5" />
      <rect className="ls-orbit" x="110" y="110" width="100" height="100" rx="28" fill="none" pathLength="100" />
      <g fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" style={{ filter: 'drop-shadow(0 0 8px rgba(255,255,255,0.45))' }}>
        <path d={`M${S[0]} ${S[1]} L${T[0]} ${T[1]}`} />
        <path d={HEAD} />
      </g>
    </svg>
  );
}
