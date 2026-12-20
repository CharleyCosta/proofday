// «Что нового» на платформе. Новые записи — СВЕРХУ. id растёт: по нему понимаем, прочитано или нет.
// Правило проекта: после каждого заметного для людей изменения добавляем сюда короткую запись простыми словами.
export const CHANGELOG = [
  {
    id: 3, date: '2026-12-20', title: 'Реакции, камера и новый логотип',
    items: [
      'Под сделанными делами — реакции словами вместо сердечка: «Красава», «Уважаю», «Знаю, как это тяжело» и другие',
      'В камере появился зум (ползунок или щипок двумя пальцами) и чёрно-белый режим',
      'Новый логотип на экране входа',
      'Плашка «Сейчас в деле» стала спокойнее — без сравнений',
    ],
  },
  {
    id: 2, date: '2026-12-19', title: 'Окно «Что ты можешь сделать прямо сейчас?»',
    items: [
      'Если долго листаешь ленту без своей задачи, мягко предложим начать что-то маленькое',
      'Отключается в профиле: «Напоминать, когда залипаю»',
      'Задачу можно закрыть не раньше чем через 2 минуты после старта',
    ],
  },
  {
    id: 1, date: '2026-12-18', title: 'Фото-пруфы и помощник Темп',
    items: [
      'Пруф можно снять не только видео, но и фото',
      'Раз в день Темп спросит про сон и силы и подскажет, какую задачу взять',
    ],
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
