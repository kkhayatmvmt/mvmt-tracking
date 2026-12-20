// mvmt tracking — data store with two backends:
//   • Local mode  (no Firebase config): data lives in this browser only.
//   • Cloud mode  (Firebase config set): Firestore with offline cache + live two-way sync.
// Every write goes through commit(), which also records an undo entry.

import { firebaseConfig, ALLOWED_EMAILS } from '../firebase-config.js';

export const COLLS = ['clients', 'packages', 'events', 'logs'];
export const db = { clients: new Map(), packages: new Map(), events: new Map(), logs: new Map() };

/** mode: 'local' | 'cloud'. state: 'local' | 'loading' | 'synced' | 'saving' | 'offline' | 'signedout' */
export const sync = { mode: firebaseConfig && !window.MVMT_DEMO ? 'cloud' : 'local', state: 'loading', user: null, error: '' };

const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
let queued = false;
function emit() {
  if (queued) return;
  queued = true;
  Promise.resolve().then(() => { queued = false; listeners.forEach((fn) => fn()); });
}

const clean = (o) => JSON.parse(JSON.stringify(o)); // Firestore refuses `undefined`
const copy = (o) => (o ? clean(o) : null);
let backend = null;

/* ---------------- writes + undo ---------------- */

/**
 * ops: [{ put: 'logs', obj }, { del: 'logs', id }]
 * Returns an undo function that restores exactly what was there before.
 */
export function commit(ops) {
  const before = ops.map((op) => {
    const coll = op.put || op.del;
    const id = op.put ? op.obj.id : op.id;
    return { coll, id, prev: copy(db[coll].get(id)) };
  });
  const applied = ops.map((op) => {
    if (op.put) {
      const obj = clean({ ...op.obj, updatedAt: Date.now() });
      db[op.put].set(obj.id, obj);
      return { put: op.put, obj };
    }
    db[op.del].delete(op.id);
    return op;
  });
  backend.write(applied);
  emit();
  return () => {
    const back = before.reverse().map((b) => (b.prev ? { put: b.coll, obj: b.prev } : { del: b.coll, id: b.id }));
    back.forEach((op) => (op.put ? db[op.put].set(op.obj.id, op.obj) : db[op.del].delete(op.id)));
    backend.write(back);
    emit();
  };
}

export const all = (coll) => [...db[coll].values()];

export function snapshot() {
  const out = { app: 'mvmt tracking', version: 1, exportedAt: new Date().toISOString() };
  COLLS.forEach((c) => { out[c] = all(c); });
  return out;
}

/** Replace every record with the contents of a backup file. */
export function replaceAll(data) {
  const ops = [];
  COLLS.forEach((c) => all(c).forEach((o) => ops.push({ del: c, id: o.id })));
  COLLS.forEach((c) => (data[c] || []).forEach((o) => { if (o && o.id) ops.push({ put: c, obj: o }); }));
  // Deletes first, then puts — commit applies in order, so final state is the backup.
  return commit(ops);
}

/* ---------------- local backend ---------------- */

const LS_KEY = window.MVMT_DEMO ? 'mvmt-tracking.demo.v1' : 'mvmt-tracking.data.v1';

let memoryCopy = null; // used when the browser blocks storage

function readLocal() {
  try { return JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch { return memoryCopy; }
}

function localBackend() {
  const load = () => {
    const data = readLocal() || {};
    COLLS.forEach((c) => { db[c].clear(); (data[c] || []).forEach((o) => db[c].set(o.id, o)); });
  };
  load();
  try { window.addEventListener('storage', (e) => { if (e.key === LS_KEY) { load(); emit(); } }); } catch { /* ignore */ }
  sync.state = window.MVMT_DEMO ? 'demo' : 'local';
  return {
    write() {
      memoryCopy = snapshot();
      try { localStorage.setItem(LS_KEY, JSON.stringify(memoryCopy)); } catch { /* storage blocked: keep in memory */ }
    },
  };
}

/* ---------------- cloud backend (Firebase) ---------------- */

const FB = 'https://www.gstatic.com/firebasejs/10.14.1';
export const auth = {}; // filled with sign-in helpers in cloud mode

async function cloudBackend() {
  const [{ initializeApp }, A, F] = await Promise.all([
    import(`${FB}/firebase-app.js`),
    import(`${FB}/firebase-auth.js`),
    import(`${FB}/firebase-firestore.js`),
  ]);
  const app = initializeApp(firebaseConfig);
  const fauth = A.getAuth(app);
  const fs = F.initializeFirestore(app, {
    localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }),
  });

  let uid = null;
  let unsubs = [];
  const meta = {}; // per-collection snapshot metadata

  const refreshState = () => {
    if (!uid) { sync.state = 'signedout'; return; }
    const m = COLLS.map((c) => meta[c]);
    if (m.some((x) => !x)) sync.state = 'loading';
    else if (m.some((x) => x.hasPendingWrites)) sync.state = navigator.onLine ? 'saving' : 'offline';
    else if (m.some((x) => x.fromCache)) sync.state = navigator.onLine ? 'saving' : 'offline';
    else sync.state = 'synced';
  };
  window.addEventListener('online', () => { refreshState(); emit(); });
  window.addEventListener('offline', () => { refreshState(); emit(); });

  let firstLoadChecked = false;
  const maybeOfferLocalUpload = () => {
    if (firstLoadChecked || COLLS.some((c) => !meta[c])) return;
    firstLoadChecked = true;
    const local = readLocal();
    const cloudEmpty = COLLS.every((c) => db[c].size === 0);
    const localHas = local && COLLS.some((c) => (local[c] || []).length);
    if (cloudEmpty && localHas &&
        confirm('This device has mvmt tracking data saved from local mode.\nUpload it to your cloud account now?')) {
      replaceAll(local);
    }
  };

  A.onAuthStateChanged(fauth, (user) => {
    unsubs.forEach((u) => u()); unsubs = [];
    COLLS.forEach((c) => { db[c].clear(); delete meta[c]; });
    firstLoadChecked = false;
    if (user && ALLOWED_EMAILS.length && !ALLOWED_EMAILS.map((e) => e.toLowerCase()).includes((user.email || '').toLowerCase())) {
      sync.error = `${user.email} is not allowed in this mvmt tracking app.`;
      A.signOut(fauth);
      return;
    }
    sync.user = user ? { email: user.email || user.displayName || 'Signed in' } : null;
    uid = user ? user.uid : null;
    if (uid) {
      unsubs = COLLS.map((c) => F.onSnapshot(
        F.collection(fs, 'users', uid, c),
        { includeMetadataChanges: true },
        (snap) => {
          db[c].clear();
          snap.forEach((d) => db[c].set(d.id, d.data()));
          meta[c] = snap.metadata;
          refreshState(); maybeOfferLocalUpload(); emit();
        },
        (err) => { sync.error = err.message; sync.state = 'offline'; emit(); },
      ));
    }
    refreshState(); emit();
  });

  A.getRedirectResult(fauth).catch((e) => { sync.error = friendlyAuthError(e); emit(); });

  Object.assign(auth, {
    async email(email, password, create) {
      sync.error = '';
      try {
        if (create) await A.createUserWithEmailAndPassword(fauth, email, password);
        else await A.signInWithEmailAndPassword(fauth, email, password);
      } catch (e) { sync.error = friendlyAuthError(e); emit(); }
    },
    async google() {
      sync.error = '';
      const provider = new A.GoogleAuthProvider();
      try { await A.signInWithPopup(fauth, provider); }
      catch (e) {
        if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(e.code)) {
          await A.signInWithRedirect(fauth, provider);
        } else { sync.error = friendlyAuthError(e); emit(); }
      }
    },
    async reset(email) {
      try { await A.sendPasswordResetEmail(fauth, email); sync.error = 'Password reset email sent.'; }
      catch (e) { sync.error = friendlyAuthError(e); }
      emit();
    },
    signOut: () => A.signOut(fauth),
  });

  return {
    write(ops) {
      if (!uid) return;
      // Firestore batches hold up to 500 writes.
      for (let i = 0; i < ops.length; i += 450) {
        const batch = F.writeBatch(fs);
        ops.slice(i, i + 450).forEach((op) => {
          if (op.put) batch.set(F.doc(fs, 'users', uid, op.put, op.obj.id), op.obj);
          else batch.delete(F.doc(fs, 'users', uid, op.del, op.id));
        });
        batch.commit().catch((e) => { sync.error = e.message; emit(); });
      }
      refreshState();
    },
  };
}

function friendlyAuthError(e) {
  const map = {
    'auth/invalid-credential': 'Email or password is not right.',
    'auth/wrong-password': 'Email or password is not right.',
    'auth/user-not-found': 'No account with that email yet — tap "Create account".',
    'auth/email-already-in-use': 'That email already has an account — tap "Sign in".',
    'auth/weak-password': 'Password needs at least 6 characters.',
    'auth/invalid-email': 'That email address looks wrong.',
    'auth/unauthorized-domain': 'This web address is not on Firebase’s Authorized domains list (see README step 4).',
    'auth/popup-closed-by-user': 'Google sign-in was closed.',
    'auth/network-request-failed': 'No connection. Try again when online.',
  };
  return map[e && e.code] || (e && e.message) || 'Sign-in failed.';
}

export async function startStore() {
  if (sync.mode === 'local') { backend = localBackend(); emit(); return; }
  try {
    backend = await cloudBackend();
  } catch (e) {
    // Could not load Firebase (e.g. first open while offline). Fall back to local so the app still works.
    console.error(e);
    sync.mode = 'local';
    sync.error = 'Could not reach Firebase — running in local mode on this device.';
    backend = localBackend();
  }
  emit();
}
