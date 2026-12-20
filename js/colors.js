// Client colours: deep, muted shades (mvmt rule: never bright or cartoonish).
// Meetings and Personal have their own colours (styles.css --c-work / --c-personal),
// kept apart from this list so a client never looks like a meeting.
export const CLIENT_COLORS = [
  '#114A39', // forest
  '#8F3F1F', // rust
  '#4E6E96', // slate blue
  '#9C7420', // ochre
  '#5A3D6E', // plum
  '#2E6F73', // deep teal
  '#8A3B4E', // wine
  '#5B6B2E', // olive
  '#B0703A', // copper
  '#3F5873', // steel
  '#4A7A62', // sage
  '#7A4E6E', // mauve
  '#3B6E8F', // ocean
  '#6B4F2A', // bronze
  '#866A9A', // dusk
  '#567D46', // fern
];

const isHex = (s) => /^#[0-9a-f]{6}$/i.test(s || '');

export const clientColor = (c) => (c && isHex(c.color) ? c.color : 'var(--c-pt)');

/** The least-used colour, first in list order on a tie. */
export function nextColor(clients) {
  const used = new Map(CLIENT_COLORS.map((x) => [x, 0]));
  clients.forEach((c) => { if (used.has(c.color)) used.set(c.color, used.get(c.color) + 1); });
  let best = CLIENT_COLORS[0];
  CLIENT_COLORS.forEach((x) => { if (used.get(x) < used.get(best)) best = x; });
  return best;
}

/** Ops that give every client without a colour its own one (oldest first). */
export function missingColorOps(clients) {
  const pool = clients.filter((c) => isHex(c.color));
  const ops = [];
  [...clients].filter((c) => !isHex(c.color))
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0) || String(a.name).localeCompare(String(b.name)))
    .forEach((c) => { const obj = { ...c, color: nextColor(pool) }; pool.push(obj); ops.push({ put: 'clients', obj }); });
  return ops;
}
