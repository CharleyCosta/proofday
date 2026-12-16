import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { openCamera, pickFormat, record, startCompositor, MIN_SEC, MAX_SEC } from '../lib/camera.js';
import { WEIGHTS, FEELS, FEEL_HINT, weightHint } from '../lib/tempo.js';
import { IClose, IFlip, TempoFace } from './Icons.jsx';

// mode: 'start' — новая задача; 'proof' — видео-пруф для задачи task.
export default function Recorder({ mode, task, preset, recWeight, onDone, onClose }) {
  const proof = mode === 'proof';
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const recRef = useRef(null);
  const [facing, setFacing] = useState('environment');
  const [camError, setCamError] = useState('');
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

  useEffect(() => {
    let stopDraw = () => {};
    let cancelled = false;
    (async () => {
      try {
        if (!format.current) throw new Error('norecorder');
        const stream = await openCamera(facing);
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        const v = videoRef.current;
        v.srcObject = stream;
        await v.play();
        stopDraw = startCompositor(v, canvasRef.current);
        setCamError('');
      } catch (e) {
        setCamError(e.message === 'norecorder' ? 'Этот браузер не умеет записывать видео. Открой приложение в свежем Chrome или Safari.'
          : e.name === 'NotAllowedError' ? 'Нет доступа к камере. Разреши его в настройках браузера (значок замка рядом с адресом) и обнови страницу.'
          : 'Не получилось включить камеру. Проверь, что её не занимает другое приложение.');
      }
    })();
    return () => { cancelled = true; stopDraw(); streamRef.current?.getTracks().forEach((t) => t.stop()); };
  }, [facing]);

  useEffect(() => () => clipUrl && URL.revokeObjectURL(clipUrl), [clipUrl]);

  const start = () => {
    setSec(0); setError('');
    const r = record(canvasRef.current, streamRef.current, format.current, setSec);
    recRef.current = r;
    setPhase('recording');
    r.done.then((c) => { setClip(c); setClipUrl(URL.createObjectURL(c.blob)); setPhase('review'); });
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
  const rule = proof
    ? 'Покажи на 2–5 секунд готовый результат. Без этого видео галочку поставить нельзя.'
    : 'Покажи на 2–5 секунд время и дату: часы на стене, на руке, экран ноутбука или телефона. Лицо не нужно. Время записи приложение впечатает в видео само.';

  return (
    <div className="screen">
      <div className="rec-head">
        <button className="icon-btn" onClick={onClose} aria-label="Закрыть"><IClose size={18} /></button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="h3">{proof ? 'Видео-пруф' : 'Новая задача'}</div>
          <div className="muted small">{proof ? task.title : 'Сначала пара секунд с временем и датой'}</div>
        </div>
        {phase === 'idle' && !camError && (
          <button className="icon-btn" onClick={() => setFacing(facing === 'environment' ? 'user' : 'environment')} aria-label="Сменить камеру"><IFlip size={18} /></button>
        )}
      </div>
      <div className="scroll pad col gap14">
        <div className="viewfinder">
          <video ref={videoRef} muted playsInline className="hidden-video" />
          <canvas ref={canvasRef} className="vf-media" style={{ display: clip ? 'none' : 'block' }} />
          {clip && <video src={clipUrl} className="vf-media" autoPlay loop muted playsInline controls />}
          {phase === 'recording' && <div className="rec-badge"><span className="dot" />REC {sec}с / {MAX_SEC}с</div>}
          {camError && <div className="vf-error">{camError}</div>}
        </div>
        <div className="note-card">{rule}</div>

        {phase === 'idle' && !camError && <button className="btn btn-live big" onClick={start}>Записать 2–5 секунд</button>}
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
