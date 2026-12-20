// mvmt tracking — made-up sample data for the preview page only (loaded when window.MVMT_DEMO is set).
// Dates are worked out from today, so the preview always looks "live".

import { uid, today, addDays, weekStartOf } from './util.js';

export function seedDemo(commit) {
  const t = today();
  const ws = weekStartOf(t);          // this coaching week's Saturday
  const last = addDays(ws, -7);       // last week's Saturday
  const start = addDays(ws, -42);     // series began six weeks ago
  const now = Date.now();
  let n = 0;
  const stamp = () => now - 1e6 + (n += 1);
  const ops = [];
  const put = (coll, obj) => { ops.push({ put: coll, obj }); return obj; };

  const client = (name, type) => put('clients', { id: uid(), name, type, active: true, createdAt: stamp() });
  const pack = (c, size, paid) => put('packages', { id: uid(), clientId: c.id, type: c.type, size, paid, datePaid: paid ? addDays(start, 1) : null, status: 'active', startDate: start, createdAt: stamp() });
  const ev = (o) => put('events', { id: uid(), recurring: true, startDate: start, skips: [], title: '', note: '', attendees: [], clientId: null, createdAt: stamp(), ...o });
  const log = (c, p, e, slotDate, status, date = slotDate) => put('logs', { id: uid(), clientId: c.id, packageId: p.id, eventId: e ? e.id : null, slotDate: e ? slotDate : null, date, status, createdAt: stamp() });
  const history = (c, p, count, status = 'attended') => {
    for (let i = 0; i < count; i++) log(c, p, null, addDays(start, i * 3), status);
  };

  // 1-on-1 clients
  const faisal = client('Faisal Rahman', 'pt'); const pf = pack(faisal, 12, true);
  const nadia = client('Nadia Karim', 'pt'); const pn = pack(nadia, 16, true);
  const omar = client('Omar Saleh', 'pt'); const po = pack(omar, 8, false);
  const layla = client('Layla Hassan', 'pt'); const pl = pack(layla, 4, true);
  const yousef = client('Yousef Adel', 'pt'); pack(yousef, 8, false);
  // group clients
  const sara = client('Sara Mansour', 'group'); const ps = pack(sara, 8, true);
  const huda = client('Huda Ali', 'group'); const ph = pack(huda, 8, true);
  const reem = client('Reem Tariq', 'group'); const pr = pack(reem, 4, true);

  // weekly slots (day: 0 Sat … 5 Thu; start in minutes)
  const fSun = ev({ category: 'pt', clientId: faisal.id, day: 1, start: 7 * 60 + 45, duration: 60 });
  ev({ category: 'pt', clientId: faisal.id, day: 4, start: 7 * 60 + 45, duration: 60 });
  const nSat = ev({ category: 'pt', clientId: nadia.id, day: 0, start: 10 * 60, duration: 60 });
  const nMon = ev({ category: 'pt', clientId: nadia.id, day: 2, start: 10 * 60, duration: 60 });
  ev({ category: 'pt', clientId: nadia.id, day: 4, start: 10 * 60, duration: 60 });
  ev({ category: 'pt', clientId: omar.id, day: 3, start: 7 * 60, duration: 45 });
  const lThu = ev({ category: 'pt', clientId: layla.id, day: 5, start: 16 * 60 + 15, duration: 60 });
  ev({ category: 'pt', clientId: yousef.id, day: 1, start: 17 * 60 + 30, duration: 45 });
  const gMon = ev({ category: 'group', title: 'Strength Class', attendees: [sara.id, huda.id, reem.id], day: 2, start: 18 * 60, duration: 60 });
  ev({ category: 'group', title: 'Strength Class', attendees: [sara.id, huda.id, reem.id], day: 4, start: 18 * 60, duration: 60 });
  ev({ category: 'work', title: 'Program Review & Admin', note: 'Office / Zoom', day: 2, start: 12 * 60, duration: 60 });
  ev({ category: 'personal', title: 'Own Workout & Mobility', day: 4, start: 13 * 60, duration: 75 });
  ev({ category: 'work', title: 'New client assessment', note: 'Studio', recurring: false, date: addDays(ws, 5), start: 9 * 60 + 30, duration: 60 });

  // session history → Faisal 1 left, Omar 0 left (finished), Nadia mid-package, Reem 1 left
  history(faisal, pf, 10); log(faisal, pf, fSun, addDays(last, 1), 'attended');
  history(nadia, pn, 8);
  log(nadia, pn, nSat, last, 'resched');
  log(nadia, pn, nMon, addDays(last, 2), 'attended');
  // Nadia's Wednesday last week is left unlogged → shows as PENDING (dashed)
  history(omar, po, 7); log(omar, po, null, addDays(last, 3), 'late');
  log(layla, pl, lThu, addDays(last, 5), 'attended');
  history(sara, ps, 3); history(huda, ph, 2); history(reem, pr, 2);
  log(sara, ps, gMon, addDays(last, 2), 'attended');
  log(huda, ph, gMon, addDays(last, 2), 'late');
  log(reem, pr, gMon, addDays(last, 2), 'attended');

  commit(ops);
}
