// Пока идёт анимация входа, переход в приложение придерживаем, чтобы она успела доиграть.
let hold = null;
export const holdAuth = (ms) => { const p = new Promise((r) => setTimeout(r, ms)); hold = p; p.then(() => { if (hold === p) hold = null; }); };
export const releaseAuth = () => { hold = null; };
export const afterHold = () => hold || Promise.resolve();
