import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { ago, hm, shortDate, duration, finishOpensAt } from '../lib/time.js';
import { FEELS } from '../lib/tempo.js';
import { isPhoto } from '../lib/camera.js';
import { Avatar, ICheck, IHeart, IPlay, IPhoto, IClose } from './Icons.jsx';

export function VideoModal({ path, label, onClose }) {
  const [url, setUrl] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { api.videoUrl(path).then((u) => (u ? setUrl(u) : setFailed(true))).catch(() => setFailed(true)); }, [path]);
  return (
    <div className="modal" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="row between"><div className="h3">{label}</div><button className="icon-btn" onClick={onClose} aria-label="Закрыть"><IClose size={18} /></button></div>
        {url && (isPhoto(path)
          ? <img src={url} className="modal-video" alt={label} />
          : <video src={url} className="modal-video" autoPlay controls playsInline loop />)}
        {!url && !failed && <div className="muted pad">Загружаю…</div>}
        {failed && <div className="muted pad">Пруф недоступен. В демо-режиме у примеров нет видео и фото — сними свою задачу.</div>}
      </div>
    </div>
  );
}

export default function Post({ task, me, showDur, onOpenProfile, onLike, onStartOwn, onFinish, onDelete }) {
  const [video, setVideo] = useState(null);
  const mine = task.user_id === me;
  const done = !!task.done_at;
  const liked = task.likes?.some((l) => l.user_id === me);
  const likes = task.likes?.length || 0;
  const started = new Date(task.started_at);
  const opensAt = finishOpensAt(task);
  const [canFinish, setCanFinish] = useState(() => Date.now() >= opensAt.getTime());
  // Без тикающего таймера: кнопка просто тихо станет активной, когда пройдут 2 минуты.
  useEffect(() => {
    if (done || !mine || canFinish) return;
    const t = setTimeout(() => setCanFinish(true), opensAt.getTime() - Date.now() + 500);
    return () => clearTimeout(t);
  }, [done, mine, canFinish, opensAt.getTime()]);

  return (
    <article className="post">
      <div className="row gap12">
        <div className="thread-col">
          <button className="plain" onClick={() => onOpenProfile(task.user_id)} aria-label={'Профиль ' + task.profile?.handle}>
            <Avatar profile={task.profile} ring={done ? null : 'var(--live)'} />
          </button>
          {done && <div className="thread-line" />}
        </div>
        <div className="grow" style={{ paddingBottom: 6 }}>
          <div className="row gap6 small">
            <button className="plain strong" onClick={() => onOpenProfile(task.user_id)}>{task.profile?.handle}</button>
            <span className="muted2">· {ago(task.started_at)}</span>
            <span className="muted2 tiny" style={{ marginLeft: 'auto' }}>{task.visibility === 'public' ? 'Всем' : 'Друзьям'}</span>
          </div>
          <div className="row gap12" style={{ alignItems: 'flex-start', marginTop: 4 }}>
            <div className="grow">
              {!done && <div className="live-text"><span className="dot" />В процессе · начал в {hm(started)}</div>}
              <div className="post-title">{task.title}</div>
            </div>
            <button className="thumb" onClick={() => setVideo({ path: task.start_video_path, label: 'Старт · ' + hm(started) + ' · ' + shortDate(started) })} aria-label="Смотреть старт">
              {isPhoto(task.start_video_path) ? <IPhoto size={16} /> : <IPlay />}<span className="thumb-time">{hm(started)}</span>
            </button>
          </div>
          <div className="row gap2 actions">
            <button className={'act' + (liked ? ' liked' : '')} onClick={() => onLike(task, !liked)} aria-label="Поддержать"><IHeart size={18} filled={liked} />{likes}</button>
            {!done && !mine && <button className="chip-btn accent-outline" onClick={onStartOwn}>Я тоже начну</button>}
            {!done && mine && (canFinish
              ? <button className="chip-btn accent" onClick={() => onFinish(task)}>Готово? Снять пруф</button>
              : <button className="chip-btn ghost" disabled title="Закрыть задачу можно через 2 минуты после начала">Закрыть можно с {hm(opensAt)}</button>)}
            {mine && onDelete && <button className="act muted2 tiny" style={{ marginLeft: done ? 'auto' : 8 }} onClick={() => onDelete(task)}>Удалить</button>}
          </div>
        </div>
      </div>
      {done && (
        <div className="row gap12 proof-row">
          <div className="thread-col"><div className="check-dot"><ICheck size={14} /></div></div>
          <div className="grow">
            <div className="accent strong">{showDur ? 'Сделано за ' + duration(task.started_at, task.done_at) : 'Сделано'}</div>
            <div className="muted2 tiny">в {hm(new Date(task.done_at))} · подтверждено {isPhoto(task.proof_video_path) ? 'фото' : 'видео'}</div>
            {task.feel && <div className={'feel-chip' + (task.feel === 'hard' ? ' warm' : '')}>{FEELS[task.feel]}</div>}
            {task.feel_note && <div className="feel-note">«{task.feel_note}»</div>}
          </div>
          <button className="thumb small" onClick={() => setVideo({ path: task.proof_video_path, label: 'Пруф' })} aria-label="Смотреть пруф">{isPhoto(task.proof_video_path) ? <IPhoto size={14} /> : <IPlay size={12} />}</button>
        </div>
      )}
      {video && <VideoModal {...video} onClose={() => setVideo(null)} />}
    </article>
  );
}
