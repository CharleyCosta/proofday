import { useEffect, useRef, useState } from 'react';
import { useMarkers, marker } from '../lib/markers.js';
import { api } from '../lib/api.js';
import { openCamera, pickFormat, record, snapshot, startCompositor, applyZoom, applyExposure, focusAt, fromGallery, MIN_SEC, MAX_SEC } from '../lib/camera.js';
import { IClose, IFlip, ISun, ICheck, IGallery } from './Icons.jsx';
import { ProofSheet, DoneAnim } from './ProofSheet.jsx';
import PublishOrb from './PublishOrb.jsx';
import { isPhoto } from '../lib/camera.js';

// mode: 'start' — новая задача; 'proof' — пруф для задачи task; 'shot' — только снять фото «До» для пункта и вернуть его.
const MEDIA_KEY = 'pd-media';
// Строка сверху в камере (вместо прежних цитат) — формулировка владельца.
const CAM_LINE = 'Регулярность как мышца — главное не перетренировать.';
const BW_KEY = 'pd-bw';
export default function Recorder({ mode, task, preset, onDone, onClose }) {
  const proof = mode === 'proof';
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const recRef = useRef(null);
  const [facing, setFacing] = useState('environment');
  const [zoom, setZoom] = useState(1);
  const [bw, setBw] = useState(() => localStorage.getItem(BW_KEY) === '1');
  const look = useRef({ zoom: 1, bw, exposure: 0 });
  const [exposure, setExposure] = useState(0);
  const [expOpen, setExpOpen] = useState(false);
  const [focus, setFocus] = useState(null); // { x, y, k } — квадратик фокуса на экране
  const chooseExposure = (e) => { setExposure(e); applyExposure(streamRef.current, look.current, e); };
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
  // Тап по пустому месту кадра — фокус в эту точку (где браузер это умеет).
  const onTapFrame = (e) => {
    if (expOpen) { setExpOpen(false); return; }
    const c = canvasRef.current; if (!c || !c.width) return;
    const r = c.getBoundingClientRect();
    const k = Math.min(r.width / c.width, r.height / c.height);
    const dw = c.width * k, dh = c.height * k, ox = r.left + (r.width - dw) / 2, oy = r.top + (r.height - dh) / 2;
    const nx = (e.clientX - ox) / dw, ny = (e.clientY - oy) / dh;
    if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return;
    const z = look.current.zoom || 1;
    if (focusAt(streamRef.current, 0.5 + (nx - 0.5) / z, 0.5 + (ny - 0.5) / z)) setFocus({ x: e.clientX, y: e.clientY, k: Date.now() });
  };
  useEffect(() => { if (!focus) return; const t = setTimeout(() => setFocus(null), 1200); return () => clearTimeout(t); }, [focus]);
  const [camError, setCamError] = useState('');
  const [camReady, setCamReady] = useState(false);
  const [phase, setPhase] = useState(proof ? 'sheet' : 'idle'); // sheet | idle | recording | confirm | review | saving | done
  const beforeRef = useRef(null), afterRef = useRef(null), beforeUrl = useRef('');
  const [anim, setAnim] = useState(null);
  const sheet = proof && (phase === 'sheet' || phase === 'saving' || phase === 'done');
  const [sec, setSec] = useState(0);
  const [clip, setClip] = useState(null);
  const [clipUrl, setClipUrl] = useState('');
  const [title, setTitle] = useState(preset?.title || '');
  const markers = useMarkers();
  const weight = preset?.weight || 'medium'; // выбора сложности нет (убран по просьбе владельца)
  const [visibility, setVisibility] = useState('public');
  const feel = null;
  const [feelNote, setFeelNote] = useState('');
  const [error, setError] = useState('');
  const format = useRef(pickFormat());
  const [media, setMedia] = useState(() => (!format.current || localStorage.getItem(MEDIA_KEY) === 'photo' ? 'photo' : 'video'));
  const chooseMedia = (m) => { setMedia(m); localStorage.setItem(MEDIA_KEY, m); };
  const photo = media === 'photo';

  useEffect(() => {
    if (sheet) return; // на экране «До / После» камера выключена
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
        look.current.mirror = facing === 'user';
        stopDraw = startCompositor(v, canvasRef.current, look.current);
        look.current.zoom = 1; setZoom(1);
        look.current.exposure = 0; setExposure(0);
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
  }, [facing, sheet]);

  useEffect(() => () => mode !== 'shot' && clipUrl && URL.revokeObjectURL(clipUrl), [clipUrl]);

  const start = () => {
    setSec(0); setError('');
    const r = record(canvasRef.current, streamRef.current, format.current, setSec);
    recRef.current = r;
    setPhase('recording');
    r.done.then((c) => { setClip(c); setClipUrl(URL.createObjectURL(c.blob)); setPhase('confirm'); });
  };
  const shoot = async () => {
    setError('');
    try {
      const c = await snapshot(canvasRef.current);
      setClip(c); setClipUrl(URL.createObjectURL(c.blob)); setPhase('confirm');
    } catch (e) { setError(e.message); }
  };
  const fileRef = useRef(null);
  const pickFile = async (e) => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const c = await fromGallery(file);
      setClip(c); setClipUrl(URL.createObjectURL(c.blob)); setPhase('confirm');
    } catch (err) { setError(err.message); }
  };
  const stop = () => { if (recRef.current && recRef.current.elapsed() >= MIN_SEC) recRef.current.stop(); };
  const retake = () => { setClip(null); setClipUrl(''); setPhase('idle'); setSec(0); };

  const shootAfter = () => { setError(''); setCamError(''); retake(); };
  const [publishing, setPublishing] = useState(''); // '' | 'load' | 'fly'
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const submit = async () => {
    setPhase('saving'); setError('');
    const started = Date.now();
    if (!proof) setPublishing('load');
    try {
      const video = { blob: clip.blob, type: clip.type, ext: clip.ext, gallery: clip.gallery };
      const saved = proof
        ? await api.completeTask(task.id, { video, sec: clip.sec, feel, feel_note: feelNote.trim() || null })
        : await api.createTask({ title: title.trim() || 'Задача без названия', weight, visibility, video, sec: clip.sec, inspiredBy: preset?.inspiredBy, items: preset?.items });
      if (!proof) {
        await pause(Math.max(0, 1800 - (Date.now() - started))); // даже при быстром интернете анимацию видно
        setPublishing('fly'); await pause(450);
        return onDone(saved);
      }
      const rect = (r) => r.current.getBoundingClientRect();
      setAnim({ saved, from: [rect(beforeRef), rect(afterRef)] });
      setPhase('done');
    } catch (e) {
      setPublishing('');
      setError('Не получилось сохранить: ' + e.message + '. Попробуй ещё раз.');
      setPhase(proof ? 'sheet' : 'review');
    }
  };

  const canStop = sec >= MIN_SEC;
  const what = photo ? 'Сфотографируй' : 'Сними на 2–5 секунд';

  const camOn = phase === 'idle' || phase === 'recording';
  const full = camOn || phase === 'confirm'; // снятое фото/видео застывает на весь экран: ✕ — переснять, ✓ — дальше
  const short = proof ? `${what}, как стало: готовый результат.` : `${what}, с чего начинаешь: пустой лист, гора посуды, кроссовки у двери.`;
  const zoomPill = [1, 2, 3].reduce((a, n) => (Math.abs(n - zoom) < Math.abs(a - zoom) ? n : a), 1);
  const fmt = (v) => (v > 0 ? '+' : '') + v.toFixed(1);

  if (sheet) return (
    <>
      <ProofSheet task={task} clip={clip} clipUrl={clipUrl} note={feelNote} setNote={setFeelNote} saving={phase !== 'sheet'} error={error}
        onShoot={shootAfter} onSubmit={submit} onClose={onClose} beforeRef={beforeRef} afterRef={afterRef} onBeforeUrl={(u) => { beforeUrl.current = u; }} />
      {anim && <DoneAnim task={{ ...task, ...anim.saved }} from={anim.from} onEnd={() => onDone(anim.saved)}
        before={{ url: beforeUrl.current, photo: isPhoto(task.start_video_path) }} after={{ url: clipUrl, photo: clip.type.startsWith('image/') }} />}
    </>
  );

  return (
    <div className="screen">
      {publishing && <PublishOrb done={publishing === 'fly'} />}
      {!full && (
      <div className="rec-head">
        <button className="icon-btn" onClick={onClose} aria-label="Закрыть"><IClose size={18} /></button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="h3">{proof ? 'Пруф' : 'Новая задача'}</div>
          <div className="muted small">{proof ? task.title : 'Сначала покажи, как всё выглядит сейчас'}</div>
        </div>
      </div>
      )}
      <div className="scroll pad col gap14">
        <div className={'viewfinder' + (full ? ' cam-full' : '')} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}
          onClick={camOn ? (e) => { if (e.target === e.currentTarget || e.target === canvasRef.current) onTapFrame(e); } : undefined}>
          <video ref={videoRef} muted playsInline className="hidden-video" />
          <canvas ref={canvasRef} className="vf-media" style={{ display: clip ? 'none' : 'block' }} />
          {clip && (clip.type.startsWith('image/')
            ? <img src={clipUrl} className="vf-media" alt="Снятое фото" />
            : <video src={clipUrl} className="vf-media" autoPlay loop muted playsInline controls={phase !== 'confirm'} />)}
          {camError && <div className="vf-error">{camError}</div>}
          {phase === 'confirm' && (
            <div className="cf-confirm">
              <button className="cf-big" onClick={retake} aria-label="Переснять"><IClose size={26} /></button>
              <button className="cf-big ok" onClick={() => (mode === 'shot' ? onDone({ blob: clip.blob, type: clip.type, ext: clip.ext, gallery: clip.gallery, sec: clip.sec, url: clipUrl }) : setPhase(proof ? 'sheet' : 'review'))} aria-label="Оставить"><ICheck size={28} sw={2.4} /></button>
            </div>
          )}
          {camOn && (
            <>
              <div className="cf-top">
                <button className="cf-btn" onClick={proof ? () => { retake(); setPhase('sheet'); } : onClose} aria-label="Закрыть"><IClose size={18} /></button>
                {phase === 'recording'
                  ? <div className="cf-rec"><span className="dot" />REC {sec}с / {MAX_SEC}с</div>
                  : camReady && !camError && (
                    <div className="cf-tools">
                      <button className={'cf-btn cf-txt' + (bw ? ' on' : '')} onClick={toggleBw} aria-pressed={bw} aria-label="Чёрно-белый">Ч/Б</button>
                      <button className={'cf-btn' + (expOpen ? ' on' : '')} onClick={() => setExpOpen(!expOpen)} aria-pressed={expOpen} aria-label="Экспозиция"><ISun size={20} /></button>
                    </div>
                  )}
              </div>
              {phase === 'idle' && !camError && (
                <div className="cf-quote" aria-live="polite">
                  <div className="vf-quote-head">{CAM_LINE}</div>
                </div>
              )}
              {expOpen && phase === 'idle' && <ExposureSlider value={exposure} onChange={chooseExposure} label={fmt(exposure)} />}
              {focus && <div key={focus.k} className="cf-focus" style={{ left: focus.x, top: focus.y }} />}
              {!camReady && !camError && <div className="cf-wait">Включаю камеру…</div>}
              <div className="cf-bottom">
                {phase === 'idle' && !camError && <div className="cf-rule">{short}</div>}
                {camReady && !camError && (
                  <div className="cf-pills" role="group" aria-label="Зум">
                    {[1, 2, 3].map((n) => (
                      <button key={n} className={'cf-pill' + (zoomPill === n ? ' on' : '')} onClick={() => chooseZoom(n)}>
                        {zoomPill === n && zoom !== n ? zoom.toFixed(1) : n}×
                      </button>
                    ))}
                  </div>
                )}
                {phase === 'idle' && format.current && !camError && (
                  <div className="cf-modes" role="tablist" aria-label="Что снимать">
                    <button role="tab" aria-selected={!photo} className={!photo ? 'on' : ''} onClick={() => chooseMedia('video')}>ВИДЕО</button>
                    <button role="tab" aria-selected={photo} className={photo ? 'on' : ''} onClick={() => chooseMedia('photo')}>ФОТО</button>
                  </div>
                )}
                <div className="cf-row">
                  <div className="cf-side">
                    {phase === 'idle' && (
                      <button className="cf-btn" onClick={() => fileRef.current.click()} aria-label="Выбрать из галереи"><IGallery size={20} /></button>
                    )}
                    <input ref={fileRef} type="file" accept="image/*" hidden onChange={pickFile} />
                  </div>
                  {phase === 'recording'
                    ? <button className="cf-shutter rec" onClick={stop} style={{ opacity: canStop ? 1 : 0.5 }} aria-label={canStop ? 'Остановить' : 'Минимум 2 секунды'}><i /></button>
                    : <button className={'cf-shutter' + (photo ? ' photo' : '')} onClick={photo ? shoot : start} disabled={!camReady || !!camError} aria-label={photo ? 'Сделать фото' : 'Записать 2–5 секунд'}><i /></button>}
                  <div className="cf-side">
                    {phase === 'idle' && camReady && !camError && (
                      <button className="cf-btn" onClick={() => setFacing(facing === 'environment' ? 'user' : 'environment')} aria-label="Сменить камеру"><IFlip size={20} /></button>
                    )}
                  </div>
                </div>
                {error && <div className="cf-error">{error}</div>}
              </div>
            </>
          )}
        </div>

        {(phase === 'review' || phase === 'saving') && !proof && (
          <div className="col gap10">
            {preset?.items ? <>
              <div className="label">Задачи</div>
              <div className="rec-items">{preset.items.map((it, i) => <div key={i} className="rec-item"><span className="start-mk-inline">{marker(i, markers)}</span>{it.t}</div>)}</div>
            </> : <>
              <label className="label" htmlFor="rec-title">Какая задача?</label>
              <input id="rec-title" className="input" value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)} placeholder="Например: разобрать почту" />
            </>}
            <div className="label">Кто увидит?</div>
            <div className="grid2">
              <button className={'opt' + (visibility === 'public' ? ' on' : '')} onClick={() => setVisibility('public')}>Всем</button>
              <button className={'opt' + (visibility === 'friends' ? ' on' : '')} onClick={() => setVisibility('friends')}>Только друзьям</button>
            </div>
            <div className="muted small">Друзья — это те, с кем вы подписаны друг на друга.</div>
          </div>
        )}

        {(phase === 'review' || phase === 'saving') && (
          <div className="grid12">
            <button className="btn btn-ghost big" onClick={retake} disabled={phase === 'saving'}>Переснять</button>
            <button className="btn btn-accent big" onClick={submit} disabled={phase === 'saving'}>
              {phase === 'saving' ? 'Сохраняю…' : 'Опубликовать'}
            </button>
          </div>
        )}
        {error && !full && <div className="error">{error}</div>}
      </div>
    </div>
  );
}

// Вертикальный ползунок экспозиции: тянешь вверх — светлее, вниз — темнее. Тап по числу — сброс.
function ExposureSlider({ value, onChange, label }) {
  const track = useRef(null);
  const set = (e) => {
    const r = track.current.getBoundingClientRect();
    const v = Math.max(-1, Math.min(1, 1 - 2 * (e.clientY - r.top) / r.height));
    onChange(Math.round(v * 10) / 10);
  };
  return (
    <div className="cf-exp" onClick={(e) => e.stopPropagation()}>
      <ISun size={18} />
      <div className="cf-exp-track" ref={track} role="slider" aria-label="Экспозиция" aria-valuemin={-1} aria-valuemax={1} aria-valuenow={value}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); set(e); }}
        onPointerMove={(e) => { if (e.buttons || e.pointerType === 'touch') set(e); }}>
        <div className="cf-exp-line" />
        <div className="cf-exp-thumb" style={{ top: `${(1 - value) * 50}%` }} />
      </div>
      <button className="cf-exp-val" onClick={() => onChange(0)}>{label}</button>
    </div>
  );
}
