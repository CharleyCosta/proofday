import { useCallback, useEffect, useState } from 'react';
import { api, DEMO } from './lib/api.js';
import { THEMES, applyTheme } from './themes.js';
import { IHome, ISearch, IPlus, IHeart, IUser, ISun, IMoon } from './components/Icons.jsx';
import Home, { StartSheet } from './components/Home.jsx';
import { LogoSpark } from './components/LogoMark.jsx';
import Profile from './components/Profile.jsx';
import Recorder from './components/Recorder.jsx';
import { Search, Activity, Auth, Onboarding } from './components/Screens.jsx';
import { CHANGELOG, heartSeenAt } from './lib/changelog.js';

const store = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* приватный режим */ } },
};

export default function App() {
  const [user, setUser] = useState(undefined);
  const [me, setMe] = useState(undefined);
  const [screen, setScreen] = useState({ name: 'home' });
  const [history, setHistory] = useState([]);
  const [recorder, setRecorder] = useState(null);
  const [startPick, setStartPick] = useState(false); // «+» внизу — то же окно, что «Начать своё»
  const [launch, setLaunch] = useState(0);
  useEffect(() => { if (!launch) return; const t = setTimeout(() => setLaunch(0), 1150); return () => clearTimeout(t); }, [launch]); // заставка перед камерой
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
  const [showDur, setShowDurState] = useState(store.get('pd-show-dur', false));
  const [reloadKey, setReloadKey] = useState(0);
  const [toast, setToast] = useState('');

  useEffect(() => { applyTheme(themeKey); store.set('pd-theme-v2', themeKey); }, [themeKey]);
  const setShowDur = (v) => { setShowDurState(v); store.set('pd-show-dur', v); };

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

  const flash = useCallback((m) => { setToast(m); setTimeout(() => setToast(''), 2600); }, []);
  const go = (s) => { setHistory((h) => [...h, screen]); setScreen(s); };
  const back = () => { setHistory((h) => { const prev = h[h.length - 1] || { name: 'home' }; setScreen(prev); return h.slice(0, -1); }); };
  const tab = (name) => { setHistory([]); setScreen(name === 'profile' ? { name, id: me.id } : { name }); };

  const toggleFollow = async (id, on) => {
    setFollowingIds((ids) => on ? [...ids, id] : ids.filter((x) => x !== id));
    try { await api.follow(id, on); } catch (e) { flash('Не получилось: ' + e.message); api.followingIds().then(setFollowingIds); }
  };

  if (user === undefined || (user && me === undefined)) return <div className="screen center-screen muted">Загрузка…</div>;
  if (!user) return <Auth />;
  if (!me) return <Onboarding onSaved={setMe} onSignOut={() => api.signOut()} />;

  // Новая задача: камера сразу включается под заставкой, заставка ~0,9 с и плавно исчезает.
  const startTask = (preset) => { setRecorder({ mode: 'start', preset }); setLaunch(Date.now()); };
  const finishTask = (task) => setRecorder({ mode: 'proof', task });
  const onRecorded = async (saved) => {
    const r = recorder;
    setRecorder(null);
    if (r.mode === 'start') {
      if (r.preset?.backlogId) api.removeBacklog(r.preset.backlogId).catch(() => {});
      flash('Опубликовано. Тебя видят — вперёд!');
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
        <div className="screen">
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
            <Home me={me} followingIds={followingIds} paused={startPick} showDur={showDur} reloadKey={reloadKey}
              onStart={startTask} onFinish={finishTask} onOpenProfile={(id) => go({ name: 'profile', id })} onChanged={() => setReloadKey((k) => k + 1)} />
          )}
          {screen.name === 'search' && <Search me={me} followingIds={followingIds} onToggleFollow={toggleFollow} onOpenProfile={(id) => go({ name: 'profile', id })} />}
          {screen.name === 'activity' && <Activity onOpenProfile={(id) => go({ name: 'profile', id })} onSeen={() => setHeartCount(0)} />}
          {screen.name === 'profile' && (
            <Profile key={screen.id} userId={screen.id} me={me} isFollowing={followingIds.includes(screen.id)} onToggleFollow={toggleFollow}
              onBack={back} onFinish={finishTask} onStart={startTask} onOpenProfile={(id) => id !== screen.id && go({ name: 'profile', id })}
              showDur={showDur} onProfileSaved={setMe}
              onSignOut={() => api.signOut()} reloadKey={reloadKey} />
          )}
          <nav className="nav">
            <button className={screen.name === 'home' ? 'on' : ''} onClick={() => tab('home')} aria-label="Главная"><IHome size={26} /></button>
            <button className={screen.name === 'search' ? 'on' : ''} onClick={() => tab('search')} aria-label="Поиск"><ISearch size={26} /></button>
            <button className="nav-plus" onClick={() => setStartPick(true)} aria-label="Начать задачу"><IPlus size={22} /></button>
            <button className={screen.name === 'activity' ? 'on' : ''} onClick={() => tab('activity')} aria-label={heartCount ? `Активность, новое: ${heartCount}` : 'Активность'}><span className="nav-ic"><IHeart size={26} />{heartCount > 0 && <span className="nav-badge">{heartCount > 99 ? '99+' : heartCount}</span>}</span></button>
            <button className={screen.name === 'profile' && screen.id === me.id ? 'on' : ''} onClick={() => tab('profile')} aria-label="Профиль"><IUser size={26} /></button>
          </nav>
        </div>
      )}
      {startPick && !recorder && <StartSheet onStart={(t) => { setStartPick(false); startTask(t); }} onClose={() => setStartPick(false)} />}
      {launch > 0 && recorder && <div className="launch" key={launch}><LogoSpark size={200} /></div>}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
