// Link from each Kinetic client to their profile on the online coaching site (my.getmvmt.com).
// The link is stored with the client (Edit client → Online profile link), never in this file:
// these files are public, so no client names may live here.
export function onlineUrl(c) {
  return c && c.onlineUrl && /^https?:\/\//.test(c.onlineUrl) ? c.onlineUrl : '';
}

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z]/g, '');
// Same person? Names equal once spaces, dots and capitals are ignored.
export function sameClient(a, b) {
  const x = norm(a);
  return !!x && x === norm(b);
}
