// Реакции словами, без иконок. Одна реакция от человека на задачу. У каждой свой цвет.
export const REACTIONS = [
  ['krasava', 'Красава'],
  ['inspired', 'Вдохновил(а)'],
  ['respect', 'Уважаю'],
  ['hard', 'Знаю, как это тяжело'],
  ['metoo', 'Я тоже так сделаю'],
  ['support', 'Поддерживаю'],
];
// Поддержка, пока человек ещё делает
export const LIVE_REACTIONS = [
  ['go', 'Давай, ты сможешь'],
  ['withyou', 'Я с тобой'],
  ['support', 'Поддерживаю'],
];
export const REACTION_LABEL = Object.fromEntries([...REACTIONS, ...LIVE_REACTIONS]);
export const reactionLabel = (kind) => REACTION_LABEL[kind] || 'Поддерживаю';

// Без оранжевого и красного (выбор владельца)
const COLORS = { go: '#a970ff', withyou: '#339cff', support: '#3ddc84', krasava: '#4de3e3', inspired: '#a970ff', respect: '#8fa2ff', hard: '#ff7ac3', metoo: '#339cff' };
export const reactionColor = (kind) => COLORS[kind] || COLORS.support;
