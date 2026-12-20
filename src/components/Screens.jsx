import { useEffect, useState } from 'react';
import { api, DEMO } from '../lib/api.js';
import { ago } from '../lib/time.js';
import { AVATAR_COLORS } from '../themes.js';
import { Avatar, IEye, IEyeOff } from './Icons.jsx';
import LogoMark from './LogoMark.jsx';
import { holdAuth, releaseAuth, afterHold } from '../lib/authHold.js';
import { CHANGELOG, newsUnread, markNewsRead, markHeartSeen, heartSeenAt, fmtDay } from '../lib/changelog.js';

export function Search({ me, followingIds, onToggleFollow, onOpenProfile }) {
  const [q, setQ] = useState('');
  const [people, setPeople] = useState(null);
  useEffect(() => {
    const t = setTimeout(() => api.searchProfiles(q.trim()).then((ps) => setPeople(ps.filter((p) => p.id !== me.id))).catch(() => setPeople([])), 250);
    return () => clearTimeout(t);
  }, [q, me.id]);
  return (
    <div className="scroll pad">
      <div className="h1">Поиск</div>
      <input className="input mt14" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Найти людей" aria-label="Найти людей" />
      {!people && <div className="muted pad center">Ищу…</div>}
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
            <div className="news-text">{n.text}</div>
          </div>
        ))}
        <button className="btn btn-accent big full mt12" onClick={onClose}>Понятно</button>
      </div>
    </div>
  );
}

export function Activity({ onOpenProfile, onSeen }) {
  const [items, setItems] = useState(null);
  const [seen] = useState(heartSeenAt);           // что было прочитано ДО этого захода — для точек
  const [unreadNews, setUnreadNews] = useState(newsUnread);
  const [openNews, setOpenNews] = useState(false);
  useEffect(() => { api.activity().then(setItems).catch(() => setItems([])); markHeartSeen(); onSeen?.(); }, []);
  const news = CHANGELOG[0];
  const open = () => { setOpenNews(true); markNewsRead(); setUnreadNews(false); };
  return (
    <div className="scroll pad">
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
      {!items && <div className="muted pad center">Загружаю…</div>}
      {items && items.length === 0 && <div className="muted pad center">Здесь появятся реакции и новые подписчики.</div>}
      {(items || []).map((a, i) => (
        <div key={i} className="list-row">
          <Avatar profile={a.who} size={40} />
          <div className="grow small"><b>{a.who?.handle}</b> {a.text}</div>
          <div className="tiny muted2">{ago(a.at)}</div>
          {new Date(a.at).getTime() > seen.at && <span className="unread-dot" aria-label="Новое" />}
        </div>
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

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg('');
    holdAuth(3000); // анимация загрузки играет минимум 3 секунды
    try {
      if (mode === 'signup') {
        const r = await api.signUp(email.trim(), password);
        if (r.needsConfirm) { releaseAuth(); setMsg('Мы отправили письмо со ссылкой. Подтверди почту и войди.'); }
      } else {
        await api.signIn(email.trim(), password);
      }
      await afterHold(); // при успехе ждём, пока доиграет анимация (экран сам сменится)
    } catch (err) {
      releaseAuth();
      const m = err.message || '';
      setMsg(m.includes('Invalid login') ? 'Неверная почта или пароль.' : m.includes('already registered') ? 'Такая почта уже зарегистрирована — войди.' : m.includes('Password should') ? 'Пароль должен быть не короче 6 символов.' : 'Ошибка: ' + m);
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
        <label className="label" htmlFor="au-email">Почта</label>
        <input id="au-email" className="input" type="email" required autoComplete="email" placeholder="you@gmail.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <label className="label" htmlFor="au-pass">Пароль</label>
        <div className="pass-wrap"><input id="au-pass" className="input" type={showPass ? 'text' : 'password'} required minLength={mode === 'signup' ? 8 : 6} placeholder="Минимум 8 символов" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" className="pass-eye" onClick={() => setShowPass(!showPass)} aria-label={showPass ? 'Скрыть пароль' : 'Показать пароль'} aria-pressed={showPass}>
            {showPass ? <IEyeOff size={20} /> : <IEye size={20} />}
          </button>
        </div>
        <div className="auth-submit">
          <button className={'btn btn-accent big full' + (busy ? ' is-loading' : '')} disabled={busy} aria-busy={busy}>
            <span className="auth-label">{mode === 'signup' ? 'Создать аккаунт' : 'Войти'}</span>
            {busy && (
              <span className="auth-loader" role="status" aria-label="Входим">
                <svg className="auth-orbit" viewBox="0 0 56 56" aria-hidden="true"><rect x="1" y="1" width="54" height="54" rx="17" pathLength="100" /></svg>
                <svg className="auth-arrow" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 18L18 6M9 6h9v9" /></svg>
              </span>
            )}
          </button>
        </div>
        {msg && <div className="error">{msg}</div>}
        <button type="button" className="link-btn" onClick={() => { setMode(mode === 'signup' ? 'signin' : 'signup'); setMsg(''); }}>
          {mode === 'signup' ? 'Уже есть аккаунт? Войти' : 'Нет аккаунта? Создать'}
        </button>
      </form>
    </div>
  );
}

export function Onboarding({ onSaved, onSignOut }) {
  const [handle, setHandle] = useState('');
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [color, setColor] = useState(AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const clean = handle.toLowerCase().replace(/[^a-z0-9._]/g, '');

  const submit = async (e) => {
    e.preventDefault();
    if (clean.length < 3) return setMsg('Ник — минимум 3 символа: латиница, цифры, точка или _.');
    setBusy(true); setMsg('');
    try { onSaved(await api.saveProfile({ handle: clean, name: name.trim() || clean, bio: bio.trim(), avatar_color: color })); }
    catch (err) { setMsg(err.message.includes('duplicate') || err.message.includes('unique') ? 'Этот ник уже занят, выбери другой.' : 'Ошибка: ' + err.message); }
    setBusy(false);
  };

  return (
    <div className="screen center-screen">
      <form className="auth" onSubmit={submit}>
        <div className="h1">Давай знакомиться</div>
        <div className="muted center">Лицо показывать не нужно — только ник и имя.</div>
        <label className="label" htmlFor="ob-handle">Ник</label>
        <input id="ob-handle" className="input" value={clean} maxLength={24} onChange={(e) => setHandle(e.target.value)} placeholder="например, vlad.does" autoCapitalize="none" />
        <label className="label" htmlFor="ob-name">Имя</label>
        <input id="ob-name" className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Как тебя называть" />
        <label className="label" htmlFor="ob-bio">О себе (по желанию)</label>
        <input id="ob-bio" className="input" value={bio} maxLength={160} onChange={(e) => setBio(e.target.value)} placeholder="Например: борюсь с прокрастинацией публично" />
        <div className="label">Цвет аватарки</div>
        <div className="row gap8 wrap">
          {AVATAR_COLORS.map((c) => <button type="button" key={c} className="swatch" aria-label={'Цвет ' + c} style={{ background: c, outline: color === c ? '2px solid var(--text)' : 'none' }} onClick={() => setColor(c)} />)}
        </div>
        <button className="btn btn-accent big full" disabled={busy}>{busy ? 'Сохраняю…' : 'Готово'}</button>
        {msg && <div className="error">{msg}</div>}
        <button type="button" className="link-btn" onClick={onSignOut}>Выйти</button>
      </form>
    </div>
  );
}
