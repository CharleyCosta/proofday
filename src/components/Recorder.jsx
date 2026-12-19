import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { openCamera, pickFormat, record, snapshot, startCompositor, applyZoom, MIN_SEC, MAX_SEC, HONESTY_QUOTES } from '../lib/camera.js';
import { WEIGHTS, FEELS, FEEL_HINT, weightHint } from '../lib/tempo.js';
import { IClose, IFlip, TempoFace } from './Icons.jsx';

// mode: 'start' — новая задача; 'proof' — пруф для задачи task.
const MEDIA_KEY = 'pd-media';
const QUOTE_KEY = 'pd-quote';
const BW_KEY = 'pd-bw';
export default function Recorder({ mode, task, preset, recWeight, onDone, onClose }) {
  const proof = mode === 'proof';
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const recRef = useRef(null);
  const [facing, setFacing] = useState('environment');
  const [zoom, setZoom] = useState(1);
  const [bw, setBw] = useState(() => localStorage.getItem(BW_KEY) === '1');
  const look = useRef({ zoom: 1, bw });
  const pinch = useRef(null);
  const chooseZoom = (z) => { setZoom(z); applyZoom(streamRef.current, look.current, z); };
  const toggleBw = () => { const v = !bw; setBw(v); look.current.bw = v; v ? localStorage.setItem(BW_KEY, '1') : localStorage.removeItem(BW_KEY); };
  // Щипок двумя пальцами по видоискателю — плавный зум от 1× до 3×.
  const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const onTouchStart = (e) => { if (e.touches.length === 2) pinch.current = { d: dist(e.touches), z: zoom }; };
  const onTouchMove = (e) => {
    if (e.touches.length !== 2 || !pinch.current) return;
    const z = Math.round(Math.min(3, Math.max(1, pinch.current.z * dist(e.touches) / pinch.current.d)) * 10) / 10;
    if (z !== zoom) chooseZoom(z);
  };
  const onTouchEnd = () => { pinch.current = null; };
  const [camError, setCamError] = useState('');
  const [camReady, setCamReady] = useState(false);
  const [phase, setPhase] = useState('idle'); // idle | recording | review | saving
  const [sec, setSec] = useState(0);
  const [clip, setClip] = useState(null);
  const [clipUrl, setClipUrl] = useState('');
  const [title, setTitle] = useState(preset?.title || '');
  const [weight, setWeight] = useState(preset?.weight || recWeight || 'medium');
  const [visibility, setVisibility] = useState('public');
  const [feel, setFeel] = useState(null);
  const [feelNote, setFeelNote] = useState('');
  const [error, setError] = useState('');
  const format = useRef(pickFormat());
  const [media, setMedia] = useState(() => (!format.current || localStorage.getItem(MEDIA_KEY) === 'photo' ? 'photo' : 'video'));
  const [quoteIdx] = useState(() => (Number(localStorage.getItem(QUOTE_KEY)) || 0) % HONESTY_QUOTES.length);
  // Следующее открытие камеры покажет следующую цитату (запись идемпотентна).
  useEffect(() => { localStorage.setItem(QUOTE_KEY, String((quoteIdx + 1) % HONESTY_QUOTES.length)); }, [quoteIdx]);
  const chooseMedia = (m) => { setMedia(m); localStorage.setItem(MEDIA_KEY, m); };
  const photo = media === 'photo';

  useEffect(() => {
    let stopDraw = () => {};
    let cancelled = false;
    (async () => {
      try {
        const stream = await openCamera(facing);
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        const v = videoRef.current;
        v.srcObject = stream;
        await v.play();
        // ждём первый настоящий кадр, иначе снимок получится пустым
        for (let i = 0; i < 100 && !v.videoWidth && !cancelled; i++) await new Promise((r) => setTimeout(r, 30));
        if (cancelled) return;
        stopDraw = startCompositor(v, canvasRef.current, look.current);
        look.current.zoom = 1; setZoom(1);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        if (cancelled) return;
        setCamReady(true);
        setCamError('');
      } catch (e) {
        setCamError(e.name === 'NotAllowedError' ? 'Нет доступа к камере. Разреши его в настройках браузера (значок замка рядом с адресом) и обнови страницу.'
          : 'Не получилось включить камеру. Проверь, что её не занимает другое приложение.');
      }
    })();
    return () => { cancelled = true; setCamReady(false); stopDraw(); streamRef.current?.getTracks().forEach((t) => t.stop()); };
  }, [facing]);

  useEffect(() => () => clipUrl && URL.revokeObjectURL(clipUrl), [clipUrl]);

  const start = () => {
    setSec(0); setError('');
    const r = record(canvasRef.current, streamRef.current, format.current, setSec);
    recRef.current = r;
    setPhase('recording');
    r.done.then((c) => { setClip(c); setClipUrl(URL.createObjectURL(c.blob)); setPhase('review'); });
  };
  const shoot = async () => {
    setError('');
    try {
      const c = await snapshot(canvasRef.current);
      setClip(c); setClipUrl(URL.createObjectURL(c.blob)); setPhase('review');
    } catch (e) { setError(e.message); }
  };
  const stop = () => { if (recRef.current && recRef.current.elapsed() >= MIN_SEC) recRef.current.stop(); };
  const retake = () => { setClip(null); setClipUrl(''); setPhase('idle'); setSec(0); };

  const submit = async () => {
    setPhase('saving'); setError('');
    try {
      const video = { blob: clip.blob, type: clip.type, ext: clip.ext };
      const saved = proof
        ? await api.completeTask(task.id, { video, sec: clip.sec, feel, feel_note: feelNote.trim() || null })
        : await api.createTask({ title: title.trim() || 'Задача без названия', weight, visibility, video, sec: clip.sec });
      onDone(saved);
    } catch (e) {
      setError('Не получилось сохранить: ' + e.message + '. Попробуй ещё раз.');
      setPhase('review');
    }
  };

  const canStop = sec >= MIN_SEC;
  const hint = !proof && weightHint(recWeight, weight);
  const what = photo ? 'Сфотографируй' : 'Сними на 2–5 секунд';
  const rule = proof
    ? `${what}, как стало: готовый результат. Без пруфа галочку поставить нельзя.`
    : `${what}, с чего начинаешь: пустой лист, гора посуды, кроссовки у двери. В конце снимешь, как стало. Лицо не нужно — дату и время приложение поставит само.`;
  const [qHead, qBody] = HONESTY_QUOTES[quoteIdx];

  return (
    <div className="screen">
      <div className="rec-head">
        <button className="icon-btn" onClick={onClose} aria-label="Закрыть"><IClose size={18} /></button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="h3">{proof ? 'Пруф' : 'Новая задача'}</div>
          <div className="muted small">{proof ? task.title : 'Сначала покажи, как всё выглядит сейчас'}</div>
        </div>
        {phase === 'idle' && !camError && (
          <button className="icon-btn" onClick={() => setFacing(facing === 'environment' ? 'user' : 'environment')} aria-label="Сменить камеру"><IFlip size={18} /></button>
        )}
      </div>
      <div className="scroll pad col gap14">
        <div className="viewfinder" onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
          <video ref={videoRef} muted playsInline className="hidden-video" />
          <canvas ref={canvasRef} className="vf-media" style={{ display: clip ? 'none' : 'block' }} />
          {clip && (clip.type.startsWith('image/')
            ? <img src={clipUrl} className="vf-media" alt="Снятое фото" />
            : <video src={clipUrl} className="vf-media" autoPlay loop muted playsInline controls />)}
          {phase === 'idle' && !camError && (
            <div className="vf-quote" aria-live="polite">
              <div className="vf-quote-head">{qHead}</div>
              <div className="vf-quote-body">{qBody}</div>
            </div>
          )}
          {zoom > 1 && (phase === 'idle' || phase === 'recording') && <div className="vf-zoom-badge">{zoom.toFixed(1)}×</div>}
          {phase === 'recording' && <div className="rec-badge"><span className="dot" />REC {sec}с / {MAX_SEC}с</div>}
          {camError && <div className="vf-error">{camError}</div>}
        </div>
        {(phase === 'idle' || phase === 'recording') && camReady && !camError && (
          <div className="cam-tools">
            {phase === 'idle' && (
              <div className="seg cam-filter" role="tablist" aria-label="Цвет">
                <button role="tab" aria-selected={!bw} className={'seg-btn' + (!bw ? ' on' : '')} onClick={() => bw && toggleBw()}>Цвет</button>
                <button role="tab" aria-selected={bw} className={'seg-btn' + (bw ? ' on' : '')} onClick={() => !bw && toggleBw()}>Ч/Б</button>
              </div>
            )}
            <label className="zoom-row">
              <span className="tiny muted">1×</span>
              <input type="range" className="zoom-slider" min="1" max="3" step="0.1" value={zoom}
                onChange={(e) => chooseZoom(Number(e.target.value))} aria-label="Зум" />
              <span className="tiny muted">3×</span>
            </label>
          </div>
        )}
        <div className="note-card">{rule}</div>

        {phase === 'idle' && !camError && (
          <>
            {format.current && (
              <div className="seg" role="tablist" aria-label="Что снимать">
                <button role="tab" aria-selected={!photo} className={'seg-btn' + (!photo ? ' on' : '')} onClick={() => chooseMedia('video')}>Видео</button>
                <button role="tab" aria-selected={photo} className={'seg-btn' + (photo ? ' on' : '')} onClick={() => chooseMedia('photo')}>Фото</button>
              </div>
            )}
            {photo
              ? <button className="btn btn-live big" onClick={shoot} disabled={!camReady}>{camReady ? 'Сделать фото' : 'Включаю камеру…'}</button>
              : <button className="btn btn-live big" onClick={start} disabled={!camReady}>{camReady ? 'Записать 2–5 секунд' : 'Включаю камеру…'}</button>}
          </>
        )}
        {phase === 'recording' && (
          <button className="btn btn-live-outline big" onClick={stop} style={{ opacity: canStop ? 1 : 0.5 }}>
            {canStop ? 'Готово, остановить' : 'Минимум 2 секунды…'}
          </button>
        )}

        {(phase === 'review' || phase === 'saving') && !proof && (
          <div className="col gap10">
            <label className="label" htmlFor="rec-title">Какая задача?</label>
            <input id="rec-title" className="input" value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)} placeholder="Например: разобрать почту" />
            <div className="label">Насколько тяжёлая?</div>
            <div className="grid3">
              {Object.entries(WEIGHTS).map(([k, w]) => (
                <button key={k} className={'opt' + (weight === k ? ' on' : '')} onClick={() => setWeight(k)}>{w.label}</button>
              ))}
            </div>
            {hint && <div className="tempo-hint"><TempoFace size={28} /><div>{hint}</div></div>}
            <div className="label">Кто увидит?</div>
            <div className="grid2">
              <button className={'opt' + (visibility === 'public' ? ' on' : '')} onClick={() => setVisibility('public')}>Всем</button>
              <button className={'opt' + (visibility === 'friends' ? ' on' : '')} onClick={() => setVisibility('friends')}>Только друзьям</button>
            </div>
            <div className="muted small">Друзья — это те, с кем вы подписаны друг на друга.</div>
          </div>
        )}

        {(phase === 'review' || phase === 'saving') && proof && (
          <div className="col gap10">
            <div className="label">Как это было по ощущениям?</div>
            <div className="grid3">
              {Object.entries(FEELS).map(([k, label]) => (
                <button key={k} className={'opt' + (feel === k ? ' on' : '')} onClick={() => setFeel(k)}>{label}</button>
              ))}
            </div>
            {feel && <div className="tempo-hint"><TempoFace size={28} mood="happy" /><div>{FEEL_HINT[feel]}</div></div>}
            <label className="label" htmlFor="rec-feel">Пара слов о том, как шло (по желанию)</label>
            <input id="rec-feel" className="input" value={feelNote} maxLength={140} onChange={(e) => setFeelNote(e.target.value)} placeholder="Например: первые 10 минут было мерзко, потом втянулся" />
          </div>
        )}

        {(phase === 'review' || phase === 'saving') && (
          <div className="grid12">
            <button className="btn btn-ghost big" onClick={retake} disabled={phase === 'saving'}>Переснять</button>
            <button className="btn btn-accent big" onClick={submit} disabled={phase === 'saving'}>
              {phase === 'saving' ? 'Сохраняю…' : proof ? 'Поставить галочку' : 'Опубликовать'}
            </button>
          </div>
        )}
        {error && <div className="error">{error}</div>}
      </div>
    </div>
  );
}
