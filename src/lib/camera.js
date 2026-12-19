import { longDate, hms } from './time.js';

export const MIN_SEC = 2;
export const MAX_SEC = 5;

export function pickFormat() {
  if (typeof MediaRecorder === 'undefined') return null;
  const options = [
    ['video/webm;codecs=vp9', 'webm'],
    ['video/webm;codecs=vp8', 'webm'],
    ['video/webm', 'webm'],
    ['video/mp4;codecs=avc1', 'mp4'],
    ['video/mp4', 'mp4'],
  ];
  for (const [mime, ext] of options) if (MediaRecorder.isTypeSupported(mime)) return { mime, ext, type: mime.split(';')[0] };
  return { mime: '', ext: 'webm', type: 'video/webm' };
}

export async function openCamera(facing = 'environment') {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('nocamera');
  return navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    audio: false,
  });
}

// Рисуем кадр камеры на canvas и впечатываем время и дату устройства.
// Запись идёт уже с canvas, поэтому отметка времени — часть самого видео.
// look = { zoom, bw } — читается каждый кадр: цифровой зум (обрезка по центру) и чёрно-белый режим.
export function startCompositor(video, canvas, look = { zoom: 1, bw: false }) {
  const ctx = canvas.getContext('2d');
  let raf = 0;
  const draw = () => {
    const vw = video.videoWidth, vh = video.videoHeight;
    if (vw && vh) {
      const scale = Math.min(1, 720 / Math.max(vw, vh));
      const w = Math.round(vw * scale), h = Math.round(vh * scale);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      const z = Math.max(1, look.zoom || 1);
      const sw = vw / z, sh = vh / z;
      ctx.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, w, h);
      if (look.bw) {
        // «saturation» с серым цветом убирает цвет и оставляет яркость — работает и в Safari
        ctx.globalCompositeOperation = 'saturation';
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'source-over';
      }
      const now = new Date();
      const fs = Math.max(14, Math.round(w / 32));
      const text = 'ProofDay · ' + longDate(now) + ' · ' + hms(now);
      ctx.font = `600 ${fs}px Onest, system-ui, sans-serif`;
      const pad = Math.round(fs * 0.6);
      const tw = ctx.measureText(text).width;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(pad, h - fs * 2 - pad, tw + pad * 2, fs * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, pad * 2, h - fs - pad);
    }
    raf = requestAnimationFrame(draw);
  };
  draw();
  return () => cancelAnimationFrame(raf);
}

// Зум: где камера умеет сама (многие Android) — настоящий оптический/аппаратный, иначе цифровой.
export function applyZoom(stream, look, z) {
  const track = stream?.getVideoTracks?.()[0];
  const caps = track?.getCapabilities?.().zoom;
  if (caps && caps.max > caps.min) {
    const target = Math.min(caps.max, caps.min * z);
    look.zoom = z * caps.min / target; // если камера не дотянула — добираем цифровым
    track.applyConstraints({ advanced: [{ zoom: target }] }).catch(() => { look.zoom = z; });
  } else {
    look.zoom = z;
  }
}

export function record(canvas, fallbackStream, format, onTick) {
  const stream = canvas.captureStream ? canvas.captureStream(30) : fallbackStream;
  const rec = new MediaRecorder(stream, format.mime ? { mimeType: format.mime, videoBitsPerSecond: 1_500_000 } : undefined);
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  let sec = 0;
  const started = Date.now();
  const tick = setInterval(() => {
    sec = Math.floor((Date.now() - started) / 1000);
    onTick(sec);
    if (sec >= MAX_SEC) stop();
  }, 250);
  let resolveDone;
  const done = new Promise((r) => { resolveDone = r; });
  rec.onstop = () => {
    clearInterval(tick);
    const secs = Math.min(MAX_SEC, Math.max(1, Math.round((Date.now() - started) / 1000)));
    resolveDone({ blob: new Blob(chunks, { type: format.type }), type: format.type, ext: format.ext, sec: secs });
  };
  rec.start(250);
  function stop() { if (rec.state !== 'inactive') rec.stop(); }
  return { stop, done, elapsed: () => (Date.now() - started) / 1000 };
}

// Фото: снимок того же canvas, поэтому дата и время уже впечатаны в кадр.
export function snapshot(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve({ blob, type: 'image/jpeg', ext: 'jpg', sec: null }) : reject(new Error('Не получилось сделать снимок'))), 'image/jpeg', 0.88);
  });
}

// Пруф-фото узнаём по расширению файла: так не нужны новые колонки в базе.
export const isPhoto = (path) => /\.jpe?g$/i.test(path || '');

// Цитаты на экране камеры (видит только автор). Каждое открытие камеры — следующая.
export const HONESTY_QUOTES = [
  ['Изображать продуктивность легко. Попробуй играть честно.',
    'Обманывая других, ты в первую очередь обманываешь себя — а уверенность так и стоит на месте.'],
  ['Не все могут делать каждый день.',
    'Ведь у каждого свой ритм. Найди свой и не иди на поводу у культа ежедневной продуктивности.'],
  ['Очень важно помнить, что регулярность — как мышца.',
    'И чтобы она всегда была в тонусе, её нужно наращивать. Медленно. И небольшими шажочками. Особенно когда есть сильный соблазн выполнить список из 20 задач за день.'],
];
