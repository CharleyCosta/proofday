import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { isStale, plural } from '../lib/time.js';
import { tempoAdvice, fitTag, WEIGHTS, SLEEP_OPTS, ENERGY_OPTS } from '../lib/tempo.js';
import { TempoFace } from './Icons.jsx';
import Post from './Post.jsx';

export function TempoCard({ checkin, setCheckin, onStart }) {
  const [draft, setDraft] = useState({ sleep: null, energy: null });
  const [backlog, setBacklog] = useState([]);
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newWeight, setNewWeight] = useState('medium');
  const advice = tempoAdvice(checkin);

  useEffect(() => { api.backlog().then(setBacklog).catch(() => {}); }, []);

  const pick = async (key, v) => {
    const next = { ...draft, [key]: v };
    setDraft(next);
    if (next.sleep !== null && next.energy !== null) {
      setCheckin(next);
      api.saveCheckin(next.sleep, next.energy).catch(() => {});
    }
  };
  const reset = () => { setDraft({ sleep: null, energy: null }); setCheckin(null); api.clearCheckin().catch(() => {}); };
  const add = async () => {
    if (!newTitle.trim()) return;
    const b = await api.addBacklog(newTitle.trim(), newWeight);
    setBacklog([...backlog, b]); setNewTitle(''); setAdding(false);
  };
  const order = (b) => { const f = fitTag(advice.rec, b.weight); return f.best ? 0 : f.ok ? 1 : 2; };
  const sorted = [...backlog].sort((a, b) => order(a) - order(b) || WEIGHTS[a.weight].n - WEIGHTS[b.weight].n);

  return (
    <section className="card">
      <div className="row gap12" style={{ alignItems: 'flex-start' }}>
        <TempoFace mood={advice.mood} />
        <div className="grow">
          <div className="accent tiny strong">Темп · твой помощник</div>
          <div className="body">{advice.text}</div>
        </div>
      </div>
      {!checkin && (
        <>
          <div className="label mt14">Как спал?</div>
          <div className="grid3 mt8">
            {SLEEP_OPTS.map(([l, sub], i) => <button key={l} className={'opt tall' + (draft.sleep === i ? ' on' : '')} onClick={() => pick('sleep', i)}><b>{l}</b><span>{sub}</span></button>)}
          </div>
          <div className="label mt12">Сколько сил прямо сейчас?</div>
          <div className="grid3 mt8">
            {ENERGY_OPTS.map(([l, sub], i) => <button key={l} className={'opt tall' + (draft.energy === i ? ' on' : '')} onClick={() => pick('energy', i)}><b>{l}</b><span>{sub}</span></button>)}
          </div>
        </>
      )}
      {checkin && (
        <>
          <div className="row between mt12">
            <div className="pill strong">Сегодня: {advice.day}</div>
            <button className="link-btn" onClick={reset}>Изменить</button>
          </div>
          <div className="label mt12">Твой список — выбери сам, что по силам:</div>
          {sorted.length === 0 && <div className="muted small mt8">Список пуст. Выпиши дела, которые висят, — Темп подскажет, что подходит сегодня.</div>}
          {sorted.map((b) => {
            const f = fitTag(advice.rec, b.weight);
            return (
              <div key={b.id} className="backlog-row" style={{ opacity: f.ok ? 1 : 0.75 }}>
                <div className="dots">{WEIGHTS[b.weight].dots}</div>
                <div className="grow">
                  <div className="strong small">{b.title}</div>
                  <div className={'tiny ' + (f.best ? 'accent' : 'muted2')}>{WEIGHTS[b.weight].label} · {f.tag}</div>
                </div>
                <button className={'chip-btn ' + (f.best ? 'accent' : 'ghost')} onClick={() => onStart({ title: b.title, weight: b.weight, backlogId: b.id })}>Начать</button>
              </div>
            );
          })}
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
            </div>
          )}
        </>
      )}
    </section>
  );
}

function Pulse({ pulse, onStart }) {
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((x) => x + 1), 4000); return () => clearInterval(t); }, []);
  const recent = pulse?.recent || [];
  const item = recent.length ? recent[i % recent.length] : null;
  return (
    <section className="card mt10">
      <div className="kicker"><span className="dot glow" />Прямо сейчас</div>
      <div className="row gap10" style={{ alignItems: 'baseline', marginTop: 8 }}>
        <div className="big-num">{pulse ? pulse.live : '…'}</div>
        <div className="strong">{pulse && pulse.live === 0 ? 'Пока никто не начал. Будь первым!' : (plural(pulse?.live || 0, ['человек делает', 'человека делают', 'человек делают']) + ' свои дела, пока ты это читаешь')}</div>
      </div>
      <div className="muted small mt8">сегодня {pulse?.doneToday === 1 ? 'закрыта' : 'закрыли'} <b className="text">{pulse ? pulse.doneToday : '…'}</b> {plural(pulse?.doneToday || 0, ['задача', 'задачи', 'задач'])}</div>
      {item && <div className="ticker"><span className="accent">✓</span> Только что: <b>{item.profile?.handle}</b> закрыл(а) «{item.title}»</div>}
      <button className="btn btn-accent big full mt14" onClick={() => onStart()}>А ты? Начни за 5 секунд</button>
    </section>
  );
}

export default function Home({ me, followingIds, checkin, setCheckin, showDur, reloadKey, onStart, onFinish, onOpenProfile, onChanged }) {
  const [tab, setTab] = useState('foryou');
  const [tasks, setTasks] = useState(null);
  const [pulse, setPulse] = useState(null);
  const [error, setError] = useState('');
  const [openedAt] = useState(Date.now());
  const [now, setNow] = useState(Date.now());

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15000); return () => clearInterval(t); }, []);
  useEffect(() => {
    setError('');
    api.feed({ following: tab === 'following', followingIds }).then(setTasks).catch((e) => setError(e.message));
    api.pulse().then(setPulse).catch(() => {});
  }, [tab, followingIds, reloadKey]);

  const like = async (task, on) => {
    setTasks((ts) => ts.map((t) => t.id === task.id ? { ...t, likes: on ? [...t.likes, { user_id: me.id }] : t.likes.filter((l) => l.user_id !== me.id) } : t));
    api.like(task.id, on).catch(() => onChanged());
  };
  const visible = (tasks || []).filter((t) => !isStale(t));
  const longScroll = now - openedAt > 3 * 60 * 1000;

  return (
    <>
      <div className="tabs">
        <button className={tab === 'foryou' ? 'on' : ''} onClick={() => setTab('foryou')}>Для вас</button>
        <button className={tab === 'following' ? 'on' : ''} onClick={() => setTab('following')}>Подписки</button>
      </div>
      <div className="scroll">
        <div className="pad-x mt14">
          <TempoCard checkin={checkin} setCheckin={setCheckin} onStart={onStart} />
          <Pulse pulse={pulse} onStart={onStart} />
          {longScroll && (
            <div className="nudge mt10">
              <div className="grow">Ты уже давно в ленте. Чужой темп — не твой. Что сделаешь ты?</div>
              <button className="chip-btn warm" onClick={() => onStart()}>Начать</button>
            </div>
          )}
        </div>
        <div className="mt14 divider-top">
          {error && <div className="error pad">{error}</div>}
          {!tasks && !error && <div className="muted pad center">Загружаю ленту…</div>}
          {tasks && visible.length === 0 && (
            <div className="muted pad center">{tab === 'following' ? 'Подпишись на кого-нибудь в поиске — их задачи появятся здесь.' : 'Пока пусто. Начни первую задачу!'}</div>
          )}
          {visible.map((t) => (
            <Post key={t.id} task={t} me={me.id} showDur={showDur} onOpenProfile={onOpenProfile} onLike={like} onStartOwn={() => onStart()} onFinish={onFinish} />
          ))}
        </div>
      </div>
    </>
  );
}
