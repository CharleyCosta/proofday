import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

// Загрузка при публикации: квадрат со скруглениями, как в логотипе, по краю по часовой стрелке бегают радужные блики.
// Рисует видеочип (WebGL) в полном разрешении экрана. Все размеры — в долях стороны холста.
const VERT = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }';
const FRAG = `
precision highp float;
uniform float size, t;
const float PI = 3.14159265, HALF = 0.25, RC = 0.155;

// Где точка находится вдоль контура (0…1), по часовой стрелке от начала верхней стороны
float along(vec2 d) {
  float e = HALF - RC, side = 2.0 * e, arc = RC * PI / 2.0, total = 4.0 * (side + arc), s;
  vec2 c = clamp(d, -e, e);
  if (abs(d.x) > e && abs(d.y) > e) {
    vec2 q = d - sign(d) * e;
    float a = atan(q.y, q.x);
    if (d.x > 0.0 && d.y < 0.0) s = side + (a + PI / 2.0) * RC;
    else if (d.x > 0.0) s = 2.0 * side + arc + a * RC;
    else if (d.y > 0.0) s = 3.0 * side + 2.0 * arc + (a - PI / 2.0) * RC;
    else s = 4.0 * side + 3.0 * arc + (a + PI) * RC;
  } else if (abs(d.y) >= abs(d.x)) s = d.y < 0.0 ? c.x + e : 2.0 * side + 2.0 * arc + e - c.x;
  else s = d.x > 0.0 ? side + arc + c.y + e : 3.0 * side + 3.0 * arc + e - c.y;
  return s / total;
}

float light(float p, float k) {
  float main_ = pow(0.5 + 0.5 * cos(p - t), 5.0) * 1.5 * (0.75 + 0.25 * sin(t));
  float second = pow(0.5 + 0.5 * cos(p - t * 2.0 - 2.2), 9.0) * 0.9;
  float fine = 0.16 + 0.34 * pow(0.5 + 0.5 * sin(7.0 * p - t * 3.0 + k * 1.3), 3.0);
  return main_ + second + fine * (0.45 + 0.55 * pow(0.5 + 0.5 * cos(p * 2.0 - t), 2.0));
}

void main() {
  vec2 d = vec2(gl_FragCoord.x, size - gl_FragCoord.y) / size - 0.5;
  vec2 q = abs(d) - HALF + RC;
  float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - RC;
  float base = sd < 0.0 ? 0.072 + 0.07 * max(0.0, 1.0 - length(d + vec2(HALF * 0.35, HALF * 0.6)) / (HALF * 1.6)) : 0.0;
  base *= clamp(0.5 - sd * size, 0.0, 1.0);
  float p = along(d) * 2.0 * PI - PI;
  vec3 v;
  for (int k = 0; k < 3; k++) {
    float f = float(k) - 1.0;
    float a = light(p + f * 0.11, float(k));
    float x = sd - f * 0.0018;
    float core = exp(-(x * x) / (0.0068 * 0.0068)) * a * 1.25;
    float glow = exp(-abs(x) / 0.016) * 0.07 * a * a * (x > 0.0 ? 1.0 : 0.6);
    v[k] = core + glow;
  }
  float white = max(0.0, max(v.r, max(v.g, v.b)) - 1.05) * 0.5;
  float fade = clamp((0.5 - length(d)) / 0.15, 0.0, 1.0);
  float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) / 255.0 - 0.5 / 255.0; // чтобы свечение не шло полосами
  gl_FragColor = vec4((v + white) * fade + base + noise, 1.0);
}`;

function start(canvas) {
  const px = Math.min(1400, Math.round(canvas.clientWidth * (window.devicePixelRatio || 1)));
  canvas.width = canvas.height = px;
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false });
  if (!gl) return null;
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.viewport(0, 0, px, px);
  gl.uniform1f(gl.getUniformLocation(prog, 'size'), px);
  const time = gl.getUniformLocation(prog, 't');
  return (t) => { gl.uniform1f(time, t); gl.drawArrays(gl.TRIANGLES, 0, 3); };
}

export default function PublishOrb({ done }) {
  const ref = useRef(null);
  useEffect(() => {
    const draw = start(ref.current);
    if (!draw) { ref.current.classList.add('plain'); return undefined; } // без WebGL — просто контур
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let id; const t0 = performance.now();
    const loop = (now) => { draw(((now - t0) / 2400 * Math.PI * 2) % (Math.PI * 2)); if (!still) id = requestAnimationFrame(loop); };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);
  return createPortal(
    <div className={'publish-orb' + (done ? ' done' : '')} role="status" aria-label="Публикую">
      <div className="orb-box">
        <canvas ref={ref} />
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 18L18 6M9 6h9v9" /></svg>
      </div>
    </div>, document.body);
}
