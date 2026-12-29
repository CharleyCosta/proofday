import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { cached, remember } from '../lib/cache.js';
import { isStale, plural } from '../lib/time.js';
import { tempoAdvice, fitTag, WEIGHTS } from '../lib/tempo.js';
import { IClose, GlassLoader } from './Icons.jsx';
import Post from './Post.jsx';
import { useMarkers, marker, MAX_ITEMS } from '../lib/markers.js';
import { usePullRefresh } from '../lib/pull.js';

const today = () => new Date().toDateString();

// Окно «Как ты сегодня?»: всплывает через пару секунд, раз в день, пока не ответишь.

function Hero() {
  return (
    <section className="hero">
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

  // Несколько задач: одно поле; когда начинаешь писать, ниже появляется призрачная строка «+ Ещё задача» с бликом.
  const [rows, setRows] = useState(['']);
  const [multi, setMulti] = useState(false);
  const markers = useMarkers();
  const inputs = useRef([]);
  const focusNext = useRef(-1);
  useEffect(() => { api.supportsItems?.().then(setMulti).catch(() => {}); }, []);
  useEffect(() => { if (focusNext.current >= 0) { inputs.current[focusNext.current]?.focus(); focusNext.current = -1; } }, [rows.length]);
  const filled = rows.map((r) => r.trim()).filter(Boolean);
  const setRow = (i, v) => setRows((rs) => rs.map((r, j) => (j === i ? v : r)));
  const addRow = () => { focusNext.current = rows.length; setRows((rs) => [...rs, '']); };
  const dropRow = (i) => setRows((rs) => (rs.length > 1 ? rs.filter((_, j) => j !== i) : rs));
  const showGhost = multi && rows.length < MAX_ITEMS && rows[rows.length - 1].trim() !== '';
  const go = () => {
    if (!filled.length) return;
    if (filled.length === 1) return onStart({ title: filled[0] });
    const title = filled.join(', ').slice(0, 140);
    onStart({ title, items: filled.map((t) => ({ t: t.slice(0, 140), done: false })) });
  };
  const typed = useTyping(START_HINTS);
  return (
    <div className="start-screen" role="dialog" aria-modal="true" aria-labelledby="start-title">
      <div className="start-inner">
        <div id="start-title" className="start-title">Что будем делать сегодня?</div>
        <div className="body muted">Ничто так не ворует энергию, как задача, которая давно откладывается. Давай сделаем ее сегодня и вдохновим других любителей откладывать!</div>
        <div className="start-rows mt8">
          {rows.map((r, i) => (
            <div key={i} className={'start-field' + (multi ? ' has-mk' : '')}>
              {multi && <span className="start-mk" aria-hidden="true">{marker(i, markers)}</span>}
              <input ref={(el) => { inputs.current[i] = el; }} className="input start-input" autoComplete="off" value={r} maxLength={140}
                onChange={(e) => setRow(i, e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') go(); if (e.key === 'Backspace' && !r && i > 0) { e.preventDefault(); focusNext.current = i - 1; dropRow(i); } }}
                aria-label={rows.length > 1 ? 'Задача ' + marker(i, markers) : 'Название задачи'} />
              {i === 0 && !r && <span className="start-ph" aria-hidden="true">{typed}<span className="start-caret" /></span>}
            </div>
          ))}
          {showGhost && (
            <button type="button" className="start-ghost" onClick={addRow}>
              <span className="start-ghost-sheen" aria-hidden="true" />
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
              Ещё задача
            </button>
          )}
        </div>
        <button className="btn btn-accent big full" disabled={!filled.length} onClick={go}>Начать</button>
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
// Тексты владельца. Вторая часть «допечатывается» с тихим тёплым свечением.
const NOW_SUB = 'Это поможет разогнать дофамин,';
const NOW_MAGIC = ' даже если сейчас кажется, что абсолютно ничего не хочется.';
const MAGIC_START = 500, MAGIC_STEP = 36;
function NowSheet({ onStart, onClose }) {
  return (
    <div className="now-screen" role="dialog" aria-modal="true" aria-labelledby="now-title">
      <div className="now-inner">
        <div>
          <div id="now-title" className="now-title">Может, начнем с обычной рутины?</div>
          <div className="now-sub" aria-label={NOW_SUB + NOW_MAGIC}>
            <span aria-hidden="true">{NOW_SUB}{[...NOW_MAGIC].map((c, i) => <i key={i} className="magic" style={{ animationDelay: MAGIC_START + i * MAGIC_STEP + 'ms' }}>{c}</i>)}</span>
          </div>
        </div>
        <div className="now-btns">
          <button className="btn btn-ghost big" onClick={onClose}>Не сейчас</button>
          <button className="btn btn-accent big" style={{ whiteSpace: 'nowrap', paddingLeft: 12, paddingRight: 12 }} onClick={onStart}>Давай попробуем</button>
        </div>
        <div className="now-foot">Каждый день маленькими шагами. Именно так и приходит успех.</div>
      </div>
    </div>
  );
}

// Виджет «Сейчас в деле»: стеклянная плитка с реальным числом людей в процессе
// и карусель реальных последних выполнений (строки едут вверх, верхняя гаснет). Никакой имитации.
const ROW_H = 26;
function Pulse({ pulse }) {
  const recent = pulse?.recent || [];
  const live = pulse ? pulse.live || 0 : null;
  const list = [...recent].reverse(); // старые сверху, самое свежее снизу
  const n = list.length;
  const cycle = n > 3;
  const newestId = recent[0]?.id;
  const [off, setOff] = useState(0);
  const [moving, setMoving] = useState(false);
  useEffect(() => { setOff(Math.max(0, n - 3)); setMoving(false); }, [newestId, n]);
  useEffect(() => {
    if (!cycle || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const t = setInterval(() => setMoving(true), 3200);
    return () => clearInterval(t);
  }, [cycle]);
  useEffect(() => {
    if (!moving) return undefined;
    const t = setTimeout(() => { setMoving(false); setOff((x) => (x + 1) % Math.max(1, n)); }, 600);
    return () => clearTimeout(t);
  }, [moving, n]);
  const rows = cycle ? [0, 1, 2, 3].map((k) => list[(off + k) % n]) : list;
  const digits = live === null ? 1 : String(live).length;
  return (
    <section className="pk" aria-label="Сейчас в деле">
      <div className="pk-tile">
        <div className={'pk-num' + (digits >= 5 ? ' d5' : digits === 4 ? ' d4' : '')}>{live === null ? '…' : live.toLocaleString('ru-RU')}</div>
        <div className="pk-unit">{plural(live || 0, ['человек', 'человека', 'человек'])}<br />в деле сейчас</div>
      </div>
      <div className="pk-side">
        <div className="pk-k">Только что</div>
        {n === 0 ? <div className="pk-empty">{pulse ? 'Пока никто не закрыл задачу' : ''}</div> : (
          <div className="pk-car">
            <div className={'pk-list' + (moving ? ' moving' : '')}>
              {rows.map((r, k) => (
                <div key={(cycle ? off + k : k) + ':' + r.id} className={'pk-row' + (cycle && k === 0 ? ' pk-out' : '') + (cycle && k === 3 ? ' pk-in' : '')}>
                  <span className="pk-av">{(r.profile?.name || r.profile?.handle || '?').trim().charAt(0).toUpperCase()}</span>
                  <span className="pk-t"><b>{r.profile?.handle}</b> закрыл(а) «{r.title}»</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export default function Home({ me, followingIds, paused, reloadKey, onStart, onFinish, onPick, onOpenProfile, onChanged }) {
  const [tab, setTab] = useState('foryou');
  const [tasks, setTasks] = useState(() => cached('feed:foryou') || null);
  const [pulse, setPulse] = useState(() => cached('pulse') || null);
  useEffect(() => { if (tasks) remember('feed:' + tab, tasks); }, [tasks]);
  useEffect(() => { if (pulse) remember('pulse', pulse); }, [pulse]);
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
  const refresh = useCallback(() => Promise.all([
    api.feed({ following: tab === 'following', followingIds }).then((t) => { setError(''); setTasks(t); }).catch((e) => setError(e.message)),
    api.pulse().then(setPulse).catch(() => {}),
  ]), [tab, followingIds]);
  const ptr = usePullRefresh(refresh);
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
      <div className="scroll" ref={ptr.scroller}>
        <div className="ptr-inner" ref={ptr.inner}>
        {(ptr.pull > 0 || ptr.busy) && <div className={'ptr' + (ptr.busy ? ' busy' : '') + (ptr.ready ? ' ready' : '')} aria-hidden={!ptr.busy} role="status" aria-label={ptr.busy ? 'Обновляю' : undefined}
          style={{ opacity: Math.min(1, ptr.pull / ptr.trigger) }}>
          <svg className="ptr-arrow" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M6 13l6 6 6-6" /></svg>
          <span className="ptr-spin" />
        </div>}
        <div className="pad-x mt14">
          <Hero />
          <Pulse pulse={pulse} />
        </div>
        <div className="mt14 divider-top">
          {error && <div className="error pad">{error}</div>}
          {!tasks && !error && <GlassLoader label="Загружаю ленту" />}
          {tasks && visible.length === 0 && (
            <div className="muted pad center">{tab === 'following' ? 'Подпишись на кого-нибудь в поиске — их задачи появятся здесь.' : 'Пока пусто. Начни первую задачу!'}</div>
          )}
          {visible.map((t) => (
            <Post key={t.id} task={t} me={me.id} onOpenProfile={onOpenProfile} onReact={react} onStartOwn={(x) => onStart({ inspiredBy: x.user_id })} onFinish={onFinish} onPause={pause} />
          ))}
        </div>
        </div>
      </div>
      {nowAsk && <NowSheet onStart={() => { bumpNudge(); setNowAsk(false); onPick(); }} onClose={snoozeNudge} />}
    </>
  );
}
