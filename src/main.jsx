import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

createRoot(document.getElementById('root')).render(<App />);

// Телефон: страница не масштабируется пальцами (iOS не слушает user-scalable=no). Зум камеры работает своими обработчиками.
if (window.matchMedia('(pointer: coarse)').matches) {
  const stop = (e) => e.preventDefault();
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, stop, { passive: false });
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
}

// Ярлык iPhone: iOS считает высоту страницы короче экрана (внизу оставалась пустая полоса), поэтому растягиваем приложение на весь экран
const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
if (standalone) {
  const fit = () => {
    const portrait = window.innerHeight >= window.innerWidth;
    const full = portrait ? window.screen.height : window.screen.width;
    const root = document.documentElement.style;
    if (full - window.innerHeight > 20) root.setProperty('--app-h', full + 'px'); else root.removeProperty('--app-h');
    // временно: размеры для проверки на iPhone (видно только в ярлыке, внизу мелким шрифтом)
    let d = document.getElementById('dbg-h'); if (!d) { d = document.createElement('div'); d.id = 'dbg-h'; d.style.cssText = 'position:fixed;left:6px;top:50%;z-index:999;font:10px monospace;color:#9f9;pointer-events:none'; document.body.appendChild(d); }
    d.textContent = 'scr ' + window.screen.height + ' win ' + window.innerHeight + ' doc ' + document.documentElement.clientHeight + ' app ' + Math.round(document.querySelector('.app')?.getBoundingClientRect().height || 0);
  };
  fit(); setTimeout(fit, 1500);
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', () => setTimeout(fit, 300));
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}
