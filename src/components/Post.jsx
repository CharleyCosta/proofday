import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { ago, hm, shortDate } from '../lib/time.js';
import { isPhoto, isGallery } from '../lib/camera.js';
import { Avatar, ICheck, IPlay, IPhoto, IClose } from './Icons.jsx';
import { REACTIONS, reactionLabel } from '../lib/reactions.js';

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

function Reactions({ task, me, onReact, onOpenProfile }) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState(false);
  const likes = task.likes || [];
  const mine = likes.find((l) => l.user_id === me);
  const own = task.user_id === me;
  // Сводка: две самые частые реакции словами, остальное числом.
  const counts = {};
  likes.forEach((l) => { counts[l.kind] = (counts[l.kind] || 0) + 1; });
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 2);
  const rest = likes.length - top.reduce((n, [, c]) => n + c, 0);
  const pick = (kind) => { setOpen(false); onReact(task, mine?.kind === kind ? null : kind); };
  return (
    <div className="reacts">
      <div className="row gap8 wrap">
        {likes.length > 0 && (
          <button className="react-sum" onClick={() => setList(true)}>
            {top.map(([k, c]) => reactionLabel(k) + (c > 1 ? ' ' + c : '')).join(' · ')}{rest > 0 ? ' · ещё ' + rest : ''}
          </button>
        )}
        {!own && (
          <button className={'react-btn' + (mine ? ' on' : '')} onClick={() => setOpen(!open)} aria-expanded={open}>
            {mine ? reactionLabel(mine.kind) : 'Отреагировать'}
          </button>
        )}
      </div>
      {open && (
        <div className="react-panel">
          {REACTIONS.map(([k, label]) => (
            <button key={k} className={'react-pill' + (mine?.kind === k ? ' on' : '')} onClick={() => pick(k)}>{label}</button>
          ))}
        </div>
      )}
      {list && <ReactionsList likes={likes} onOpenProfile={onOpenProfile} onClose={() => setList(false)} />}
    </div>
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
        {!url && !failed && <div className="muted pad">Загружаю…</div>}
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
      {!url && !failed && <div className="muted pad">Загружаю…</div>}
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

export default function Post({ task, me, onOpenProfile, onReact, onStartOwn, onFinish, onPause, onDelete, compact }) {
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
  const foot = !done && <div className="post-foot">
    {mine ? <>
      {onPause && <button className="pause-btn" onClick={() => onPause(task, !onHold)}>{onHold ? <><IResume /> Продолжить</> : <><IPause /> Пауза</>}</button>}
      <button className="finish-btn" onClick={() => onFinish(task)}><ICheck size={16} sw={2.4} /> Завершить</button>
    </> : <button className="finish-btn" onClick={() => onStartOwn(task)}>Я тоже начну</button>}
  </div>;
  const modals = <>
    {both && <BothModal task={task} onClose={() => setBoth(false)} />}
    {video && <VideoModal {...video} onClose={() => setVideo(null)} />}
  </>;

  // Профиль: компактная строка — фото, название, статус. Нажатие на фото открывает «До» / «После».
  if (compact) return (
    <article className="post-row">
      <div className="row-main">
        <button className="row-pic" onClick={() => (done ? setBoth(true) : setVideo({ path: task.start_video_path, label: before }))} aria-label={done ? 'Смотреть «До» и «После»' : 'Смотреть «До»'}>
          <Preview path={task.start_video_path} />
        </button>
        <div className="grow">
          <div className="row-title">{task.title}</div>
          <div className="post-status">{status}<span className="muted2">· {ago(task.started_at)}{task.visibility === 'friends' ? ' · друзьям' : ''}{isGallery(task.start_video_path) || isGallery(task.proof_video_path) ? ' · из галереи' : ''}</span></div>
          {done && task.feel_note && <div className="row-note">«{task.feel_note}»</div>}
        </div>
        {menuEl}
      </div>
      {foot}
      {done && <Reactions task={task} me={me} onReact={onReact} onOpenProfile={onOpenProfile} />}
      {modals}
    </article>
  );

  return (
    <article className="post">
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
        <div className="post-title grow">{task.title}</div>
        {done
          ? <button className="stack" onClick={() => setBoth(true)} aria-label="Смотреть «До» и «После»">
              <span className="shot back"><Preview path={task.proof_video_path} /></span>
              <span className="shot front"><Preview path={task.start_video_path} /><span className="shot-tag">До</span><GalleryTag path={isGallery(task.start_video_path) ? task.start_video_path : task.proof_video_path} className="gal-tag mini" /><span className="shot-check"><ICheck size={11} sw={3.4} /></span></span>
            </button>
          : <button className="shot" onClick={() => setVideo({ path: task.start_video_path, label: before })} aria-label="Смотреть «До»">
              <Preview path={task.start_video_path} /><span className="shot-tag">До</span><GalleryTag path={task.start_video_path} className="gal-tag mini" />
            </button>}
      </div>

      {foot}

      {done && <>
        {task.feel_note && <div className="post-note">«{task.feel_note}»</div>}
        <Reactions task={task} me={me} onReact={onReact} onOpenProfile={onOpenProfile} />
      </>}
      {modals}
    </article>
  );
}
