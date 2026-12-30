import { startTransition, useCallback, useEffect, useRef, useState } from 'react';
import { api, DEMO } from './lib/api.js';
import { THEMES, applyTheme } from './themes.js';
import { prefetchTabs } from './lib/cache.js';
import { IHome, ISearch, IPlus, IHeart, IUser, ISun, IMoon } from './components/Icons.jsx';
import Home, { StartSheet } from './components/Home.jsx';
import Profile from './components/Profile.jsx';
import Recorder from './components/Recorder.jsx';
import ProofAsk from './components/ProofAsk.jsx';
import { Search, Activity, Auth, Onboarding, AuthLoader } from './components/Screens.jsx';
import { CHANGELOG, heartSeenAt } from './lib/changelog.js';

const store = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* приватный режим */ } },
};

export default function App() {
  const [user, setUser] = useState(undefined);
  const [me, setMe] = useState(undefined);
  const [screen, setScreen] = useState({ name: 'home' });
  const [tapIdx, setTapIdx] = useState(null); // вкладка, нажатая только что: меню отвечает сразу, экран догружается следом
  const [history, setHistory] = useState([]);
  const [recorder, setRecorder] = useState(null);
  const [proofAsk, setProofAsk] = useState(null); // «Добавим пруф?» на «Завершить»
  const [proofBusy, setProofBusy] = useState(false);
  const [proofVis, setProofVis] = useState('public'); // «Кто увидит?» в окне пруфа — действует и для «Без фото»
  const [startPick, setStartPick] = useState(false); // «+» внизу — то же окно, что «Начать своё»
  const [launch, setLaunch] = useState(0);
  useEffect(() => { if (!launch) return; const t = setTimeout(() => setLaunch(0), 1600); return () => clearTimeout(t); }, [launch]); // заставка перед камерой
  const [followingIds, setFollowingIds] = useState([]);
  // Счётчик на сердечке: новые обновления платформы + реакции/подписки с прошлого захода в «Активность».
  const [heartCount, setHeartCount] = useState(0);
  const [themeKey, setThemeKey] = useState(() => { const k = store.get('pd-theme-v2', 'glass'); return THEMES[k] ? k : 'glass'; });
  useEffect(() => {
    if (!me) return;
    const check = () => {
      const seen = heartSeenAt();
      const news = CHANGELOG.filter((n) => n.id > (seen.news || 0)).length;
      setHeartCount(news);
      api.activity().then((items) => setHeartCount(news + items.filter((a) => new Date(a.at).getTime() > seen.at).length)).catch(() => {});
    };
    check();
    const t = setInterval(check, 60000);
    return () => clearInterval(t);
  }, [me]);
  const [reloadKey, setReloadKey] = useState(0);
  const [toast, setToast] = useState('');

  useEffect(() => { applyTheme(themeKey); store.set('pd-theme-v2', themeKey); }, [themeKey]);

  useEffect(() => {
    api.session().then(setUser);
    return api.onAuth(setUser);
  }, []);

  useEffect(() => {
    if (!user) { setMe(user === null ? null : undefined); return; }
    api.myProfile().then((p) => setMe(p || null)).catch(() => setMe(null));
    api.followingIds().then(setFollowingIds).catch(() => {});
  }, [user]);

  // Ссылка вида /?u=handle открывает профиль.
  useEffect(() => {
    if (!me) return;
    const h = new URLSearchParams(location.search).get('u');
    if (h) api.searchProfiles(h).then((ps) => { const p = ps.find((x) => x.handle === h); if (p) go({ name: 'profile', id: p.id }); });
  }, [me?.id]);
  // заранее подгружаем вкладки, чтобы переход был сразу с содержимым
  useEffect(() => { if (me?.id) { const t = setTimeout(() => prefetchTabs(me.id), 600); return () => clearTimeout(t); } return undefined; }, [me?.id]);

  const flash = useCallback((m) => { setToast(m); setTimeout(() => setToast(''), 2600); }, []);
  const go = (s) => { setHistory((h) => [...h, screen]); setScreen(s); };
  const back = () => { setHistory((h) => { const prev = h[h.length - 1] || { name: 'home' }; setScreen(prev); return h.slice(0, -1); }); };
  // переход между вкладками «как линза»: старый экран (его снимок) уезжает вбок, новый въезжает с той же стороны,
  // куда едет линза меню, в одном темпе с ней. Двигается только transform — плавно на iPhone.
  const screenRef = useRef(null);
  const slideRef = useRef({ ghost: null, timer: 0 });
  const tab = (name) => {
    const idx = { home: 0, search: 1, activity: 3, profile: 4 }[name];
    setTapIdx(idx);
    const go = () => startTransition(() => { setHistory([]); setScreen(name === 'profile' ? { name, id: me.id } : { name }); });
    const el = screenRef.current, from = screenIdx >= 0 ? screenIdx : lensRef.current.idx;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (idx === screenIdx || still || !el) { go(); return; }
    const sl = slideRef.current;
    const parts = () => el.querySelectorAll(':scope > .scroll, :scope > .top, :scope > .tabs');
    clearTimeout(sl.timer); sl.ghost?.remove(); el.classList.remove('slide-in');
    parts().forEach((c) => { c.style.animation = ''; });
    const ghost = document.createElement('div');
    ghost.className = 'tab-ghost'; ghost.setAttribute('aria-hidden', 'true');
    for (const ch of el.children) {
      if (ch.classList.contains('nav')) continue;
      const c = ch.cloneNode(true); ghost.appendChild(c);
      if (ch.scrollTop) c.scrollTop = ch.scrollTop;
    }
    el.style.setProperty('--dir', idx > from ? '-1' : '1'); // экран едет в ту же сторону, что и линза: вкладка правее — новая въезжает слева
    el.appendChild(ghost);
    ghost.querySelectorAll('.scroll').forEach((c, i) => { const o = el.querySelectorAll(':scope > .scroll')[i]; if (o) c.scrollTop = o.scrollTop; });
    void el.offsetWidth; // перезапуск анимации при быстрых нажатиях
    el.classList.add('slide-in');
    sl.ghost = ghost;
    // в конце не даём сработать анимации появления экрана заново (из-за неё была вспышка после перехода)
    sl.timer = setTimeout(() => { ghost.remove(); parts().forEach((c) => { c.style.animation = 'none'; }); el.classList.remove('slide-in'); sl.ghost = null; }, 600);
    go();
  };

  const toggleFollow = async (id, on) => {
    setFollowingIds((ids) => on ? [...ids, id] : ids.filter((x) => x !== id));
    try { await api.follow(id, on); } catch (e) { flash('Не получилось: ' + e.message); api.followingIds().then(setFollowingIds); }
  };

  // нижнее меню: стеклянная линза под активной вкладкой (n растёт при каждом переходе — перезапускает «пружинку»)
  const screenIdx = screen.name === 'home' ? 0 : screen.name === 'search' ? 1 : screen.name === 'activity' ? 3 : screen.name === 'profile' && screen.id === me?.id ? 4 : -1;
  useEffect(() => { setTapIdx(null); }, [screen]);
  const navIdx = tapIdx ?? screenIdx;
  const lensRef = useRef({ idx: navIdx < 0 ? 0 : navIdx, n: 0 });
  if (navIdx >= 0 && lensRef.current.idx !== navIdx) lensRef.current = { idx: navIdx, n: lensRef.current.n + 1 };
  const lens = lensRef.current;

  if (user === undefined || (user && me === undefined)) return <div className="screen center-screen muted">Загрузка…</div>;
  if (!user) return <Auth />;
  if (!me) return <Onboarding onSaved={setMe} onSignOut={() => api.signOut()} />;

  // Новая задача: камера сразу включается под заставкой (как при входе: один круг огонька, 1,4 с) и заставка плавно исчезает.
  // Задача с названием стартует сразу. Фото «До» снимают кнопкой камеры у пункта (по желанию); «Тоже начну» без названия — через камеру.
  const startTask = async (preset) => {
    if (preset?.title && !preset.camera) {
      try {
        const v = preset.shot ? { blob: preset.shot.blob, type: preset.shot.type, ext: preset.shot.ext, gallery: preset.shot.gallery } : null;
        await api.createTask({ title: preset.title.trim() || 'Задача без названия', weight: preset.weight || 'medium', visibility: 'public', video: v, sec: preset.shot?.sec, inspiredBy: preset.inspiredBy, items: preset.items, itemShots: preset.itemShots });
        if (preset.backlogId) api.removeBacklog(preset.backlogId).catch(() => {});
        tab('home');
        setReloadKey((k) => k + 1);
      } catch (e) { flash('Не получилось начать: ' + e.message); }
      return;
    }
    setRecorder({ mode: 'start', preset }); setLaunch(Date.now());
  };
  // «Завершить» → окно «Добавим пруф?»: камера или «Без фото»
  const finishTask = (task) => { setProofVis(task.visibility || 'public'); setProofAsk(task); };
  const saveVis = async (t) => { if (proofVis !== (t.visibility || 'public')) { await api.setVisibility(t.id, proofVis); t = { ...t, visibility: proofVis }; } return t; };
  const proofPhoto = async () => {
    setProofBusy(true);
    try { const t = await saveVis(proofAsk); setProofAsk(null); setRecorder({ mode: 'proof', task: t }); }
    catch (e) { flash('Не получилось: ' + e.message); }
    finally { setProofBusy(false); }
  };
  const proofSkip = async () => {
    const t = proofAsk; setProofBusy(true);
    try { await saveVis(t); await api.completeTask(t.id, { video: null, sec: null, feel: null, feel_note: null }); setProofAsk(null); flash('Галочка поставлена ✓'); setReloadKey((k) => k + 1); }
    catch (e) { flash('Не получилось: ' + e.message); }
    finally { setProofBusy(false); }
  };
  const onRecorded = async (saved) => {
    const r = recorder;
    setRecorder(null);
    if (r.mode === 'start') {
      if (r.preset?.backlogId) api.removeBacklog(r.preset.backlogId).catch(() => {});
      tab('home');
    } else {
      flash('Галочка поставлена ✓');
    }
    setReloadKey((k) => k + 1);
  };

  return (
    <div className="app">
      {recorder ? (
        <Recorder {...recorder} onDone={onRecorded} onClose={() => setRecorder(null)} />
      ) : (
        <div className="screen has-nav" ref={screenRef}>
          {screen.name === 'home' && (
            <header className="top">
              <div style={{ width: 68 }}>{DEMO && <span className="demo-badge">демо</span>}</div>
              <div className="logo">Proof<span>Day</span></div>
              <button className={'theme-switch' + (themeKey === 'light' ? ' is-light' : '')} role="switch" aria-checked={themeKey !== 'light'} aria-label="Тёмная тема" onClick={() => setThemeKey(themeKey === 'light' ? 'glass' : 'light')}>
                <span className="ts-knob" /><ISun size={16} /><IMoon size={16} />
              </button>
            </header>
          )}
          {screen.name === 'home' && (
            <Home me={me} followingIds={followingIds} paused={startPick} reloadKey={reloadKey}
              onStart={startTask} onPick={() => setStartPick(true)} onFinish={finishTask} onOpenProfile={(id) => go({ name: 'profile', id })} onChanged={() => setReloadKey((k) => k + 1)} />
          )}
          {screen.name === 'search' && <Search me={me} followingIds={followingIds} onToggleFollow={toggleFollow} onOpenProfile={(id) => go({ name: 'profile', id })} />}
          {screen.name === 'activity' && <Activity onOpenProfile={(id) => go({ name: 'profile', id })} onSeen={() => setHeartCount(0)} />}
          {screen.name === 'profile' && (
            <Profile key={screen.id} userId={screen.id} me={me} isFollowing={followingIds.includes(screen.id)} onToggleFollow={toggleFollow}
              onBack={back} onFinish={finishTask} onStart={startTask} onOpenProfile={(id) => id !== screen.id && go({ name: 'profile', id })}
              onProfileSaved={setMe}
              onSignOut={() => api.signOut()} reloadKey={reloadKey} />
          )}
          <nav className="nav">
            <div className="nav-bar">
              <span className="nav-lens-track" style={{ '--i': lens.idx }} aria-hidden="true"><span className={'nav-lens' + (lens.n ? (lens.n % 2 ? ' sq-a' : ' sq-b') : '') + (navIdx < 0 ? ' off' : '')} /></span>
              <button className={navIdx === 0 ? 'on' : ''} onClick={() => tab('home')} aria-label="Главная"><IHome size={26} /></button>
              <button className={navIdx === 1 ? 'on' : ''} onClick={() => tab('search')} aria-label="Поиск"><ISearch size={26} /></button>
              <button className="nav-plus" onClick={() => setStartPick(true)} aria-label="Начать задачу"><IPlus size={22} /></button>
              <button className={navIdx === 3 ? 'on' : ''} onClick={() => tab('activity')} aria-label={heartCount ? `Активность, новое: ${heartCount}` : 'Активность'}><span className="nav-ic"><IHeart size={26} />{heartCount > 0 && <span className="nav-badge">{heartCount > 99 ? '99+' : heartCount}</span>}</span></button>
              <button className={navIdx === 4 ? 'on' : ''} onClick={() => tab('profile')} aria-label="Профиль"><IUser size={26} /></button>
            </div>
          </nav>
        </div>
      )}
      {proofAsk && !recorder && <ProofAsk visibility={proofVis} setVisibility={setProofVis} onPhoto={proofPhoto} onSkip={proofSkip} onClose={() => !proofBusy && setProofAsk(null)} busy={proofBusy} />}
      {startPick && !recorder && <StartSheet onStart={(t) => { setStartPick(false); startTask(t); }} onClose={() => setStartPick(false)} />}
      {launch > 0 && recorder && <AuthLoader key={launch} label="Включаем камеру" className="launch" />}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
