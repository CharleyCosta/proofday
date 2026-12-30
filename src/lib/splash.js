// Заставка при открытии ярлыка (разметка и стили в index.html): держится ~3.2 с (до пика свечения капсулы),
// потом капсула перелетает на плашку выбранной вкладки в нижнем меню, а заставка растворяется в ленту.
const MIN_MS = 3200; // от появления заставки: волна 0.65–2.45 с, вдох с ореолом до пика 2.45–3.2 с, дальше перелёт
export function runSplash() {
  const sp = document.getElementById('splash');
  if (!sp || getComputedStyle(sp).display === 'none') { if (sp) sp.remove(); return; }
  const t0 = window.__spT || Date.now();
  const cap = sp.querySelector('.sp-cap');
  const col = sp.querySelector('.sp-col');
  const bg = sp.querySelector('.sp-bg');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let tries = 0;
  const go = () => {
    const lens = document.querySelector('.nav-lens');
    const waited = Date.now() - t0;
    if (waited < MIN_MS || (!lens && tries++ < 40)) { setTimeout(go, Math.max(60, MIN_MS - waited)); return; }
    const done = () => { if (lens) lens.style.visibility = ''; sp.remove(); };
    if (reduce || !sp.animate) { sp.style.transition = 'opacity .3s'; sp.style.opacity = '0'; setTimeout(done, 320); return; }
    const ease = 'cubic-bezier(.65,0,.35,1)';
    col.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(1.03)' }], { duration: 450, easing: 'ease', fill: 'forwards' });
    bg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 780, delay: 130, easing: ease, fill: 'forwards' });
    if (!lens) { cap.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }); setTimeout(done, 940); return; }
    lens.style.visibility = 'hidden';
    const a = cap.getBoundingClientRect(), b = lens.getBoundingClientRect();
    const target = getComputedStyle(lens).opacity || '1';
    const glow = getComputedStyle(cap).boxShadow; // пик ореола плавно гаснет во время перелёта
    const inset = document.documentElement.classList.contains('sp-light') ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.22)';
    cap.style.transform = 'none';
    cap.style.left = a.left + 'px'; cap.style.top = a.top + 'px';
    cap.querySelectorAll('i').forEach((el) => el.animate([{ opacity: getComputedStyle(el).opacity }, { opacity: 0 }], { duration: 400, fill: 'forwards' }));
    cap.animate([
      { left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px', borderRadius: a.height / 2 + 'px', opacity: 1, boxShadow: glow },
      { left: b.left + 'px', top: b.top + 'px', width: b.width + 'px', height: b.height + 'px', borderRadius: b.height / 2 + 'px', opacity: target, boxShadow: `inset 0 1px 0 ${inset}, 0 0 0 0 rgba(255,255,255,0)` },
    ], { duration: 950, easing: ease, fill: 'forwards' });
    setTimeout(done, 990);
  };
  setTimeout(go, 50);
}
