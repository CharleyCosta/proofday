export const THEMES = {
  glass: { name: 'Графит', bg: '#060607', surface: '#111113', card: '#0E0E10', border: 'rgba(255,255,255,0.08)', border2: 'rgba(255,255,255,0.14)', divider: 'rgba(255,255,255,0.06)', line: 'rgba(255,255,255,0.12)', text: '#F5F5F7', muted: '#8E8E93', muted2: '#76767C', muted3: '#55555B', soft: '#C7C7CC', accent: '#F5F5F7', onAccent: '#000000', live: '#FF453A', liveText: '#FF6961', warmBg: 'rgba(255,184,107,0.08)', warmBorder: 'rgba(255,184,107,0.22)', warmText: '#F3D3B0', warmBtn: '#FFB86B', primary: '#F5F5F7', onPrimary: '#000000', glass: 'rgba(255,255,255,0.045)', glassBorder: 'rgba(255,255,255,0.09)', glassHi: 'rgba(255,255,255,0.12)' },
  light: { name: 'Светлая', bg: '#F6F5F1', surface: '#FFFFFF', card: '#FFFFFF', border: '#E4E2DC', border2: '#D3D0C8', divider: '#E8E6E0', line: '#D3D0C8', text: '#16171A', muted: '#5E626B', muted2: '#6A6E76', muted3: '#9A9EA6', soft: '#3A3D44', accent: '#3B5BFF', onAccent: '#FFFFFF', live: '#E5483B', liveText: '#C93A2E', warmBg: '#FFF1E0', warmBorder: '#F5CFA0', warmText: '#7A4512', warmBtn: '#F08A24', glass: 'rgba(255,255,255,0.72)', glassBorder: 'rgba(0,0,0,0.08)', glassHi: 'rgba(255,255,255,1)', primary: 'var(--accent)', onPrimary: 'var(--onAccent)' },
};

export function applyTheme(key) {
  const th = THEMES[key] || THEMES.glass;
  document.documentElement.dataset.theme = THEMES[key] ? key : 'glass';
  const root = document.documentElement.style;
  for (const [k, v] of Object.entries(th)) if (k !== 'name') root.setProperty('--' + k, v);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', th.bg);
  return th;
}

export const AVATAR_COLORS = ['#8FD3FF', '#FFB86B', '#D7A8FF', '#9BE8B4', '#FF9EC4', '#FFE08A', '#A8C5FF', '#C8F05A'];
