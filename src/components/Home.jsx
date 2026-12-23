import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { isStale, plural } from '../lib/time.js';
import { tempoAdvice, fitTag, WEIGHTS } from '../lib/tempo.js';
import { TempoFace, IClose } from './Icons.jsx';
import Post from './Post.jsx';

const today = () => new Date().toDateString();

// Окно «Как ты сегодня?»: всплывает через пару секунд, раз в день, пока не ответишь.

function Hero() {
  return (
    <section className="hero">
      <div className="hero-orb"><TempoFace size={44} /></div>
      <h1 className="hero-title">Твой дневник прокрастинатора</h1>
      <p className="hero-sub">Ставь задачи, подтверждай их пруфами, делись достижениями и вдохновляй других.</p>
    </section>
  );
}

// Окно «Что начнёшь?»: открывается по кнопке «А ты? Начни за 5 секунд».
// Строка как в Telegram: смахнул влево дальше порога и отпустил — удалено. Под строкой красная подложка «Удалить».
const SWIPE_HINT_KEY = 'pd-swipe-hint';
function SwipeRow({ children, onDelete, hint }) {
  const [dx, setDx] = useState(0);
  const [drag, setDrag] = useState(false);
  const [gone, setGone] = useState(false);
  const st = useRef(null);
  const ref = useRef(null);
  const moved = useRef(false);
  const limit = () => Math.min(120, (ref.current?.offsetWidth || 320) * 0.35);
  useEffect(() => {
    if (!hint) return;
    const t1 = setTimeout(() => setDx(-90), 450);
    const t2 = setTimeout(() => setDx(0), 1300);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [hint]);
  const down = (e) => { if (gone) return; st.current = { x: e.clientX, y: e.clientY, dir: null, id: e.pointerId, el: e.currentTarget }; };
  const move = (e) => {
    const s = st.current; if (!s) return;
    const mx = e.clientX - s.x, my = e.clientY - s.y;
    if (!s.dir) { if (Math.abs(mx) < 6 && Math.abs(my) < 6) return; s.dir = Math.abs(mx) > Math.abs(my) && mx < 0 ? 'x' : 'y'; if (s.dir === 'x') { setDrag(true); try { s.el.setPointerCapture(s.id); } catch {} } }
    if (s.dir !== 'x') return;
    setDx(Math.min(0, mx));
  };
  const up = () => {
    const s = st.current; st.current = null; if (!s || s.dir !== 'x') return;
    setDrag(false); moved.current = true; setTimeout(() => { moved.current = false; }, 50);
    if (-dx >= limit()) { const w = ref.current?.offsetWidth || 400; setGone(true); setDx(-w); setTimeout(onDelete, 220); }
    else setDx(0);
  };
  const armed = -dx >= limit();
  return (
    <div className={'swipe' + (gone ? ' gone' : '')} ref={ref}>
      <div className={'swipe-bg' + (armed ? ' armed' : '')} style={{ opacity: dx < -2 ? 1 : 0 }} aria-hidden="true"><span>Удалить</span></div>
      <div className={'swipe-content' + (drag ? ' dragging' : '')} style={{ transform: `translateX(${dx}px)` }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onClickCapture={(e) => { if (moved.current) { e.stopPropagation(); e.preventDefault(); } }}>
        {children}
      </div>
    </div>
  );
}

// Подсказки в поле названия: печатаются слева направо, стираются, следующая.
const START_HINTS = ['Позвонить маме', '5 новых слов на английском', 'Смонтировать видео', 'Сделать 30 приседаний'];
function useTyping(list) {
  const [st, setSt] = useState({ i: 0, n: 0, back: false });
  useEffect(() => {
    const word = list[st.i];
    let next, ms;
    if (!st.back && st.n < word.length) { next = { ...st, n: st.n + 1 }; ms = 70; }
    else if (!st.back) { next = { ...st, back: true }; ms = 1600; }
    else if (st.n > 0) { next = { ...st, n: st.n - 1 }; ms = 30; }
    else { next = { i: (st.i + 1) % list.length, n: 0, back: false }; ms = 400; }
    const t = setTimeout(() => setSt(next), ms);
    return () => clearTimeout(t);
  }, [st, list]);
  return list[st.i].slice(0, st.n);
}

export function StartSheet({ onStart, onClose }) {
  const [backlog, setBacklog] = useState([]);
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newWeight, setNewWeight] = useState('medium');
  const [undo, setUndo] = useState(null); // { item, timer } — «Удалено · Вернуть»
  const [addErr, setAddErr] = useState('');
  const [hintId, setHintId] = useState(null); // какой строке показать подсказку-свайп (один раз)
  const advice = tempoAdvice(null);
  const pending = useRef(null);

  useEffect(() => { api.backlog().then(setBacklog).catch(() => {}); }, []);
  // Окно закрыли, пока висит «Вернуть», — удаляем окончательно.
  useEffect(() => () => { if (pending.current) { clearTimeout(pending.current.timer); api.removeBacklog(pending.current.item.id).catch(() => {}); } }, []);

  const commit = () => { const p = pending.current; if (!p) return; clearTimeout(p.timer); pending.current = null; api.removeBacklog(p.item.id).catch(() => {}); };
  const remove = (item) => {
    commit();
    setBacklog((l) => l.filter((x) => x.id !== item.id));
    const timer = setTimeout(() => { commit(); setUndo(null); }, 4000);
    pending.current = { item, timer }; setUndo(item);
  };
  const restore = () => {
    const p = pending.current; if (!p) return;
    clearTimeout(p.timer); pending.current = null; setUndo(null);
    setBacklog((l) => [...l, p.item]);
  };

  const add = async () => {
    if (!newTitle.trim()) return;
    setAddErr('');
    let b;
    try { b = await api.addBacklog(newTitle.trim(), newWeight); }
    catch (e) { setAddErr('Не получилось сохранить дело: ' + (e.message || 'ошибка')); return; }
    setBacklog([...backlog, b]); setNewTitle(''); setAdding(false);
    // Первое созданное дело один раз «дёргается» влево и показывает, как удалять.
    if (!localStorage.getItem(SWIPE_HINT_KEY)) { localStorage.setItem(SWIPE_HINT_KEY, '1'); setHintId(b.id); }
  };
  const order = (b) => { const f = fitTag(advice.rec, b.weight); return f.best ? 0 : f.ok ? 1 : 2; };
  const sorted = [...backlog].sort((a, b) => order(a) - order(b) || WEIGHTS[a.weight].n - WEIGHTS[b.weight].n);

  const go = () => { const t = newTitle.trim(); if (t) onStart({ title: t }); };
  const typed = useTyping(START_HINTS);
  return (
    <div className="start-screen" role="dialog" aria-modal="true" aria-labelledby="start-title">
      <div className="start-inner">
        <div id="start-title" className="start-title">Что будем делать сегодня?</div>
        <div className="body muted">Ничто так не ворует энергию, как задача, которая давно откладывается. Давай сделаем ее сегодня и вдохновим других любителей откладывать!</div>
        <div className="start-field mt8">
          <input className="input start-input" autoComplete="off" value={newTitle} maxLength={140} onChange={(e) => setNewTitle(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') go(); }} aria-label="Название задачи" />
          {!newTitle && <span className="start-ph" aria-hidden="true">{typed}<span className="start-caret" /></span>}
        </div>
        <button className="btn btn-accent big full" disabled={!newTitle.trim()} onClick={go}>Начать</button>
        <button className="btn btn-ghost big full start-close" onClick={onClose} aria-label="Закрыть"><span style={{ display: 'inline-flex', verticalAlign: 'middle', position: 'relative', top: 1 }}><IClose size={20} /></span></button>
      </div>
    </div>
  );
}

// «Что можешь сделать прямо сейчас?» — через 20 секунд в ленте, один раз за заход.
// Правило 5 секунд: 5-4-3-2-1 — и вместо цифры «Поехали». Окно само не исчезает, без упрёков.
// Настройку «Напоминать, когда залипаю» убрали: окно теперь у всех. Старый флаг выключения стираем.
try { localStorage.removeItem('pd-nudge-off'); } catch {}
const NUDGE_KEY = 'pd-nudge-v2'; // { day, count }
// В ленте без дела: 1-й раз за день — через 20 с, после «Не сейчас» — через 1 мин, потом — через 3 мин, потом — через 5 мин. Больше 4 раз в день не показываем.
const NUDGE_DELAYS = [20 * 1000, 60 * 1000, 3 * 60 * 1000, 5 * 60 * 1000];
const NUDGE_REST_MS = 15 * 60 * 1000;  // только что закрыл задачу — не трогаем
const readNudge = () => { try { return JSON.parse(localStorage.getItem(NUDGE_KEY)) || {}; } catch { return {}; } };
// Сигнал на нуле: короткий тихий «дзынь» через Web Audio.
function ring() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    [0, 0.22, 0.44].forEach((at, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = i === 2 ? 1320 : 880;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + at);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.18);
      o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + at); o.stop(ctx.currentTime + at + 0.2);
    });
    setTimeout(() => ctx.close(), 1000);
  } catch {}
}
const NOW_IDEAS = ['Помыть посуду', 'Уборка 30 минут', 'Прочитать 5 страниц', 'Прогуляться 20 минут', 'Позвонить маме', 'Разобрать почту', 'Сделать зарядку'];
function NowSheet({ onStart, onClose }) {
  const [left, setLeft] = useState(5);
  const [idea, setIdea] = useState(0);
  useEffect(() => { const t = setInterval(() => setIdea((i) => (i + 1) % NOW_IDEAS.length), 2200); return () => clearInterval(t); }, []);
  const [title, setTitle] = useState('');
  useEffect(() => {
    if (left <= 0) { ring(); return; }
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  const go = () => onStart(title.trim() ? { title: title.trim() } : undefined);
  return (
    <div className="now-screen" role="dialog" aria-modal="true" aria-labelledby="now-title">
      <div className="now-inner">
        <div>
          <div id="now-title" className="now-title">Хватит залипать!</div>
          <div className="now-sub">Давай начнем с обычной рутины, чтобы разогнать дофамин.</div>
        </div>
        <div className={'now-count' + (left === 0 ? ' ring' : '')} aria-live="polite"><div className="now-display"><span key={left} className="now-digits">00:0{left}</span></div></div>
        <div className="now-field">
          {!title && <span key={idea} className="now-ph" aria-hidden="true">{NOW_IDEAS[idea]}</span>}
          <input className="input now-input" value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)}
          aria-label="Что сделаешь" onKeyDown={(e) => e.key === 'Enter' && go()} />
        </div>
        <div className="now-btns">
          <button className="btn btn-ghost big" onClick={onClose}>Не сейчас</button>
          <button className="btn btn-accent big" style={{ whiteSpace: 'nowrap', paddingLeft: 12, paddingRight: 12 }} onClick={go}>Давай попробуем</button>
        </div>
        <div className="now-foot">Каждый день маленькими шагами. Именно так и приходит успех 🏆</div>
      </div>
    </div>
  );
}

function Pulse({ pulse }) {
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((x) => x + 1), 4000); return () => clearInterval(t); }, []);
  const recent = pulse?.recent || [];
  const item = recent.length ? recent[i % recent.length] : null;
  const live = pulse?.live || 0;
  return (
    <section className="card pulse">
      <div className="pulse-head">
        <div className="pulse-title"><span className="dot glow" />Сейчас в деле</div>
        <div className="pulse-sub">обновляется вживую</div>
      </div>
      <div className="pulse-body">
        <div className="pulse-num">{pulse ? live.toLocaleString('ru-RU') : '…'}</div>
        <div className="pulse-lbl">
          {pulse && live === 0 ? <>Пока никто не начал.<br />Можешь быть первым.</>
            : <>{plural(live, ['человек сейчас что-то делает', 'человека сейчас что-то делают', 'человек сейчас что-то делают'])}.<br />Ты не один.</>}
        </div>
      </div>
      {item && <div className="ticker"><span className="accent">✓</span> Только что: <b>{item.profile?.handle}</b> закрыл(а) «{item.title}»</div>}
    </section>
  );
}

export default function Home({ me, followingIds, paused, reloadKey, onStart, onFinish, onOpenProfile, onChanged }) {
  const [tab, setTab] = useState('foryou');
  const [tasks, setTasks] = useState(null);
  const [pulse, setPulse] = useState(null);
  const [error, setError] = useState('');
  const [nowAsk, setNowAsk] = useState(false);
  const [nudgeTick, setNudgeTick] = useState(0);

  useEffect(() => {
    if (nowAsk || paused) return; // открыто окно «Что будем делать сегодня?» — не мешаем
    const n = readNudge();
    const count = n.day === today() ? n.count || 0 : 0;
    if (count >= NUDGE_DELAYS.length) return;
    const delay = NUDGE_DELAYS[count];
    let alive = true;
    const t = setTimeout(async () => {
      // Есть задача в процессе — человек работает, не трогаем. Только что закрыл — тоже.
      try {
        const mine = await api.userTasks(me.id);
        const busy = mine.some((x) => !x.done_at && !isStale(x));
        const rested = mine.some((x) => x.done_at && Date.now() - new Date(x.done_at).getTime() < NUDGE_REST_MS);
        if (busy || rested) { if (alive) setNudgeTick((k) => k + 1); return; } // проверим снова позже
      } catch { /* не смогли проверить — всё равно покажем */ }
      if (!alive) return;
      setNowAsk(true); // счётчик растёт только по нажатию кнопки: обновил страницу — то же окно через то же время
    }, delay);
    return () => { alive = false; clearTimeout(t); };
  }, [nowAsk, paused, nudgeTick]);
  const bumpNudge = () => {
    const n = readNudge();
    const count = n.day === today() ? n.count || 0 : 0;
    localStorage.setItem(NUDGE_KEY, JSON.stringify({ day: today(), count: count + 1 }));
  };
  const snoozeNudge = () => { bumpNudge(); setNowAsk(false); };
  useEffect(() => {
    setError('');
    api.feed({ following: tab === 'following', followingIds }).then(setTasks).catch((e) => setError(e.message));
    api.pulse().then(setPulse).catch(() => {});
  }, [tab, followingIds, reloadKey]);
  // «обновляется вживую»: счётчик перечитываем каждые 30 секунд
  useEffect(() => { const t = setInterval(() => api.pulse().then(setPulse).catch(() => {}), 30000); return () => clearInterval(t); }, []);

  const react = (task, kind) => {
    setTasks((ts) => ts.map((t) => t.id === task.id ? { ...t, likes: [...t.likes.filter((l) => l.user_id !== me.id), ...(kind ? [{ user_id: me.id, kind, profile: me }] : [])] } : t));
    api.react(task.id, kind).catch(() => onChanged());
  };
  const pause = async (task, on) => {
    const set = (v) => setTasks((ts) => ts.map((t) => t.id === task.id ? { ...t, paused_at: v } : t));
    set(on ? new Date().toISOString() : null);
    try { await api.setPaused(task.id, on); api.pulse().then(setPulse).catch(() => {}); }
    catch { set(task.paused_at || null); window.alert('Не получилось. Пауза пока не включена в базе.'); }
  };
  const visible = (tasks || []).filter((t) => !isStale(t));

  return (
    <>
      <div className="tabs">
        <button className={tab === 'foryou' ? 'on' : ''} onClick={() => setTab('foryou')}>Для вас</button>
        <button className={tab === 'following' ? 'on' : ''} onClick={() => setTab('following')}>Подписки</button>
      </div>
      <div className="scroll">
        <div className="pad-x mt14">
          <Hero />
          <Pulse pulse={pulse} />
        </div>
        <div className="mt14 divider-top">
          {error && <div className="error pad">{error}</div>}
          {!tasks && !error && <div className="muted pad center">Загружаю ленту…</div>}
          {tasks && visible.length === 0 && (
            <div className="muted pad center">{tab === 'following' ? 'Подпишись на кого-нибудь в поиске — их задачи появятся здесь.' : 'Пока пусто. Начни первую задачу!'}</div>
          )}
          {visible.map((t) => (
            <Post key={t.id} task={t} me={me.id} onOpenProfile={onOpenProfile} onReact={react} onStartOwn={() => onStart()} onFinish={onFinish} onPause={pause} />
          ))}
        </div>
      </div>
      {nowAsk && <NowSheet onStart={(p) => { bumpNudge(); setNowAsk(false); onStart(p); }} onClose={snoozeNudge} />}
    </>
  );
}
