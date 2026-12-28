const S = ({ children, size = 24, fill = 'none', sw = 2.2 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);

export const IHome = (p) => <S {...p}><path d="M4 10.5L12 4l8 6.5V20h-5v-6H9v6H4z" /></S>;
export const ISearch = (p) => <S {...p}><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></S>;
export const IPlus = (p) => <S sw={2.8} {...p}><path d="M12 5v14M5 12h14" /></S>;
export const IHeart = ({ filled, ...p }) => <S fill={filled ? 'currentColor' : 'none'} sw={2} {...p}><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></S>;
export const IUser = (p) => <S {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></S>;
export const ISun = (p) => <S sw={2} {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></S>;
export const IMoon = (p) => <S sw={2} {...p}><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></S>;
export const IPlay = (p) => <svg width={p.size || 14} height={p.size || 14} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>;
export const ICheck = (p) => <S sw={3.2} {...p}><path d="M5 12l5 5L20 7" /></S>;
export const IClose = (p) => <S sw={2.4} {...p}><path d="M6 6l12 12M18 6L6 18" /></S>;
export const IBack = (p) => <S sw={2.4} {...p}><path d="M15 5l-7 7 7 7" /></S>;
export const IFlip = (p) => <S {...p}><path d="M4 9a8 8 0 0 1 14-3l2 2M20 15a8 8 0 0 1-14 3l-2-2" /><path d="M20 4v4h-4M4 20v-4h4" /></S>;

// Темп — шар из «жидкого металла». Настроение меняет скорость движения.
export function TempoFace({ mood = 'calm', size = 56 }) {
  return (
    <span className={'orb orb-' + mood} style={{ width: size, height: size, '--s': size + 'px', '--blur': Math.max(2, Math.round(size * 0.1)) + 'px' }} role="img" aria-label="Темп, твой помощник">
      <span className="orb-glow" />
      <span className="orb-body">
        <span className="orb-core"><i /><i /><i /></span>
        <span className="orb-rim" />
      </span>
    </span>
  );
}

// Загрузка в стиле стеклянного меню: маленькая стеклянная капсула, по ней пробегает блик
export const GlassLoader = ({ label = 'Загрузка' }) => (
  <div className="glass-loader" role="status" aria-label={label}><span className="gl-pill"><span className="gl-sheen" /></span></div>
);

export function Avatar({ profile, size = 36, ring }) {
  const letter = (profile?.name || profile?.handle || '?').trim().charAt(0).toUpperCase();
  return (
    <div className="avatar" style={{ width: size, height: size, fontSize: size * 0.4, boxShadow: ring ? `0 0 0 2px var(--bg), 0 0 0 4px ${ring}` : 'none' }}>
      {letter}
    </div>
  );
}
export const IGallery = ({ size = 18 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4" /><circle cx="9" cy="9" r="1.8" /><path d="m21 15-5-5L5 21" /></svg>;
export const IPhoto = (p) => <S sw={2} {...p}><rect x="3" y="6" width="18" height="14" rx="3" /><circle cx="12" cy="13" r="3.5" /><path d="M8.5 6l1.5-2h4l1.5 2" /></S>;
export const IEye = (p) => <S sw={1.8} {...p}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></S>;
export const IEyeOff = (p) => <S sw={1.8} {...p}><path d="M3 3l18 18" /><path d="M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7a10 10 0 0 0 4.4-1" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></S>;
