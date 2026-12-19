const S = ({ children, size = 24, fill = 'none', sw = 2.2 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);

export const IHome = (p) => <S {...p}><path d="M4 10.5L12 4l8 6.5V20h-5v-6H9v6H4z" /></S>;
export const ISearch = (p) => <S {...p}><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></S>;
export const IPlus = (p) => <S sw={2.8} {...p}><path d="M12 5v14M5 12h14" /></S>;
export const IHeart = ({ filled, ...p }) => <S fill={filled ? 'currentColor' : 'none'} sw={2} {...p}><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></S>;
export const IUser = (p) => <S {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></S>;
export const IPlay = (p) => <svg width={p.size || 14} height={p.size || 14} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>;
export const ICheck = (p) => <S sw={3.2} {...p}><path d="M5 12l5 5L20 7" /></S>;
export const IClose = (p) => <S sw={2.4} {...p}><path d="M6 6l12 12M18 6L6 18" /></S>;
export const IBack = (p) => <S sw={2.4} {...p}><path d="M15 5l-7 7 7 7" /></S>;
export const IFlip = (p) => <S {...p}><path d="M4 9a8 8 0 0 1 14-3l2 2M20 15a8 8 0 0 1-14 3l-2-2" /><path d="M20 4v4h-4M4 20v-4h4" /></S>;

export function TempoFace({ mood = 'calm', size = 56 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="Темп, твой помощник" style={{ flexShrink: 0 }}>
      <path d="M24 13C22 8 18 6 13.5 7C14.5 11 18.5 13 24 13Z" fill="var(--accent)" opacity="0.7" />
      <path d="M24 13C26 7 30.5 5 35 6.5C33.5 11 29.5 13 24 13Z" fill="var(--accent)" />
      <path d="M24 13V17" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" />
      <circle cx="24" cy="31" r="15" fill="var(--accent)" />
      <g stroke="var(--onAccent)" fill="none" strokeLinecap="round" strokeWidth="2">
        {mood === 'sleepy' && <path d="M16.5 29.5q2.5 2 5 0M26.5 29.5q2.5 2 5 0M22 36h4" />}
        {mood === 'happy' && <><path d="M16.5 30q2.5-3 5 0M26.5 30q2.5-3 5 0" /><path d="M19 34q5 5 10 0" strokeWidth="2.2" /></>}
        {mood === 'calm' && <path d="M21 35q3 2.5 6 0" />}
      </g>
      {mood === 'calm' && <><circle cx="19" cy="29" r="2.2" fill="var(--onAccent)" /><circle cx="29" cy="29" r="2.2" fill="var(--onAccent)" /></>}
    </svg>
  );
}

export function Avatar({ profile, size = 36, ring }) {
  const letter = (profile?.name || profile?.handle || '?').trim().charAt(0).toUpperCase();
  return (
    <div className="avatar" style={{ width: size, height: size, fontSize: size * 0.4, background: profile?.avatar_color || '#8FD3FF', boxShadow: ring ? `0 0 0 2px var(--bg), 0 0 0 4px ${ring}` : 'none' }}>
      {letter}
    </div>
  );
}
export const IPhoto = (p) => <S sw={2} {...p}><rect x="3" y="6" width="18" height="14" rx="3" /><circle cx="12" cy="13" r="3.5" /><path d="M8.5 6l1.5-2h4l1.5 2" /></S>;
