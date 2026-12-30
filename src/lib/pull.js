import { useEffect, useRef, useState } from 'react';

// Свайп вниз для обновления: тянем ленту, когда она прокручена в самый верх.
const MAX = 96, TRIGGER = 64, HOLD = 54;
export function usePullRefresh(onRefresh) {
  const scroller = useRef(null);
  const inner = useRef(null);
  const [state, setState] = useState({ pull: 0, busy: false });
  const busyRef = useRef(false);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return undefined;
    let y0 = null, pull = 0, active = false;
    const paint = (v, anim) => {
      const c = inner.current;
      if (c) { c.style.transition = anim ? 'transform .45s cubic-bezier(.34,1.3,.55,1)' : 'none'; c.style.transform = v ? `translate3d(0, ${v}px, 0)` : ''; }
      setState((s) => ({ ...s, pull: v }));
    };
    // touchmove вешаем только когда палец лёг на ленту, прокрученную в самый верх: иначе прокрутка идёт без скриптов и с инерцией
    const start = (e) => {
      if (busyRef.current || el.scrollTop > 0 || e.touches.length !== 1) { y0 = null; return; }
      y0 = e.touches[0].clientY; active = false; pull = 0;
      el.addEventListener('touchmove', move, { passive: false });
    };
    const move = (e) => {
      if (y0 == null) return;
      const dy = e.touches[0].clientY - y0;
      if (!active) { if (dy <= 4 || el.scrollTop > 0) { if (dy < 0) y0 = null; return; } active = true; }
      if (dy <= 0) { pull = 0; paint(0); return; }
      e.preventDefault();
      pull = MAX * (1 - Math.exp(-dy / 160)); // мягкое сопротивление
      paint(pull);
    };
    const end = async () => {
      el.removeEventListener('touchmove', move);
      if (y0 == null) return;
      y0 = null;
      if (!active) return;
      active = false;
      if (pull < TRIGGER) { paint(0, true); return; }
      busyRef.current = true; setState({ pull: HOLD, busy: true }); paint(HOLD, true);
      try { await Promise.all([onRefresh(), new Promise((r) => setTimeout(r, 650))]); } catch { /* ошибку покажет сама лента */ }
      busyRef.current = false; setState({ pull: 0, busy: false }); paint(0, true);
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end); };
  }, [onRefresh]);
  return { scroller, inner, pull: state.pull, busy: state.busy, ready: state.pull >= TRIGGER, trigger: TRIGGER };
}
