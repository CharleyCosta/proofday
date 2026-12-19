export const THEMES = {
  glass: { name: 'Графит', bg: '#060607', surface: '#111113', card: '#0E0E10', border: 'rgba(255,255,255,0.08)', border2: 'rgba(255,255,255,0.14)', divider: 'rgba(255,255,255,0.06)', line: 'rgba(255,255,255,0.12)', text: '#F5F5F7', muted: '#8E8E93', muted2: '#76767C', muted3: '#55555B', soft: '#C7C7CC', accent: '#F5F5F7', onAccent: '#000000', live: '#FF453A', liveText: '#FF6961', warmBg: 'rgba(255,184,107,0.08)', warmBorder: 'rgba(255,184,107,0.22)', warmText: '#F3D3B0', warmBtn: '#FFB86B', primary: '#F5F5F7', onPrimary: '#000000', glass: 'rgba(255,255,255,0.045)', glassBorder: 'rgba(255,255,255,0.09)', glassHi: 'rgba(255,255,255,0.12)' },
  lime: { name: 'Лайм', bg: '#0E0F12', surface: '#17191E', card: '#15181C', border: '#262931', border2: '#333741', divider: '#1F2228', line: '#2A2D35', text: '#F2F3F5', muted: '#9BA1AC', muted2: '#7D838E', muted3: '#5F6570', soft: '#D5D8DE', accent: '#C8F05A', onAccent: '#0E0F12', live: '#FF5A4E', liveText: '#FF8A80', warmBg: '#2A1E14', warmBorder: '#5A3A1E', warmText: '#FFD9B0', warmBtn: '#FFB86B', glass: 'rgba(255,255,255,0.045)', glassBorder: 'rgba(255,255,255,0.09)', glassHi: 'rgba(255,255,255,0.12)', primary: 'var(--accent)', onPrimary: 'var(--onAccent)' },
  sunset: { name: 'Закат', bg: '#120E0C', surface: '#1D1714', card: '#1A1411', border: '#2E2520', border2: '#3D312A', divider: '#241C18', line: '#3A2E27', text: '#F7EFE9', muted: '#B3A49A', muted2: '#94857B', muted3: '#6E6159', soft: '#E2D6CE', accent: '#FF9F43', onAccent: '#1A0F05', live: '#FF4D6D', liveText: '#FF8FA3', warmBg: '#1A2130', warmBorder: '#34405A', warmText: '#C9D6F0', warmBtn: '#8FB4FF', glass: 'rgba(255,255,255,0.045)', glassBorder: 'rgba(255,255,255,0.09)', glassHi: 'rgba(255,255,255,0.12)', primary: 'var(--accent)', onPrimary: 'var(--onAccent)' },
  ocean: { name: 'Океан', bg: '#0B1020', surface: '#121A2E', card: '#111830', border: '#1F2A44', border2: '#2B3858', divider: '#18213A', line: '#2B3858', text: '#EEF2FF', muted: '#9AA6C4', muted2: '#8090AE', muted3: '#5A6688', soft: '#D3DAEE', accent: '#5EEAD4', onAccent: '#06201C', live: '#FF5A6E', liveText: '#FF9AA8', warmBg: '#2A2210', warmBorder: '#5A4A1E', warmText: '#FFE3A3', warmBtn: '#FFC94D', glass: 'rgba(255,255,255,0.045)', glassBorder: 'rgba(255,255,255,0.09)', glassHi: 'rgba(255,255,255,0.12)', primary: 'var(--accent)', onPrimary: 'var(--onAccent)' },
  light: { name: 'Светлая', bg: '#F6F5F1', surface: '#FFFFFF', card: '#FFFFFF', border: '#E4E2DC', border2: '#D3D0C8', divider: '#E8E6E0', line: '#D3D0C8', text: '#16171A', muted: '#5E626B', muted2: '#6A6E76', muted3: '#9A9EA6', soft: '#3A3D44', accent: '#3B5BFF', onAccent: '#FFFFFF', live: '#E5483B', liveText: '#C93A2E', warmBg: '#FFF1E0', warmBorder: '#F5CFA0', warmText: '#7A4512', warmBtn: '#F08A24', glass: 'rgba(255,255,255,0.72)', glassBorder: 'rgba(0,0,0,0.08)', glassHi: 'rgba(255,255,255,1)', primary: 'var(--accent)', onPrimary: 'var(--onAccent)' },
};

export function applyTheme(key) {
  const th = THEMES[key] || THEMES.glass;
  const root = document.documentElement.style;
  for (const [k, v] of Object.entries(th)) if (k !== 'name') root.setProperty('--' + k, v);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', th.bg);
  return th;
}

export const AVATAR_COLORS = ['#8FD3FF', '#FFB86B', '#D7A8FF', '#9BE8B4', '#FF9EC4', '#FFE08A', '#A8C5FF', '#C8F05A'];
