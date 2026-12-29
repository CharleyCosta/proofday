import { useEffect, useState } from 'react';

// Как помечать задачи в одном посте: буквы (a, b, c) или цифры (1, 2, 3). Настройка в профиле, хранится на устройстве.
const KEY = 'pd-markers';
export const getMarkers = () => { try { return localStorage.getItem(KEY) === 'digits' ? 'digits' : 'letters'; } catch { return 'letters'; } };
export const setMarkers = (v) => { try { localStorage.setItem(KEY, v); } catch {} window.dispatchEvent(new Event('pd-markers')); };
export const marker = (i, mode) => (mode === 'digits' ? String(i + 1) : String.fromCharCode(97 + i));
export function useMarkers() {
  const [m, setM] = useState(getMarkers);
  useEffect(() => { const f = () => setM(getMarkers()); window.addEventListener('pd-markers', f); return () => window.removeEventListener('pd-markers', f); }, []);
  return m;
}
export const MAX_ITEMS = 10;
