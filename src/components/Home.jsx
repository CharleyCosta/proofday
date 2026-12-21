import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { isStale, plural } from '../lib/time.js';
import { tempoAdvice, fitTag, WEIGHTS, SLEEP_OPTS, ENERGY_OPTS } from '../lib/tempo.js';
import { TempoFace, IClose } from './Icons.jsx';
import Post from './Post.jsx';

const LATER_KEY = 'pd-checkin-later'; // дата, когда окно уже показывали
export const NEVER_KEY = 'pd-checkin-never'; // «Больше не спрашивать»
const today = () => new Date().toDateString();

// Окно «Как ты сегодня?»: всплывает через пару секунд, раз в день, пока не ответишь.
export function CheckinSheet({ onSave, onLater }) {
  const [draft, setDraft] = useState({ sleep: null, energy: null });
  const [result, setResult] = useState(null);
  const [never, setNever] = useState(false);
  const toggleNever = () => { const v = !never; setNever(v); v ? localStorage.setItem(NEVER_KEY, '1') : localStorage.removeItem(NEVER_KEY); };
  const pick = (key, v) => {
    const next = { ...draft, [key]: v };
    setDraft(next);
    if (next.sleep !== null && next.energy !== null) {
      onSave(next);
      setTimeout(() => setResult(tempoAdvice(next)), 250);
    }
  };
  const close = result ? onLater.bind(null, true) : () => onLater(false);
  return (
    <div className="sheet-back" onClick={close}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="ci-title" onClick={(e) => e.stopPropagation()}>
        {!result ? (
          <>
            <div className="row gap14">
              <div style={{ padding: 4, flexShrink: 0 }}><TempoFace size={40} /></div>
              <div className="grow">
                <div id="ci-title" className="h3">Как ты сегодня?</div>
                <div className="muted small mt4">5 секунд — и Темп подскажет, какую задачу лучше взять.</div>
              </div>
            </div>
            <div className="label mt14">Как спал?</div>
            <div className="grid3 mt8">
              {SLEEP_OPTS.map(([l, sub], i) => <button key={l} className={'opt tall' + (draft.sleep === i ? ' on' : '')} onClick={() => pick('sleep', i)}><b>{l}</b><span>{sub}</span></button>)}
            </div>
            <div className="label mt12">Сколько сил прямо сейчас?</div>
            <div className="grid3 mt8">
              {ENERGY_OPTS.map(([l, sub], i) => <button key={l} className={'opt tall' + (draft.energy === i ? ' on' : '')} onClick={() => pick('energy', i)}><b>{l}</b><span>{sub}</span></button>)}
            </div>
            <label className="check-row mt14">
              <input type="checkbox" checked={never} onChange={toggleNever} />
              <span>Больше не спрашивать</span>
            </label>
            <button className="btn btn-ghost full mt12" onClick={() => onLater(false)}>Позже</button>
          </>
        ) : (
          <div className="sheet-result">
            <div className="row gap14">
              <div style={{ padding: 4, flexShrink: 0 }}><TempoFace size={40} mood={result.mood} /></div>
              <div className="grow">
                <div className="muted small">Сегодня</div>
                <div id="ci-title" className="h3">{result.day[0].toUpperCase() + result.day.slice(1)}</div>
              </div>
            </div>
            <div className="body soft mt12">{result.text}</div>
            <div className="label mt14">Что подойдёт, например:</div>
            <ul className="ex-list">
              {result.examples.map((e) => <li key={e}>{e}</li>)}
            </ul>
            <button className="btn btn-accent big full mt14" onClick={() => onLater(true)}>Понятно</button>
          </div>
        )}
      </div>
    </div>
  );
}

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

export function StartSheet({ checkin, onReset, onStart, onClose }) {
  const [backlog, setBacklog] = useState([]);
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newWeight, setNewWeight] = useState('medium');
  const [undo, setUndo] = useState(null); // { item, timer } — «Удалено · Вернуть»
  const [addErr, setAddErr] = useState('');
  const [hintId, setHintId] = useState(null); // какой строке показать подсказку-свайп (один раз)
  const advice = tempoAdvice(checkin);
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

  return (
    <div className="sheet-back" onClick={onClose}>
    <div className="sheet sheet-scroll" role="dialog" aria-modal="true" aria-label="Что будем делать сегодня?" onClick={(e) => e.stopPropagation()}>
      <div className="h3">Что будем делать сегодня?</div>
      <div className="body muted mt10" style={{ marginBottom: 10 }}>Ничто так не ворует энергию, как задача, которая давно откладывается. Давай сделаем ее сегодня и вдохновим других любителей откладывать!</div>
      {checkin ? (
        <>
          <div className="row between mt12">
            <div className="pill strong">Сегодня: {advice.day}</div>
            <button className="link-btn" onClick={onReset}>Изменить</button>
          </div>
          <div className="body soft mt10">{advice.text}</div>
        </>
      ) : null}
      {sorted.length === 0 && <div className="muted small mt8">Список пуст. Выпиши дела, которые висят, — Темп подскажет, что подходит сегодня.</div>}
      {sorted.map((b) => {
        const f = fitTag(advice.rec, b.weight);
        return (
          <SwipeRow key={b.id} onDelete={() => remove(b)} hint={hintId === b.id}>
          <div className="backlog-row" style={{ opacity: f.ok ? 1 : 0.75 }}>
            <div className="dots">{WEIGHTS[b.weight].dots}</div>
            <div className="grow">
              <div className="strong small">{b.title}</div>
              <div className={'tiny ' + (f.best ? 'accent' : 'muted2')}>{WEIGHTS[b.weight].label}{f.tag ? ' · ' + f.tag : ''}</div>
            </div>
            <button className={'chip-btn ' + (f.best ? 'accent' : 'ghost')} onClick={() => onStart({ title: b.title, weight: b.weight, backlogId: b.id })}>Начать</button>
          </div>
          </SwipeRow>
        );
      })}
      {undo && (
        <div className="undo-bar" role="status">
          <span>Удалено: «{undo.title}»</span>
          <button className="link-btn" onClick={restore}>Вернуть</button>
        </div>
      )}
      {!adding && <button className="link-btn mt8" onClick={() => setAdding(true)}>+ Добавить дело в список</button>}
      {adding && (
        <div className="col gap8 mt8">
          <input className="input" autoFocus value={newTitle} maxLength={140} onChange={(e) => setNewTitle(e.target.value)} placeholder="Что висит?" aria-label="Новое дело" />
          <div className="grid3">
            {Object.entries(WEIGHTS).map(([k, w]) => <button key={k} className={'opt' + (newWeight === k ? ' on' : '')} onClick={() => setNewWeight(k)}>{w.label}</button>)}
          </div>
          <div className="grid12">
            <button className="btn btn-ghost" onClick={() => setAdding(false)}>Отмена</button>
            <button className="btn btn-accent" onClick={add}>Добавить</button>
          </div>
          {addErr && <div className="error">{addErr}</div>}
        </div>
      )}
      <button className="btn btn-accent big full mt14" onClick={() => onStart()}>Новая задача</button>
      <button className="btn btn-ghost full mt8" onClick={onClose} aria-label="Закрыть"><span style={{ display: 'inline-flex', verticalAlign: 'middle', position: 'relative', top: 1 }}><IClose size={20} /></span></button>
    </div>
    </div>
  );
}

// «Что можешь сделать прямо сейчас?» — через 20 секунд в ленте, один раз за заход.
// Правило 5 секунд: 5-4-3-2-1 — и вместо цифры «Поехали». Окно само не исчезает, без упрёков.
export const NUDGE_OFF_KEY = 'pd-nudge-off'; // настройка «Напоминать, когда залипаю»
const NUDGE_KEY = 'pd-nudge-v2'; // { day, count }
// В ленте без дела: 1-й раз за день — через 20 с, после «Не сейчас» — через 1 мин, потом — через 3 мин. Больше 3 раз в день не показываем.
const NUDGE_DELAYS = [20 * 1000, 60 * 1000, 3 * 60 * 1000];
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
        <div id="now-title" className="now-title">Что ты можешь сделать прямо сейчас?</div>
        <div className={'now-count' + (left === 0 ? ' ring' : '')} aria-live="polite"><div className="now-display"><span key={left} className="now-digits">00:0{left}</span></div></div>
        <div className="now-field">
          {!title && <span key={idea} className="now-ph" aria-hidden="true">{NOW_IDEAS[idea]}</span>}
          <input className="input now-input" value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)}
          aria-label="Что сделаешь" onKeyDown={(e) => e.key === 'Enter' && go()} />
        </div>
        <div className="now-btns">
          <button className="btn btn-ghost big" onClick={onClose}>Не сейчас</button>
          <button className="btn btn-accent big" onClick={go}>Беру и делаю</button>
        </div>
        <div className="now-foot">Каждый день маленькими шагами. Именно так и приходит успех 🏆</div>
      </div>
    </div>
  );
}

function Pulse({ pulse, onStart }) {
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
      <button className="btn btn-accent big full mt14" onClick={() => onStart()}>Начать своё</button>
    </section>
  );
}

export default function Home({ me, followingIds, checkin, setCheckin, checkinLoaded, showDur, reloadKey, onStart, onFinish, onOpenProfile, onChanged }) {
  const [tab, setTab] = useState('foryou');
  const [tasks, setTasks] = useState(null);
  const [pulse, setPulse] = useState(null);
  const [error, setError] = useState('');
  const [nowAsk, setNowAsk] = useState(false);
  const [nudgeTick, setNudgeTick] = useState(0);
  const [asking, setAsking] = useState(false);
  const [picking, setPicking] = useState(false);

  // Через 20 секунд на главной — один раз в день, если сегодня ещё не отвечал и не просил больше не спрашивать.
  useEffect(() => {
    if (!checkinLoaded || checkin || localStorage.getItem(NEVER_KEY) || localStorage.getItem(LATER_KEY) === today()) return;
    const t = setTimeout(() => { localStorage.setItem(LATER_KEY, today()); setAsking(true); }, 20000);
    return () => clearTimeout(t);
  }, [checkinLoaded, checkin]);
  const saveCheckin = (c) => { setCheckin(c); api.saveCheckin(c.sleep, c.energy).catch(() => {}); };
  const later = () => setAsking(false);
  const resetCheckin = () => { setPicking(false); setCheckin(null); api.clearCheckin().catch(() => {}); setAsking(true); };

  // Окно «прямо сейчас» ждёт, пока не закроют опрос о сне, и не мешает другим окнам.
  const checkinDue = checkinLoaded && !checkin && !localStorage.getItem(NEVER_KEY) && localStorage.getItem(LATER_KEY) !== today();
  useEffect(() => {
    if (!checkinLoaded || checkinDue || asking || picking || nowAsk || localStorage.getItem(NUDGE_OFF_KEY)) return;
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
  }, [checkinLoaded, checkinDue, asking, picking, nowAsk, nudgeTick]);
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
          <Pulse pulse={pulse} onStart={() => setPicking(true)} />
        </div>
        <div className="mt14 divider-top">
          {error && <div className="error pad">{error}</div>}
          {!tasks && !error && <div className="muted pad center">Загружаю ленту…</div>}
          {tasks && visible.length === 0 && (
            <div className="muted pad center">{tab === 'following' ? 'Подпишись на кого-нибудь в поиске — их задачи появятся здесь.' : 'Пока пусто. Начни первую задачу!'}</div>
          )}
          {visible.map((t) => (
            <Post key={t.id} task={t} me={me.id} showDur={showDur} onOpenProfile={onOpenProfile} onReact={react} onStartOwn={() => onStart()} onFinish={onFinish} />
          ))}
        </div>
      </div>
      {picking && <StartSheet checkin={checkin} onReset={resetCheckin} onStart={(t) => { setPicking(false); onStart(t); }} onClose={() => setPicking(false)} />}
      {nowAsk && <NowSheet onStart={(p) => { bumpNudge(); setNowAsk(false); onStart(p); }} onClose={snoozeNudge} />}
      {asking && <CheckinSheet onSave={saveCheckin} onLater={later} />}
    </>
  );
}
