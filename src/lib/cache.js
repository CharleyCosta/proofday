// Память вкладок: что уже загружали, показываем сразу, а свежие данные подтягиваем следом.
// Живёт, пока открыто приложение. Заранее грузим вкладки, чтобы переход был без капсулы загрузки.
import { api } from './api.js';

const mem = new Map();
export const cached = (key) => mem.get(key);
export const remember = (key, value) => { mem.set(key, value); return value; };

export function prefetchTabs(meId) {
  const soft = (p) => p.catch(() => {});
  soft(api.searchProfiles('').then((ps) => remember('search:', ps)));
  soft(api.activity().then((a) => remember('activity', a)));
  soft(api.userTasks(meId).then((t) => remember('tasks:' + meId, t)));
  soft(api.followCounts(meId).then((c) => remember('counts:' + meId, c)));
}
