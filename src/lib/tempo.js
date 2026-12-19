export const WEIGHTS = {
  light: { label: 'Лёгкая', dots: '●○○', n: 0 },
  medium: { label: 'Средняя', dots: '●●○', n: 1 },
  hard: { label: 'Сложная', dots: '●●●', n: 2 },
};

export const FEELS = { hard: 'Через «не хочу»', ok: 'Нормально', joy: 'В кайф' };

export const FEEL_HINT = {
  hard: 'Сделать через «не хочу» — это и есть дисциплина. Кайф не обязателен: мышца растёт именно от сопротивления. Засчитано с уважением.',
  ok: 'Ровно и без драмы — отличный рабочий режим.',
  joy: 'Круто! Запомни, что помогло войти в поток, — это можно повторить.',
};

export const SLEEP_OPTS = [['Плохо', 'меньше 6 ч'], ['Нормально', '6–7 ч'], ['Отлично', '8+ ч']];
export const ENERGY_OPTS = [['Мало', 'еле встал'], ['Средне', 'рабочий режим'], ['Много', 'горы сверну']];

// Простые правила, без ИИ: сон + силы → тип дня → рекомендуемая тяжесть задачи.
export function tempoAdvice(checkin) {
  if (!checkin) {
    return { mood: 'calm', rec: null, day: '', text: '' };
  }
  const { sleep, energy } = checkin;
  if (sleep === 0 && energy === 2) {
    return { mood: 'calm', rec: 'medium', day: 'бодрость на недосыпе', text: 'Сил вроде много, но ночь была короткой — энергия может резко закончиться. Возьми среднюю задачу, сложную оставь на день после хорошего сна.' };
  }
  const sc = sleep + energy;
  if (sc <= 1) return { mood: 'sleepy', rec: 'light', day: 'бережный день', text: 'Сил сегодня мало — и это нормально. Не бери сложное: оно может оказаться непосильным. Одна лёгкая задача — уже победа. Дисциплина растёт как мышца: с отдыхом.' };
  if (sc >= 4) return { mood: 'happy', rec: 'hard', day: 'день для сложного', text: 'Ты выспался и полон сил — отличный момент для сложной задачи, которую давно откладываешь. Такие дни — твой шанс.' };
  return { mood: 'calm', rec: 'medium', day: 'средний день', text: 'Средний день. Подойдёт задача средней сложности или пара лёгких. Прислушивайся к себе: пойдёт легко — можно взять больше.' };
}

export function weightHint(rec, weight) {
  if (!rec || WEIGHTS[weight].n <= WEIGHTS[rec].n) return '';
  return rec === 'light'
    ? 'Сегодня мало сил — сложная задача может выжать до нуля. Может, начать с её первого маленького шага? Решать тебе.'
    : 'Для сегодняшнего состояния это тяжеловато. Если чувствуешь, что потянешь, — вперёд. Если нет, можно взять задачу полегче.';
}

export function fitTag(rec, weight) {
  if (!rec) return { tag: '', best: false, ok: true };
  if (weight === rec) return { tag: 'лучше всего сегодня', best: true, ok: true };
  if (WEIGHTS[weight].n <= WEIGHTS[rec].n) return { tag: 'тоже по силам', best: false, ok: true };
  return { tag: 'лучше в другой день', best: false, ok: false };
}
