// mvmt tracking — small helpers for dates, times and HTML.
// Dates are stored as local 'YYYY-MM-DD' strings. Times are minutes after midnight.

export const DAY_SHORT = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'];
export const DAY_FULL = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
export const START_MIN = 6 * 60 + 30;   // 6:30 AM
export const END_MIN = 20 * 60;         // 8:00 PM
export const SNAP = 15;                 // 15-minute grid
export const PACK_SIZES = [1, 4, 8, 12, 16];
export const DURATIONS = [30, 45, 60, 75, 90, 120];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function parse(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); }
export function addDays(s, n) { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
export const today = () => iso(new Date());
export function nowMin() { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); }

/** Column in the coaching week: Sat=0 … Thu=5, Fri=6 (day off). */
export const colOf = (s) => (parse(s).getDay() + 1) % 7;
export const isFriday = (s) => colOf(s) === 6;

/** Saturday that starts the week containing s. Friday rolls forward to the next week. */
export function weekStartOf(s) {
  const c = colOf(s);
  return c === 6 ? addDays(s, 1) : addDays(s, -c);
}
export const weekDates = (ws) => [0, 1, 2, 3, 4, 5].map((i) => addDays(ws, i));

export function fmtTime(m, short = false) {
  let h = Math.floor(m / 60); const mi = m % 60;
  const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
  return short ? `${h}:${pad(mi)}` : `${h}:${pad(mi)} ${ap}`;
}
export function fmtRange(start, dur) { return `${fmtTime(start, true)}–${fmtTime(start + dur)}`; }

/** '13 Dec' / 'Sat 13 Dec' / 'Sat 13 Dec 2026' */
export function fmtDate(s, { weekday = false, year = false } = {}) {
  if (!s) return '—';
  const d = parse(s);
  let out = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  if (weekday) out = `${WEEKDAYS[d.getDay()]} ${out}`;
  if (year) out += ` ${d.getFullYear()}`;
  return out;
}

export const timeOptions = () => {
  const out = [];
  for (let m = START_MIN; m < END_MIN; m += SNAP) out.push(m);
  return out;
};

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export function download(filename, text, type) {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
