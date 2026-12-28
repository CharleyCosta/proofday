import { randomNick } from '../lib/nick.js';
import { PASSWORD_MIN, PASSWORD_RULES, passwordOk } from '../lib/password.js';
import { useEffect, useState } from 'react';
import { api, DEMO } from '../lib/api.js';
import { cached, remember } from '../lib/cache.js';
import { ago } from '../lib/time.js';
import { Avatar, IEye, IEyeOff, GlassLoader } from './Icons.jsx';
import LogoMark from './LogoMark.jsx';
import { CHANGELOG, newsUnread, markNewsRead, markHeartSeen, heartSeenAt, fmtDay } from '../lib/changelog.js';

export function Search({ me, followingIds, onToggleFollow, onOpenProfile }) {
  const [q, setQ] = useState('');
  const [people, setPeople] = useState(() => cached('search:')?.filter((p) => p.id !== me.id) || null);
  useEffect(() => {
    const qq = q.trim();
    const t = setTimeout(() => api.searchProfiles(qq).then((ps) => { if (!qq) remember('search:', ps); setPeople(ps.filter((p) => p.id !== me.id)); }).catch(() => setPeople([])), qq ? 250 : 0);
    return () => clearTimeout(t);
  }, [q, me.id]);
  return (
    <div className="scroll pad safe-top">
      <div className="h1">Поиск</div>
      <input className="input mt14" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Найти людей" aria-label="Найти людей" />
      {!people && <GlassLoader label="Ищу" />}
      {people && people.length === 0 && <div className="muted pad center">Никого не нашлось.</div>}
      {(people || []).map((p) => {
        const f = followingIds.includes(p.id);
        return (
          <div key={p.id} className="list-row">
            <button className="plain" onClick={() => onOpenProfile(p.id)} aria-label={'Профиль ' + p.handle}><Avatar profile={p} size={40} /></button>
            <button className="plain grow left" onClick={() => onOpenProfile(p.id)}>
              <div className="strong">{p.handle}</div>
              <div className="muted small">{p.name}</div>
            </button>
            <button className={'chip-btn ' + (f ? 'ghost' : 'solid')} onClick={() => onToggleFollow(p.id, !f)}>{f ? 'Вы подписаны' : 'Подписаться'}</button>
          </div>
        );
      })}
    </div>
  );
}

// Значок ProofDay для системных сообщений: наша стрелка в обводке.
function SysMark() {
  return (
    <div className="sys-mark" aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17L17 7M10 7h7v7" /></svg>
    </div>
  );
}

function NewsSheet({ onClose }) {
  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet sheet-scroll" role="dialog" aria-modal="true" aria-label="Что нового" onClick={(e) => e.stopPropagation()}>
        <div className="h3">Что нового</div>
        {CHANGELOG.map((n, k) => (
          <div key={n.id} className="news-item">
            <div className="news-date">{k === 0 && <span className="news-new">NEW</span>}{fmtDay(n.date)}</div>
            <div className="news-text">{n.text.split('\n').map((line, k) => { const [, num, rest] = line.match(/^(\d+\.)?(.*)$/); return <div key={k}>{num && <b className="news-num">{num}</b>}{rest}</div>; })}</div>
          </div>
        ))}
        <button className="btn btn-accent big full mt12" onClick={onClose}>Понятно</button>
      </div>
    </div>
  );
}

export function Activity({ onOpenProfile, onSeen }) {
  const [items, setItems] = useState(() => cached('activity') || null);
  const [seen] = useState(heartSeenAt);           // что было прочитано ДО этого захода — для точек
  const [unreadNews, setUnreadNews] = useState(newsUnread);
  const [openNews, setOpenNews] = useState(false);
  useEffect(() => { api.activity().then((a) => setItems(remember('activity', a))).catch(() => setItems((x) => x || [])); markHeartSeen(); onSeen?.(); }, []);
  const news = CHANGELOG[0];
  const open = () => { setOpenNews(true); markNewsRead(); setUnreadNews(false); };
  return (
    <div className="scroll pad safe-top">
      <div className="h1">Активность</div>
      {news && (
        <button className="news-pin" onClick={open}>
          <SysMark />
          <div className="grow">
            <div className="small"><b>ProofDay</b> · Что нового</div>
            <div className="small soft">{news.title}</div>
            <div className="tiny muted2 mt4">{fmtDay(news.date)} · нажми, чтобы посмотреть</div>
          </div>
          {unreadNews && <span className="unread-dot" aria-label="Не прочитано" />}
        </button>
      )}
      {!items && <GlassLoader />}
      {items && items.length === 0 && <div className="muted pad center">Здесь появятся реакции и новые подписчики.</div>}
      {(items || []).map((a, i) => (
        <button key={i} className="list-row activity-row" onClick={() => a.who && onOpenProfile(a.who.id)}>
          <Avatar profile={a.who} size={40} />
          <div className="grow small"><b>{a.who?.handle}</b> {a.text}</div>
          <div className="tiny muted2">{ago(a.at)}</div>
          {new Date(a.at).getTime() > seen.at && <span className="unread-dot" aria-label="Новое" />}
        </button>
      ))}
      {openNews && <NewsSheet onClose={() => setOpenNews(false)} />}
    </div>
  );
}

export function Auth() {
  const [mode, setMode] = useState('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [sentTo, setSentTo] = useState(''); // ждём, пока подтвердят почту

  const submit = async (e) => {
    e.preventDefault();
    if (mode === 'signup' && !passwordOk(password)) { setMsg('Пароль пока не подходит — смотри подсказки под полем.'); return; }
    setBusy(true); setMsg('');
    await new Promise((r) => setTimeout(r, 2000)); // сначала 2 секунды анимации, потом вход
    try {
      if (mode === 'signup') {
        const r = await api.signUp(email.trim(), password);
        if (r.needsConfirm) { setSentTo(email.trim()); setMode('signin'); setPassword(''); }
      } else {
        await api.signIn(email.trim(), password);
      }
    } catch (err) {
      const m = err.message || '';
      setMsg(m.includes('Email not confirmed') ? 'Почта ещё не подтверждена — проверь письмо и перейди по ссылке.' : m.includes('rate limit') || m.includes('not authorized') ? 'Сейчас не получается отправить письмо. Попробуй позже.' : m.includes('Invalid login') ? 'Неверная почта или пароль.' : m.includes('already registered') ? 'Такая почта уже зарегистрирована — войди.' : m.includes('Password should') ? 'Пароль не подходит под правила — попробуй сложнее.' : 'Ошибка: ' + m);
    }
    setBusy(false);
  };

  return (
    <div className="screen center-screen">
      <form className="auth" onSubmit={submit}>
        <LogoMark size={200} />
        <div className="logo big">Proof<span>Day</span></div>
        <div className="muted center">Пока ты настраиваешься — кто-то уже делает.<br />Покажи, что делаешь ты.</div>
        {DEMO && <div className="note-card small">Демо-режим: база ещё не подключена, всё хранится только в этом браузере. Введи любую почту и пароль.</div>}
        {sentTo && (
          <div className="mail-card" role="status">
            <div className="mail-title">Проверь почту</div>
            <div>Мы отправили письмо на <b>{sentTo}</b>. Перейди по ссылке в нём и войди.</div>
          </div>
        )}
        <label className="label" htmlFor="au-email">Почта</label>
        <input id="au-email" className="input" type="email" required autoComplete="email" placeholder="you@gmail.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <label className="label" htmlFor="au-pass">Пароль</label>
        <div className="pass-wrap"><input id="au-pass" className="input" type={showPass ? 'text' : 'password'} required minLength={mode === 'signup' ? undefined : 6} placeholder={mode === 'signup' ? `Минимум ${PASSWORD_MIN} символов` : 'Твой пароль'} aria-describedby={mode === 'signup' ? 'pass-rules' : undefined} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={(e) => { setPassword(e.target.value); setMsg(''); }} />
          <button type="button" className="pass-eye" onClick={() => setShowPass(!showPass)} aria-label={showPass ? 'Скрыть пароль' : 'Показать пароль'} aria-pressed={showPass}>
            {showPass ? <IEyeOff size={20} /> : <IEye size={20} />}
          </button>
        </div>
        {mode === 'signup' && (
          <ul id="pass-rules" className="pass-rules" aria-live="polite">
            {PASSWORD_RULES.map((r) => { const ok = r.ok(password); return <li key={r.id} className={ok ? 'ok' : ''}><span aria-hidden="true">{ok ? '✓' : '·'}</span>{r.label}<span className="sr-only">{ok ? ' — есть' : ' — не хватает'}</span></li>; })}
          </ul>
        )}
        <button className="btn btn-accent big full" disabled={busy}>{mode === 'signup' ? 'Создать аккаунт' : 'Войти'}</button>
        {msg && <div className="error">{msg}</div>}
        <button type="button" className="link-btn" onClick={() => { setMode(mode === 'signup' ? 'signin' : 'signup'); setMsg(''); setSentTo(''); }}>
          {mode === 'signup' ? 'Уже есть аккаунт? Войти' : 'Нет аккаунта? Создать'}
        </button>
      </form>
      {busy && (
        <AuthLoader label="Входим" />
      )}
    </div>
  );
}

export function Onboarding({ onSaved, onSignOut }) {
  const [handle, setHandle] = useState('');
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const clean = handle.toLowerCase().replace(/[^a-z0-9._]/g, '');
  const [custom, setCustom] = useState(false); // false — анонимный вход с готовым ником
  const [nick, setNick] = useState(randomNick);
  const taken = (err) => err.message.includes('duplicate') || err.message.includes('unique');

  const startAnon = async () => {
    setBusy(true); setMsg('');
    let next = nick;
    for (let i = 0; i < 5; i++) {
      try { onSaved(await api.saveProfile({ handle: next, name: next, bio: '' })); break; }
      catch (err) {
        if (!taken(err) || i === 4) { setMsg('Ошибка: ' + err.message); break; }
        next = randomNick(); setNick(next);
      }
    }
    setBusy(false);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (clean.length < 3) return setMsg('Ник — минимум 3 символа: латиница, цифры, точка или _.');
    setBusy(true); setMsg('');
    try { onSaved(await api.saveProfile({ handle: clean, name: name.trim() || clean, bio: bio.trim() })); }
    catch (err) { setMsg(taken(err) ? 'Этот ник уже занят, выбери другой.' : 'Ошибка: ' + err.message); }
    setBusy(false);
  };

  if (!custom) return (
    <div className="screen center-screen">
      <div className="auth ob-anon">
        <div className="h1">Твой ник готов</div>
        <div className="nick-box">
          <span className="nick-value" aria-live="polite">{nick}</span>
          <button type="button" className="pass-eye" onClick={() => setNick(randomNick())} aria-label="Другой ник">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 3v4h-4" /></svg>
          </button>
        </div>
        <div className="nick-note">Ты пока аноним. Имя не нужно.</div>
        <button type="button" className="btn btn-accent full ob-start" onClick={startAnon} disabled={busy}>{busy ? 'Сохраняю…' : 'Начать'}</button>
        <button type="button" className="btn full ob-second" onClick={() => { setCustom(true); setMsg(''); }} disabled={busy}>Заполнить свой профиль</button>
        {msg && <div className="error">{msg}</div>}
        <button type="button" className="link-btn" onClick={onSignOut}>Выйти</button>
      </div>
    </div>
  );

  return (
    <div className="screen center-screen">
      <form className="auth" onSubmit={submit}>
        <div className="h1">Давай знакомиться</div>
        <label className="label" htmlFor="ob-handle">Ник</label>
        <input id="ob-handle" className="input" value={clean} maxLength={24} onChange={(e) => setHandle(e.target.value)} placeholder="например, vlad.does" autoCapitalize="none" />
        <label className="label" htmlFor="ob-name">Имя</label>
        <input id="ob-name" className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Как тебя называть" />
        <label className="label" htmlFor="ob-bio">О себе (по желанию)</label>
        <input id="ob-bio" className="input" value={bio} maxLength={160} onChange={(e) => setBio(e.target.value)} placeholder="Например: борюсь с прокрастинацией публично" />
        <button className="btn btn-accent big full" disabled={busy}>{busy ? 'Сохраняю…' : 'Готово'}</button>
        {msg && <div className="error">{msg}</div>}
        <button type="button" className="link-btn" onClick={() => { setCustom(false); setMsg(''); }}>Назад</button>
      </form>
    </div>
  );
}

// Загрузка «плитка со стрелкой + огонёк по контуру»: при входе в аккаунт и перед камерой.
export function AuthLoader({ label, className = '' }) {
  return (
    <div className={'auth-overlay ' + className} role="status" aria-label={label}>
      <span className="auth-loader">
        <svg className="auth-orbit" viewBox="0 0 96 96" aria-hidden="true"><rect x="1.5" y="1.5" width="93" height="93" rx="28.5" pathLength="100" /></svg>
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 18L18 6M9 6h9v9" /></svg>
      </span>
    </div>
  );
}
