// «Что нового» на платформе. Новые записи — СВЕРХУ. id растёт: по нему понимаем, прочитано или нет.
// Правило проекта: мелкие изменения копим и публикуем ОДНОЙ записью с несколькими пунктами, чтобы не дёргать людей.
// id только растёт (не переиспользовать старые), иначе запись не покажется непрочитанной.
export const CHANGELOG = [
  {
    id: 6, date: '2026-12-20', title: 'Обновление',
    // Текст — дословно как написал владелец, одним сообщением.
    text: '1. Обновленный логотип.\n2. Более комфортная кнопка изменения темы в формате переключателя.\n3. Новый дизайн уведомлений.',
  },
];
export const LATEST_NEWS = CHANGELOG[0]?.id || 0;
const NEWS_KEY = 'pd-news-read';      // последняя прочитанная запись (открыл «Что нового»)
const HEART_KEY = 'pd-heart-seen';    // когда последний раз заходил в «Активность»
export const newsUnread = () => Number(localStorage.getItem(NEWS_KEY) || 0) < LATEST_NEWS;
export const markNewsRead = () => localStorage.setItem(NEWS_KEY, String(LATEST_NEWS));
export const heartSeenAt = () => JSON.parse(localStorage.getItem(HEART_KEY) || '{"at":0,"news":0}');
export const markHeartSeen = () => localStorage.setItem(HEART_KEY, JSON.stringify({ at: Date.now(), news: LATEST_NEWS }));
export const fmtDay = (d) => new Date(d + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
