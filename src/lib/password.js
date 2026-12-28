// Правила пароля. Проверяются только в приложении: в настройках Supabase Auth они не заданы.
export const PASSWORD_MIN = 7;
export const PASSWORD_RULES = [
  { id: 'len', label: `минимум ${PASSWORD_MIN} символов`, ok: (p) => [...p].length >= PASSWORD_MIN },
  { id: 'letter', label: 'буква', ok: (p) => /\p{L}/u.test(p) },
  { id: 'digit', label: 'цифра', ok: (p) => /\d/.test(p) },
  { id: 'symbol', label: 'спецсимвол (! ? # …)', ok: (p) => /[^\p{L}\p{M}\d\s]/u.test(p) },
];
export const passwordOk = (p) => PASSWORD_RULES.every((r) => r.ok(p));
