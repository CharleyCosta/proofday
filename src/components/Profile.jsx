import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api.js';
import { dayKey, isStale, plural } from '../lib/time.js';
import { THEMES, AVATAR_COLORS } from '../themes.js';
import { Avatar, IBack } from './Icons.jsx';
import Post from './Post.jsx';

function stats(tasks) {
  const done = tasks.filter((t) => t.done_at);
  const perDay = {};
  for (const t of done) { const k = dayKey(new Date(t.done_at)); perDay[k] = (perDay[k] || 0) + 1; }
  const day = new Date(); day.setHours(12, 0, 0, 0);
  let streak = 0;
  const cur = new Date(day);
  if (!perDay[dayKey(cur)]) cur.setDate(cur.getDate() - 1);
  while (perDay[dayKey(cur)]) { streak++; cur.setDate(cur.getDate() - 1); }
  const heat = [];
  const start = new Date(day); start.setDate(start.getDate() - 83);
  for (let i = 0; i < 84; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    const n = perDay[dayKey(d)] || 0;
    heat.push({ key: dayKey(d), n, lvl: Math.min(3, n) });
  }
  const settled = tasks.filter((t) => t.done_at || isStale(t));
  const rate = settled.length ? Math.round((done.length / settled.length) * 100) : null;
  const m = day.getMonth(), y = day.getFullYear();
  const inMonth = (t, mm, yy) => { const d = new Date(t.done_at); return d.getMonth() === mm && d.getFullYear() === yy; };
  const m1 = done.filter((t) => inMonth(t, m, y)).length;
  const pm = m === 0 ? 11 : m - 1, py = m === 0 ? y - 1 : y;
  const m0 = done.filter((t) => inMonth(t, pm, py)).length;
  return { streak, total: done.length, rate, heat, m1, m0, hard: done.filter((t) => t.feel === 'hard').length };
}

const HEAT = ['var(--divider)', 'color-mix(in srgb, var(--accent) 35%, var(--surface))', 'color-mix(in srgb, var(--accent) 65%, var(--surface))', 'var(--accent)'];

export default function Profile({ userId, me, isFollowing, onToggleFollow, onBack, onFinish, onOpenProfile, onStart, showDur, setShowDur, themeKey, setTheme, onProfileSaved, onSignOut, reloadKey }) {
  const isMe = userId === me.id;
  const [profile, setProfile] = useState(isMe ? me : null);
  const [tasks, setTasks] = useState(null);
  const [counts, setCounts] = useState({ followers: 0, following: 0 });
  const [tab, setTab] = useState('all');
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: me.name, bio: me.bio, avatar_color: me.avatar_color });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isMe) api.profile(userId).then(setProfile);
    else setProfile(me);
    api.userTasks(userId).then(setTasks).catch(() => setTasks([]));
    api.followCounts(userId).then(setCounts).catch(() => {});
  }, [userId, reloadKey, isFollowing, me]);

  const st = useMemo(() => stats(tasks || []), [tasks]);
  const live = (tasks || []).find((t) => !t.done_at && !isStale(t));
  const list = (tasks || []).filter((t) => (tab === 'all' || t.done_at) && (isMe || !isStale(t)));

  const react = (task, kind) => {
    setTasks((ts) => ts.map((t) => t.id === task.id ? { ...t, likes: [...t.likes.filter((l) => l.user_id !== me.id), ...(kind ? [{ user_id: me.id, kind, profile: me }] : [])] } : t));
    api.react(task.id, kind).catch(() => {});
  };
  const remove = async (task) => {
    if (!window.confirm('Удалить задачу «' + task.title + '» вместе с видео?')) return;
    await api.deleteTask(task);
    setTasks((ts) => ts.filter((t) => t.id !== task.id));
  };
  const share = async () => {
    const url = location.origin + '/?u=' + profile.handle;
    try { if (navigator.share) await navigator.share({ title: 'ProofDay — @' + profile.handle, url }); else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } } catch { /* отменено */ }
  };
  const saveEdit = async () => {
    const saved = await api.saveProfile({ handle: me.handle, name: form.name.trim() || me.name, bio: form.bio.trim(), avatar_color: form.avatar_color });
    onProfileSaved(saved); setEditing(false);
  };

  if (!profile) return <div className="scroll"><div className="muted pad center">Загружаю профиль…</div></div>;

  return (
    <div className="scroll">
      <div className="pad">
        {!isMe && <button className="icon-btn plain-bg" onClick={onBack} aria-label="Назад"><IBack size={20} /></button>}
        <div className="row between" style={{ alignItems: 'flex-start' }}>
          <div className="grow">
            <div className="h1">{profile.name}</div>
            <div className="muted small">@{profile.handle}</div>
          </div>
          <Avatar profile={profile} size={68} ring={live ? 'color-mix(in srgb, var(--text) 75%, transparent)' : 'var(--accent)'} />
        </div>
        {profile.bio && <div className="body mt10">{profile.bio}</div>}
        <div className="muted small mt8"><b className="text">{counts.followers}</b> {plural(counts.followers, ['подписчик', 'подписчика', 'подписчиков'])} · <b className="text">{counts.following}</b> {plural(counts.following, ['подписка', 'подписки', 'подписок'])}</div>
        {live && <div className="pill live-pill mt10"><span className="dot" />Сейчас делает: {live.title}</div>}

        <div className="grid3 gap8 mt14">
          <div className="stat"><div className="stat-num accent">{st.streak}</div><div className="stat-label">{plural(st.streak, ['день', 'дня', 'дней'])} подряд с галочкой</div></div>
          <div className="stat"><div className="stat-num">{st.total}</div><div className="stat-label">{plural(st.total, ['задача', 'задачи', 'задач'])} с пруфом</div></div>
          <div className="stat"><div className="stat-num">{st.rate === null ? '—' : st.rate + '%'}</div><div className="stat-label">доводит до конца</div></div>
        </div>
        <div className="small soft mt10"><b className="text">{st.hard} {plural(st.hard, ['задача', 'задачи', 'задач'])}</b> {st.hard % 10 === 1 && st.hard % 100 !== 11 ? 'сделана' : 'сделано'} через «не хочу». Это и есть сила воли.</div>

        <div className="card-flat mt10">
          <div className="row between tiny strong muted"><span>Галочки за 12 недель</span><span>сегодня →</span></div>
          <div className="small soft mt6">Этот месяц: <b className="accent">{st.m1}</b> · прошлый: {st.m0} — {st.m1 >= st.m0 ? 'ты растёшь в своём темпе' : 'спад бывает, это нормально'}</div>
          <div className="heat">
            {st.heat.map((h) => <div key={h.key} title={h.key + ': ' + h.n} style={{ background: HEAT[h.lvl] }} />)}
          </div>
          <div className="tiny muted2 mt6">Пустая клетка — не провал. Пропуски — тоже часть пути.</div>
        </div>

        <div className="grid2 gap8 mt12">
          {isMe
            ? <button className="btn btn-ghost" onClick={() => setEditing(!editing)}>{editing ? 'Закрыть' : 'Редактировать'}</button>
            : <button className={'btn ' + (isFollowing ? 'btn-ghost' : 'btn-accent')} onClick={() => onToggleFollow(userId, !isFollowing)}>{isFollowing ? 'Вы подписаны' : 'Подписаться'}</button>}
          <button className="btn btn-ghost" onClick={share}>{copied ? 'Ссылка скопирована' : 'Поделиться'}</button>
        </div>

        {editing && (
          <div className="card-flat mt12 col gap8">
            <label className="label" htmlFor="ed-name">Имя</label>
            <input id="ed-name" className="input" value={form.name} maxLength={40} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <label className="label" htmlFor="ed-bio">О себе</label>
            <input id="ed-bio" className="input" value={form.bio} maxLength={160} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
            <div className="label">Цвет аватарки</div>
            <div className="row gap8 wrap">
              {AVATAR_COLORS.map((c) => <button key={c} className="swatch" aria-label={'Цвет ' + c} style={{ background: c, outline: form.avatar_color === c ? '2px solid var(--text)' : 'none' }} onClick={() => setForm({ ...form, avatar_color: c })} />)}
            </div>
            <button className="btn btn-accent mt8" onClick={saveEdit}>Сохранить</button>
          </div>
        )}
      </div>

      <div className="tabs">
        <button className={tab === 'all' ? 'on' : ''} onClick={() => setTab('all')}>Задачи</button>
        <button className={tab === 'done' ? 'on' : ''} onClick={() => setTab('done')}>Сделано</button>
      </div>
      {!tasks && <div className="muted pad center">Загружаю…</div>}
      {tasks && list.length === 0 && <div className="muted pad center">{isMe ? 'Здесь появятся твои задачи. Начни первую!' : 'Пока нет задач.'}</div>}
      {list.map((t) => (
        <Post key={t.id} task={t} me={me.id} showDur={showDur} onOpenProfile={onOpenProfile} onReact={react} onStartOwn={() => onStart()} onFinish={onFinish} onDelete={isMe ? remove : null} />
      ))}

      {isMe && (
        <div className="pad col gap12">
          <div className="card-flat">
            <div className="row gap12">
              <div className="grow">
                <div className="strong small">Показывать, сколько заняла задача</div>
                <div className="tiny muted mt4">Выключено по умолчанию: никаких таймеров и гонки со временем. Включи, если хочешь учиться чувствовать время.</div>
              </div>
              <button className={'switch' + (showDur ? ' on' : '')} role="switch" aria-checked={showDur} aria-label="Показывать длительность" onClick={() => setShowDur(!showDur)}><span /></button>
            </div>
          </div>
          <AskToggle />
          <NudgeToggle />
          <div className="card-flat">
            <div className="tiny strong muted">Тема оформления</div>
            <div className="grid4 gap8 mt10">
              {Object.entries(THEMES).map(([k, t]) => (
                <button key={k} className="theme-tile" aria-label={'Тема ' + t.name} style={{ background: t.bg, borderColor: k === themeKey ? 'var(--accent)' : t.border, color: t.text }} onClick={() => setTheme(k)}>
                  <span style={{ background: t.accent }} />{t.name}
                </button>
              ))}
            </div>
          </div>
          <div className="tiny muted2 center">Темп — поддержка, а не медицинский совет. При проблемах со сном или самочувствием обратись к врачу.</div>
          <button className="btn btn-ghost" onClick={onSignOut}>Выйти из аккаунта</button>
        </div>
      )}
    </div>
  );
}

// «Спрашивать о сне и силах» — обратная сторона галочки «Больше не спрашивать» в окне.
function AskToggle() {
  const [on, setOn] = useState(() => !localStorage.getItem('pd-checkin-never'));
  const toggle = () => { const v = !on; setOn(v); v ? localStorage.removeItem('pd-checkin-never') : localStorage.setItem('pd-checkin-never', '1'); };
  return (
    <div className="card-flat">
      <div className="row gap12">
        <div className="grow">
          <div className="strong small">Спрашивать о сне и силах</div>
          <div className="tiny muted mt4">Раз в день Темп спросит, как ты спал, и подскажет, какую задачу лучше взять.</div>
        </div>
        <button className={'switch' + (on ? ' on' : '')} role="switch" aria-checked={on} aria-label="Спрашивать о сне и силах" onClick={toggle}><span /></button>
      </div>
    </div>
  );
}

function NudgeToggle() {
  const [on, setOn] = useState(() => !localStorage.getItem('pd-nudge-off'));
  const toggle = () => { const v = !on; setOn(v); v ? localStorage.removeItem('pd-nudge-off') : localStorage.setItem('pd-nudge-off', '1'); };
  return (
    <div className="card-flat">
      <div className="row gap12">
        <div className="grow">
          <div className="strong small">Напоминать, когда залипаю</div>
          <div className="tiny muted mt4">Если листаешь ленту и у тебя нет задачи в процессе, появится окно «Что ты можешь сделать прямо сейчас?». Не чаще 3 раз в день.</div>
        </div>
        <button className={'switch' + (on ? ' on' : '')} role="switch" aria-checked={on} aria-label="Напоминать, когда залипаю" onClick={toggle}><span /></button>
      </div>
    </div>
  );
}
