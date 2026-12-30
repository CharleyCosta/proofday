import { createClient } from '@supabase/supabase-js';
import { dayKey } from './time.js';
import { reactionLabel } from './reactions.js';

let itemsCheck = null;
const SB_URL = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const DEMO = !SB_URL || !KEY;

let TASK_SELECT = '*, profile:profiles!tasks_user_id_fkey(*), likes(user_id, kind, profile:profiles(id, handle, name, avatar_color))';
const OLD_SELECT = '*, profile:profiles!tasks_user_id_fkey(*), likes(user_id, profile:profiles(id, handle, name, avatar_color))';
// Пока в базе нет колонки kind (не выполнен SQL), не ломаем ленту, а грузим без неё.
const noKind = (e) => /kind/.test(e?.message || '');

// ─────────────────────────── Supabase ───────────────────────────

function supabaseApi() {
  const sb = createClient(SB_URL, KEY);
  const uid = async () => (await sb.auth.getUser()).data.user?.id;
  const check = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  const withSelect = async (build) => {
    try { return check(await build(TASK_SELECT)); } catch (e) {
      if (!noKind(e) || TASK_SELECT === OLD_SELECT) throw e;
      TASK_SELECT = OLD_SELECT;
      return check(await build(TASK_SELECT));
    }
  };
  const urlCache = new Map();

  return {
    demo: false,
    async session() { return (await sb.auth.getSession()).data.session?.user || null; },
    onAuth(cb) { const { data } = sb.auth.onAuthStateChange((_e, s) => cb(s?.user || null)); return () => data.subscription.unsubscribe(); },
    async signUp(email, password) {
      const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin } });
      if (error) throw new Error(error.message);
      return { needsConfirm: !data.session };
    },
    async signIn(email, password) { check(await sb.auth.signInWithPassword({ email, password })); },
    async signOut() { await sb.auth.signOut(); },

    async myProfile() { const id = await uid(); return check(await sb.from('profiles').select('*').eq('id', id).maybeSingle()); },
    async saveProfile(p) { const id = await uid(); return check(await sb.from('profiles').upsert({ ...p, id }).select().single()); },
    async profileByHandle(handle) { return check(await sb.from('profiles').select('*').eq('handle', handle).maybeSingle()); },
    async profile(id) { return check(await sb.from('profiles').select('*').eq('id', id).maybeSingle()); },
    async searchProfiles(q) {
      let r = sb.from('profiles').select('*').order('created_at', { ascending: false }).limit(30);
      if (q) r = r.or(`handle.ilike.%${q.replace(/[%,()]/g, '')}%,name.ilike.%${q.replace(/[%,()]/g, '')}%`);
      return check(await r);
    },

    async feed({ following, followingIds }) {
      return withSelect((sel) => {
        let r = sb.from('tasks').select(sel).order('started_at', { ascending: false }).limit(60);
        if (following) r = r.in('user_id', followingIds.length ? followingIds : ['00000000-0000-0000-0000-000000000000']);
        return r;
      });
    },
    async userTasks(userId) {
      const since = new Date(Date.now() - 100 * 86400000).toISOString();
      return withSelect((sel) => sb.from('tasks').select(sel).eq('user_id', userId).gte('started_at', since).order('started_at', { ascending: false }).limit(500));
    },
    async pulse() {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const dayAgo = new Date(Date.now() - 86400000).toISOString();
      // Только реальные данные: люди (не задачи) с незавершённой задачей за сутки, без пауз; видимость — как в ленте (RLS).
      const liveQ = () => sb.from('tasks').select('user_id').is('done_at', null).gte('started_at', dayAgo).limit(5000);
      let live = await liveQ().is('paused_at', null);
      if (live.error) live = await liveQ(); // в базе ещё нет колонки paused_at
      const people = new Set((live.data || []).map((r) => r.user_id)).size;
      const done = await sb.from('tasks').select('id', { count: 'exact', head: true }).gte('done_at', today.toISOString());
      const recent = check(await sb.from('tasks').select('id, title, done_at, profile:profiles!tasks_user_id_fkey(id, handle, name, avatar_color)').not('done_at', 'is', null).order('done_at', { ascending: false }).limit(8));
      return { live: people, doneToday: done.count || 0, recent };
    },

    async createTask({ title, weight, visibility, video, sec, inspiredBy, items, itemShots }) {
      const id = await uid();
      // фото «До» у пунктов списка: кладём в хранилище и запоминаем путь в пункте (поле p)
      if (items && itemShots) {
        items = await Promise.all(items.map(async (it, i) => {
          const v = itemShots[i]; if (!v) return it;
          const pth = `${id}/${crypto.randomUUID()}-item${v.gallery ? '-g' : ''}.${v.ext}`;
          check(await sb.storage.from('videos').upload(pth, v.blob, { contentType: v.type }));
          return { ...it, p: pth };
        }));
      }
      // фото «До» по желанию: без него задача стартует сразу
      let path = null;
      if (video) {
        path = `${id}/${crypto.randomUUID()}-start${video.gallery ? '-g' : ''}.${video.ext}`;
        check(await sb.storage.from('videos').upload(path, video.blob, { contentType: video.type }));
      }
      return check(await sb.from('tasks').insert({ user_id: id, title, weight, visibility, start_video_path: path, start_video_sec: video ? sec : null, ...(inspiredBy && inspiredBy !== id ? { inspired_by: inspiredBy } : {}), ...(items ? { items } : {}) }).select(TASK_SELECT).single());
    },
    // Несколько задач в одном посте: работает, только когда в базе есть колонка items.
    supportsItems() {
      if (!itemsCheck) itemsCheck = sb.from('tasks').select('items').limit(1).then((r) => !r.error).catch(() => false);
      return itemsCheck;
    },
    async setItems(taskId, items) {
      check(await sb.from('tasks').update({ items }).eq('id', taskId));
    },
    async completeTask(taskId, { video, sec, feel, feel_note }) {
      const id = await uid();
      // «Без фото»: задача завершается без пруфа (без печати и без рейтинга)
      let path = null;
      if (video) {
        path = `${id}/${crypto.randomUUID()}-proof${video.gallery ? '-g' : ''}.${video.ext}`;
        check(await sb.storage.from('videos').upload(path, video.blob, { contentType: video.type }));
      }
      return check(await sb.from('tasks').update({ proof_video_path: path, proof_video_sec: video ? sec : null, feel, feel_note, done_at: new Date().toISOString() }).eq('id', taskId).select(TASK_SELECT).single());
    },
    async setVisibility(taskId, visibility) {
      check(await sb.from('tasks').update({ visibility }).eq('id', taskId));
    },
    async setPaused(taskId, paused) {
      check(await sb.from('tasks').update({ paused_at: paused ? new Date().toISOString() : null }).eq('id', taskId));
    },
    async deleteTask(task) {
      const paths = [task.start_video_path, task.proof_video_path, ...(task.items || []).map((it) => it.p)].filter(Boolean);
      if (paths.length) await sb.storage.from('videos').remove(paths);
      check(await sb.from('tasks').delete().eq('id', task.id));
    },
    async videoUrl(path) {
      if (!path) return null;
      const hit = urlCache.get(path);
      if (hit && hit.exp > Date.now()) return hit.url;
      const data = check(await sb.storage.from('videos').createSignedUrl(path, 3600));
      urlCache.set(path, { url: data.signedUrl, exp: Date.now() + 3500 * 1000 });
      return data.signedUrl;
    },

    // kind = ключ реакции или null, чтобы снять свою реакцию
    async react(taskId, kind) {
      const id = await uid();
      check(await sb.from('likes').delete().eq('task_id', taskId).eq('user_id', id));
      if (kind) check(await sb.from('likes').insert({ task_id: taskId, user_id: id, kind }));
    },
    async followingIds() { const id = await uid(); return check(await sb.from('follows').select('followee_id').eq('follower_id', id)).map((r) => r.followee_id); },
    async follow(otherId, on) {
      const id = await uid();
      if (on) check(await sb.from('follows').upsert({ follower_id: id, followee_id: otherId }));
      else check(await sb.from('follows').delete().eq('follower_id', id).eq('followee_id', otherId));
    },
    async followCounts(userId) {
      const a = await sb.from('follows').select('*', { count: 'exact', head: true }).eq('followee_id', userId);
      const b = await sb.from('follows').select('*', { count: 'exact', head: true }).eq('follower_id', userId);
      return { followers: a.count || 0, following: b.count || 0 };
    },

    async checkin() { const id = await uid(); return check(await sb.from('checkins').select('*').eq('user_id', id).eq('day', dayKey(new Date())).maybeSingle()); },
    async saveCheckin(sleep, energy) { const id = await uid(); check(await sb.from('checkins').upsert({ user_id: id, day: dayKey(new Date()), sleep, energy })); },
    async clearCheckin() { const id = await uid(); check(await sb.from('checkins').delete().eq('user_id', id).eq('day', dayKey(new Date()))); },
    async backlog() { return check(await sb.from('backlog').select('*').order('created_at')); },
    async addBacklog(title, weight) { const id = await uid(); return check(await sb.from('backlog').insert({ user_id: id, title, weight }).select().single()); },
    async removeBacklog(itemId) { check(await sb.from('backlog').delete().eq('id', itemId)); },

    async activity() {
      const id = await uid();
      const likesQ = (cols) => sb.from('likes').select(cols + ', task:tasks!inner(title, user_id), profile:profiles(id, handle, name, avatar_color)').eq('task.user_id', id).neq('user_id', id).order('created_at', { ascending: false }).limit(30);
      let likes;
      try { likes = check(await likesQ('created_at, kind')); } catch (e) { if (!noKind(e)) throw e; likes = check(await likesQ('created_at')); }
      const follows = check(await sb.from('follows').select('created_at, profile:profiles!follows_follower_id_fkey(id, handle, name, avatar_color)').eq('followee_id', id).order('created_at', { ascending: false }).limit(30));
      // Кто начал свою задачу после «Я тоже начну» под твоей
      const inspired = check(await sb.from('tasks').select('started_at, profile:profiles!tasks_user_id_fkey(id, handle, name, avatar_color)').eq('inspired_by', id).neq('user_id', id).order('started_at', { ascending: false }).limit(30));
      return [
        ...inspired.map((t) => ({ at: t.started_at, who: t.profile, text: 'вдохновился(-ась) тобой и тоже начинает' })),
        ...likes.map((l) => ({ at: l.created_at, who: l.profile, text: `«${reactionLabel(l.kind)}» — на «${l.task.title}»` })),
        ...follows.map((f) => ({ at: f.created_at, who: f.profile, text: 'подписался(-ась) на тебя' })),
      ].sort((a, b) => b.at.localeCompare(a.at));
    },
  };
}

// ─────────────── Демо-режим: всё живёт только в этом браузере ───────────────

function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('proofday-demo', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('videos');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function idbPut(key, blob) { const db = await idb(); return new Promise((res, rej) => { const tx = db.transaction('videos', 'readwrite'); tx.objectStore('videos').put(blob, key); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); }
async function idbGet(key) { const db = await idb(); return new Promise((res) => { const r = db.transaction('videos').objectStore('videos').get(key); r.onsuccess = () => res(r.result); r.onerror = () => res(null); }); }

function demoApi() {
  const KEY_DB = 'proofday-demo-db';
  const ME = 'demo-me';
  const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
  const seed = () => ({
    user: null,
    profiles: [
      { id: 'u-marina', handle: 'marina.k', name: 'Марина К.', bio: 'Маркетолог. Учусь не откладывать письма.', avatar_color: '#8FD3FF' },
      { id: 'u-dan', handle: 'dan_runs', name: 'Дэн', bio: 'Бегаю, даже когда очень не хочется.', avatar_color: '#FFB86B' },
      { id: 'u-kira', handle: 'kira.codes', name: 'Кира', bio: 'Студентка. Алгоритмы и кофе.', avatar_color: '#FF9EC4' },
    ],
    tasks: [
      { id: 't1', user_id: 'u-marina', title: 'Разбираю почту — 40 непрочитанных писем', weight: 'medium', visibility: 'public', started_at: ago(70), done_at: null },
      { id: 't2', user_id: 'u-dan', title: 'Пробежка 5 км, хотя очень не хотелось вставать', weight: 'hard', visibility: 'public', started_at: ago(180), done_at: ago(145), feel: 'hard', feel_note: 'Вставал с ненавистью. На третьем километре стало легче.' },
      { id: 't3', user_id: 'u-kira', title: 'Сажусь за курсовую по алгоритмам', weight: 'hard', visibility: 'public', started_at: ago(25), done_at: null },
      { id: 't4', user_id: 'u-dan', title: 'Разобрать стол', weight: 'light', visibility: 'public', started_at: ago(26 * 60), done_at: ago(25 * 60), feel: 'ok' },
    ],
    follows: [{ follower_id: 'u-dan', followee_id: ME }],
    likes: [{ task_id: 't2', user_id: 'u-marina', kind: 'respect' }, { task_id: 't2', user_id: 'u-kira', kind: 'hard' }],
    checkins: {},
    backlog: [
      { id: 'b1', title: 'Ответить на 3 письма', weight: 'light' },
      { id: 'b2', title: 'Разобрать документы', weight: 'medium' },
      { id: 'b3', title: 'Написать главу проекта', weight: 'hard' },
    ],
  });
  let db;
  try { db = JSON.parse(localStorage.getItem(KEY_DB)) || seed(); } catch { db = seed(); }
  const save = () => localStorage.setItem(KEY_DB, JSON.stringify(db));
  const listeners = new Set();
  const prof = (id) => db.profiles.find((p) => p.id === id) || null;
  const visible = (t) => t.user_id === ME || t.visibility === 'public' || (db.follows.some((f) => f.follower_id === ME && f.followee_id === t.user_id) && db.follows.some((f) => f.follower_id === t.user_id && f.followee_id === ME));
  const full = (t) => ({ ...t, profile: prof(t.user_id), likes: db.likes.filter((l) => l.task_id === t.id).map((l) => ({ user_id: l.user_id, kind: l.kind || 'support', profile: prof(l.user_id) })) });
  const urls = new Map();
  const wait = () => new Promise((r) => setTimeout(r, 120));

  return {
    demo: true,
    async session() { return db.user; },
    onAuth(cb) { listeners.add(cb); return () => listeners.delete(cb); },
    async signUp(email) { db.user = { id: ME, email }; save(); listeners.forEach((l) => l(db.user)); return { needsConfirm: false }; },
    async signIn(email) { db.user = { id: ME, email }; save(); listeners.forEach((l) => l(db.user)); },
    async signOut() { db.user = null; save(); listeners.forEach((l) => l(null)); },

    async myProfile() { return prof(ME); },
    async saveProfile(p) {
      if (db.profiles.some((x) => x.handle === p.handle && x.id !== ME)) throw new Error('duplicate key value violates unique constraint "profiles_handle_key"');
      const cur = prof(ME);
      if (cur) Object.assign(cur, p); else db.profiles.push({ ...p, id: ME });
      save(); return prof(ME);
    },
    async profile(id) { return prof(id); },
    async searchProfiles(q) { const s = (q || '').toLowerCase(); return db.profiles.filter((p) => !s || (p.handle + p.name).toLowerCase().includes(s)); },

    async feed({ following, followingIds }) {
      await wait();
      return db.tasks.filter(visible).filter((t) => !following || followingIds.includes(t.user_id)).sort((a, b) => b.started_at.localeCompare(a.started_at)).map(full);
    },
    async userTasks(userId) { return db.tasks.filter((t) => t.user_id === userId && visible(t)).sort((a, b) => b.started_at.localeCompare(a.started_at)).map(full); },
    async pulse() {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const vis = db.tasks.filter(visible);
      return {
        live: new Set(vis.filter((t) => !t.done_at && !t.paused_at && Date.now() - new Date(t.started_at) < 86400000).map((t) => t.user_id)).size,
        doneToday: vis.filter((t) => t.done_at && new Date(t.done_at) >= today).length,
        recent: vis.filter((t) => t.done_at).sort((a, b) => b.done_at.localeCompare(a.done_at)).slice(0, 8).map((t) => ({ id: t.id, title: t.title, done_at: t.done_at, profile: prof(t.user_id) })),
      };
    },

    async createTask({ title, weight, visibility, video, sec, inspiredBy, items, itemShots }) {
      const id = 't' + Date.now();
      if (items && itemShots) {
        items = await Promise.all(items.map(async (it, i) => {
          const v = itemShots[i]; if (!v) return it;
          const pth = `${ME}/${id}-item${i}${v.gallery ? '-g' : ''}.${v.ext}`;
          await idbPut(pth, v.blob);
          return { ...it, p: pth };
        }));
      }
      const path = video ? `${ME}/${id}-start${video.gallery ? '-g' : ''}.${video.ext}` : null;
      if (video) await idbPut(path, video.blob);
      const t = { id, user_id: ME, title, weight, visibility, start_video_path: path, start_video_sec: video ? sec : null, started_at: new Date().toISOString(), done_at: null, inspired_by: inspiredBy || null, items: items || null };
      db.tasks.push(t); save(); return full(t);
    },
    supportsItems() { return Promise.resolve(true); },
    async setItems(taskId, items) { const t = db.tasks.find((x) => x.id === taskId); if (t) { t.items = items; save(); } },
    async completeTask(taskId, { video, sec, feel, feel_note }) {
      const t = db.tasks.find((x) => x.id === taskId);
      if (!t || t.done_at) throw new Error('Задача уже завершена');
      const path = video ? `${ME}/${taskId}-proof${video.gallery ? '-g' : ''}.${video.ext}` : null;
      if (video) await idbPut(path, video.blob);
      Object.assign(t, { proof_video_path: path, proof_video_sec: video ? sec : null, feel, feel_note, done_at: new Date().toISOString() });
      save(); return full(t);
    },
    async setVisibility(taskId, visibility) { const t = db.tasks.find((x) => x.id === taskId); if (t) { t.visibility = visibility; save(); } },
    async setPaused(taskId, paused) { const t = db.tasks.find((x) => x.id === taskId); if (t) { t.paused_at = paused ? new Date().toISOString() : null; save(); } },
    async deleteTask(task) { db.tasks = db.tasks.filter((t) => t.id !== task.id); save(); },
    async videoUrl(path) {
      if (!path) return null;
      if (urls.has(path)) return urls.get(path);
      const blob = await idbGet(path);
      if (!blob) return null;
      const u = URL.createObjectURL(blob); urls.set(path, u); return u;
    },

    async react(taskId, kind) { db.likes = db.likes.filter((l) => !(l.task_id === taskId && l.user_id === ME)); if (kind) db.likes.push({ task_id: taskId, user_id: ME, kind, at: new Date().toISOString() }); save(); },
    async followingIds() { return db.follows.filter((f) => f.follower_id === ME).map((f) => f.followee_id); },
    async follow(otherId, on) { db.follows = db.follows.filter((f) => !(f.follower_id === ME && f.followee_id === otherId)); if (on) db.follows.push({ follower_id: ME, followee_id: otherId }); save(); },
    async followCounts(userId) { return { followers: db.follows.filter((f) => f.followee_id === userId).length, following: db.follows.filter((f) => f.follower_id === userId).length }; },

    async checkin() { return db.checkins[dayKey(new Date())] || null; },
    async saveCheckin(sleep, energy) { db.checkins[dayKey(new Date())] = { sleep, energy }; save(); },
    async clearCheckin() { delete db.checkins[dayKey(new Date())]; save(); },
    async backlog() { return [...db.backlog]; },
    async addBacklog(title, weight) { const b = { id: 'b' + Date.now(), title, weight }; db.backlog.push(b); save(); return b; },
    async removeBacklog(id) { db.backlog = db.backlog.filter((b) => b.id !== id); save(); },

    async activity() {
      return [
        ...db.likes.filter((l) => l.user_id !== ME && db.tasks.find((t) => t.id === l.task_id)?.user_id === ME).map((l) => ({ at: l.at || '2026-01-01T12:00:00Z', who: prof(l.user_id), text: `«${reactionLabel(l.kind)}» — на «${db.tasks.find((t) => t.id === l.task_id).title}»` })),
        ...db.tasks.filter((t) => t.inspired_by === ME && t.user_id !== ME).map((t) => ({ at: t.started_at, who: prof(t.user_id), text: 'вдохновился(-ась) тобой и тоже начинает' })),
        ...db.follows.filter((f) => f.followee_id === ME).map((f) => ({ at: f.at || '2026-01-01T12:00:00Z', who: prof(f.follower_id), text: 'подписался(-ась) на тебя' })),
      ];
    },
  };
}

export const api = DEMO ? demoApi() : supabaseApi();
