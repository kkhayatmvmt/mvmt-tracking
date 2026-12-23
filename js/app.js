// mvmt tracking — UI. Plain ES modules, no build step.

import { db, sync, auth, commit, all, onChange, startStore, snapshot, replaceAll } from './store.js';
import {
  CATS, STATUS, isTraining, clearCache, clientName, activeClients, packagesOf, activePackage, pkgStats,
  clientState, alertCounts, eventsOn, occState, regulars, teamOf, slotLogs, clientSlotLog, pendingInWeek,
  expectedLast, clientSlots, layoutDay, lastSeen, clientHistory,
} from './logic.js';
import {
  DAY_SHORT, DAY_FULL, START_MIN, END_MIN, SNAP, PACK_SIZES, DURATIONS, colOf, isFriday, addDays, today, nowMin,
  weekStartOf, weekDates, fmtTime, fmtRange, fmtDate, timeOptions, uid, esc, download, parse,
} from './util.js';
import { onlineUrl, sameClient } from './online.js';
import { CLIENT_COLORS, clientColor, nextColor, missingColorOps } from './colors.js';

const $ = (s, r = document) => r.querySelector(s);
// Some embedded previews block pop-up questions; the sample-data page skips them.
const ask = (msg) => { if (window.MVMT_DEMO) return true; try { return confirm(msg); } catch { return true; } };
const phoneMQ = matchMedia('(max-width: 767px)');
const isPhone = () => phoneMQ.matches;

const firstDay = () => (isFriday(today()) ? addDays(today(), 1) : today());
const ui = {
  view: 'schedule',
  weekStart: weekStartOf(today()),
  selDate: firstDay(),
  phoneWeek: false,
  filter: 'all',
  search: '',
  sheets: [],          // stack of { kind, S }
  scrollToNow: true,
};

/* =========================================================
   Rendering
   ========================================================= */

let filling = false;
function fillColors() {
  if (filling) return;
  const ops = missingColorOps(all('clients'));
  if (!ops.length) return;
  filling = true;
  queueMicrotask(() => { commit(ops); filling = false; });
}

function render() {
  clearCache();
  document.body.classList.toggle('is-phone', isPhone());
  const gated = sync.mode === 'cloud' && (sync.state === 'signedout' || (sync.state === 'loading' && !sync.user));
  document.body.classList.toggle('gated', gated);
  if (!gated && sync.state !== 'loading') fillColors();
  renderTop();
  const main = $('#view');
  const keep = main.scrollTop;
  const gs = $('#gridScroll');
  const keepGrid = gs ? gs.scrollTop : 0;
  if (gated) main.innerHTML = sync.state === 'signedout' ? signInView() : `<div class="center muted">Loading…</div>`;
  else main.innerHTML = ui.view === 'schedule' ? scheduleView() : clientsView();
  main.scrollTop = keep;
  const ngs = $('#gridScroll');
  if (ngs) {
    ngs.scrollTop = keepGrid;
    if (ui.scrollToNow) {
      ui.scrollToNow = false;
      const m = Math.max(START_MIN, Math.min(nowMin(), END_MIN) - 60);
      ngs.scrollTop = (m - START_MIN) * ppm();
    }
  }
  renderBottomNav();
  renderSheet();
}

/* Line icons (24×24, stroke = currentColor). */
const ICON = {
  cal: '<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4M7.5 13.5h.01M12 13.5h.01M16.5 13.5h.01M7.5 17h.01M12 17h.01"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.1 6.5 5.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.8c1.6.8 2.7 2.6 3 5.2"/>',
  bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  db: '<ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  left: '<path d="M15 6l-6 6 6 6"/>',
  right: '<path d="M9 6l6 6-6 6"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
};
const icon = (n, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;

const BRAND = `<span class="logo"><svg viewBox="82.6 135.4 35.5 21.2" aria-hidden="true"><path fill="currentColor" d="M98.685 155.824L98.685 145.964C98.685 142.998 97.504 141.010 95.143 140.000C94.368 139.658 93.535 139.488 92.643 139.488C91.750 139.488 90.917 139.658 90.143 140.000C87.768 141.010 86.581 142.998 86.581 145.964L86.581 155.824L83.333 155.824L83.333 145.964C83.333 143.746 83.865 141.837 84.928 140.236C85.898 138.780 87.210 137.697 88.864 136.989C90.058 136.477 91.317 136.221 92.643 136.221C93.968 136.221 95.227 136.477 96.422 136.989C98.062 137.684 99.361 138.753 100.319 140.197C101.289 138.753 102.595 137.684 104.235 136.989C105.429 136.477 106.689 136.221 108.014 136.221C109.326 136.221 110.586 136.477 111.793 136.989C113.446 137.697 114.758 138.780 115.729 140.236C116.792 141.837 117.324 143.746 117.324 145.964L117.324 155.824L114.057 155.824L114.057 145.964C114.057 142.998 112.875 141.010 110.514 140.000C109.727 139.658 108.893 139.488 108.014 139.488C107.122 139.488 106.282 139.658 105.495 140.000C103.133 141.010 101.952 142.998 101.952 145.964L101.952 155.824Z"/></svg></span><span class="brand-name"><svg class="wordmark" viewBox="83.333 127.344 117.5 28.48" role="img" aria-label="mvmt"><path fill="currentColor" d="M98.685 155.824L98.685 145.964C98.685 142.998 97.504 141.010 95.143 140.000C94.368 139.658 93.535 139.488 92.643 139.488C91.750 139.488 90.917 139.658 90.143 140.000C87.768 141.010 86.581 142.998 86.581 145.964L86.581 155.824L83.333 155.824L83.333 145.964C83.333 143.746 83.865 141.837 84.928 140.236C85.898 138.780 87.210 137.697 88.864 136.989C90.058 136.477 91.317 136.221 92.643 136.221C93.968 136.221 95.227 136.477 96.422 136.989C98.062 137.684 99.361 138.753 100.319 140.197C101.289 138.753 102.595 137.684 104.235 136.989C105.429 136.477 106.689 136.221 108.014 136.221C109.326 136.221 110.586 136.477 111.793 136.989C113.446 137.697 114.758 138.780 115.729 140.236C116.792 141.837 117.324 143.746 117.324 145.964L117.324 155.824L114.057 155.824L114.057 145.964C114.057 142.998 112.875 141.010 110.514 140.000C109.727 139.658 108.893 139.488 108.014 139.488C107.122 139.488 106.282 139.658 105.495 140.000C103.133 141.010 101.952 142.998 101.952 145.964L101.952 155.824ZM123.917 136.221L132.026 152.556L140.096 136.221L143.736 136.221L134.919 154.072C134.644 154.623 134.237 155.056 133.699 155.371C133.187 155.673 132.629 155.824 132.026 155.824C131.422 155.824 130.865 155.673 130.353 155.371C129.815 155.056 129.408 154.623 129.133 154.072L120.276 136.221ZM162.041 155.824L162.041 145.964C162.041 142.998 160.859 141.010 158.498 140.000C157.724 139.658 156.891 139.488 155.998 139.488C155.106 139.488 154.272 139.658 153.499 140.000C151.124 141.010 149.937 142.998 149.937 145.964L149.937 155.824L146.688 155.824L146.688 145.964C146.688 143.746 147.221 141.837 148.283 140.236C149.254 138.780 150.566 137.697 152.220 136.989C153.413 136.477 154.673 136.221 155.998 136.221C157.323 136.221 158.583 136.477 159.777 136.989C161.417 137.684 162.717 138.753 163.674 140.197C164.645 138.753 165.951 137.684 167.591 136.989C168.785 136.477 170.045 136.221 171.370 136.221C172.682 136.221 173.941 136.477 175.148 136.989C176.802 137.697 178.114 138.780 179.085 140.236C180.147 141.837 180.680 143.746 180.680 145.964L180.680 155.824L177.412 155.824L177.412 145.964C177.412 142.998 176.231 141.010 173.869 140.000C173.082 139.658 172.249 139.488 171.370 139.488C170.478 139.488 169.638 139.658 168.851 140.000C166.488 141.010 165.308 142.998 165.308 145.964L165.308 155.824ZM189.438 127.344L189.438 136.220L198.571 136.220L198.571 139.448L189.438 139.448L189.438 146.002C189.438 147.918 189.851 149.447 190.678 150.588C191.137 151.231 191.714 151.716 192.410 152.044C193.065 152.372 193.774 152.536 194.536 152.536C195.047 152.536 195.578 152.464 196.130 152.320C196.995 152.097 197.927 151.592 198.923 150.805L200.834 153.461C199.325 154.603 197.849 155.319 196.405 155.607C195.736 155.751 195.085 155.823 194.457 155.823C193.222 155.823 192.076 155.541 191.012 154.977C189.804 154.400 188.815 153.567 188.041 152.478C186.806 150.772 186.190 148.614 186.190 146.002L186.190 127.344Z"/></svg><span class="brand-sub">tracking</span></span>`;

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const md = (s) => { const d = parse(s); return `${MON[d.getMonth()]} ${d.getDate()}`; };

function renderTop() {
  const { one, zero } = alertCounts();
  const st = { demo: 'Sample data', local: 'Local Only', loading: 'Connecting', synced: 'Cloud Synced', saving: 'Saving', offline: 'Offline', signedout: 'Signed Out' }[sync.state];
  const dark = document.documentElement.dataset.theme === 'dark';
  const f = ui.view === 'clients' ? ui.filter : '';
  $('#top').innerHTML = `
    <div class="brand">${BRAND}</div>
    <nav class="tabs">
      <button class="${ui.view === 'schedule' ? 'on' : ''}" data-act="view" data-v="schedule">${icon('cal')}Schedule</button>
      <button class="${ui.view === 'clients' ? 'on' : ''}" data-act="view" data-v="clients">${icon('users')}Clients</button>
    </nav>
    <div class="alerts">
      <button class="apill apill-one ${one ? '' : 'is-empty'} ${f === 'one' ? 'on' : ''}" data-act="alertPill" data-f="one" title="1 session left — remind at next session">
        ${icon('bell')}<span>1 Left:</span><b>${one}</b></button>
      <button class="apill apill-zero ${zero ? '' : 'is-empty'} ${f === 'zero' ? 'on' : ''}" data-act="alertPill" data-f="zero" title="0 left — finished, renewal due">
        ${icon('alert')}<span>0 Left:</span><b>${zero}</b></button>
    </div>
    <div class="top-right">
      <button class="sync s-${sync.state}" data-act="openSync" title="Sync & data"><i></i><span>${st}</span></button>
      <button class="icon-btn" data-act="theme" title="Light / dark" aria-label="Toggle dark mode">${icon(dark ? 'sun' : 'moon')}</button>
      <button class="icon-btn" data-act="openSync" title="Backup & export" aria-label="Backup and export">${icon('db')}</button>
      <button class="add-btn" data-act="add">${icon('plus')}<span>ADD</span></button>
    </div>`;
}

function renderBottomNav() {
  $('#bottom').innerHTML = `
    <button class="${ui.view === 'schedule' ? 'on' : ''}" data-act="view" data-v="schedule">${icon('cal')}Schedule</button>
    <button class="${ui.view === 'clients' ? 'on' : ''}" data-act="view" data-v="clients">${icon('users')}Clients</button>`;
}

/* ---------------- Sign in ---------------- */

function signInView() {
  return `
  <div class="signin card-panel">
    <div class="brand brand-lg">${BRAND}</div>
    <p class="muted">Sign in once on each device. Your schedule and packages then stay in sync.</p>
    <form id="signinForm" autocomplete="on">
      <label class="lbl">Email<input type="email" id="siEmail" autocomplete="username" required></label>
      <label class="lbl">Password<input type="password" id="siPass" autocomplete="current-password" minlength="6" required></label>
      <div class="row2">
        <button type="submit" class="btn btn-ink" data-mode="in">Sign in</button>
        <button type="button" class="btn" data-act="siCreate">Create account</button>
      </div>
    </form>
    <button class="btn btn-wide" data-act="siGoogle">Continue with Google</button>
    <button class="link" data-act="siReset">Forgot password?</button>
    ${sync.error ? `<p class="err">${esc(sync.error)}</p>` : ''}
    <p class="hint">On the home-screen app, email + password is the most reliable sign-in.</p>
  </div>`;
}

/* ---------------- Schedule ---------------- */

const ppm = () => (isPhone() ? 1.6 : 1.55); // pixels per minute (60 min ≈ 93 px)

const LEGEND = [['conic-gradient(#114A39 0 25%, #8F3F1F 0 50%, #4E6E96 0 75%, #9C7420 0)', 'Clients'], ['var(--c-group)', 'Group'], ['var(--c-work)', 'Meeting'], ['var(--c-personal)', 'Personal'], ['var(--c-one)', '1 Left', 'one'], ['var(--c-zero)', '0 Left', 'zero']];

function scheduleView() {
  const dates = weekDates(ui.weekStart);
  const t = today();
  const pend = pendingInWeek(dates.filter((d) => d <= t));
  const phone = isPhone();
  const year = parse(dates[5]).getFullYear();
  const title = phone ? `${md(dates[0])} – ${md(dates[5])}` : `${md(dates[0])} – ${md(dates[5])}, ${year}`;
  const legend = phone ? '' : `<div class="legend">${LEGEND.map(([c, l, k]) => `<span class="${k ? `lg-${k}` : ''}"><i style="background:${c}"></i>${l}</span>`).join('')}</div>`;
  const sub = `
    <div class="schedbar card-panel">
      <div class="navgroup">
        <button data-act="week" data-d="-7" aria-label="Previous week">${icon('left')}</button>
        <button class="today-btn ${ui.weekStart === weekStartOf(t) ? 'is-now' : ''}" data-act="thisWeek">TODAY</button>
        <button data-act="week" data-d="7" aria-label="Next week">${icon('right')}</button>
      </div>
      <div class="sb-title"><h1>${title}</h1><div class="sb-sub">6:30 AM – 8:00 PM • Friday Off</div></div>
      <div class="sb-right">
        ${pend.length ? `<button class="pend-chip" data-act="openPending">${icon('clock')}${pend.length} to log</button>` : ''}
        ${legend}
        ${phone ? `<div class="seg seg-sm">
            <button class="${!ui.phoneWeek ? 'on' : ''}" data-act="phoneWeek" data-v="0">Day</button>
            <button class="${ui.phoneWeek ? 'on' : ''}" data-act="phoneWeek" data-v="1">Week</button></div>` : ''}
      </div>
    </div>`;
  if (!phone) return `<section class="sched">${sub}${timeline(dates)}</section>`;
  if (ui.phoneWeek) return `<section class="sched">${sub}<div class="grid-card"><div class="grid-scroll" id="agendaScroll">${agenda(dates)}</div></div></section>`;
  const sel = dates.includes(ui.selDate) ? ui.selDate : dates[0];
  const pills = dates.map((d, i) => `
      <button class="daypill ${d === sel ? 'on' : ''} ${d === t ? 'is-today' : ''}" data-act="selDay" data-date="${d}">
        <span>${DAY_SHORT[i]}</span><b>${parse(d).getDate()}</b>${pendingInWeek([d]).length && d <= t ? '<i class="dot-pending"></i>' : ''}</button>`).join('');
  return `<section class="sched">${sub}<div class="daypills">${pills}</div>${timeline([sel])}</section>`;
}

function timeline(dates) {
  const H = (END_MIN - START_MIN) * ppm();
  const t = today();
  const head = `<div class="grid-head"><div class="gh-time">TIME</div>${dates.map((d) => `
      <div class="dh ${d === t ? 'is-today' : ''}"><b>${DAY_FULL[colOf(d)].slice(0, 3).toUpperCase()}</b><span>${md(d)}${d === t ? ' · Today' : ''}</span></div>`).join('')}</div>`;
  let labels = '';
  for (let m = START_MIN; m <= END_MIN; m += 30) {
    labels += `<div class="tl ${m % 60 ? 'half' : ''}" style="top:${(m - START_MIN) * ppm()}px">${fmtTime(m)}</div>`;
  }
  let lines = '';
  for (let m = START_MIN; m <= END_MIN; m += 30) {
    lines += `<div class="hl ${m % 60 === 0 ? 'hour' : 'half'}" style="top:${(m - START_MIN) * ppm()}px"></div>`;
  }
  const cols = dates.map((d) => {
    const blocks = layoutDay(eventsOn(d)).map((o) => blockHtml(o.ev, d, o.lane, o.lanes)).join('');
    const n = nowMin();
    const now = d === t && n >= START_MIN && n <= END_MIN ? `<div class="nowline" style="top:${(n - START_MIN) * ppm()}px"></div>` : '';
    return `<div class="col ${d === t ? 'is-today' : ''}" data-act="slot" data-date="${d}">${lines}${blocks}${now}</div>`;
  }).join('');
  return `<div class="grid-card"><div class="grid-scroll" id="gridScroll"><div class="grid cols-${dates.length}">${head}
    <div class="grid-body" style="height:${H + 12}px"><div class="gutter">${labels}</div>${cols}</div></div></div></div>`;
}

/**
 * Everything a block / agenda row shows:
 *  color   – category colour, overridden by amber (1 left) / red-orange (0 left, late cancel)
 *  badge   – top-right: session number "4/12" for clients, category for calendar blocks
 *  foot    – bottom-left line (category or alert)
 *  status  – bottom-right status chip { text, kind }
 */
function occLook(ev, date) {
  const state = occState(ev, date);
  let color = CATS[ev.category].color;
  let title = ev.title || CATS[ev.category].short;
  let badge = null; let foot = ev.note || CATS[ev.category].short; let status = null; let alert = '';
  if (ev.category === 'pt') {
    title = clientName(ev.clientId);
    color = clientColor(db.clients.get(ev.clientId));
    const cs = clientState(ev.clientId);
    const log = clientSlotLog(ev.clientId, ev.id, date);
    if (log) {
      const pk = db.packages.get(log.packageId);
      const seq = pk ? pkgStats(pk).seq.get(log.id) : null;
      if (seq) badge = pk.yearly ? `#${seq}` : `${seq}/${pk.size}`;
      status = { text: { attended: '✓ Attended', late: 'Late Cancel', resched: 'Resched', coach: 'Coach cancel' }[log.status], kind: log.status };
      if (log.status === 'late') color = 'var(--c-zero)';
    } else {
      if (cs.pkg) badge = cs.pkg.yearly ? `#${cs.stats.used + 1}` : `${Math.min(cs.stats.used + 1, cs.pkg.size)}/${cs.pkg.size}`;
      if (cs.alert === 'one') { alert = 'one'; foot = cs.pkg.yearly ? '⚠ YEAR ENDING • TALK RENEWAL' : '⚠ 1 LEFT • TELL FINISHING'; }
      if (cs.alert === 'zero') { alert = 'zero'; foot = cs.pkg.yearly ? '⚠ YEAR ENDED • RENEWAL DUE' : '⚠ 0 LEFT • RENEWAL DUE'; badge = 'DONE'; }
      if (cs.alert === 'none') foot = 'No package';
      if (state === 'pending') status = { text: 'PENDING', kind: 'pending' };
    }
  } else if (ev.category === 'group') {
    const logs = slotLogs(ev.id, date);
    const flagged = regulars(ev).filter((c) => ['one', 'zero'].includes(clientState(c).alert)).length;
    badge = `${regulars(ev).length} reg`;
    foot = ev.note || (flagged ? `⚠ ${flagged} ALERT${flagged > 1 ? 'S' : ''}` : 'Group');
    if (flagged) alert = 'flag';
    if (logs.length) {
      const att = logs.filter((l) => l.status === 'attended').length;
      status = state === 'late' ? { text: 'Late Cancel', kind: 'late' } : { text: `✓ ${att} in`, kind: 'attended' };
    } else if (state === 'pending') status = { text: 'PENDING', kind: 'pending' };
    if (state === 'late') color = 'var(--c-zero)';
    if (regulars(ev).length === 1) { // one group, one package: show its count like a client
      const gid = regulars(ev)[0]; const cs = clientState(gid); const log = logs.find((l) => l.clientId === gid);
      const pk = log ? db.packages.get(log.packageId) : cs.pkg;
      const seq = !pk ? null : log ? pkgStats(pk).seq.get(log.id) : cs.stats.used + 1;
      badge = !seq ? '' : pk.yearly ? `#${seq}` : `${log ? seq : Math.min(seq, pk.size)}/${pk.size}`;
      if (log?.status === 'attended') status = { text: log.people?.length ? `✓ ${log.people.length} in` : '✓ Attended', kind: 'attended' };
      if (!log) {
        alert = cs.alert === 'one' || cs.alert === 'zero' ? cs.alert : '';
        foot = cs.alert === 'one' ? (cs.pkg.yearly ? '⚠ YEAR ENDING • TALK RENEWAL' : '⚠ 1 LEFT • TELL FINISHING')
          : cs.alert === 'zero' ? (cs.pkg.yearly ? '⚠ YEAR ENDED • RENEWAL DUE' : '⚠ 0 LEFT • RENEWAL DUE')
            : ev.note || (cs.alert === 'none' ? 'No package' : 'Group');
      } else { alert = ''; foot = ev.note || 'Group'; }
    }
  } else {
    badge = ev.category === 'work' ? 'MEETING' : 'PERSONAL';
    foot = ev.note || '';
  }
  return { state, color, title, badge, foot, status, alert };
}

function blockHtml(ev, date, lane, lanes) {
  const L = occLook(ev, date);
  const top = (ev.start - START_MIN) * ppm() + 2;
  const h = Math.max(ev.duration * ppm() - 5, 20);
  const size = ev.duration <= 30 ? 'xs' : ev.duration <= 45 ? 'sm' : '';
  const solidBadge = !isTraining(ev);
  return `<button class="blk st-${L.state} cat-${ev.category} ${L.alert ? `al-${L.alert}` : ''} ${size}" data-act="occ" data-id="${ev.id}" data-date="${date}"
      style="--c:${L.color};top:${top}px;height:${h}px;left:calc(${(lane / lanes) * 100}% + 5px);width:calc(${100 / lanes}% - 10px)">
      <span class="b-row"><span class="bt">${fmtTime(ev.start)}</span>${L.badge ? `<span class="badge ${solidBadge ? 'badge-cat' : ''}">${esc(L.badge)}</span>` : ''}</span>
      <span class="b-row b-name"><span class="bn">${esc(L.title)}</span>${L.status ? `<span class="stat stat-${L.status.kind}">${esc(L.status.text)}</span>` : ''}</span>
      <span class="b-foot"><span class="bf">${esc(L.foot)}</span></span>
    </button>`;
}

function agenda(dates) {
  const t = today();
  return `<div class="agenda">${dates.map((d, i) => {
    const evs = eventsOn(d);
    const rows = evs.length ? evs.map((ev) => {
      const L = occLook(ev, d);
      return `<button class="arow st-${L.state} cat-${ev.category} ${L.alert ? `al-${L.alert}` : ''}" style="--c:${L.color}" data-act="occ" data-id="${ev.id}" data-date="${d}">
        <span class="at">${fmtTime(ev.start, true)}<small>${ev.start >= 720 ? 'PM' : 'AM'} · ${ev.duration}m</small></span>
        <span class="an">${esc(L.title)}<small>${esc(L.foot)}</small></span>
        <span class="as">${L.badge ? `<span class="badge ${isTraining(ev) ? '' : 'badge-cat'}">${esc(L.badge)}</span>` : ''}${L.status ? `<span class="stat stat-${L.status.kind}">${esc(L.status.text)}</span>` : ''}</span></button>`;
    }).join('') : '<div class="aempty">Nothing booked</div>';
    return `<div class="aday ${d === t ? 'is-today' : ''}"><div class="ah" data-act="selDay" data-date="${d}">
      <b>${DAY_SHORT[i].toUpperCase()}</b> ${md(d)}${d === t ? ' · Today' : ''}</div>${rows}</div>`;
  }).join('')}</div>`;
}

/* ---------------- Clients ---------------- */

const ALERT_RANK = { zero: 0, one: 1, ok: 2, none: 3 };

function clientsView() {
  const f = ui.filter;
  const chips = [['all', 'All'], ['one', '1 Left'], ['zero', '0 Left'], ['unpaid', 'Unpaid'], ['pt', '1-on-1'], ['group', 'Group'], ['archived', 'Archived']]
    .map(([k, l]) => `<button class="chip ${f === k ? 'on' : ''} ${k === 'one' ? 'chip-one' : k === 'zero' ? 'chip-zero' : ''}" data-act="filter" data-f="${k}">${l}</button>`).join('');
  return `<section class="clients">
    <div class="subbar">
      <input class="search" id="search" type="search" placeholder="Search clients" value="${esc(ui.search)}" autocomplete="off">
      <button class="btn btn-ink" data-act="newClient">+ Client</button>
    </div>
    <div class="chips">${chips}</div>
    <div class="cards" id="cards">${clientCards()}</div>
  </section>`;
}

function clientCards() {
  const f = ui.filter; const q = ui.search.trim().toLowerCase();
  const list = all('clients').filter((c) => {
    if (f === 'archived') return c.active === false;
    if (c.active === false) return false;
    const s = clientState(c.id);
    if (f === 'one') return s.alert === 'one';
    if (f === 'zero') return s.alert === 'zero';
    if (f === 'unpaid') return s.pkg && !s.pkg.paid;
    if (f === 'pt' || f === 'group') return c.type === f;
    return true;
  }).filter((c) => !q || c.name.toLowerCase().includes(q))
    .sort((a, b) => ALERT_RANK[clientState(a.id).alert] - ALERT_RANK[clientState(b.id).alert] || a.name.localeCompare(b.name));
  if (!list.length) {
    return `<div class="empty">${all('clients').length ? 'No clients match.' : 'No clients yet. Tap <b>+ Client</b> to add your first one.'}</div>`;
  }
  return list.map(cardHtml).join('');
}

function cardHtml(c) {
  const s = clientState(c.id);
  const typeLabel = c.type === 'group' ? 'Group' : '1-on-1';
  let count = '<span class="c-none">No active package</span>'; let meta = typeLabel;
  let foot = '';
  if (s.pkg) {
    const left = s.left;
    const leftTxt = s.pkg.yearly ? (s.pkg.endDate ? `${s.stats.daysLeft < 0 ? 'ENDED' : 'ENDS'} ${fmtDate(s.pkg.endDate).toUpperCase()}` : 'YEARLY') : left < 0 ? `OVER BY ${-left}` : `${left} LEFT`;
    meta = `${s.pkg.type === 'group' ? 'Group' : '1-on-1'} · ${packName(s.pkg)}`;
    count = `<b>${s.stats.used}</b><span>${s.pkg.yearly ? ' sessions' : `/${s.pkg.size}`}</span><em class="tag">${leftTxt}</em>`;
    const paid = s.pkg.paid ? `Paid ${fmtDate(s.pkg.datePaid)}` : `<span class="${s.unpaidFlag ? 'flag' : 'muted'}">${s.unpaidFlag ? '⚑ Unpaid' : 'Unpaid'}</span>`;
    const el = expectedLast(c.id);
    const last = !el ? '' : el.yearly ? (el.date ? `${el.finished ? 'Ended' : 'Ends'} ${fmtDate(el.date, { year: true })}` : '') : el.finished ? `Finished ${fmtDate(el.date)}` : el.noSlots ? 'No weekly slot' : el.date ? `Last ≈ ${fmtDate(el.date, { weekday: true })}` : '';
    foot = `<div class="c-foot"><span>${paid}</span><span>${last}</span></div>`;
  }
  const seen = lastSeen(c.id); const quietDays = seen ? daysAgo(seen) : 0;
  if (c.paused) foot += `<div class="c-paused">⏸ Paused${c.pausedAt ? ` since ${fmtDate(c.pausedAt)}` : ''}</div>`;
  else if (quietDays >= 10 && (s.pkg ? (s.pkg.yearly ? s.alert !== 'zero' : s.left > 0) : clientSlots(c.id).length)) foot += `<div class="c-quiet">No session in ${quietDays} days</div>`;
  const banner = s.alert === 'one' ? `<div class="c-banner">${s.pkg.yearly ? 'Year ends soon — talk renewal' : 'Remind at next session — package finishing'}</div>`
    : s.alert === 'zero' ? `<div class="c-banner">${s.pkg.yearly ? 'Year ended' : 'Finished'} · Renewal due</div>` : '';
  return `<button class="card a-${s.alert}" data-act="openClient" data-id="${c.id}">
    <div class="c-top"><span class="c-name"><i class="c-dot" style="background:${clientColor(c)}"></i>${esc(c.name)}${onlineUrl(c) ? ' <span class="c-online-dot" title="Has an online profile">↗</span>' : ''}</span><span class="c-meta">${meta}</span></div>
    ${membersLine(c) ? `<div class="c-people">${esc(membersLine(c))}</div>` : ''}
    <div class="c-count">${count}</div>${foot}${banner}</button>`;
}

/* =========================================================
   Sheets (bottom action sheets / modals)
   ========================================================= */

const SHEETS = {};
function openSheet(kind, S = {}) { ui.sheets.push({ kind, S }); renderSheet(true); }
function closeSheet(all = false) {
  if (all) ui.sheets = []; else ui.sheets.pop();
  renderSheet(true);
}
const topSheet = () => ui.sheets[ui.sheets.length - 1];

function renderSheet(fresh = false) {
  clearCache();
  const root = $('#sheet-root');
  const top = topSheet();
  if (!top) { root.innerHTML = ''; root.className = ''; document.body.classList.remove('sheet-open'); return; }
  const def = SHEETS[top.kind];
  const body = root.querySelector('.sheet-body');
  const keep = body && !fresh ? body.scrollTop : 0;
  // Don't wipe a field the user is typing in; re-render on the next change instead.
  if (!fresh && root.contains(document.activeElement) && document.activeElement.matches('input[type=text],input[type=email],input[type=search],textarea')) return;
  const html = def.render(top.S);
  // Same sheet still open: only swap the contents if they changed (keeps taps reliable).
  if (!fresh && body && root.dataset.kind === top.kind) {
    if (body._html !== html) { body.innerHTML = html; body._html = html; body.scrollTop = keep; }
    return;
  }
  root.className = 'open';
  root.dataset.kind = top.kind;
  document.body.classList.add('sheet-open');
  root.innerHTML = `<div class="backdrop" data-act="closeSheet"></div>
    <div class="sheet ${def.wide ? 'wide' : ''}" role="dialog" aria-modal="true">
      <div class="grab"></div>
      <div class="sheet-body"></div>
    </div>`;
  const nb = root.querySelector('.sheet-body');
  nb.innerHTML = html; nb._html = html;
}

const backBtn = () => (ui.sheets.length > 1 ? '<button class="sh-x" data-act="closeSheet" aria-label="Back">‹</button>' : '<button class="sh-x" data-act="closeSheet" aria-label="Close">✕</button>');
const head = (title, sub = '') => `<div class="sh-head">${backBtn()}<div><h2>${title}</h2>${sub ? `<div class="sh-sub">${sub}</div>` : ''}</div></div>`;

/* ---------- Log: 1-on-1 ---------- */
SHEETS.logPT = {
  render(S) {
    const ev = db.events.get(S.eventId);
    if (!ev) return head('Booking removed');
    const c = db.clients.get(ev.clientId);
    const cs = clientState(ev.clientId);
    const log = clientSlotLog(ev.clientId, ev.id, S.date);
    const pkgLine = cs.pkg ? `${cs.pkg.type === 'group' ? 'Group' : '1-on-1'} · ${packName(cs.pkg)} · ${cs.pkg.yearly ? `${cs.stats.used} sessions` : `${cs.stats.used}/${cs.pkg.size} used`}` : 'No active package';
    let info = '';
    if (log) {
      const pk = db.packages.get(log.packageId);
      const seq = pk ? pkgStats(pk).seq.get(log.id) : null;
      info = `<div class="logged s-${log.status}">Logged: <b>${STATUS[log.status].label}</b>${seq ? ` · Session #${seq}${ofSize(pk)}` : ''} · ${fmtDate(log.date, { weekday: true })}
        <button class="link" data-act="removeSlotLog">Remove log</button></div>`;
    } else if (cs.pkg) {
      info = `<div class="nextseq">Next: <b>Session #${cs.stats.used + 1}${ofSize(cs.pkg)}</b></div>`;
    }
    const banner = alertBanner(cs);
    const noPkg = !cs.pkg && !log;
    return `${head(esc(c?.name || 'Client'), `${fmtDate(S.date, { weekday: true })} · ${fmtTime(ev.start)} · ${ev.duration} min`)}
      <div class="sh-meta">${pkgLine}</div>
      ${banner}${info}
      ${noPkg ? `<div class="banner banner-zero">No active package — add one to log sessions.</div>
        <button class="btn btn-ink btn-wide" data-act="newPackage" data-id="${ev.clientId}">+ New Package</button>` : ''}
      <label class="lbl lbl-inline lbl-date">Session date <input type="date" data-bind="logDate" value="${S.logDate}" max="${today()}"></label>
      <div class="logbtns">
        <button class="lb lb-att ${log?.status === 'attended' ? 'on' : ''}" data-act="logPT" data-s="attended" ${noPkg ? 'disabled' : ''}><i>✓</i>Attended</button>
        <button class="lb lb-late ${log?.status === 'late' ? 'on' : ''}" data-act="logPT" data-s="late" ${noPkg ? 'disabled' : ''}><i>✕</i>Late Cancel</button>
        <button class="lb lb-res ${log?.status === 'resched' ? 'on' : ''}" data-act="logPT" data-s="resched"><i>↻</i>Free Reschedule</button>
        <button class="lb lb-coach ${log?.status === 'coach' ? 'on' : ''}" data-act="logPT" data-s="coach"><i>⊘</i>Coach Cancel</button>
      </div>
      <div class="sh-foot">
        <button class="link" data-act="editOcc">Edit booking</button>
        <button class="link" data-act="openClient" data-id="${ev.clientId}">Open client</button>
      </div>`;
  },
};

function alertBanner(cs) {
  if (cs.pkg?.yearly) {
    if (cs.alert === 'one') return `<div class="banner banner-one">Year ends ${fmtDate(cs.pkg.endDate, { weekday: true })} — talk renewal.</div>`;
    if (cs.alert === 'zero') return `<div class="banner banner-zero">Year ended ${fmtDate(cs.pkg.endDate, { year: true })} · Renewal due</div>`;
    return '';
  }
  if (cs.alert === 'one') return '<div class="banner banner-one">1 session left — remind client at next session that package is finishing.</div>';
  if (cs.alert === 'zero') return `<div class="banner banner-zero">${cs.left < 0 ? `Over package by ${-cs.left} · ` : ''}Finished · Renewal due</div>`;
  return '';
}

/* ---------- Log: group class ---------- */
SHEETS.logGroup = {
  wide: true,
  render(S) {
    const ev = db.events.get(S.eventId);
    if (!ev) return head('Booking removed');
    const roster = groupRoster(ev, S);
    if (roster.length === 1) return teamLogView(ev, S, roster[0]);
    const others = activeClients('group').filter((c) => !roster.includes(c.id));
    const rows = roster.map((cid) => {
      const log = clientSlotLog(cid, ev.id, S.date);
      const cs = clientState(cid);
      const leftTxt = !cs.pkg ? 'no package' : cs.pkg.yearly ? 'yearly' : `${cs.left} left`;
      const isDrop = !regulars(ev).includes(cid);
      const pill = (s, l) => `<button class="${log?.status === s ? `on s-${s}` : ''}" data-act="groupSet" data-c="${cid}" data-s="${s}">${l}</button>`;
      return `<div class="grow a-${cs.alert}">
        <div class="gname">${esc(clientName(cid))}${isDrop ? ' <small>drop-in</small>' : ''}<small class="gleft">${leftTxt}</small></div>
        <div class="seg seg-4">${pill('attended', 'Attended')}${pill('late', 'Late Cancel')}${pill('resched', 'Reschedule')}${pill('coach', 'Coach cancel')}</div></div>`;
    }).join('') || '<div class="empty">No attendees yet. Add drop-ins below or edit the class.</div>';
    return `${head(esc(ev.title || 'Group Class'), `${fmtDate(S.date, { weekday: true })} · ${fmtTime(ev.start)} · ${ev.duration} min`)}
      <label class="lbl lbl-inline lbl-date">Session date <input type="date" data-bind="logDate" value="${S.logDate}" max="${today()}"></label>
      <div class="bulk">
        <button class="btn btn-att" data-act="groupBulk" data-s="attended">✓ All Attended</button>
        <button class="btn btn-late" data-act="groupBulk" data-s="late">✕ Late Cancel Class</button>
      </div>
      <div class="groster">${rows}</div>
      ${teamOf(ev) ? '' : '<button class="btn btn-wide btn-share" data-act="makeTeam">These people share one group package</button>'}
      ${others.length ? `<label class="lbl">+ Add Drop-In
        <select data-change="addDropIn"><option value="">Choose a group client…</option>
        ${others.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label>` : ''}
      <div class="sh-foot"><button class="link" data-act="editOcc">Edit class</button></div>`;
  },
};

/* One group on one shared package: one log per session, plus who came. */
function teamPeople(S, c, log) { return S.people || log?.people || c.members || []; }
function teamLogView(ev, S, gid) {
  const c = db.clients.get(gid); const cs = clientState(gid);
  const log = clientSlotLog(gid, ev.id, S.date);
  const came = teamPeople(S, c, log);
  const names = [...new Set([...(c.members || []), ...came])];
  const pk = log ? db.packages.get(log.packageId) : cs.pkg;
  const seq = log && pk ? pkgStats(pk).seq.get(log.id) : null;
  const others = activeClients('group').filter((x) => x.id !== gid);
  const b = (s, cls, icon, label) => `<button class="lb lb-${cls} ${log?.status === s ? 'on' : ''}" data-act="logTeam" data-s="${s}"><i>${icon}</i>${label}</button>`;
  return `${head(esc(c.name), `${fmtDate(S.date, { weekday: true })} · ${fmtTime(ev.start)} · ${ev.duration} min`)}
    ${cs.pkg ? `<div class="sh-meta">Group · ${packName(cs.pkg)} · ${cs.pkg.yearly ? `${cs.stats.used} sessions` : `${cs.stats.used}/${cs.pkg.size} used`}</div>${alertBanner(cs)}`
    : `<div class="note">No group package entered yet. You can log now; the session is counted when you add the package.</div>
      <button class="btn btn-wide" data-act="newPackage" data-id="${gid}">+ Add group package</button>`}
    ${log ? `<div class="logged s-${log.status}">Logged: <b>${STATUS[log.status].label}</b>${seq ? ` · Session #${seq}${ofSize(pk)}` : ''} · ${fmtDate(log.date, { weekday: true })}
      <button class="link" data-act="removeTeamLog">Remove log</button></div>`
    : cs.pkg ? `<div class="nextseq">Next: <b>Session #${cs.stats.used + 1}${ofSize(cs.pkg)}</b></div>` : ''}
    <div class="lbl">Who came</div>
    <div class="chips wrap">${names.map((n) => `<button class="chip ${came.includes(n) ? 'on' : ''}" data-act="togglePerson" data-n="${esc(n)}">${came.includes(n) ? '✓ ' : ''}${esc(n)}</button>`).join('') || '<span class="muted">No names yet. Add them below.</span>'}</div>
    <div class="member-row add-person"><input type="text" data-bind="personName" value="${esc(S.personName || '')}" placeholder="Add a name"><button class="btn" data-act="addPerson">Add</button></div>
    <label class="lbl lbl-inline lbl-date">Session date <input type="date" data-bind="logDate" value="${S.logDate}" max="${today()}"></label>
    <div class="logbtns">${b('attended', 'att', '✓', 'Attended')}${b('late', 'late', '✕', 'Late Cancel')}${b('resched', 'res', '↻', 'Free Reschedule')}${b('coach', 'coach', '⊘', 'Coach Cancel')}</div>
    ${others.length ? `<label class="lbl">+ Add Drop-In <span class="opt">(someone with their own package)</span>
      <select data-change="addDropIn"><option value="">Choose…</option>${others.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></label>` : ''}
    <div class="sh-foot"><button class="link" data-act="editOcc">Edit class</button><button class="link" data-act="openClient" data-id="${gid}">Open group</button></div>`;
}

function groupRoster(ev, S) {
  const ids = [...regulars(ev), ...(S.dropIns || []), ...slotLogs(ev.id, S.date).map((l) => l.clientId)];
  return [...new Set(ids)].filter((id) => db.clients.has(id));
}

/* ---------- Add / edit booking ---------- */
SHEETS.event = {
  wide: true,
  render(S) {
    const cat = S.category;
    const catBtns = Object.entries(CATS).map(([k, v]) => `<button class="catbtn ${cat === k ? 'on' : ''}" style="--c:${v.color}" data-act="setCat" data-v="${k}"><i></i>${v.label}</button>`).join('');
    let who = '';
    if (cat === 'pt') {
      who = `<label class="lbl">Client
        <select data-bind="clientId" data-rerender><option value="">Choose…</option>
          ${activeClients('pt').map((c) => `<option value="${c.id}" ${S.clientId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
          <option value="__new" ${S.clientId === '__new' ? 'selected' : ''}>+ New client…</option></select></label>
        ${S.clientId === '__new' ? `<label class="lbl">New client name<input type="text" data-bind="newClient" value="${esc(S.newClient || '')}" placeholder="Full name"></label>` : ''}`;
    } else if (cat === 'group') {
      const gc = activeClients('group');
      who = `<label class="lbl">Class name<input type="text" data-bind="title" value="${esc(S.title || '')}" placeholder="Group Class"></label>
        <div class="lbl">Group or people in this class</div>
        <div class="chips wrap">${gc.length ? gc.map((c) => `<button class="chip ${S.attendees.includes(c.id) ? 'on' : ''}" data-act="toggleAtt" data-id="${c.id}">${esc(c.name)}</button>`).join('') : ''}
          <button class="chip ${S.newGroup ? 'on' : ''}" data-act="toggleNewGroup">+ New group</button></div>
        ${S.newGroup ? `<div class="newgroup"><div class="note">One package for the whole group. The class name above is the group’s name.</div>${membersFields({ type: 'group', members: S.members })}${packageFields(S)}</div>` : ''}`;
    } else {
      who = `<label class="lbl">Title<input type="text" data-bind="title" value="${esc(S.title || '')}" placeholder="${cat === 'work' ? 'Meeting' : 'Errand'}"></label>`;
    }
    const editingSeries = S.id && S.wasRecurring;
    const repeat = S.id && editingSeries ? `
      <div class="lbl">Change applies to</div>
      <div class="seg"><button class="${S.scope === 'one' ? 'on' : ''}" data-act="setScope" data-v="one">This week only</button>
        <button class="${S.scope === 'all' ? 'on' : ''}" data-act="setScope" data-v="all">Every week</button></div>`
      : S.id ? '' : `
      <div class="seg"><button class="${S.recurring ? 'on' : ''}" data-act="setRec" data-v="1">Weekly</button>
        <button class="${!S.recurring ? 'on' : ''}" data-act="setRec" data-v="0">One-off</button></div>`;
    const useDays = S.recurring && !(S.id && S.scope === 'one');
    const when = useDays ? `
      <div class="lbl">${S.id ? 'Day' : 'Days (pick one or more)'}</div>
      <div class="days">${DAY_SHORT.map((d, i) => `<button class="${S.days.includes(i) ? 'on' : ''}" data-act="toggleDay" data-i="${i}">${d}</button>`).join('')}</div>`
      : `<label class="lbl">Date<input type="date" data-bind="date" value="${S.date}"></label>
         ${isFriday(S.date) ? '<div class="warn">Friday is your day off.</div>' : ''}`;
    return `${head(S.id ? 'Edit booking' : 'New booking')}
      <div class="cats">${catBtns}</div>
      ${who}
      <label class="lbl">Note <span class="opt">(optional — e.g. Office / Zoom)</span><input type="text" data-bind="note" value="${esc(S.note || '')}" placeholder="Shown on the block"></label>
      ${repeat}
      ${when}
      <div class="row2">
        <label class="lbl">Start<select data-bind="start">${timeOptions().map((m) => `<option value="${m}" ${+S.start === m ? 'selected' : ''}>${fmtTime(m)}</option>`).join('')}</select></label>
        <label class="lbl">Length<select data-bind="duration">${DURATIONS.map((d) => `<option value="${d}" ${+S.duration === d ? 'selected' : ''}>${d} min</option>`).join('')}</select></label>
      </div>
      ${S.err ? `<p class="err">${esc(S.err)}</p>` : ''}
      <button class="btn btn-ink btn-wide btn-lg" data-act="saveEvent">${S.id ? 'Save' : 'Add to schedule'}</button>
      ${S.id ? `<div class="danger-row">
        ${editingSeries ? `<button class="btn btn-ghost-danger" data-act="delOcc" data-v="one">Skip this week</button>
          <button class="btn btn-ghost-danger" data-act="delOcc" data-v="all">End series from ${fmtDate(S.occDate)}</button>`
          : '<button class="btn btn-ghost-danger" data-act="delOcc" data-v="one">Delete booking</button>'}</div>` : ''}`;
  },
};

/* ---------- Client detail ---------- */
SHEETS.client = {
  wide: true,
  render(S) {
    const c = db.clients.get(S.id);
    if (!c) return head('Client removed');
    const cs = clientState(c.id);
    const pk = cs.pkg;
    const el = expectedLast(c.id);
    const slots = clientSlots(c.id).map((e) => `${DAY_SHORT[e.day]} ${fmtTime(e.start, true)}`).join(' · ');
    let current = '<div class="empty">No active package.</div>';
    if (pk) {
      const st = cs.stats;
      current = `
      <div class="pkg a-${cs.alert}">
        <div class="pkg-top">
          <div class="pkg-count"><b>${st.used}</b><span>${pk.yearly ? ' sessions' : `/${pk.size}`}</span></div>
          ${pk.yearly
    ? `<div class="pkg-left"><em>${st.daysLeft == null ? '—' : Math.max(st.daysLeft, 0)}</em><span>${st.daysLeft != null && st.daysLeft < 0 ? 'ended' : 'days left'}</span></div>`
    : `<div class="pkg-left"><em>${st.left < 0 ? `+${-st.left}` : st.left}</em><span>${st.left < 0 ? 'over' : 'left'}</span></div>`}
        </div>
        <dl class="kv">
          <dt>Package</dt><dd>${pk.type === 'group' ? 'Group' : '1-on-1 (In-Person)'} · ${pk.yearly ? `Yearly · ${fmtDate(pk.startDate, { year: true })} → ${fmtDate(pk.endDate, { year: true })}` : `${pk.size} Pack`} <button class="link" data-act="editPackage" data-id="${pk.id}">Edit</button></dd>
          <dt>Payment</dt><dd>
            <button class="toggle ${pk.paid ? 'on' : ''}" data-act="togglePaid" data-id="${pk.id}"><i></i>${pk.paid ? 'Paid' : 'Unpaid'}</button>
            ${pk.paid ? `<input type="date" class="inline-date" data-change="paidDate" data-id="${pk.id}" value="${pk.datePaid || ''}">` : (cs.unpaidFlag ? '<span class="flag">⚑ Training without payment</span>' : '')}</dd>
          <dt>${pk.yearly ? 'Ends' : 'Expected last'}</dt><dd>${!el ? '—' : el.yearly ? `<b>${fmtDate(el.date, { weekday: true, year: true })}</b>` : el.finished ? `Finished ${fmtDate(el.date, { weekday: true })}` : el.noSlots ? 'Add a weekly slot to project' : el.date ? `<b>${fmtDate(el.date, { weekday: true, year: true })}</b>` : '—'}</dd>
          <dt>Weekly slots</dt><dd>${slots || '—'}</dd>
        </dl>
      </div>`;
    }
    const past = packagesOf(c.id).filter((p) => p.status === 'archived');
    const ou = onlineUrl(c);
    return `${head(`<i class="c-dot" style="background:${clientColor(c)}"></i>` + (ou ? `<a class="c-online" href="${esc(ou)}" target="_blank" rel="noopener" title="Open online profile">${esc(c.name)} ↗</a>` : esc(c.name)), `${c.type === 'group' ? 'Group' : '1-on-1'} client${c.active === false ? ' · archived' : ''}`)}
      ${membersLine(c) ? `<div class="c-members"><b>${c.members.length} ${c.members.length === 1 ? 'person' : 'people'}</b> · ${esc(membersLine(c))}</div>` : ''}
      ${alertBanner(cs)}
      <div class="actions">
        <button class="btn btn-ink" data-act="newPackage" data-id="${c.id}">+ New Package</button>
        ${pk ? `<button class="btn" data-act="manualLog" data-id="${c.id}">+ Log session</button>` : ''}
        <button class="btn" data-act="editClient" data-id="${c.id}">Edit client</button>
        <button class="btn" data-act="togglePause" data-id="${c.id}">${c.paused ? '▶ Resume' : '⏸ Pause'}</button>
        ${ou ? `<a class="btn" href="${esc(ou)}" target="_blank" rel="noopener">Online profile ↗</a>` : ''}
      </div>
      ${current}
      ${sessionsList(c.id, S)}
      ${past.length ? `<h3 class="sec">Past packages</h3>${past.map((p) => {
        const st = pkgStats(p);
        return `<details class="past"><summary><span>${packName(p)} · ${p.type === 'group' ? 'Group' : '1-on-1'}</span>
          <span class="muted">${st.used}${p.yearly ? ' sessions' : `/${p.size}`} · ${p.paid ? `paid ${fmtDate(p.datePaid)}` : 'unpaid'}${st.lastDate ? ` · last ${fmtDate(st.lastDate, { year: true })}` : ''}</span></summary>${receipt(p)}</details>`;
      }).join('')}` : ''}`;
  },
};

/* ---------- Sessions list (client page) ---------- */
const daysAgo = (d) => Math.round((parse(today()) - parse(d)) / 86400000);

function sessionsList(cid, S) {
  const weeks = S.weeks ?? 2;
  const from = weeks ? addDays(today(), -weeks * 7 + 1) : null;
  const rows = clientHistory(cid, from);
  const n = { attended: 0, late: 0, resched: 0, coach: 0, open: 0, guess: 0 };
  rows.forEach((r) => { if (r.kind === 'log') n[r.log.status] = (n[r.log.status] || 0) + 1; if (r.kind === 'open') n[r.guess ? 'guess' : 'open'] += 1; });
  const logDates = rows.filter((r) => r.kind !== 'pkg').map((r) => r.date).sort();
  const spanDays = weeks ? weeks * 7 : (logDates.length ? daysAgo(logDates[0]) + 1 : 7);
  const perWeek = (n.attended / Math.max(spanDays / 7, 1)).toFixed(1);
  const seqOf = (l) => { const pk = l.packageId && db.packages.get(l.packageId); const q = pk ? pkgStats(pk).seq.get(l.id) : null; return q ? `#${q}` : ''; };
  const list = rows.map((r) => {
    if (r.kind === 'pkg') {
      const p = r.pkg;
      return `<div class="h-pkg">${p.yearly ? 'Yearly package' : `${p.size} pack`} started · ${fmtDate(p.startDate, { year: true })}${+p.usedBefore ? ` · ${p.usedBefore} done before this app` : ''}</div>`;
    }
    if (r.kind === 'open') {
      const b = (st, icon, label) => `<button class="qb qb-${st}" data-act="quickLog" data-e="${r.ev.id}" data-d="${r.date}" data-s="${st}" aria-label="${label}">${icon}</button>`;
      return `<div class="h-row h-open"><span class="h-date">${fmtDate(r.date, { weekday: true })}<small>${fmtTime(r.ev.start)}</small></span>
        <span class="h-mid"><span class="h-tag">${r.guess ? 'Happened?' : 'Not logged'}</span>${r.guess ? '<span class="h-note">From the weekly times</span>' : ''}</span>
        <span class="h-q">${b('attended', '✓', 'Attended')}${b('late', '✕', 'Late cancel')}${b('resched', '↻', 'Free reschedule')}${b('coach', '⊘', 'Coach cancel')}</span></div>`;
    }
    const l = r.log; const ev = l.eventId ? db.events.get(l.eventId) : null;
    return `<button class="h-row s-${l.status}" data-act="editLog" data-id="${l.id}"><span class="h-date">${fmtDate(l.date, { weekday: true })}<small>${ev ? fmtTime(ev.start) : 'extra'}</small></span>
      <span class="h-mid"><span class="h-tag">${STATUS[l.status].label}</span>${l.people?.length && l.status === 'attended' ? `<span class="h-note">${esc(l.people.join(', '))}</span>` : ''}${l.note ? `<span class="h-note">${esc(l.note)}</span>` : ''}</span>
      <span class="h-seq">${seqOf(l)}</span></button>`;
  }).join('') || '<div class="r-empty">Nothing in this period.</div>';
  const chip = (k, label) => (n[k] ? `<span class="hc hc-${k}"><b>${n[k]}</b> ${label}</span>` : '');
  return `<h3 class="sec">Sessions · ${weeks ? `last ${weeks} weeks` : 'all'}</h3>
    <div class="h-counts"><span class="hc"><b>${perWeek}</b> a week</span>${chip('attended', 'attended')}${chip('late', 'late cancel')}${chip('resched', 'rescheduled')}${chip('coach', 'coach cancel')}${chip('open', 'not logged')}${chip('guess', 'to confirm')}</div>
    ${db.clients.get(cid)?.paused ? '<div class="h-paused">Paused — no sessions suggested or flagged. <button class="link" data-act="togglePause" data-id="' + cid + '">Resume</button></div>' : ''}
    <div class="h-list">${list}</div>
    <div class="h-actions">
      <button class="btn" data-act="manualLog" data-id="${cid}">+ Add session</button>
      ${weeks ? `<button class="btn" data-act="moreWeeks">Show 2 weeks earlier</button><button class="link" data-act="allWeeks">Show all</button>` : `<button class="link" data-act="lessWeeks">Last 2 weeks only</button>`}
    </div>`;
}

function receipt(pk) {
  const st = pkgStats(pk);
  if (!st.logs.length) return '<div class="receipt"><div class="r-empty">No sessions logged yet.</div></div>';
  return `<div class="receipt">${st.logs.map((l) => {
    const seq = st.seq.get(l.id);
    return `<button class="r-row s-${l.status}" data-act="editLog" data-id="${l.id}">
      <span class="r-seq">${seq ? `#${String(seq).padStart(2, '0')}` : '—'}</span>
      <span class="r-date">${fmtDate(l.date, { weekday: true, year: true })}</span>
      <span class="r-dots"></span>
      <span class="r-status">${STATUS[l.status].tag}</span></button>`;
  }).join('')}
    <div class="r-total"><span>Used</span><span class="r-dots"></span><span>${st.used}${ofSize(pk)}</span></div></div>`;
}

/* ---------- New client ---------- */
SHEETS.newClient = {
  render(S) {
    return `${head('New client')}
      <label class="lbl">Name<input type="text" data-bind="name" value="${esc(S.name || '')}" placeholder="Full name"></label>
      <div class="lbl">Type</div>
      <div class="seg"><button class="${S.type === 'pt' ? 'on' : ''}" data-act="setField" data-k="type" data-v="pt">1-on-1 (In-Person)</button>
        <button class="${S.type === 'group' ? 'on' : ''}" data-act="setField" data-k="type" data-v="group">Group</button></div>
      ${membersFields(S)}
      ${packageFields(S)}
      ${S.err ? `<p class="err">${esc(S.err)}</p>` : ''}
      <button class="btn btn-ink btn-wide btn-lg" data-act="saveClient">Save client</button>`;
  },
};

function membersFields(S) {
  if (S.type !== 'group') return '';
  if (!S.members || !S.members.length) S.members = [''];
  return `<div class="lbl">People in this group</div>
    <div class="members">${S.members.map((m, i) => `<div class="member-row"><input type="text" data-member="${i}" value="${esc(m)}" placeholder="Person ${i + 1} name">${S.members.length > 1 ? `<button class="member-x" data-act="rmMember" data-i="${i}" aria-label="Remove person">×</button>` : ''}</div>`).join('')}</div>
    <button class="btn btn-add-member" data-act="addMember">+ Add person</button>`;
}
function cleanMembers(S) { return S.type === 'group' ? (S.members || []).map((m) => m.trim()).filter(Boolean) : []; }
function membersLine(c) { return c.type === 'group' && c.members?.length ? c.members.join(', ') : ''; }

function packageFields(S, optional = true) {
  return `<div class="lbl">Package${optional ? ' (optional)' : ''}</div>
    <div class="sizes">${PACK_SIZES.map((n) => `<button class="${+S.size === n ? 'on' : ''}" data-act="setField" data-k="size" data-v="${n}"><b>${n}</b><span>${n === 1 ? 'session' : 'sessions'}</span></button>`).join('')}
      <button class="${S.size === 'Y' ? 'on' : ''}" data-act="setField" data-k="size" data-v="Y"><b>1 yr</b><span>yearly</span></button></div>
    ${S.size === 'Y' ? `<div class="row2">
      <label class="lbl lbl-inline">Starts <input type="date" data-bind="startDate" value="${S.startDate || today()}"></label>
      <label class="lbl lbl-inline">Ends <input type="date" data-bind="endDate" value="${S.endDate || yearEnd(S.startDate || today())}"></label></div>` : ''}
    <div class="row2 paidrow">
      <button class="toggle ${S.paid ? 'on' : ''}" data-act="setField" data-k="paid" data-v="${S.paid ? '' : '1'}"><i></i>${S.paid ? 'Paid' : 'Unpaid'}</button>
      ${S.paid ? `<label class="lbl lbl-inline">Date paid <input type="date" data-bind="datePaid" value="${S.datePaid || today()}"></label>` : ''}
    </div>`;
}

/* ---------- New / edit package ---------- */
SHEETS.pkg = {
  render(S) {
    const c = db.clients.get(S.clientId);
    const cur = activePackage(S.clientId);
    const note = !S.editId && cur ? (() => { const st = pkgStats(cur); return `<div class="note">The current ${cur.yearly ? 'yearly package' : `${cur.size} pack`} (${st.used}${ofSize(cur)} used${st.left > 0 ? `, ${st.left} unused` : ''}) moves to Past packages.</div>`; })() : '';
    return `${head(S.editId ? 'Edit package' : '+ New Package', esc(c?.name || ''))}
      <div class="lbl">Type</div>
      <div class="seg"><button class="${S.type === 'pt' ? 'on' : ''}" data-act="setField" data-k="type" data-v="pt">1-on-1 (In-Person)</button>
        <button class="${S.type === 'group' ? 'on' : ''}" data-act="setField" data-k="type" data-v="group">Group</button></div>
      ${packageFields(S, false)}
      <div class="lbl">Sessions already done</div>
      <div class="stepper"><button data-act="stepDone" data-v="-1" aria-label="One less">−</button><b>${+S.done || 0}</b><button data-act="stepDone" data-v="1" aria-label="One more">+</button>
        <span class="muted">${S.size === 'Y' ? 'so far this year' : +S.size ? `of ${S.size} · ${Math.max(+S.size - (+S.done || 0), 0)} left` : ''}</span></div>
      ${!S.editId && !cur && looseLogs(S.clientId).length ? `<div class="note">${looseLogs(S.clientId).length} already logged in the app will be counted. Don’t include them above.</div>` : ''}
      ${note}
      ${S.err ? `<p class="err">${esc(S.err)}</p>` : ''}
      <button class="btn btn-ink btn-wide btn-lg" data-act="savePackage">${S.editId ? 'Save package' : 'Start package'}</button>
      ${S.editId ? '<div class="danger-row"><button class="btn btn-ghost-danger" data-act="deletePackage">Delete package</button></div>' : ''}`;
  },
};

/* ---------- Edit a logged session ---------- */
SHEETS.editLog = {
  render(S) {
    const l = db.logs.get(S.id);
    if (!l) return head('Log removed');
    const ev = l.eventId ? db.events.get(l.eventId) : null;
    return `${head('Edit session', esc(clientName(l.clientId)))}
      <div class="sh-meta">${ev ? `Booked ${fmtDate(l.slotDate, { weekday: true })} · ${fmtTime(ev.start)}` : 'Logged by hand'}</div>
      <div class="logbtns">
        ${Object.entries(STATUS).map(([k, v]) => `<button class="lb lb-${k === 'attended' ? 'att' : k === 'late' ? 'late' : k === 'coach' ? 'coach' : 'res'} ${l.status === k ? 'on' : ''}" data-act="setLogStatus" data-s="${k}"><i>${v.icon}</i>${v.label}</button>`).join('')}
      </div>
      <label class="lbl lbl-inline">Session date <input type="date" data-change="logDate" value="${l.date}"></label>
      <label class="lbl">Note <span class="opt">(what you did, any pain)</span><textarea class="note-box" rows="3" data-change="logNote" placeholder="e.g. Hip IR work, left knee ok">${esc(l.note || '')}</textarea></label>
      <div class="danger-row"><button class="btn btn-ghost-danger" data-act="deleteLog">Delete this log</button></div>`;
  },
};

/* ---------- Log a session that wasn't on the calendar ---------- */
SHEETS.manualLog = {
  render(S) {
    const cs = clientState(S.clientId);
    return `${head('Log session', esc(clientName(S.clientId)))}
      ${cs.pkg ? `<div class="nextseq">Next: <b>Session #${cs.stats.used + 1}${ofSize(cs.pkg)}</b></div>` : ''}
      <label class="lbl lbl-inline">Session date <input type="date" data-bind="date" value="${S.date}" max="${today()}"></label>
      <div class="logbtns">
        <button class="lb lb-att" data-act="saveManual" data-s="attended"><i>✓</i>Attended</button>
        <button class="lb lb-late" data-act="saveManual" data-s="late"><i>✕</i>Late Cancel</button>
        <button class="lb lb-res" data-act="saveManual" data-s="resched"><i>↻</i>Free Reschedule</button>
        <button class="lb lb-coach" data-act="saveManual" data-s="coach"><i>⊘</i>Coach Cancel</button>
      </div>`;
  },
};

/* ---------- Edit client ---------- */
SHEETS.editClient = {
  render(S) {
    const c = db.clients.get(S.id);
    if (!c) return head('Client removed');
    return `${head('Edit client')}
      <label class="lbl">Name<input type="text" data-bind="name" value="${esc(S.name)}"></label>
      <label class="lbl">Online profile link<input type="url" data-bind="onlineUrl" value="${esc(S.onlineUrl || '')}" placeholder="${esc(onlineUrl({ name: S.name }) || 'https://my.getmvmt.com/coach#client/…')}"></label>
      <div class="lbl">Colour</div>
      <div class="swatches">${CLIENT_COLORS.map((x) => {
        const who = all('clients').filter((o) => o.id !== c.id && o.color === x).map((o) => o.name.split(' ')[0]);
        return `<button class="sw ${S.color === x ? 'on' : ''}" style="--c:${x}" data-act="setField" data-k="color" data-v="${x}" title="${esc(who.length ? `Also: ${who.join(', ')}` : 'Free')}" aria-label="Colour ${x}">${who.length ? '<em></em>' : ''}</button>`;
      }).join('')}</div>
      <div class="sw-note">A small dot = another client already has this colour.</div>
      <div class="lbl">Type</div>
      <div class="seg"><button class="${S.type === 'pt' ? 'on' : ''}" data-act="setField" data-k="type" data-v="pt">1-on-1 (In-Person)</button>
        <button class="${S.type === 'group' ? 'on' : ''}" data-act="setField" data-k="type" data-v="group">Group</button></div>
      ${membersFields(S)}
      <button class="btn btn-ink btn-wide btn-lg" data-act="saveEditClient">Save</button>
      <div class="danger-row">
        <button class="btn" data-act="archiveClient">${c.active === false ? 'Restore client' : 'Archive client'}</button>
        <button class="btn btn-ghost-danger" data-act="deleteClient">Delete client</button>
      </div>`;
  },
};

/* ---------- Pending list ---------- */
SHEETS.pending = {
  render() {
    const t = today();
    const list = pendingInWeek(weekDates(ui.weekStart).filter((d) => d <= t));
    return `${head('Sessions to log', 'Past sessions this week with no log yet')}
      ${list.length ? `<div class="plist">${list.map(({ ev, date }) => {
        const name = ev.category === 'pt' ? clientName(ev.clientId) : ev.title || 'Group Class';
        return `<button class="arow st-pending" style="--c:${ev.category === 'pt' ? clientColor(db.clients.get(ev.clientId)) : CATS[ev.category].color}" data-act="occ" data-id="${ev.id}" data-date="${date}">
          <span class="at">${DAY_SHORT[colOf(date)]}<small>${fmtTime(ev.start, true)}</small></span>
          <span class="an">${esc(name)}<small>${CATS[ev.category].short}</small></span><span class="as">LOG ›</span></button>`;
      }).join('')}</div>` : '<div class="empty">All caught up.</div>'}`;
  },
};

/* ---------- Sync & data ---------- */
SHEETS.paste = {
  render(S) {
    return `${head('Paste data')}
      <p class="hint">Paste a backup or schedule text you were sent (it starts with <b>{</b>), then tap Import.</p>
      <textarea class="paste-box" data-bind="text" rows="9" placeholder="{ … }">${esc(S.text || '')}</textarea>
      ${S.err ? `<p class="err">${esc(S.err)}</p>` : ''}
      <button class="btn btn-ink btn-wide btn-lg" data-act="doPaste">Import</button>`;
  },
};

SHEETS.sync = {
  render() {
    const cloud = sync.mode === 'cloud';
    const label = { demo: 'Sample data — try anything; changes stay in this browser only', local: 'Local mode — data is saved on this device only', loading: 'Connecting…', synced: 'Synced — all changes are in the cloud', saving: 'Saving — changes will sync when the connection is back', offline: 'Offline — changes are kept and will sync automatically', signedout: 'Signed out' }[sync.state];
    return `${head('Sync & data')}
      <div class="syncbox s-${sync.state}"><i></i><div><b>${label}</b>
        ${cloud && sync.user ? `<div class="muted">Signed in as ${esc(sync.user.email)}</div>` : ''}
        ${sync.state === 'demo' ? '<div class="muted">This is a preview with made-up clients. Backup and CSV files download in the installed app.</div>' : !cloud ? '<div class="muted">To sync iPhone and tablet, add your Firebase settings (README, Part B).</div>' : ''}</div></div>
      ${sync.error ? `<p class="err">${esc(sync.error)}</p>` : ''}
      <h3 class="sec">Data</h3>
      <div class="datagrid">
        <button class="btn" data-act="backup">⤓ JSON Backup</button>
        <button class="btn" data-act="importJson">⤒ JSON Import</button>
        <button class="btn" data-act="pasteData">📋 Paste data</button>
        <button class="btn" data-act="csv">⤓ CSV Export</button>
      </div>
      <p class="hint">Backup saves everything to one file. Import replaces all current data with a backup file (you can undo for 5 seconds). CSV is the full session log for Excel / Sheets.</p>
      ${cloud && sync.user ? '<div class="danger-row"><button class="btn" data-act="signOut">Sign out</button></div>' : ''}
      <p class="hint ver">mvmt tracking v1.12</p>`;
  },
};

/* =========================================================
   Actions
   ========================================================= */

let toastTimer = null;
function toast(msg, undo, kind = '') {
  const el = $('#toast');
  clearTimeout(toastTimer);
  el.className = `show ${kind}`;
  el.innerHTML = `<span class="t-msg">${msg}</span>${undo ? '<button class="t-undo">Undo</button>' : ''}<i class="t-bar"></i>`;
  if (undo) el.querySelector('.t-undo').onclick = () => { undo(); el.className = ''; toast('Undone'); };
  // restart the countdown bar animation
  const bar = el.querySelector('.t-bar'); bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = '';
  toastTimer = setTimeout(() => { el.className = ''; }, undo ? 5000 : 2200);
}

function newEventState(date, start) {
  const d = date && !isFriday(date) ? date : firstDay();
  return { category: 'pt', clientId: '', newClient: '', title: '', attendees: [], recurring: true, days: [colOf(d)], date: d, start: start ?? 7 * 60, duration: 60 };
}

function seqText(log) {
  clearCache();
  const pk = db.packages.get(log.packageId);
  if (!pk) return '';
  const st = pkgStats(pk);
  const seq = st.seq.get(log.id);
  if (pk.yearly) return seq ? ` · #${seq}` : '';
  return seq ? ` · #${seq} of ${pk.size} · ${st.left} left` : ` · ${st.left} left`;
}

const ACT = {
  view(d) { ui.view = d.v; if (d.v === 'schedule') ui.scrollToNow = true; $('#view').scrollTop = 0; render(); },
  theme() {
    const dark = document.documentElement.dataset.theme !== 'dark';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    try { localStorage.setItem('mvmt-tracking.theme', dark ? 'dark' : 'light'); } catch { /* ignore */ }
    $('meta[name=theme-color]').content = dark ? '#0B0B0B' : '#FFFFFF';
    render();
  },
  add() { openSheet('event', newEventState(isPhone() && ui.view === 'schedule' ? ui.selDate : today())); },
  alertPill(d) { ui.view = 'clients'; ui.filter = ui.filter === d.f ? 'all' : d.f; render(); },
  openSync() { openSheet('sync'); },
  closeSheet() { closeSheet(); },

  week(d) { ui.weekStart = addDays(ui.weekStart, +d.d); ui.selDate = addDays(ui.selDate, +d.d); render(); },
  thisWeek() { ui.weekStart = weekStartOf(today()); ui.selDate = firstDay(); ui.scrollToNow = true; render(); },
  selDay(d) { ui.selDate = d.date; ui.phoneWeek = false; render(); },
  phoneWeek(d) { ui.phoneWeek = d.v === '1'; render(); },
  openPending() { openSheet('pending'); },

  slot(d, el, e) {
    const y = e.clientY - el.getBoundingClientRect().top;
    const m = Math.min(END_MIN - SNAP, Math.max(START_MIN, START_MIN + Math.floor(y / ppm() / SNAP) * SNAP));
    openSheet('event', newEventState(d.date, m));
  },
  occ(d) {
    const ev = db.events.get(d.id);
    if (!ev) return;
    if (!isTraining(ev)) { ACT.editOcc(d); return; }
    const logDate = d.date > today() ? today() : d.date;
    if (ev.category === 'pt') openSheet('logPT', { eventId: ev.id, date: d.date, logDate });
    else openSheet('logGroup', { eventId: ev.id, date: d.date, logDate, dropIns: [] });
  },
  editOcc(d) {
    const top = topSheet();
    const eventId = d.id || top.S.eventId; const occDate = d.date || top.S.date;
    const ev = db.events.get(eventId);
    if (!ev) return;
    openSheet('event', {
      id: ev.id, wasRecurring: !!ev.recurring, scope: 'one', occDate, category: ev.category,
      clientId: ev.clientId || '', title: ev.title || '', note: ev.note || '', attendees: [...(ev.attendees || [])],
      recurring: !!ev.recurring, days: ev.recurring ? [ev.day] : [colOf(occDate)], date: occDate, start: ev.start, duration: ev.duration,
    });
  },

  /* --- logging: 1-on-1 --- */
  logPT(d) {
    const S = topSheet().S;
    const ev = db.events.get(S.eventId);
    const cid = ev.clientId;
    const cs = clientState(cid);
    const existing = clientSlotLog(cid, ev.id, S.date);
    const obj = existing
      ? { ...existing, status: d.s, date: S.logDate }
      : { id: uid(), clientId: cid, packageId: cs.pkg ? cs.pkg.id : null, eventId: ev.id, slotDate: S.date, date: S.logDate, status: d.s, createdAt: Date.now() };
    const undo = commit([{ put: 'logs', obj }]);
    closeSheet(true);
    clearCache();
    const after = clientState(cid);
    const warn = after.alert === 'one' ? ' — 1 left, remind next session' : after.alert === 'zero' ? ' — package finished' : '';
    toast(`${STATUS[d.s].icon} ${STATUS[d.s].label} · ${esc(clientName(cid))}${seqText(obj)}${warn}`, undo, `t-${d.s}`);
  },
  removeSlotLog() {
    const S = topSheet().S;
    const ev = db.events.get(S.eventId);
    const log = clientSlotLog(ev.clientId, ev.id, S.date);
    if (!log) return;
    const undo = commit([{ del: 'logs', id: log.id }]);
    toast('Log removed', undo);
  },

  /* --- logging: group --- */
  groupSet(d) {
    const S = topSheet().S;
    const ev = db.events.get(S.eventId);
    const existing = clientSlotLog(d.c, ev.id, S.date);
    if (existing && existing.status === d.s) {
      const undo = commit([{ del: 'logs', id: existing.id }]);
      toast(`Cleared · ${esc(clientName(d.c))}`, undo); return;
    }
    const cs = clientState(d.c);
    const obj = existing ? { ...existing, status: d.s, date: S.logDate }
      : { id: uid(), clientId: d.c, packageId: cs.pkg ? cs.pkg.id : null, eventId: ev.id, slotDate: S.date, date: S.logDate, status: d.s, createdAt: Date.now() };
    const undo = commit([{ put: 'logs', obj }]);
    toast(`${STATUS[d.s].icon} ${esc(clientName(d.c))}${seqText(obj)}`, undo, `t-${d.s}`);
  },
  groupBulk(d) {
    const S = topSheet().S;
    const ev = db.events.get(S.eventId);
    const roster = groupRoster(ev, S);
    const ops = [];
    roster.forEach((cid) => {
      const existing = clientSlotLog(cid, ev.id, S.date);
      const cs = clientState(cid);
      ops.push({ put: 'logs', obj: existing ? { ...existing, status: d.s, date: S.logDate }
        : { id: uid(), clientId: cid, packageId: cs.pkg ? cs.pkg.id : null, eventId: ev.id, slotDate: S.date, date: S.logDate, status: d.s, createdAt: Date.now() } });
    });
    if (!ops.length) { toast('No people in this class yet. Tap Edit class to add the group.', null, 't-late'); return; }
    const undo = commit(ops);
    closeSheet(true);
    toast(`${d.s === 'attended' ? '✓ All attended' : '✕ Class late-cancelled'} · ${ops.length} logged`, undo, `t-${d.s}`);
  },

  logTeam(d) {
    const S = topSheet().S; const ev = db.events.get(S.eventId);
    const gid = groupRoster(ev, S)[0]; const c = db.clients.get(gid); const cs = clientState(gid);
    const existing = clientSlotLog(gid, ev.id, S.date);
    const people = teamPeople(S, c, existing);
    const obj = existing ? { ...existing, status: d.s, date: S.logDate, people }
      : { id: uid(), clientId: gid, packageId: cs.pkg ? cs.pkg.id : null, eventId: ev.id, slotDate: S.date, date: S.logDate, status: d.s, people, createdAt: Date.now() };
    const undo = commit([{ put: 'logs', obj }]);
    closeSheet(true); clearCache();
    const a = clientState(gid).alert;
    toast(`${STATUS[d.s].icon} ${STATUS[d.s].label} · ${esc(c.name)}${seqText(obj)}${a === 'one' ? ' — 1 left, remind next session' : a === 'zero' ? ' — package finished' : ''}`, undo, `t-${d.s}`);
  },
  removeTeamLog() {
    const S = topSheet().S; const ev = db.events.get(S.eventId);
    const log = clientSlotLog(groupRoster(ev, S)[0], ev.id, S.date);
    if (log) toast('Log removed', commit([{ del: 'logs', id: log.id }]));
  },
  togglePerson(d) {
    const S = topSheet().S; const ev = db.events.get(S.eventId);
    const gid = groupRoster(ev, S)[0]; const log = clientSlotLog(gid, ev.id, S.date);
    const cur = teamPeople(S, db.clients.get(gid), log);
    S.people = cur.includes(d.n) ? cur.filter((x) => x !== d.n) : [...cur, d.n];
    if (log) commit([{ put: 'logs', obj: { ...log, people: S.people } }]);
    renderSheet();
  },
  addPerson() { // a new name joins the group and is marked as here
    const S = topSheet().S; const n = (S.personName || '').trim(); if (!n) return;
    const ev = db.events.get(S.eventId); const gid = groupRoster(ev, S)[0];
    const c = db.clients.get(gid); const log = clientSlotLog(gid, ev.id, S.date);
    S.people = [...new Set([...teamPeople(S, c, log), n])]; S.personName = '';
    const ops = [{ put: 'clients', obj: { ...c, members: [...new Set([...(c.members || []), n])] } }];
    if (log) ops.push({ put: 'logs', obj: { ...log, people: S.people } });
    commit(ops); renderSheet();
  },
  makeTeam() {
    const S = topSheet().S; const ev = db.events.get(S.eventId);
    const names = groupRoster(ev, S).map(clientName);
    openSheet('newClient', { name: ev.title === 'Group Class' ? '' : ev.title || '', type: 'group', members: names.length ? names : ['', '', ''], size: 0, paid: false, datePaid: today(), forEvent: ev.id });
  },

  /* --- booking editor --- */
  setCat(d) { const S = topSheet().S; S.category = d.v; renderSheet(); },
  setRec(d) { const S = topSheet().S; S.recurring = d.v === '1'; renderSheet(); },
  setScope(d) { const S = topSheet().S; S.scope = d.v; renderSheet(); },
  toggleDay(d) {
    const S = topSheet().S; const i = +d.i;
    if (S.id) S.days = [i];
    else S.days = S.days.includes(i) ? S.days.filter((x) => x !== i) : [...S.days, i].sort();
    renderSheet();
  },
  toggleAtt(d) { const S = topSheet().S; S.attendees = S.attendees.includes(d.id) ? S.attendees.filter((x) => x !== d.id) : [...S.attendees, d.id]; renderSheet(); },
  toggleNewGroup() { const S = topSheet().S; S.newGroup = !S.newGroup; if (S.newGroup && !S.members) Object.assign(S, { members: ['', '', ''], size: 0, paid: false, datePaid: today() }); renderSheet(); },
  saveEvent() { saveEvent(topSheet().S); },
  delOcc(d) {
    const S = topSheet().S; const ev = db.events.get(S.id);
    let ops;
    if (!ev.recurring) ops = [{ del: 'events', id: ev.id }];
    else if (d.v === 'one') ops = [{ put: 'events', obj: { ...ev, skips: [...new Set([...(ev.skips || []), S.occDate])] } }];
    else if (ev.startDate && S.occDate <= ev.startDate) ops = [{ del: 'events', id: ev.id }];
    else ops = [{ put: 'events', obj: { ...ev, endDate: addDays(S.occDate, -1) } }];
    const undo = commit(ops);
    closeSheet(true);
    toast(d.v === 'one' ? (ev.recurring ? `Skipped ${fmtDate(S.occDate)}` : 'Booking deleted') : `Series ended`, undo);
  },

  /* --- clients --- */
  filter(d) { ui.filter = d.f; render(); },
  newClient() { openSheet('newClient', { name: '', type: 'pt', members: ['', '', ''], size: 0, paid: false, datePaid: today() }); },
  addMember() { const S = topSheet().S; S.members = [...(S.members || []), '']; renderSheet(); const ins = document.querySelectorAll('[data-member]'); ins[ins.length - 1]?.focus(); },
  rmMember(d) { const S = topSheet().S; S.members = S.members.filter((_, i) => i !== +d.i); renderSheet(); },
  setField(d) { const S = topSheet().S; S[d.k] = d.k === 'paid' ? !!d.v : d.k === 'size' && d.v === 'Y' ? 'Y' : d.k === 'size' ? (+S.size === +d.v && topSheet().kind !== 'pkg' ? 0 : +d.v) : d.v; renderSheet(); },
  saveClient() {
    const S = topSheet().S;
    if (!S.name.trim()) { S.err = 'Enter a name.'; renderSheet(); return; }
    const c = { id: uid(), name: S.name.trim(), type: S.type, active: true, color: nextColor(all('clients')), createdAt: Date.now() };
    if (S.type === 'group') c.members = cleanMembers(S);
    const ops = [{ put: 'clients', obj: c }];
    if (S.size) ops.push({ put: 'packages', obj: newPkg(c.id, S) });
    if (S.forEvent) { // same class on its other days moves to the group too
      const src = db.events.get(S.forEvent); const key = (e) => `${e.title}|${[...(e.attendees || [])].sort().join()}`;
      all('events').filter((e) => e.category === 'group' && key(e) === key(src))
        .forEach((e) => ops.push({ put: 'events', obj: { ...e, title: c.name, attendees: [c.id] } }));
    }
    const undo = commit(ops);
    if (S.forEvent) { closeSheet(); toast(`${esc(c.name)} is now one group`, undo); return; }
    ui.sheets.pop(); openSheet('client', { id: c.id });
    toast(`Added ${esc(c.name)}`, undo);
  },
  openClient(d) {
    if (topSheet()?.kind === 'client' && topSheet().S.id === d.id) return;
    openSheet('client', { id: d.id });
  },
  editClient(d) { const c = db.clients.get(d.id); openSheet('editClient', { id: c.id, name: c.name, type: c.type, members: [...(c.members || [])], onlineUrl: c.onlineUrl || '', color: c.color || '' }); },
  saveEditClient() {
    const S = topSheet().S; const c = db.clients.get(S.id);
    if (!S.name.trim()) return;
    const undo = commit([{ put: 'clients', obj: { ...c, name: S.name.trim(), type: S.type, members: cleanMembers(S), onlineUrl: (S.onlineUrl || '').trim(), ...(S.color ? { color: S.color } : {}) } }]);
    closeSheet(); toast('Client saved', undo);
  },
  archiveClient() {
    const S = topSheet().S; const c = db.clients.get(S.id);
    const undo = commit([{ put: 'clients', obj: { ...c, active: c.active === false } }]);
    closeSheet(); toast(c.active === false ? 'Client restored' : 'Client archived', undo);
  },
  deleteClient() {
    const S = topSheet().S; const c = db.clients.get(S.id);
    if (!ask(`Delete ${c.name} with all packages, session history and their 1-on-1 bookings?\n\nTip: "Archive" keeps the history.`)) return;
    const ops = [{ del: 'clients', id: c.id }];
    all('packages').filter((p) => p.clientId === c.id).forEach((p) => ops.push({ del: 'packages', id: p.id }));
    all('logs').filter((l) => l.clientId === c.id).forEach((l) => ops.push({ del: 'logs', id: l.id }));
    all('events').forEach((e) => {
      if (e.category === 'pt' && e.clientId === c.id) ops.push({ del: 'events', id: e.id });
      else if ((e.attendees || []).includes(c.id)) ops.push({ put: 'events', obj: { ...e, attendees: e.attendees.filter((x) => x !== c.id) } });
    });
    const undo = commit(ops);
    closeSheet(true); toast(`Deleted ${esc(c.name)}`, undo);
  },
  newPackage(d) {
    const c = db.clients.get(d.id); const cur = activePackage(d.id);
    openSheet('pkg', { clientId: d.id, type: cur?.type || c.type, size: cur?.size || 8, paid: false, datePaid: today(), done: 0 });
  },
  editPackage(d) {
    const p = db.packages.get(d.id);
    openSheet('pkg', { editId: p.id, clientId: p.clientId, type: p.type, size: p.yearly ? 'Y' : p.size, startDate: p.startDate, endDate: p.endDate, paid: !!p.paid, datePaid: p.datePaid || today(), done: +p.usedBefore || 0 });
  },
  stepDone(d) { const S = topSheet().S; S.done = Math.max(0, Math.min((+S.done || 0) + +d.v, S.size === 'Y' ? 999 : +S.size || 999)); renderSheet(); },
  savePackage() {
    const S = topSheet().S;
    if (!+S.size && S.size !== 'Y') { S.err = 'Pick a package size.'; renderSheet(); return; }
    if (S.size === 'Y' && !((S.endDate || yearEnd(S.startDate || today())) > (S.startDate || today()))) { S.err = 'The end date must be after the start date.'; renderSheet(); return; }
    let ops;
    if (S.editId) {
      const p = db.packages.get(S.editId);
      ops = [{ put: 'packages', obj: { ...p, type: S.type, ...sizeFields(S, p.startDate), paid: !!S.paid, datePaid: S.paid ? (S.datePaid || today()) : null, usedBefore: +S.done || 0 } }];
    } else {
      ops = [];
      const cur = activePackage(S.clientId);
      if (cur) ops.push({ put: 'packages', obj: { ...cur, status: 'archived', archivedAt: today() } });
      const pk = { ...newPkg(S.clientId, S), usedBefore: +S.done || 0 };
      ops.push({ put: 'packages', obj: pk });
      // Group sessions logged before the package was entered count on it.
      if (!cur) looseLogs(S.clientId).forEach((l) => ops.push({ put: 'logs', obj: { ...l, packageId: pk.id } }));
    }
    const undo = commit(ops);
    closeSheet();
    toast(S.editId ? 'Package saved' : `New ${S.size === 'Y' ? 'yearly package' : `${S.size} pack`} started · ${esc(clientName(S.clientId))}`, undo);
  },
  deletePackage() {
    const S = topSheet().S; const p = db.packages.get(S.editId);
    const logs = all('logs').filter((l) => l.packageId === p.id);
    if (!ask(`Delete this ${p.yearly ? 'yearly package' : `${p.size} pack`}${logs.length ? ` and its ${logs.length} logged sessions` : ''}?`)) return;
    const undo = commit([{ del: 'packages', id: p.id }, ...logs.map((l) => ({ del: 'logs', id: l.id }))]);
    closeSheet(); toast('Package deleted', undo);
  },
  togglePaid(d) {
    const p = db.packages.get(d.id);
    const undo = commit([{ put: 'packages', obj: { ...p, paid: !p.paid, datePaid: !p.paid ? (p.datePaid || today()) : null } }]);
    toast(!p.paid ? `Marked paid · ${fmtDate(today())}` : 'Marked unpaid', undo);
  },
  manualLog(d) { openSheet('manualLog', { clientId: d.id, date: today() }); },
  saveManual(d) {
    const S = topSheet().S; const cs = clientState(S.clientId);
    if (!cs.pkg) return;
    const obj = { id: uid(), clientId: S.clientId, packageId: cs.pkg.id, eventId: null, slotDate: null, date: S.date, status: d.s, createdAt: Date.now() };
    const undo = commit([{ put: 'logs', obj }]);
    closeSheet();
    toast(`${STATUS[d.s].icon} ${STATUS[d.s].label} · ${esc(clientName(S.clientId))}${seqText(obj)}`, undo, `t-${d.s}`);
  },
  editLog(d) { openSheet('editLog', { id: d.id }); },
  togglePause(d) {
    const c = db.clients.get(d.id);
    const obj = c.paused ? { ...c, paused: false, pausedAt: null } : { ...c, paused: true, pausedAt: today() };
    const undo = commit([{ put: 'clients', obj }]);
    toast(obj.paused ? `⏸ ${esc(c.name)} paused` : `▶ ${esc(c.name)} resumed`, undo);
  },
  moreWeeks() { const S = topSheet().S; S.weeks = (S.weeks ?? 2) + 2; renderSheet(); },
  allWeeks() { topSheet().S.weeks = 0; renderSheet(); },
  lessWeeks() { topSheet().S.weeks = 2; renderSheet(); },
  quickLog(d) {
    const S = topSheet().S; const cid = S.id;
    const cs = clientState(cid);
    if (!cs.pkg && STATUS[d.s].deducts && db.clients.get(cid)?.type !== 'group') { toast(`${esc(clientName(cid))} has no active package — add one first`, null, 't-late'); return; }
    const obj = { id: uid(), clientId: cid, packageId: cs.pkg ? cs.pkg.id : null, eventId: d.e, slotDate: d.d, date: d.d, status: d.s, createdAt: Date.now() };
    const undo = commit([{ put: 'logs', obj }]);
    clearCache();
    toast(`${STATUS[d.s].icon} ${STATUS[d.s].label} · ${fmtDate(d.d, { weekday: true })}${seqText(obj)}`, undo, `t-${d.s}`);
  },
  setLogStatus(d) {
    const l = db.logs.get(topSheet().S.id);
    const undo = commit([{ put: 'logs', obj: { ...l, status: d.s } }]);
    closeSheet(); toast(`Changed to ${STATUS[d.s].label}`, undo);
  },
  deleteLog() {
    const id = topSheet().S.id;
    const undo = commit([{ del: 'logs', id }]);
    closeSheet(); toast('Log deleted', undo);
  },

  /* --- sync & data --- */
  signOut() { closeSheet(true); auth.signOut(); },
  backup() {
    download(`mvmt-tracking-backup-${today()}.json`, JSON.stringify(snapshot(), null, 2), 'application/json');
    toast('Backup saved');
  },
  importJson() { $('#importFile').click(); },
  pasteData() { openSheet('paste', { text: '' }); },
  doPaste() {
    const S = topSheet().S;
    let data;
    try { data = JSON.parse((S.text || '').trim()); } catch { S.err = 'That text is not complete. Copy all of it, from the first { to the last }.'; renderSheet(); return; }
    try { importData(data); } catch (err) { S.err = err.message; renderSheet(); }
  },
  csv() { download(`mvmt-tracking-sessions-${today()}.csv`, buildCsv(), 'text/csv;charset=utf-8'); toast('CSV exported'); },

  /* --- sign in --- */
  siCreate() { const { e, p } = siVals(); if (e && p) auth.email(e, p, true); },
  siGoogle() { auth.google(); },
  siReset() { const { e } = siVals(); if (!e) { sync.error = 'Type your email first, then tap "Forgot password?"'; render(); return; } auth.reset(e); },
};

const looseLogs = (cid) => (db.clients.get(cid)?.type === 'group' ? all('logs').filter((l) => l.clientId === cid && !l.packageId) : []);
const packName = (p) => (p.yearly ? 'Yearly' : `${p.size} Pack`);
const ofSize = (p) => (p.yearly ? '' : ` of ${p.size}`);

function siVals() { return { e: $('#siEmail')?.value.trim(), p: $('#siPass')?.value }; }

function yearEnd(start) { const d = parse(start); d.setFullYear(d.getFullYear() + 1); d.setDate(d.getDate() - 1); return addDays(start, Math.round((d - parse(start)) / 86400000)); }
function sizeFields(S, fallbackStart) {
  if (S.size !== 'Y') return { size: +S.size, yearly: false };
  const startDate = S.startDate || fallbackStart || today();
  return { size: 0, yearly: true, startDate, endDate: S.endDate || yearEnd(startDate) };
}
function newPkg(clientId, S) {
  return { id: uid(), clientId, type: S.type, startDate: today(), ...sizeFields(S), paid: !!S.paid, datePaid: S.paid ? (S.datePaid || today()) : null, status: 'active', createdAt: Date.now() };
}

function saveEvent(S) {
  S.err = '';
  const ops = [];
  let clientId = S.clientId;
  if (S.category === 'pt') {
    if (clientId === '__new') {
      if (!S.newClient?.trim()) { S.err = 'Type the new client’s name.'; renderSheet(); return; }
      const c = { id: uid(), name: S.newClient.trim(), type: 'pt', active: true, color: nextColor(all('clients')), createdAt: Date.now() };
      ops.push({ put: 'clients', obj: c }); clientId = c.id;
    }
    if (!clientId) { S.err = 'Choose a client.'; renderSheet(); return; }
  }
  let attendees = S.attendees; let title = (S.title || '').trim();
  const useDays = S.recurring && !(S.id && S.scope === 'one');
  if (useDays && !S.days.length) { S.err = 'Pick at least one day.'; renderSheet(); return; }
  if (!useDays && !S.date) { S.err = 'Pick a date.'; renderSheet(); return; }
  if (S.category === 'group' && S.newGroup) {
    if (!title) { S.err = 'Type the group’s name.'; renderSheet(); return; }
    if (activeClients('group').some((c) => c.name.trim().toLowerCase() === title.toLowerCase())) { S.err = 'That group already exists. Pick it from the list.'; renderSheet(); return; }
    const g = { id: uid(), name: title, type: 'group', active: true, members: cleanMembers({ type: 'group', members: S.members }), color: nextColor(all('clients')), createdAt: Date.now() };
    ops.push({ put: 'clients', obj: g });
    if (S.size) ops.push({ put: 'packages', obj: newPkg(g.id, { ...S, type: 'group', startDate: S.size === 'Y' ? S.startDate : undefined }) });
    attendees = [g.id];
  }
  if (S.category === 'group' && !title && attendees.length === 1) title = clientName(attendees[0]);
  const base = {
    category: S.category, start: +S.start, duration: +S.duration,
    title: S.category === 'pt' ? '' : title || (S.category === 'group' ? 'Group Class' : S.category === 'work' ? 'Meeting' : 'Personal'),
    clientId: S.category === 'pt' ? clientId : null,
    attendees: S.category === 'group' ? attendees : [],
    note: (S.note || '').trim(),
  };
  const t = today();
  if (!S.id) {
    if (S.recurring) S.days.forEach((day) => ops.push({ put: 'events', obj: { id: uid(), ...base, recurring: true, day, startDate: t, skips: [], createdAt: Date.now() } }));
    else ops.push({ put: 'events', obj: { id: uid(), ...base, recurring: false, date: S.date, createdAt: Date.now() } });
  } else {
    const ev = db.events.get(S.id);
    if (ev.recurring && S.scope === 'one') {
      // Move just this week: skip the series that day, add a one-off at the new date/time.
      ops.push({ put: 'events', obj: { ...ev, skips: [...new Set([...(ev.skips || []), S.occDate])] } });
      ops.push({ put: 'events', obj: { id: uid(), ...base, recurring: false, date: S.date, movedFrom: ev.id, createdAt: Date.now() } });
    } else if (ev.recurring) {
      const day = S.days[0];
      const timingChanged = day !== ev.day || base.start !== ev.start || base.duration !== ev.duration;
      if (timingChanged && ev.startDate && ev.startDate < t) {
        // Keep past weeks as they were; the new timing starts today.
        ops.push({ put: 'events', obj: { ...ev, endDate: addDays(t, -1) } });
        ops.push({ put: 'events', obj: { id: uid(), ...base, recurring: true, day, startDate: t, skips: [], createdAt: Date.now() } });
      } else {
        ops.push({ put: 'events', obj: { ...ev, ...base, day } });
      }
    } else {
      ops.push({ put: 'events', obj: { ...ev, ...base, date: S.date } });
    }
  }
  const undo = commit(ops);
  closeSheet(true);
  toast(S.id ? 'Booking saved' : 'Added to schedule', undo);
}

function buildCsv() {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['Client', 'Client type', 'Package size', 'Package status', 'Paid', 'Date paid', 'Session date', 'Session #', 'Status', 'Booked date', 'Booked time']];
  const logs = all('logs').sort((a, b) => clientName(a.clientId).localeCompare(clientName(b.clientId)) || (a.date < b.date ? -1 : 1));
  clearCache();
  logs.forEach((l) => {
    const c = db.clients.get(l.clientId); const p = db.packages.get(l.packageId); const ev = l.eventId ? db.events.get(l.eventId) : null;
    const seq = p ? pkgStats(p).seq.get(l.id) : '';
    rows.push([c?.name, c?.type === 'group' ? 'Group' : '1-on-1', p?.size, p ? (p.status === 'archived' ? 'Past' : 'Current') : '', p?.paid ? 'Yes' : 'No', p?.datePaid,
      l.date, seq || '', STATUS[l.status]?.label, l.slotDate, ev ? fmtTime(ev.start) : '']);
  });
  return '﻿' + rows.map((r) => r.map(q).join(',')).join('\r\n');
}

/* =========================================================
   Event wiring
   ========================================================= */

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = ACT[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el.dataset, el, e); }
});

document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.id === 'search') { ui.search = el.value; $('#cards').innerHTML = clientCards(); return; }
  if (el.dataset.member != null && topSheet()) { topSheet().S.members[+el.dataset.member] = el.value; return; }
  if (el.dataset.bind && topSheet()) {
    topSheet().S[el.dataset.bind] = el.type === 'checkbox' ? el.checked : el.value;
    if (el.hasAttribute('data-rerender') || el.type === 'date') renderSheet();
  }
});

document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.bind && topSheet() && el.tagName === 'SELECT') { topSheet().S[el.dataset.bind] = el.value; renderSheet(); }
  const k = el.dataset.change;
  if (!k) return;
  if (k === 'addDropIn' && el.value) { topSheet().S.dropIns.push(el.value); renderSheet(); }
  if (k === 'paidDate') { const p = db.packages.get(el.dataset.id); const undo = commit([{ put: 'packages', obj: { ...p, datePaid: el.value } }]); toast(`Paid date · ${fmtDate(el.value)}`, undo); }
  if (k === 'logNote') { const l = db.logs.get(topSheet().S.id); if (l && (l.note || '') !== el.value.trim()) { const undo = commit([{ put: 'logs', obj: { ...l, note: el.value.trim() } }]); toast('Note saved', undo); } }
  if (k === 'logDate') { const l = db.logs.get(topSheet().S.id); if (el.value) { const undo = commit([{ put: 'logs', obj: { ...l, date: el.value } }]); toast(`Date changed · ${fmtDate(el.value)}`, undo); } }
});

document.addEventListener('submit', (e) => {
  if (e.target.id === 'signinForm') { e.preventDefault(); const { e: em, p } = siVals(); auth.email(em, p, false); }
});

// A schedule file ("merge": true) only ADDS: clients matched by name are kept, a weekly slot is skipped if
// that client already has one on the same day and time. Nothing is deleted or changed.
function importData(data) {
  if (data && data.merge === true) { mergeSchedule(data); return; }
  if (!data || !['clients', 'packages', 'events', 'logs'].every((k) => Array.isArray(data[k]))) throw new Error('Not an mvmt tracking backup');
  if (!ask(`Replace ALL current data with this backup?\n\n${data.clients.length} clients · ${data.packages.length} packages · ${data.events.length} bookings · ${data.logs.length} sessions`)) return;
  const undo = replaceAll(data);
  closeSheet(true);
  toast('Backup imported', undo);
}

// "clean": true = start fresh: everything now in the app is removed first, then the schedule is added.
function mergeSchedule(data) {
  const ops = []; const ids = {}; let newClients = 0, newSlots = 0, kept = 0;
  const clean = data.clean === true;
  if (clean) ['clients', 'packages', 'events', 'logs'].forEach((c) => all(c).forEach((o) => ops.push({ del: c, id: o.id })));
  const clients = clean ? [] : all('clients');
  for (const c of data.clients || []) {
    const found = clients.find((x) => sameClient(x.name, c.name));
    if (found) { ids[c.name] = found.id; continue; }
    const obj = { id: uid(), name: c.name, type: c.type || 'pt', active: true, color: nextColor(clients), createdAt: Date.now(), ...(c.onlineUrl ? { onlineUrl: c.onlineUrl } : {}) };
    ids[c.name] = obj.id; clients.push(obj); ops.push({ put: 'clients', obj }); newClients += 1;
  }
  const events = clean ? [] : all('events');
  for (const s of data.slots || []) {
    const clientId = ids[s.client];
    if (!clientId) continue;
    const dup = events.some((e) => e.recurring && e.category === 'pt' && e.clientId === clientId && e.day === s.day && e.start === s.start && (!e.endDate || e.endDate >= today()));
    if (dup) { kept += 1; continue; }
    const obj = { id: uid(), category: 'pt', clientId, recurring: true, day: s.day, start: s.start, duration: s.duration || 60,
      startDate: s.startDate || today(), skips: [], title: '', note: '', attendees: [], createdAt: Date.now() };
    events.push(obj); ops.push({ put: 'events', obj }); newSlots += 1;
  }
  // packages: { client, size, type, startDate, paid, datePaid, sessions: ['YYYY-MM-DD' | { date, status }] }
  let newPkgs = 0, newLogs = 0;
  const pkgs = clean ? [] : all('packages');
  for (const k of data.packages || []) {
    const clientId = ids[k.client] || (clients.find((x) => sameClient(x.name, k.client)) || {}).id;
    if (!clientId || !(+k.size > 0)) continue;
    const mine = pkgs.filter((x) => x.clientId === clientId && x.status !== 'archived');
    if (mine.some((x) => x.startDate === k.startDate && +x.size === +k.size)) continue;
    mine.forEach((x) => ops.push({ put: 'packages', obj: { ...x, status: 'archived', archivedAt: today() } }));
    const pk = { id: uid(), clientId, type: k.type || 'pt', size: +k.size, paid: !!k.paid, datePaid: k.paid ? (k.datePaid || k.startDate) : null,
      status: 'active', startDate: k.startDate || today(), createdAt: Date.now(),
      ...(+k.used > 0 ? { usedBefore: +k.used, lastBefore: k.lastDate || null } : {}) };
    pkgs.push(pk); ops.push({ put: 'packages', obj: pk }); newPkgs += 1;
    for (const x of k.sessions || []) {
      const date = typeof x === 'string' ? x : x.date; const status = (typeof x === 'object' && x.status) || 'attended';
      ops.push({ put: 'logs', obj: { id: uid(), clientId, packageId: pk.id, eventId: null, slotDate: null, date, status, createdAt: Date.now() } }); newLogs += 1;
    }
  }
  if (!newClients && !newSlots && !newPkgs && !clean) { toast(`Nothing new: everything in this text is already in.`); return; }
  const msg = clean
    ? `Start fresh with this schedule?\n\nEverything in the app now is removed, then ${newClients} clients and ${newSlots} weekly slots are added.`
    : `Add this?\n\n${newClients} new clients · ${newSlots} new weekly slots${kept ? ` · ${kept} already there (skipped)` : ''}${newPkgs ? `\n${newPkgs} packages · ${newLogs} past sessions logged (a client's older open package is archived)` : ''}\n\nNothing else is deleted or changed.`;
  if (!ask(msg)) return;
  const undo = commit(ops);
  closeSheet(true);
  toast(newPkgs ? `Added ${newPkgs} packages · ${newLogs} sessions` : `Added ${newClients} clients and ${newSlots} weekly slots`, undo);
}

$('#importFile').addEventListener('change', async (e) => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  try {
    importData(JSON.parse(await file.text()));
  } catch (err) { toast(`Import failed: ${esc(err.message)}`, null, 't-late'); }
});

document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && topSheet()) closeSheet(); });
phoneMQ.addEventListener('change', render);
// Keep "now" line and pending states fresh.
setInterval(() => { if (!document.hidden && !topSheet()) render(); }, 60_000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    if (ui.weekStart !== weekStartOf(today()) && ui.view === 'schedule' && !topSheet()) { ui.weekStart = weekStartOf(today()); ui.selDate = firstDay(); }
    render();
  }
});

/* =========================================================
   Boot
   ========================================================= */

document.documentElement.dataset.theme = (() => { try { return localStorage.getItem('mvmt-tracking.theme'); } catch { return null; } })() || 'light';
$('meta[name=theme-color]').content = document.documentElement.dataset.theme === 'dark' ? '#0B0B0B' : '#FFFFFF';
onChange(render);
startStore().then(async () => {
  if (window.MVMT_DEMO && !all('clients').length) (await import('./demo.js')).seedDemo(commit);
});
render();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    // look for an update each time the app comes back to the screen (installed apps are often resumed, not reopened)
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
  // a new version took over: reload once so it shows, unless a sheet is open (don't lose typing)
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded || ui.sheets.length) return;
    reloaded = true; location.reload();
  });
}
