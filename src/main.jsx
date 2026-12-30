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
  };
  fit(); setTimeout(fit, 1500);
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', () => setTimeout(fit, 300));
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}
