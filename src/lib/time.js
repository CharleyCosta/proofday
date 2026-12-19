const pad = (n) => String(n).padStart(2, '0');

export const hm = (d) => pad(d.getHours()) + ':' + pad(d.getMinutes());
export const hms = (d) => hm(d) + ':' + pad(d.getSeconds());
export const dayKey = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const shortDate = (d) => d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '');
export const longDate = (d) => d.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export function ago(iso) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return 'сейчас';
  if (m < 60) return m + ' мин';
  const h = Math.round(m / 60);
  if (h < 24) return h + ' ч';
  return shortDate(new Date(iso));
}

export function duration(fromIso, toIso) {
  const m = Math.max(1, Math.round((new Date(toIso) - new Date(fromIso)) / 60000));
  return m < 60 ? m + ' мин' : Math.floor(m / 60) + ' ч ' + (m % 60) + ' мин';
}

export const mmss = (sec) => Math.floor(sec / 60) + ':' + pad(sec % 60);

// Открытая задача старше суток тихо уходит из общей ленты, без пометки «провал».
export const STALE_MS = 24 * 3600 * 1000;
export const isStale = (t) => !t.done_at && Date.now() - new Date(t.started_at).getTime() > STALE_MS;

// Склонение: plural(2, ['задача', 'задачи', 'задач']) → 'задачи'.
export function plural(n, [one, few, many]) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b === 1) return one;
  if (b >= 2 && b <= 4) return few;
  return many;
}

// Закрыть задачу можно не раньше чем через 2 минуты после старта — чтобы не хитрили.
export const MIN_TASK_MS = 2 * 60 * 1000;
export const finishOpensAt = (t) => new Date(new Date(t.started_at).getTime() + MIN_TASK_MS);
