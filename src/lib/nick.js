// Случайный анонимный ник: «какой.кто.число», например quiet.fox.47 (50 × 50 × 90 = 225 000 вариантов).
const HOW = 'quiet brave calm bright swift kind bold lucky sunny sharp warm cool wild soft clever steady happy fresh silent gentle proud eager early late new keen mild merry noble rapid shiny smart solid still strong super tidy true vivid wise young zesty agile cosy free light magic neat prime'.split(' ');
const WHO = 'fox owl cat bear wolf deer hare lynx otter panda koala seal whale tiger lion puma raven swan hawk crow robin finch heron crane duck goose frog toad turtle gecko moth bee ant crab fish shark ray mole bat yak bison moose goat ram pony zebra lemur sloth badger beaver'.split(' ');
const rnd = (n) => Math.floor(Math.random() * n);
export const randomNick = () => `${HOW[rnd(HOW.length)]}.${WHO[rnd(WHO.length)]}.${10 + rnd(90)}`;
