import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { isPhoto, isGallery } from '../lib/camera.js';
import { Avatar, IClose, ICheck, IPhoto } from './Icons.jsx';

const Media = ({ url, photo }) => !url ? null : photo
  ? <img src={url} className="thumb-media" alt="" />
  : <video src={url} className="thumb-media" autoPlay loop muted playsInline />;

// Внутренний экран завершения: «До» уже есть, «После» надо снять — только тогда кнопка активна.
export function ProofSheet({ task, clip, clipUrl, note, setNote, saving, error, onShoot, onSubmit, onClose, beforeRef, afterRef, onBeforeUrl }) {
  const [before, setBefore] = useState('');
  useEffect(() => { api.videoUrl(task.start_video_path).then((u) => { setBefore(u || ''); onBeforeUrl(u || ''); }).catch(() => {}); }, [task.start_video_path]);
  return (
    <div className="screen">
      <div className="scroll pad col gap14 proof-sheet">
        <div className="row gap12">
          <button className="icon-btn" onClick={onClose} aria-label="Закрыть"><IClose size={18} /></button>
          <div className="proof-title grow">{task.title}</div>
        </div>
        <div className="proof-pair">
          <div>
            <div className="ba-label">До</div>
            {task.start_video_path
              ? <div className="proof-photo" ref={beforeRef}><Media url={before} photo={isPhoto(task.start_video_path)} />{isGallery(task.start_video_path) && <span className="gal-tag">Из галереи</span>}</div>
              : <div className="proof-photo empty" ref={beforeRef}>Без фото</div>}
          </div>
          <div>
            <div className="ba-label">После</div>
            {clip
              ? <button className="proof-photo" ref={afterRef} onClick={onShoot} disabled={saving} aria-label="Переснять «После»">
                  <Media url={clipUrl} photo={clip.type.startsWith('image/')} />{clip.gallery && <span className="gal-tag">Из галереи</span>}<span className="shot-tag">Переснять</span>
                </button>
              : <button className="proof-photo empty" onClick={onShoot}><IPhoto size={28} /> Снять «После»</button>}
          </div>
        </div>
        <textarea className="input start-input feel-input" aria-label="Как прошло" value={note} maxLength={140} onChange={(e) => setNote(e.target.value)} placeholder="Как вы себя чувствовали во время выполнения задачи?" />
        <button className="btn btn-accent big full btn-ic finish-main" onClick={onSubmit} disabled={!clip || saving}>
          {saving ? 'Сохраняю…' : <><ICheck size={18} sw={2.4} /> Завершить задачу</>}
        </button>
        {error && <div className="error">{error}</div>}
      </div>
    </div>
  );
}

// «До» и «После» съезжаются в стопку, появляется галочка, стопка улетает в готовый пост.
export function DoneAnim({ task, from, before, after, onEnd }) {
  const front = useRef(null), back = useRef(null), check = useRef(null), card = useRef(null), slotF = useRef(null), slotB = useRef(null);
  useLayoutEffect(() => {
    const box = (r, radius) => ({ left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', borderRadius: radius + 'px' });
    const w = Math.min(250, window.innerWidth - 120), h = w * 0.76, x = (window.innerWidth - w) / 2 - 12, y = window.innerHeight * 0.3;
    const mid = [{ left: x, top: y, width: w, height: h }, { left: x + 28, top: y - 30, width: w, height: h }];
    const end = [slotF.current.getBoundingClientRect(), slotB.current.getBoundingClientRect()];
    const total = 1900, ease = 'cubic-bezier(.6,0,.2,1)';
    [front, back].forEach((el, i) => el.current.animate([
      { ...box(from[i], 16), offset: 0, easing: ease },
      { ...box(mid[i], 18), offset: 600 / total },
      { ...box(mid[i], 18), offset: 1300 / total, easing: ease },
      { ...box(end[i], 11), offset: 1 },
    ], { duration: total, fill: 'both' }));
    check.current.animate([
      { opacity: 0, transform: 'scale(.3)', offset: 0 },
      { opacity: 0, transform: 'scale(.3)', offset: 650 / total },
      { opacity: 1, transform: 'scale(2.6)', offset: 850 / total },
      { opacity: 1, transform: 'scale(2.2)', offset: 1000 / total },
      { opacity: 1, transform: 'scale(2.2)', offset: 1300 / total, easing: ease },
      { opacity: 1, transform: 'scale(1)', offset: 1 },
    ], { duration: total, fill: 'both' });
    card.current.animate([{ opacity: 0 }, { opacity: 1 }], { delay: 1300, duration: 400, fill: 'both' });
    const t = setTimeout(onEnd, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 2500);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="done-anim" role="status" aria-label="Задача завершена">
      <article className="post done-card" ref={card}>
        <div className="post-head">
          <Avatar profile={task.profile} size={40} />
          <div className="grow"><div className="small strong">{task.profile?.handle}</div><div className="post-status"><span className="st-dot done" />Завершено</div></div>
        </div>
        <div className="post-body">
          <div className="post-title grow">{task.title}</div>
          <div className="stack" style={{ visibility: 'hidden' }}><span className="shot back" ref={slotB} /><span className="shot front" ref={slotF} /></div>
        </div>
      </article>
      <div className="fly back" ref={back}><Media url={after.url} photo={after.photo} /></div>
      <div className="fly" ref={front}><Media url={before.url} photo={before.photo} /><span className="shot-check" ref={check}><ICheck size={11} sw={3.4} /></span></div>
    </div>
  );
}
