// Заставка при открытии ярлыка (разметка и стили в index.html): держится ~3 с,
// потом капсула перелетает на плашку выбранной вкладки в нижнем меню, а заставка растворяется в ленту.
const MIN_MS = 3000; // от появления заставки: волна 0.5–1.9 с, вдох с ореолом 1.9–3.0 с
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
    col.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(1.03)' }], { duration: 350, easing: 'ease', fill: 'forwards' });
    bg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, delay: 100, easing: ease, fill: 'forwards' });
    if (!lens) { cap.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }); setTimeout(done, 720); return; }
    lens.style.visibility = 'hidden';
    const a = cap.getBoundingClientRect(), b = lens.getBoundingClientRect();
    const target = getComputedStyle(lens).opacity || '1';
    cap.style.transform = 'none';
    cap.style.left = a.left + 'px'; cap.style.top = a.top + 'px';
    cap.querySelectorAll('i').forEach((el) => el.animate([{ opacity: getComputedStyle(el).opacity }, { opacity: 0 }], { duration: 300, fill: 'forwards' }));
    cap.animate([
      { left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px', borderRadius: a.height / 2 + 'px', opacity: 1 },
      { left: b.left + 'px', top: b.top + 'px', width: b.width + 'px', height: b.height + 'px', borderRadius: b.height / 2 + 'px', opacity: target },
    ], { duration: 750, easing: ease, fill: 'forwards' });
    setTimeout(done, 780);
  };
  setTimeout(go, 50);
}
