import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import { runSplash } from './lib/splash.js';

createRoot(document.getElementById('root')).render(<App />);
runSplash();

// Телефон: страница не масштабируется пальцами (iOS не слушает user-scalable=no). Зум камеры работает своими обработчиками.
if (window.matchMedia('(pointer: coarse)').matches) {
  const stop = (e) => e.preventDefault();
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, stop, { passive: false });
  // без обработчика touchmove на всём документе: он заставлял iPhone ждать скрипт на каждом движении пальца и гасил инерцию прокрутки
}

// Ярлык iPhone: iOS отдаёт странице высоту короче экрана (внизу была пустая полоса),
// поэтому в ярлыке приложение всегда растянуто на полную высоту экрана.
// ЗАКРЕПЛЕНО, не трогать: положение нижнего меню меняется только переменной --nav-bottom в styles.css.
const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
if (standalone) {
  const fit = () => {
    const portrait = window.matchMedia('(orientation: portrait)').matches;
    const full = Math.max(portrait ? window.screen.height : window.screen.width, window.innerHeight);
    document.documentElement.style.setProperty('--app-h', full + 'px');
  };
  fit();
  [300, 1000, 2500].forEach((t) => setTimeout(fit, t));
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', () => setTimeout(fit, 300));
  window.addEventListener('pageshow', fit);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) fit(); });
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}
