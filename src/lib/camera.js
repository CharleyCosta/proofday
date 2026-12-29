import { hms } from './time.js';

// Пломба ProofDay в углу кадра: прозрачная стеклянная плашка, иконка приложения, дата и время устройства.
const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
let sealIcon = null;
if (typeof Image !== 'undefined') { sealIcon = new Image(); sealIcon.src = '/icon-192.png?v=2'; }
function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
export function drawSeal(ctx, w, h, now) {
  const u = Math.max(14, Math.round(Math.min(w, h) / 26)); // базовый размер текста
  const l1 = 'ProofDay';
  const l2 = `${now.getDate()} ${MONTHS[now.getMonth()]} ${now.getFullYear()} · ${hms(now)}`;
  ctx.save();
  ctx.font = `600 ${Math.round(u * 1.02)}px Onest, system-ui, sans-serif`;
  const w1 = ctx.measureText(l1).width;
  ctx.font = `500 ${Math.round(u * 0.86)}px Onest, system-ui, sans-serif`;
  const w2 = ctx.measureText(l2).width;
  const ic = Math.round(u * 2.3), pad = Math.round(u * 0.42), gap = Math.round(u * 0.6);
  const padL = Math.round(pad * 1.7), padR = Math.round(pad * 2.2); // слева больше воздуха: иконка не прижата к скруглению
  const bw = padL + ic + gap + Math.max(w1, w2) + padR, bh = ic + pad * 2;
  const x = w - bw - Math.round(u * 0.9), y = h - bh - Math.round(u * 0.9), r = bh / 2;
  // плашка: почти прозрачное стекло с тонкой светлой кромкой
  rrect(ctx, x, y, bw, bh, r);
  ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fill();
  ctx.lineWidth = Math.max(1, u / 14); ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.stroke();
  // иконка
  if (sealIcon && sealIcon.complete && sealIcon.naturalWidth) {
    ctx.save(); rrect(ctx, x + padL, y + pad, ic, ic, ic * 0.28); ctx.clip();
    ctx.globalAlpha = 0.94; ctx.drawImage(sealIcon, x + padL, y + pad, ic, ic); ctx.restore();
  }
  // текст с мягкой тенью — читается и на светлом фоне
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = u * 0.35; ctx.shadowOffsetY = u * 0.06;
  ctx.fillStyle = '#FFFFFF'; ctx.textBaseline = 'middle';
  const tx = x + padL + ic + gap;
  ctx.font = `600 ${Math.round(u * 1.02)}px Onest, system-ui, sans-serif`;
  ctx.fillText(l1, tx, y + bh / 2 - u * 0.55);
  ctx.font = `500 ${Math.round(u * 0.86)}px Onest, system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText(l2, tx, y + bh / 2 + u * 0.62);
  ctx.restore();
}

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
  ctx.imageSmoothingQuality = 'high';
  let raf = 0;
  const draw = () => {
    const vw = video.videoWidth, vh = video.videoHeight;
    if (vw && vh) {
      const scale = Math.min(1, 1280 / Math.max(vw, vh)); // до 720p: 720×1280 на телефоне
      const w = Math.round(vw * scale), h = Math.round(vh * scale);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      const z = Math.max(1, look.zoom || 1);
      const sw = vw / z, sh = vh / z;
      // Фронтальная камера — как зеркало: поднял правую руку — на экране поднялась правая. Дата и время пишутся уже без зеркала.
      if (look.mirror) { ctx.save(); ctx.translate(w, 0); ctx.scale(-1, 1); }
      ctx.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, w, h);
      if (look.mirror) ctx.restore();
      // Экспозиция (цифровая, если камера не умеет сама): -1…+1, «осветлить» = screen, «затемнить» = multiply. Работает и в Safari.
      const ex = look.exposure || 0;
      if (ex) {
        const g = ex > 0 ? Math.round(255 * ex * 0.45) : Math.round(255 * (1 + ex * 0.6));
        ctx.globalCompositeOperation = ex > 0 ? 'screen' : 'multiply';
        ctx.fillStyle = `rgb(${g},${g},${g})`;
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'source-over';
      }
      if (look.bw) {
        // «saturation» с серым цветом убирает цвет и оставляет яркость — работает и в Safari
        ctx.globalCompositeOperation = 'saturation';
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'source-over';
      }
      drawSeal(ctx, w, h, new Date());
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

// Экспозиция: где камера умеет (многие Android) — настоящая коррекция, иначе (iPhone) — цифровая яркость.
export function applyExposure(stream, look, e) {
  const track = stream?.getVideoTracks?.()[0];
  const caps = track?.getCapabilities?.().exposureCompensation;
  if (caps && caps.max > caps.min) {
    const v = e >= 0 ? e * caps.max : -e * caps.min;
    look.exposure = 0;
    track.applyConstraints({ advanced: [{ exposureCompensation: v }] }).catch(() => { look.exposure = e; });
  } else {
    look.exposure = e;
  }
}

// Фокус по тапу: x, y — доли кадра (0…1). Браузер на iPhone так не умеет — тогда false, камера фокусируется сама.
export function focusAt(stream, x, y) {
  const track = stream?.getVideoTracks?.()[0];
  const sup = navigator.mediaDevices?.getSupportedConstraints?.() || {};
  if (!track || !sup.pointsOfInterest) return false;
  const modes = track.getCapabilities?.().focusMode || [];
  const adv = { pointsOfInterest: [{ x, y }] };
  if (modes.includes('single-shot')) adv.focusMode = 'single-shot';
  else if (modes.includes('continuous')) adv.focusMode = 'continuous';
  track.applyConstraints({ advanced: [adv] }).catch(() => {});
  return true;
}

export function record(canvas, fallbackStream, format, onTick) {
  const stream = canvas.captureStream ? canvas.captureStream(30) : fallbackStream;
  const rec = new MediaRecorder(stream, format.mime ? { mimeType: format.mime, videoBitsPerSecond: 4_000_000 } : undefined);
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

// Фото из галереи помечаем в имени файла («-g»): видно всем и не нужна новая колонка в базе.
export const isGallery = (path) => /-g\.\w+$/i.test(path || '');

// Ужимаем фото из галереи до тех же 1280px и JPEG, что и снимок камеры. Время не впечатываем: снято не сейчас.
export function fromGallery(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    const fail = () => { URL.revokeObjectURL(url); reject(new Error('Не получилось открыть это фото')); };
    img.onerror = fail;
    img.onload = () => {
      const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((blob) => { if (!blob) return fail(); URL.revokeObjectURL(url); resolve({ blob, type: 'image/jpeg', ext: 'jpg', sec: null, gallery: true }); }, 'image/jpeg', 0.88);
    };
    img.src = url;
  });
}

// Цитаты на экране камеры (видит только автор). Каждое открытие камеры — следующая.
export const HONESTY_QUOTES = [
  ['Изображать продуктивность легко. Попробуй играть честно.',
    'Обманывая других, ты в первую очередь обманываешь себя — а уверенность так и стоит на месте.'],
  ['Не все могут делать каждый день.',
    'Ведь у каждого свой ритм. Найди свой и не иди на поводу у культа ежедневной продуктивности.'],
  ['Очень важно помнить, что регулярность — как мышца.',
    'И чтобы она всегда была в тонусе, её нужно наращивать. Медленно. И небольшими шажочками. Особенно когда есть сильный соблазн выполнить список из 20 задач за день.'],
];
