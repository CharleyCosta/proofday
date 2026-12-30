// «Добавим пруф?» — всплывает на «Завершить». Фото по желанию: «Без фото» завершает задачу без пруфа.
export default function ProofAsk({ visibility, setVisibility, onPhoto, onSkip, onClose, busy }) {
  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet proof-ask" role="dialog" aria-modal="true" aria-labelledby="pa-title" onClick={(e) => e.stopPropagation()}>
        <div id="pa-title" className="pa-title">Добавим пруф?</div>
        <div className="pa-sub">Сфоткай результат, так задача засчитается в рейтинг</div>
        <button className="pa-cam" onClick={onPhoto} disabled={busy} aria-label="Добавить пруф">
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8.5A2 2 0 0 1 6 6.5h1.6l1.3-2h6.2l1.3 2H18a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" /><circle cx="12" cy="12.5" r="3.4" /></svg>
        </button>
        <div className="pa-lab">Добавить пруф</div>
        <div className="pa-vis">
          <div className="label">Кто увидит?</div>
          <div className="grid2">
            <button className={'opt' + (visibility === 'public' ? ' on' : '')} onClick={() => setVisibility('public')} disabled={busy}>Всем</button>
            <button className={'opt' + (visibility === 'friends' ? ' on' : '')} onClick={() => setVisibility('friends')} disabled={busy}>Только друзьям</button>
          </div>
          <div className="muted small">Друзья — это те, с кем вы подписаны друг на друга.</div>
        </div>
        <button className="pa-skip" onClick={onSkip} disabled={busy}>Без фото</button>
      </div>
    </div>
  );
}
