// Реакции под выполненными делами — словами, без иконок. Одна реакция от человека на задачу.
export const REACTIONS = [
  ['krasava', 'Красава'],
  ['inspired', 'Вдохновил(а)'],
  ['respect', 'Уважаю'],
  ['hard', 'Знаю, как это тяжело'],
  ['metoo', 'Я тоже так сделаю'],
  ['support', 'Поддерживаю'],
];
export const REACTION_LABEL = Object.fromEntries(REACTIONS);
export const reactionLabel = (kind) => REACTION_LABEL[kind] || 'Поддерживаю';
