import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../lib/api.js';
import { ago, hm, shortDate } from '../lib/time.js';
import { isPhoto, isGallery } from '../lib/camera.js';
import { Avatar, ICheck, IPlay, IPhoto, IClose, GlassLoader } from './Icons.jsx';
import { REACTIONS, LIVE_REACTIONS, reactionLabel, reactionColor } from '../lib/reactions.js';

// Какие чужие реакции автор уже видел — чтобы сияние играло один раз
const SEEN_KEY = 'pd-cheer-seen';
const readSeen = () => { try { return JSON.parse(localStorage.getItem(SEEN_KEY)) || []; } catch { return []; } };
const addSeen = (keys) => { try { localStorage.setItem(SEEN_KEY, JSON.stringify([...readSeen(), ...keys].slice(-300))); } catch { /* приватный режим */ } };

// Кто как отреагировал — открывается тапом по сводке.
function ReactionsList({ likes, onOpenProfile, onClose }) {
  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet sheet-scroll" role="dialog" aria-modal="true" aria-label="Реакции" onClick={(e) => e.stopPropagation()}>
        <div className="h3">Реакции</div>
        {likes.map((l) => (
          <button key={l.user_id} className="react-who" onClick={() => { onClose(); onOpenProfile(l.user_id); }}>
            <Avatar profile={l.profile} size={32} />
            <span className="strong small grow">{l.profile?.handle || 'кто-то'}</span>
            <span className="muted small">{reactionLabel(l.kind)}</span>
          </button>
        ))}
        <button className="btn btn-ghost full mt12" onClick={onClose}>Закрыть</button>
      </div>
    </div>
  );
}

const chipStyle = (kind) => ({ '--rc': reactionColor(kind) });

// Поставленные реакции: слово и счётчик, своя — ярче. Нажатие на свою — сменить, на чужую — кто поставил.
function Chips({ task, me, onPickerOpen, onList }) {
  const likes = task.likes || [];
  const mine = likes.find((l) => l.user_id === me);
  if (!likes.length) return null;
  const counts = {};
  likes.forEach((l) => { counts[l.kind] = (counts[l.kind] || 0) + 1; });
  const all = Object.entries(counts).sort((a, b) => (b[0] === mine?.kind) - (a[0] === mine?.kind) || b[1] - a[1]);
  const rest = all.slice(3).reduce((n, [, c]) => n + c, 0);
  return (
    <div className="chips">
      {all.slice(0, 3).map(([kind, n]) => (
        <button key={kind} className={'chip' + (mine?.kind === kind ? ' mine' : '')} style={chipStyle(kind)} onClick={(e) => (mine?.kind === kind ? onPickerOpen(e.currentTarget) : onList())}>
          {reactionLabel(kind)} · {n}
        </button>
      ))}
      {rest > 0 && <button className="chip more" onClick={onList}>ещё {rest}</button>}
    </div>
  );
}

// Слова всплывают над кнопкой полоской, без подложки
function Picker({ at, options, current, hover, onPick, onClose }) {
  const up = at.top > (options.length > 3 ? 200 : 110);
  const style = up ? { bottom: window.innerHeight - at.top + 14 } : { top: at.bottom + 14 };
  return createPortal(
    <div className="picker-back" onClick={onClose}>
      <div className="strip" style={style} role="menu" onClick={(e) => e.stopPropagation()}>
        {options.map(([kind, label], i) => (
          <button key={kind} role="menuitem" data-kind={kind} className={'chip float' + (current === kind ? ' mine' : '') + (hover === kind ? ' hover' : '')} style={{ ...chipStyle(kind), animationDelay: i * 40 + 'ms' }} onClick={() => onPick(kind)}>{label}</button>
        ))}
      </div>
    </div>, document.body);
}

// Кнопка реакции: зажал — появилась полоска, довёл палец до слова и отпустил. Короткое нажатие тоже открывает выбор.
function ReactButton({ onOpen, onHover, onPick, onClose }) {
  const start = useRef(null);
  const timer = useRef(null);
  const over = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest('.strip [data-kind]')?.dataset.kind || null;
  const down = (e) => {
    if (e.button) return;
    const el = e.currentTarget;
    el.setPointerCapture?.(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY };
    timer.current = setTimeout(() => { timer.current = null; onOpen(el); navigator.vibrate?.(10); }, 220);
  };
  const move = (e) => { if (start.current && !timer.current) onHover(over(e)); };
  const end = (e) => {
    if (!start.current) return;
    const moved = Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 30;
    start.current = null;
    if (timer.current) { clearTimeout(timer.current); timer.current = null; if (!moved) onOpen(e.currentTarget); return; }
    const kind = over(e);
    if (kind) onPick(kind); else if (moved) onClose();
  };
  const cancel = () => { clearTimeout(timer.current); timer.current = null; start.current = null; onClose(); };
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button className="react-hold" aria-label="Отреагировать" onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={cancel}
      onTouchEnd={(e) => e.preventDefault()}
      onClick={(e) => { if (!e.detail) onOpen(e.currentTarget); }} onContextMenu={(e) => e.preventDefault()}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-9-9" /><path d="M8.5 14.5s1.2 1.6 3.5 1.6 3.5-1.6 3.5-1.6M9 9.5h.01M15 9.5h.01M18.5 2.5v6M15.5 5.5h6" /></svg>
    </button>
  );
}

const GalleryTag = ({ path, className = 'gal-tag' }) => isGallery(path) ? <span className={className}>Из галереи</span> : null;

export function VideoModal({ path, label, onClose }) {
  const [url, setUrl] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { api.videoUrl(path).then((u) => (u ? setUrl(u) : setFailed(true))).catch(() => setFailed(true)); }, [path]);
  return (
    <div className="modal" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="h3">{label}</div>
        {url && (isPhoto(path)
          ? <div className="gal-wrap"><img src={url} className="modal-video" alt={label} /><GalleryTag path={path} /></div>
          : <video src={url} className="modal-video" autoPlay controls playsInline loop />)}
        {!url && !failed && <GlassLoader label="Загружаю пруф" />}
        {failed && <div className="muted pad">Пруф недоступен. В демо-режиме у примеров нет видео и фото — сними свою задачу.</div>}
        <div className="modal-close"><button className="icon-btn" onClick={onClose} aria-label="Закрыть"><IClose size={20} /></button></div>
      </div>
    </div>
  );
}

function Shot({ path, label }) {
  const [url, setUrl] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { api.videoUrl(path).then((u) => (u ? setUrl(u) : setFailed(true))).catch(() => setFailed(true)); }, [path]);
  return (
    <div>
      <div className="ba-label">{label}</div>
      {url && (isPhoto(path)
        ? <div className="gal-wrap"><img src={url} className="ba-media" alt={label} /><GalleryTag path={path} /></div>
        : <video src={url} className="ba-media" controls playsInline loop />)}
      {!url && !failed && <GlassLoader label="Загружаю пруф" />}
      {failed && <div className="muted pad">Пруф недоступен.</div>}
    </div>
  );
}

function BothModal({ task, onClose }) {
  return (
    <div className="modal" onClick={onClose}>
      <div className="modal-box ba-box" onClick={(e) => e.stopPropagation()}>
        <div className="h3">{task.title}</div>
        <Shot path={task.start_video_path} label={'До · ' + hm(new Date(task.started_at))} />
        <Shot path={task.proof_video_path} label={'После · ' + hm(new Date(task.done_at))} />
        <div className="modal-close"><button className="icon-btn" onClick={onClose} aria-label="Закрыть"><IClose size={20} /></button></div>
      </div>
    </div>
  );
}

function Preview({ path }) {
  const [url, setUrl] = useState(null);
  useEffect(() => { let on = true; api.videoUrl(path).then((u) => on && setUrl(u)).catch(() => {}); return () => { on = false; }; }, [path]);
  if (!url) return isPhoto(path) ? <IPhoto size={16} /> : <IPlay />;
  return isPhoto(path)
    ? <img src={url} className="thumb-media" alt="" />
    : <><video src={url + '#t=0.1'} className="thumb-media" muted playsInline preload="metadata" /><span className="thumb-play"><IPlay size={12} /></span></>;
}

const IPause = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M9 6v12M15 6v12" /></svg>;
const IResume = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M8 5.5v13l10-6.5z" /></svg>;

// Несколько задач в одном посте: чек-лист с квадратными галочками и прогрессом «2 из 4».
function Checklist({ task, canEdit }) {
  const [items, setItems] = useState(task.items);
  const [pop, setPop] = useState(null);
  useEffect(() => { setItems(task.items); }, [task.items]);
  const n = items.filter((x) => x.done).length;
  const full = n === items.length;
  const [lit, setLit] = useState(false); // полоска «вдыхает» зелёным только когда последнюю галочку поставили сейчас
  const toggle = (i) => {
    if (!canEdit) return;
    const next = items.map((x, j) => (j === i ? { ...x, done: !x.done } : x));
    setItems(next);
    setPop(next[i].done ? i + ':' + Date.now() : null);
    setLit(next.every((x) => x.done));
    api.setItems(task.id, next).catch(() => setItems(items));
  };
  return (
    <div className="ck-wrap grow">
      <div className="ck-head"><span><b>{n} из {items.length}</b> задач</span><span className={'ck-bar' + (full ? ' full' : '') + (full && lit ? ' lit' : '')}><i style={{ width: (n / items.length) * 100 + '%' }} /></span></div>
      <div className="ck-list">
        {items.map((it, i) => (
          <button type="button" key={i} className={'ck' + (it.done ? ' done' : '') + (pop && pop.startsWith(i + ':') ? ' pop' : '')} onClick={() => toggle(i)} disabled={!canEdit} aria-pressed={it.done}>
            <span className="ck-box">{it.done && <svg className="ck-tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 13.5l5 5L22 3" /></svg>}</span>
            <span className="ck-tx">{it.t}</span>
            {it.p && <span className="ck-thumb"><Preview path={it.p} /></span>}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function Post({ task, me, onOpenProfile, onReact, onStartOwn, onFinish, onPause, onDelete }) {
  const [picker, setPicker] = useState(null);
  const [hover, setHover] = useState(null);
  const [list, setList] = useState(false);
  const [glow, setGlow] = useState(null);
  const ref = useRef(null);
  const cheer = (kind) => { setGlow({ kind, n: Date.now() }); };
  useEffect(() => { if (!glow) return; const t = setTimeout(() => setGlow(null), 2200); return () => clearTimeout(t); }, [glow]);
  // Автор видит сияние, когда впервые замечает новую реакцию
  const fresh = task.user_id === me ? (task.likes || []).filter((l) => l.user_id !== me).map((l) => [task.id + ':' + l.user_id + ':' + l.kind, l.kind]) : [];
  const freshKey = fresh.map((f) => f[0]).join();
  useEffect(() => {
    if (!freshKey || !ref.current) return;
    const seen = readSeen(), news = fresh.filter(([k]) => !seen.includes(k));
    if (!news.length) return;
    const io = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; io.disconnect(); addSeen(news.map((f) => f[0])); cheer(news[news.length - 1][1]); }, { threshold: .6 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [freshKey]);
  const [video, setVideo] = useState(null);
  const [menu, setMenu] = useState(false);
  const [both, setBoth] = useState(false);
  const mine = task.user_id === me;
  const done = !!task.done_at;
  const onHold = !done && !!task.paused_at;
  const started = new Date(task.started_at);

  const before = 'До · ' + hm(started) + ' · ' + shortDate(started);

  const menuEl = mine && onDelete && (
    <div className="post-menu">
      <button className="more-btn" onClick={() => setMenu(!menu)} aria-label="Ещё" aria-expanded={menu}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="19" cy="12" r="1.7" /></svg>
      </button>
      {menu && <><div className="menu-back" onClick={() => setMenu(false)} /><button className="menu-pop" onClick={() => { setMenu(false); onDelete(task); }}>Удалить</button></>}
    </div>
  );
  const status = <><span className={'st-dot' + (done ? ' done' : onHold ? ' hold' : '')} />{done ? 'Завершено' : onHold ? 'На паузе' : 'В процессе'}</>;
  const options = done ? REACTIONS : LIVE_REACTIONS;
  const current = (task.likes || []).find((l) => l.user_id === me)?.kind;
  const openPicker = (el) => setPicker(el.getBoundingClientRect());
  const closePicker = () => { setPicker(null); setHover(null); };
  const pick = (kind) => { closePicker(); if (kind !== current) cheer(kind); onReact(task, kind === current ? null : kind); };
  const chips = <Chips task={task} me={me} onPickerOpen={openPicker} onList={() => setList(true)} />;
  const reactBtn = !mine && <ReactButton onOpen={openPicker} onHover={setHover} onPick={pick} onClose={closePicker} />;
  const halo = glow && <span key={glow.n} className="halo" style={chipStyle(glow.kind)} aria-hidden="true" />;
  const foot = !done && <div className="post-foot">
    {mine ? <>
      {onPause && <button className="pause-btn" onClick={() => onPause(task, !onHold)}>{onHold ? <><IResume /> Продолжить</> : <><IPause /> Пауза</>}</button>}
      <button className="finish-btn" onClick={() => onFinish(task)}><ICheck size={16} sw={2.4} /> Завершить</button>
    </> : <>
      {reactBtn && <span className="foot-left">{reactBtn}</span>}
      <button className="finish-btn" onClick={() => onStartOwn(task)}>Тоже начну</button>
    </>}
  </div>;
  const modals = <>
    {picker && <Picker at={picker} options={options} current={current} hover={hover} onPick={pick} onClose={closePicker} />}
    {list && <ReactionsList likes={task.likes} onOpenProfile={onOpenProfile} onClose={() => setList(false)} />}
    {both && <BothModal task={task} onClose={() => setBoth(false)} />}
    {video && <VideoModal {...video} onClose={() => setVideo(null)} />}
  </>;

  return (
    <article className="post" ref={ref}>
      {halo}
      <div className="post-head">
        <button className="plain" onClick={() => onOpenProfile(task.user_id)} aria-label={'Профиль ' + task.profile?.handle}>
          <Avatar profile={task.profile} size={40} />
        </button>
        <div className="grow">
          <div className="small">
            <button className="plain strong" onClick={() => onOpenProfile(task.user_id)}>{task.profile?.handle}</button>
            <span className="muted2"> · {ago(task.started_at)}{task.visibility === 'friends' ? ' · друзьям' : ''}</span>
          </div>
          <div className="post-status">{status}</div>
        </div>
        {menuEl}
      </div>

      <div className="post-body">
        {task.items?.length > 1 ? <Checklist task={task} canEdit={mine && !done} /> : <div className="post-title grow">{task.title}</div>}
        {done && task.start_video_path && task.proof_video_path
          ? <button className="stack" onClick={() => setBoth(true)} aria-label="Смотреть «До» и «После»">
              <span className="shot back"><Preview path={task.proof_video_path} /></span>
              <span className="shot front"><Preview path={task.start_video_path} /><span className="shot-tag">До</span><GalleryTag path={isGallery(task.start_video_path) ? task.start_video_path : task.proof_video_path} className="gal-tag mini" /></span>
            </button>
          : done && task.proof_video_path
          ? <button className="shot" onClick={() => setVideo({ path: task.proof_video_path, label: 'После · ' + hm(new Date(task.done_at)) })} aria-label="Смотреть «После»">
              <Preview path={task.proof_video_path} /><span className="shot-tag">После</span><GalleryTag path={task.proof_video_path} className="gal-tag mini" />
            </button>
          : task.start_video_path
          ? <button className="shot" onClick={() => setVideo({ path: task.start_video_path, label: before })} aria-label="Смотреть «До»">
              <Preview path={task.start_video_path} /><span className="shot-tag">До</span><GalleryTag path={task.start_video_path} className="gal-tag mini" />
            </button>
          : null}
      </div>

      {chips}
      {done && reactBtn && <div className="chips">{reactBtn}</div>}
      {foot}

      {done && <>
        {task.feel_note && <div className="post-note">«{task.feel_note}»</div>}
      </>}
      {modals}
    </article>
  );
}
