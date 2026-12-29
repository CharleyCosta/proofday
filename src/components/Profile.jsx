import { createPortal } from 'react-dom';
import { useEffect, useLayoutEffect, useMemo, useState, useRef } from 'react';
import { useMarkers, setMarkers } from '../lib/markers.js';
import { api } from '../lib/api.js';
import { cached, remember } from '../lib/cache.js';
import { dayKey, isStale, plural } from '../lib/time.js';
import { Avatar, IBack, GlassLoader } from './Icons.jsx';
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
  return { streak, total: done.length, rate, heat, m1, m0 };
}

// Задачи по дням, свежие сверху
function groupByDay(list) {
  const days = [];
  for (const t of list) {
    const date = new Date(t.started_at), key = dayKey(date);
    const day = days.find((d) => d.key === key);
    if (day) day.items.push(t); else days.push({ key, date, items: [t] });
  }
  return days;
}

function dayLabel(date) {
  const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
  if (dayKey(date) === dayKey(yesterday)) return 'Вчера';
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', ...(date.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
}

// Профиль: два последних дня с задачами открыты, как в ленте; остальные — за стрелкой
const DAYS_OPEN = 2;
const DAYS_FIRST = 7;
function PastDays({ days, post }) {
  const [open, setOpen] = useState({});
  const [limit, setLimit] = useState(DAYS_FIRST);
  const today = dayKey(new Date());
  const past = days.slice(DAYS_OPEN);
  return <>
    {days.slice(0, DAYS_OPEN).map((d) => (
      <section key={d.key}>
        {d.key !== today && <div className="day-line"><span>{dayLabel(d.date)}</span></div>}
        {d.items.map((t) => post(t))}
      </section>
    ))}
    {past.slice(0, limit).map((d) => (
      <section key={d.key}>
        <button className="day-toggle" aria-expanded={!!open[d.key]} onClick={() => setOpen({ ...open, [d.key]: !open[d.key] })}>
          <span className="grow">{dayLabel(d.date)} <span className="muted2">· {d.items.length} {plural(d.items.length, ['задача', 'задачи', 'задач'])}</span></span>
          <svg className="day-arrow" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
        </button>
        <div className={'day-body' + (open[d.key] ? ' open' : '')}><div>{d.key in open && d.items.map((t) => post(t))}</div></div>
      </section>
    ))}
    {past.length > limit && <button className="day-older" onClick={() => setLimit(past.length)}>Показать все</button>}
  </>;
}

const HEAT = ['var(--divider)', 'color-mix(in srgb, var(--accent) 35%, var(--surface))', 'color-mix(in srgb, var(--accent) 65%, var(--surface))', 'var(--accent)'];

// Длинное название не растягивает плашку, а едет справа налево, как бегущая строка.
function Ticker({ text }) {
  const box = useRef(null);
  const word = useRef(null);
  const [run, setRun] = useState(0); // секунд на круг, 0 — помещается целиком
  useEffect(() => {
    const measure = () => { const w = word.current?.offsetWidth || 0; setRun(w > (box.current?.clientWidth || 0) + 1 ? (w + 40) / 35 : 0); };
    measure();
    document.fonts?.ready.then(measure);
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [text]);
  return (
    <span ref={box} className={'marquee' + (run ? ' run' : '')}>
      <span className="marquee-track" style={run ? { animationDuration: run + 's' } : undefined}>
        <span ref={word}>{text}</span>
        {!!run && <span aria-hidden="true">{text}</span>}
      </span>
    </span>
  );
}

// Плашка «в процессе»: на паузе тает, при продолжении проявляется. Контент ниже едет с пружинкой
// только через transform (FLIP) — без пересчёта раскладки в каждом кадре, поэтому не фризит.
const SPRING = 'transform .6s cubic-bezier(.34,1.45,.55,1)';
function followers(el) {
  const out = [];
  const stop = el.closest('.scroll') || document.body;
  for (let n = el; n && n !== stop; n = n.parentElement) {
    for (let s = n.nextElementSibling; s; s = s.nextElementSibling) out.push(s);
  }
  return out;
}
function slide(els, dy) {
  if (!dy || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  els.forEach((e) => { e.style.transition = 'none'; e.style.transform = `translate3d(0, ${dy}px, 0)`; e.style.willChange = 'transform'; });
  void els[0]?.offsetHeight;
  requestAnimationFrame(() => els.forEach((e) => { e.style.transition = SPRING; e.style.transform = 'translate3d(0, 0, 0)'; }));
  setTimeout(() => els.forEach((e) => { e.style.transition = ''; e.style.transform = ''; e.style.willChange = ''; }), 700);
}
function LivePill({ title }) {
  const [shown, setShown] = useState(title || null);
  const [phase, setPhase] = useState(null); // 'enter' | 'leave' | null
  const box = useRef(null);
  const h = useRef(0);
  useEffect(() => {
    if (title) {
      if (!shown) setPhase('enter'); else setPhase(null);
      setShown(title);
      return undefined;
    }
    if (!shown) return undefined;
    h.current = box.current ? box.current.offsetHeight : 0;
    if (box.current) box.current.style.width = box.current.offsetWidth + 'px';
    setPhase('leave');
    const t = setTimeout(() => { setShown(null); setPhase(null); }, 320);
    return () => clearTimeout(t);
  }, [title]);
  useLayoutEffect(() => {
    if (!box.current) return undefined;
    if (phase === 'leave') { // плашка вынута из потока (absolute) — контент ниже стартует со старого места
      slide(followers(box.current), h.current);
      return undefined;
    }
    if (phase !== 'enter') return undefined;
    const dh = box.current.offsetHeight;
    slide(followers(box.current), -dh);
    let r2;
    const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => setPhase(null)); });
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2); };
  }, [phase]);
  if (!shown) return null;
  return (
    <div ref={box} className={'live-wrap' + (phase ? ' ' + phase : '')}>
      <div className="pill live-pill mt10"><span className="dot" /><Ticker text={shown} /></div>
    </div>
  );
}

export default function Profile({ userId, me, isFollowing, onToggleFollow, onBack, onFinish, onOpenProfile, onStart, onProfileSaved, onSignOut, reloadKey }) {
  const isMe = userId === me.id;
  const [profile, setProfile] = useState(isMe ? me : cached('profile:' + userId) || null);
  const [tasks, setTasks] = useState(() => cached('tasks:' + userId) || null);
  const [counts, setCounts] = useState(() => cached('counts:' + userId) || { followers: 0, following: 0 });
  useEffect(() => { if (tasks) remember('tasks:' + userId, tasks); }, [tasks]);
  useEffect(() => { remember('counts:' + userId, counts); }, [counts]);
  useEffect(() => { if (profile && !isMe) remember('profile:' + userId, profile); }, [profile]);
  const [tab, setTab] = useState('all');
  const [editing, setEditing] = useState(false);
  const markers = useMarkers();
  const [form, setForm] = useState({ name: me.name, bio: me.bio });
  const [copied, setCopied] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);

  useEffect(() => {
    if (!isMe) api.profile(userId).then(setProfile);
    else setProfile(me);
    api.userTasks(userId).then(setTasks).catch(() => setTasks([]));
    api.followCounts(userId).then(setCounts).catch(() => {});
  }, [userId, reloadKey, isFollowing, me]);

  const st = useMemo(() => stats(tasks || []), [tasks]);
  const live = (tasks || []).find((t) => !t.done_at && !t.paused_at && !isStale(t));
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
  const pause = async (task, on) => {
    const set = (v) => setTasks((ts) => ts.map((t) => t.id === task.id ? { ...t, paused_at: v } : t));
    set(on ? new Date().toISOString() : null);
    try { await api.setPaused(task.id, on); }
    catch { set(task.paused_at || null); window.alert('Не получилось. Пауза пока не включена в базе.'); }
  };
  const share = async () => {
    const url = location.origin + '/?u=' + profile.handle;
    try { if (navigator.share) await navigator.share({ title: 'ProofDay — @' + profile.handle, url }); else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } } catch { /* отменено */ }
  };
  const saveEdit = async () => {
    const saved = await api.saveProfile({ handle: me.handle, name: form.name.trim() || me.name, bio: form.bio.trim() });
    onProfileSaved(saved); setEditing(false);
  };

  const post = (t) => <Post key={t.id} task={t} me={me.id} onOpenProfile={onOpenProfile} onReact={react} onStartOwn={(x) => onStart({ inspiredBy: x.user_id })} onFinish={onFinish} onPause={isMe ? pause : null} onDelete={isMe ? remove : null} />;

  if (!profile) return <div className="scroll"><div className="safe-top"><GlassLoader label="Загружаю профиль" /></div></div>;

  return (
    <div className="scroll">
      <div className="pad safe-top">
        {!isMe && <button className="icon-btn plain-bg" onClick={onBack} aria-label="Назад"><IBack size={20} /></button>}
        <div className="row between" style={{ alignItems: 'flex-start' }}>
          <div className="grow">
            <div className="h1">{profile.name}</div>
            <div className="muted small">@{profile.handle}</div>
          </div>
          {isMe
            ? <button className="ava-settings" onClick={() => setEditing(!editing)} aria-label="Настройки профиля" aria-expanded={editing}>
                <Avatar profile={profile} size={68} ring={live ? 'color-mix(in srgb, var(--text) 75%, transparent)' : 'var(--accent)'} />
                <span className="ava-gear"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg></span>
              </button>
            : <Avatar profile={profile} size={68} ring={live ? 'color-mix(in srgb, var(--text) 75%, transparent)' : 'var(--accent)'} />}
        </div>
        {profile.bio && <div className="body mt10">{profile.bio}</div>}
        <div className="row between gap12" style={{ alignItems: 'flex-end' }}>
          <div className="grow">
          <div className="muted small mt8"><b className="text">{counts.followers}</b> {plural(counts.followers, ['подписчик', 'подписчика', 'подписчиков'])} · <b className="text">{counts.following}</b> {plural(counts.following, ['подписка', 'подписки', 'подписок'])}</div>
          <LivePill title={live?.title} />
          </div>
        </div>

        <button type="button" className="stat-row" onClick={() => setStatsOpen(true)} aria-label="Статистика">
          <span><b>{st.streak}</b>{plural(st.streak, ['день', 'дня', 'дней'])} подряд</span>
          <span><b>{st.total}</b>с пруфом</span>
          <span><b>{st.rate === null ? '—' : st.rate + '%'}</b>до конца</span>
          <i aria-hidden="true">›</i>
        </button>
        {statsOpen && createPortal(
          <div className="sheet-back" onClick={() => setStatsOpen(false)}>
            <div className="sheet sheet-scroll" role="dialog" aria-modal="true" aria-label="Статистика" onClick={(e) => e.stopPropagation()}>
              <div className="h3">Статистика</div>
              <div className="grid3 gap8 mt14">
                <div className="stat"><div className="stat-num accent">{st.streak}</div><div className="stat-label">{plural(st.streak, ['день', 'дня', 'дней'])} подряд с галочкой</div></div>
                <div className="stat"><div className="stat-num">{st.total}</div><div className="stat-label">{plural(st.total, ['задача', 'задачи', 'задач'])} с пруфом</div></div>
                <div className="stat"><div className="stat-num">{st.rate === null ? '—' : st.rate + '%'}</div><div className="stat-label">доводит до конца</div></div>
              </div>

              <div className="card-flat mt10">
                <div className="row between tiny strong muted"><span>Галочки за 12 недель</span><span>сегодня →</span></div>
                <div className="small soft mt6">Этот месяц: <b className="accent">{st.m1}</b> · прошлый: {st.m0} — {st.m1 >= st.m0 ? 'ты растёшь в своём темпе' : 'спад бывает, это нормально'}</div>
                <div className="heat">
                  {st.heat.map((h) => <div key={h.key} title={h.key + ': ' + h.n} style={{ background: HEAT[h.lvl] }} />)}
                </div>
                <div className="tiny muted2 mt6">Пустая клетка — не провал. Пропуски — тоже часть пути.</div>
              </div>
              <button type="button" className="btn btn-ghost full mt14" onClick={() => setStatsOpen(false)}>Закрыть</button>
            </div>
          </div>, document.body)}

        {!isMe && <div className="grid2 gap8 mt12">
          <button className={'btn ' + (isFollowing ? 'btn-ghost' : 'btn-accent')} onClick={() => onToggleFollow(userId, !isFollowing)}>{isFollowing ? 'Вы подписаны' : 'Подписаться'}</button>
          <button className="btn btn-ghost" onClick={share}>{copied ? 'Ссылка скопирована' : 'Поделиться'}</button>
        </div>}

        {editing && (
          <div className="card-flat mt12 col gap8">
            <label className="label" htmlFor="ed-name">Имя</label>
            <input id="ed-name" className="input" value={form.name} maxLength={40} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <label className="label" htmlFor="ed-bio">О себе</label>
            <input id="ed-bio" className="input" value={form.bio} maxLength={160} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
            <div className="label">Задачи в посте помечать</div>
            <div className="seg" role="radiogroup" aria-label="Как помечать задачи">
              <button type="button" role="radio" aria-checked={markers === 'letters'} className={'seg-btn' + (markers === 'letters' ? ' on' : '')} onClick={() => setMarkers('letters')}>Буквами · a, b, c</button>
              <button type="button" role="radio" aria-checked={markers === 'digits'} className={'seg-btn' + (markers === 'digits' ? ' on' : '')} onClick={() => setMarkers('digits')}>Цифрами · 1, 2, 3</button>
            </div>
            <button className="btn btn-accent mt8" onClick={saveEdit}>Сохранить</button>
            <button type="button" className="btn btn-ghost btn-exit" onClick={onSignOut}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ff5a52" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></svg>
              Выйти из аккаунта
            </button>
          </div>
        )}
      </div>

      <div className="tabs">
        <button className={tab === 'all' ? 'on' : ''} onClick={() => setTab('all')}>Задачи</button>
        <button className={tab === 'done' ? 'on' : ''} onClick={() => setTab('done')}>Сделано</button>
      </div>
      {!tasks && <GlassLoader label="Загружаю задачи" />}
      {tasks && list.length === 0 && <div className="muted pad center">{isMe ? 'Здесь появятся твои задачи. Начни первую!' : 'Пока нет задач.'}</div>}
      <PastDays days={groupByDay(list)} post={post} />
    </div>
  );
}
