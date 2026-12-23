// mvmt tracking — business rules: packages, remaining counts, alerts, occurrences, projections.

import { db, all } from './store.js';
import { colOf, addDays, today, nowMin, isFriday } from './util.js';

export const CATS = {
  pt:       { label: '1-on-1 Session', short: '1-on-1', color: 'var(--c-pt)' },
  group:    { label: 'Group Class', short: 'Group', color: 'var(--c-group)' },
  work:     { label: 'Meeting / Work', short: 'Meeting', color: 'var(--c-work)' },
  personal: { label: 'Personal / Errand', short: 'Personal', color: 'var(--c-personal)' },
};
export const STATUS = {
  attended: { label: 'Attended', tag: 'ATTENDED', icon: '✓', deducts: true },
  late:     { label: 'Late Cancel', tag: 'LATE CANCEL', icon: '✕', deducts: true },
  resched:  { label: 'Free Reschedule', tag: 'RESCHEDULED', icon: '↻', deducts: false },
  coach:    { label: 'Coach Cancel', tag: 'COACH CANCEL', icon: '⊘', deducts: false }, // coach cancelled / holiday: not charged
};
export const isTraining = (ev) => ev.category === 'pt' || ev.category === 'group';

/* ---------- per-render cache (cleared whenever data changes) ---------- */
let cache = new Map();
export const clearCache = () => { cache = new Map(); };
const memo = (key, fn) => { if (!cache.has(key)) cache.set(key, fn()); return cache.get(key); };

const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.createdAt || 0) - (b.createdAt || 0));

/* ---------- clients & packages ---------- */

export const clientName = (id) => db.clients.get(id)?.name || 'Unknown client';
export const activeClients = (type) => all('clients')
  .filter((c) => c.active !== false && (!type || c.type === type))
  .sort((a, b) => a.name.localeCompare(b.name));

export function packagesOf(clientId) {
  return memo(`pk:${clientId}`, () => all('packages')
    .filter((p) => p.clientId === clientId)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)));
}
export const activePackage = (clientId) => packagesOf(clientId).find((p) => p.status !== 'archived') || null;

function logIndex() {
  return memo('logIndex', () => {
    const byPkg = new Map(); const bySlot = new Map(); const byClient = new Map();
    all('logs').forEach((l) => {
      if (l.packageId) (byPkg.get(l.packageId) || byPkg.set(l.packageId, []).get(l.packageId)).push(l);
      if (l.eventId) {
        const k = `${l.eventId}|${l.slotDate}`;
        (bySlot.get(k) || bySlot.set(k, []).get(k)).push(l);
      }
      (byClient.get(l.clientId) || byClient.set(l.clientId, []).get(l.clientId)).push(l);
    });
    byPkg.forEach((arr) => arr.sort(byDate));
    return { byPkg, bySlot, byClient };
  });
}
export const slotLogs = (eventId, date) => logIndex().bySlot.get(`${eventId}|${date}`) || [];
export const clientSlotLog = (clientId, eventId, date) => slotLogs(eventId, date).find((l) => l.clientId === clientId) || null;

/** used / left / sequence numbers for one package. */
export function pkgStats(pkg) {
  return memo(`ps:${pkg.id}`, () => {
    const logs = logIndex().byPkg.get(pkg.id) || [];
    const seq = new Map(); let used = +pkg.usedBefore || 0; let lastDate = pkg.lastBefore || null; // usedBefore: sessions done before Kinetic
    logs.forEach((l) => { if (STATUS[l.status]?.deducts) { used += 1; seq.set(l.id, used); lastDate = l.date; } });
    if (pkg.yearly) { // paid by time: no session count, ends on a date
      const daysLeft = pkg.endDate ? Math.round((Date.parse(pkg.endDate) - Date.parse(today())) / 86400000) : null;
      return { used, size: 0, left: null, daysLeft, logs, seq, lastDate };
    }
    return { used, size: pkg.size, left: pkg.size - used, logs, seq, lastDate };
  });
}

/** alert: 'none' (no package) | 'ok' | 'one' (1 left) | 'zero' (0 left / finished). Never at 2. */
export function clientState(clientId) {
  return memo(`cs:${clientId}`, () => {
    const pkg = activePackage(clientId);
    if (!pkg) return { pkg: null, stats: null, left: null, alert: 'none' };
    const stats = pkgStats(pkg);
    const alert = pkg.yearly
      ? (stats.daysLeft == null ? 'ok' : stats.daysLeft < 0 ? 'zero' : stats.daysLeft <= 14 ? 'one' : 'ok')
      : stats.left <= 0 ? 'zero' : stats.left === 1 ? 'one' : 'ok';
    const training = stats.logs.length > 0;
    return { pkg, stats, left: stats.left, alert, unpaidFlag: !pkg.paid && training };
  });
}

export function alertCounts() {
  let one = 0; let zero = 0;
  activeClients().forEach((c) => { const s = clientState(c.id); if (s.alert === 'one') one++; if (s.alert === 'zero') zero++; });
  return { one, zero };
}

/* ---------- calendar occurrences ---------- */

export function occursOn(ev, date) {
  if (!ev.recurring) return ev.date === date;
  if (colOf(date) !== ev.day) return false;
  if (ev.startDate && date < ev.startDate) return false;
  if (ev.endDate && date > ev.endDate) return false;
  return !(ev.skips || []).includes(date);
}

export function eventsOn(date) {
  return memo(`on:${date}`, () => all('events').filter((e) => occursOn(e, date)).sort((a, b) => a.start - b.start));
}

const norm = (x) => String(x || '').trim().toLowerCase().replace(/\s+/g, ' ');

/** The group (one shared package) a class belongs to, matched by the class name. */
export function teamOf(ev) {
  if (ev.category !== 'group' || !norm(ev.title)) return null;
  return activeClients('group').find((c) => norm(c.name) === norm(ev.title)) || null;
}

/** Who is charged for this event. A class named after a group is charged to that group, once. */
export function regulars(ev) {
  if (ev.category === 'pt') return ev.clientId ? [ev.clientId] : [];
  const att = ev.attendees || [];
  const team = teamOf(ev);
  if (!team) return att;
  const people = (team.members || []).map(norm);
  // Guests who pay with their own package stay on the list.
  return [team.id, ...att.filter((id) => id !== team.id && activePackage(id) && !people.includes(norm(clientName(id))))];
}

/**
 * State of one occurrence:
 *  'future' | 'pending' (past + not logged) | 'attended' | 'late' | 'resched' | 'logged' (group, some logged)
 */
export function occState(ev, date) {
  if (!isTraining(ev)) return 'plain';
  const logs = slotLogs(ev.id, date);
  if (ev.category === 'pt') {
    const l = logs.find((x) => x.clientId === ev.clientId) || logs[0];
    if (l) return l.status;
  } else if (logs.length) {
    if (logs.every((l) => l.status === 'late')) return 'late';
    if (logs.every((l) => l.status === 'resched')) return 'resched';
    if (logs.every((l) => l.status === 'coach')) return 'coach';
    return 'logged';
  }
  const t = today();
  const ended = date < t || (date === t && ev.start + ev.duration <= nowMin());
  return ended ? 'pending' : 'future';
}

/** Past, unlogged training slots in the given week (up to now). */
export function pendingInWeek(dates) {
  const out = [];
  dates.forEach((d) => eventsOn(d).forEach((ev) => {
    if (ev.category === 'pt' && db.clients.get(ev.clientId)?.paused) return; // paused: not chased
    if (occState(ev, d) === 'pending') out.push({ ev, date: d });
  }));
  return out;
}

/**
 * Expected last session: walk forward from today along the client's real slots
 * (recurring + one-off, Sat–Thu, Fridays skipped) and count the sessions still left.
 * A Free Reschedule uses a slot without using a session → date moves forward.
 * An extra one-off booking adds a slot → date moves back.
 */
export function expectedLast(clientId) {
  return memo(`el:${clientId}`, () => {
    const st = clientState(clientId);
    if (!st.pkg) return null;
    if (st.pkg.yearly) return { yearly: true, date: st.pkg.endDate || null, finished: st.alert === 'zero' };
    if (st.left <= 0) return { finished: true, date: st.stats.lastDate };
    const evs = all('events').filter((e) => isTraining(e) && regulars(e).includes(clientId)).sort((a, b) => a.start - b.start);
    if (!evs.length) return { date: null, noSlots: true };
    let count = 0; const t = today();
    for (let i = 0; i < 800; i++) {
      const d = addDays(t, i);
      if (isFriday(d)) continue;
      for (const ev of evs) {
        if (!occursOn(ev, d)) continue;
        if (clientSlotLog(clientId, ev.id, d)) continue; // already used (logged or rescheduled)
        count += 1;
        if (count >= st.left) return { date: d };
      }
    }
    return { date: null };
  });
}

/** Regular weekly slots for a client, e.g. for the detail view. */
export function clientSlots(clientId) {
  const t = today();
  return all('events')
    .filter((e) => e.recurring && isTraining(e) && regulars(e).includes(clientId) && (!e.endDate || e.endDate >= t))
    .sort((a, b) => a.day - b.day || a.start - b.start);
}

/** Lay out overlapping blocks side by side within a day. */
export function layoutDay(evs) {
  const out = []; let cluster = []; let clusterEnd = -1;
  const flush = () => {
    const lanes = [];
    cluster.forEach((ev) => {
      let lane = lanes.findIndex((end) => end <= ev.start);
      if (lane === -1) { lane = lanes.length; lanes.push(0); }
      lanes[lane] = ev.start + ev.duration;
      out.push({ ev, lane });
    });
    out.slice(out.length - cluster.length).forEach((o) => { o.lanes = lanes.length; });
    cluster = []; clusterEnd = -1;
  };
  evs.forEach((ev) => {
    if (cluster.length && ev.start >= clusterEnd) flush();
    cluster.push(ev); clusterEnd = Math.max(clusterEnd, ev.start + ev.duration);
  });
  if (cluster.length) flush();
  return out;
}

/* ---------- client history ---------- */

/** Date of the client's last attended session (logs, or the last one before Kinetic). */
export function lastSeen(clientId) {
  return memo(`ls:${clientId}`, () => {
    let last = null;
    (logIndex().byClient.get(clientId) || []).forEach((l) => { if (l.status === 'attended' && (!last || l.date > last)) last = l.date; });
    packagesOf(clientId).forEach((p) => { if (p.lastBefore && (!last || p.lastBefore > last)) last = p.lastBefore; });
    return last;
  });
}

/**
 * Everything for one client from `from` (YYYY-MM-DD, or null = all) up to now, newest first:
 *  { kind: 'log', log, date }            a logged session
 *  { kind: 'open', ev, date }            a booked session that ended and was never logged
 *  { kind: 'pkg', pkg, date }            a package started that day
 */
export function clientHistory(clientId, from) {
  const t = today(); const now = nowMin();
  const paused = !!db.clients.get(clientId)?.paused;
  const logs = (logIndex().byClient.get(clientId) || []).filter((l) => !from || l.date >= from);
  const rows = logs.map((l) => ({ kind: 'log', log: l, date: l.date, start: l.eventId ? db.events.get(l.eventId)?.start ?? 0 : 0 }));
  const evs = all('events').filter((e) => isTraining(e) && regulars(e).includes(clientId));
  // Before the schedule was entered, suggest the same weekly slots from the day after the last session on paper.
  const pk = activePackage(clientId);
  const sugFrom = !paused && pk?.lastBefore ? addDays(pk.lastBefore, 1) : null;
  const starts = evs.map((e) => (e.recurring ? e.startDate : e.date)).filter(Boolean);
  if (sugFrom) starts.push(sugFrom);
  starts.sort();
  let d = from && (!starts[0] || from > starts[0]) ? from : starts[0];
  for (let i = 0; !paused && d && d <= t && i < 1500; i++, d = addDays(d, 1)) {
    if (isFriday(d)) continue;
    evs.forEach((ev) => {
      let guess = false;
      if (!occursOn(ev, d)) {
        if (!(sugFrom && ev.recurring && d >= sugFrom && ev.startDate && d < ev.startDate && colOf(d) === ev.day)) return;
        guess = true;
      }
      if (d === t && ev.start + ev.duration > now) return;
      if (clientSlotLog(clientId, ev.id, d)) return;
      rows.push({ kind: 'open', ev, date: d, start: ev.start, guess });
    });
  }
  packagesOf(clientId).forEach((p) => { if (p.startDate && (!from || p.startDate >= from)) rows.push({ kind: 'pkg', pkg: p, date: p.startDate, start: -1 }); });
  return rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.start - a.start));
}
