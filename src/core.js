/* ---------- flight maths (no page access, so it can be tested on its own) ---------- */
const R = 6371, RAD = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const vec = (la, lo) => { la *= RAD; lo *= RAD; return [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const norm = a => mul(a, 1 / (Math.hypot(...a) || 1));
const latlon = v => ({ lat: Math.asin(clamp(v[2], -1, 1)) / RAD, lon: Math.atan2(v[1], v[0]) / RAD });
const angle = (a, b) => Math.atan2(Math.hypot(...cross(a, b)), dot(a, b));
const km = (a, b) => angle(vec(a.lat, a.lon), vec(b.lat, b.lon)) * R;
function along(a, b, f) { // point a fraction f of the way along the shortest path
  const w = angle(a, b); if (w < 1e-9) return a;
  return norm(add(mul(a, Math.sin((1 - f) * w) / Math.sin(w)), mul(b, Math.sin(f * w) / Math.sin(w))));
}
function bearing(a, b) {
  const x = RAD * (b.lon - a.lon), p = a.lat * RAD, q = b.lat * RAD;
  return (Math.atan2(Math.sin(x) * Math.cos(q), Math.cos(p) * Math.sin(q) - Math.sin(p) * Math.cos(q) * Math.cos(x)) / RAD + 360) % 360;
}

/* Typical flight for a distance: climb, cruise, descent, average winds aloft, and a few percent for routing.
   Returns tables of distance (km) and time (s) so either can be looked up from the other. */
function profile(A, B) {
  const D = Math.max(km(A, B), 1), a = vec(A.lat, A.lon), b = vec(B.lat, B.lon), N = 240;
  const top = clamp(4500 + D * 7, 5000, D > 5000 ? 11600 : 11000);          // cruise altitude, metres
  const cruise = clamp(780 + D * .022, 790, 905);                          // cruise airspeed, km/h
  const up = Math.min(240, D * .42), down = Math.min(260, D * .45), stretch = 1.05 + 55 / Math.max(D, 200);
  const dist = [0], time = [0], alt = [0], spd = [260];
  const at = x => {
    const e = Math.min(x / up, (D - x) / down, 1), s = Math.sqrt(clamp(e, 0, 1));
    const p = latlon(along(a, b, x / D)), q = latlon(along(a, b, Math.min(1, (x + 5) / D)));
    const brg = x + 5 < D ? bearing(p, q) : 0, L = Math.abs(p.lat);
    const west = 78 * Math.exp(-(((L - 41) / 15) ** 2)) - 10 * Math.exp(-((L / 12) ** 2));
    let w = west * Math.sin(brg * RAD); w *= w > 0 ? 1.15 : .8;             // crews ride tailwinds and dodge headwinds
    return { h: top * (e < 1 ? Math.sin(clamp(e, 0, 1) * Math.PI / 2) : 1), v: 260 + (cruise - 260) * s + w * s };
  };
  for (let i = 1; i <= N; i++) {
    const x0 = D * (i - 1) / N, x = D * i / N, m = at((x0 + x) / 2), e = at(x);
    dist.push(x); time.push(time[i - 1] + (x - x0) * stretch / m.v * 3600); alt.push(i === N ? 0 : e.h); spd.push(e.v);
  }
  return { D, T: time[N], dist, time, alt, spd };
}
function interp(xs, ys, x) {
  if (x <= xs[0]) return ys[0]; let a = 0, b = xs.length - 1; if (x >= xs[b]) return ys[b];
  while (b - a > 1) { const m = (a + b) >> 1; xs[m] <= x ? a = m : b = m; }
  return ys[a] + (ys[b] - ys[a]) * (x - xs[a]) / (xs[b] - xs[a] || 1);
}

/* Flight = { from, to, prof, off (ms), dur (s), fix }. A GPS fix replaces the start of the path and re-times the landing. */
const landing = f => f.fix ? f.fix.t + f.fix.left * 1000 : f.off + f.dur * 1000;
function gpsFix(f, p) { // p = {lat, lon, t, speed km/h or null, alt m or null}
  const left = km(p, f.to), k = f.dur / f.prof.T, P = f.prof;
  let s = (P.T - interp(P.dist, P.time, P.D - Math.min(left, P.D))) * k;    // usual time left from this far out
  if (left > P.D) s += (left - P.D) / 850 * 3600;
  const down = Math.min(260, P.D * .45);
  if (p.speed > 500 && left > down) {                                       // at cruise: trust the measured speed, more so close in
    const tail = (P.T - interp(P.dist, P.time, P.D - down)) * k, meas = (left - down) * 1.03 / p.speed * 3600 + tail;
    const w = clamp(1 - left / 9000, .35, .85); s = s * (1 - w) + meas * w;
  }
  return { lat: p.lat, lon: p.lon, t: p.t, left: s, km: left, speed: p.speed, alt: p.alt };
}
function stateAt(f, now) {
  const P = f.prof, k = f.dur / P.T, land = landing(f), start = f.fix ? f.fix.t : f.off;
  const A = f.fix && now >= f.fix.t ? f.fix : f.from, useFix = A === f.fix;
  const t0 = f.off, total = (land - t0) / 1000;
  let left = clamp((land - now) / 1000, 0, useFix ? f.fix.left : total), dLeft;
  const full = useFix ? f.fix.left : total, D = km(A, f.to);
  if (useFix) { // scale the usual curve so it starts exactly at the fix
    const g = s => P.D - interp(P.time, P.dist, P.T - Math.min(s / k, P.T)); const g0 = g(full) || 1;
    dLeft = full > 0 ? D * clamp(full / k > P.T ? left / full : g(left) / g0, 0, 1) : 0;
  } else dLeft = P.D - interp(P.time, P.dist, P.T * (1 - left / Math.max(total, 1)));
  const v = along(vec(A.lat, A.lon), vec(f.to.lat, f.to.lon), D ? 1 - dLeft / D : 1), pos = latlon(v), x = P.D - Math.min(dLeft, P.D);
  const phase = now < t0 && !useFix ? 'before' : left <= 0 ? 'landed' : 'air';
  const fresh = useFix && now - f.fix.t < 9e4;
  return { phase, v, ...pos, kmLeft: dLeft, left, land, frac: clamp((now - t0) / Math.max(land - t0, 1), 0, 1),
    head: dLeft > 1 ? bearing(pos, f.to) : bearing(latlon(along(vec(A.lat, A.lon), vec(f.to.lat, f.to.lon), .98)), f.to),
    alt: phase !== 'air' ? 0 : fresh && f.fix.alt != null ? f.fix.alt : interp(P.dist, P.alt, x),
    speed: phase !== 'air' ? 0 : fresh && f.fix.speed != null ? f.fix.speed : interp(P.dist, P.spd, x) / (useFix ? 1 : total / P.T) };
}

function parseFlight(s) {
  s = s.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const m = s.match(/^([A-Z]{3})0*([1-9]\d{0,3})[A-Z]?$/) || s.match(/^([A-Z][A-Z0-9]|[0-9][A-Z])0*([1-9]\d{0,3})[A-Z]?$/);
  return m && { code: m[1], num: +m[2] };
}
const dtf = {};
function parts(t, tz) {
  const f = dtf[tz] ??= new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  const o = {}; for (const p of f.formatToParts(t)) o[p.type] = p.value; return { date: `${o.year}-${o.month}-${o.day}`, time: `${o.hour}:${o.minute}` };
}
function toUTC(date, time, tz) { // wall-clock time in a zone -> timestamp
  const want = Date.parse(`${date}T${time}:00Z`); let t = want;
  for (let i = 0; i < 3; i++) { const p = parts(t, tz); t += want - Date.parse(`${p.date}T${p.time}:00Z`); } return t;
}
function sun(t) { // direction of the sun, unit vector in earth coordinates
  const d = t / 864e5 - 10957.5, g = (357.529 + .98560028 * d) * RAD, L = (280.459 + .98564736 * d + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * RAD, e = 23.44 * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L)), gmst = (280.46062 + 360.98564737 * d) * RAD;
  return vec(dec / RAD, (ra - gmst) / RAD);
}
function inRing(r, x, y) { // ring is delta-coded lon,lat in hundredths of a degree
  let c = false, px = 0, py = 0, fx, fy, n = r.length; x *= 100; y *= 100;
  for (let i = 0; i < n; i += 2) {
    const qx = px + r[i], qy = py + r[i + 1];
    if (i) { if ((py > y) !== (qy > y) && x < (qx - px) * (y - py) / (qy - py) + px) c = !c; } else { fx = qx; fy = qy; }
    px = qx; py = qy;
  }
  if ((py > y) !== (fy > y) && x < (fx - px) * (y - py) / (fy - py) + px) c = !c; return c;
}
const inside = (list, p) => (list.find(c => c[1].some(r => inRing(r, p.lon, p.lat))) || [])[0];
function readRoutes(buf, airlines) { // -> { ICAO code: Map(number -> [airport ids]) }
  const u = new Uint8Array(buf), h = new DataView(buf); let a = 12, b = a + h.getUint32(0, true), c = b + h.getUint32(4, true);
  const out = {}, vi = i => { let n = 0, s = 0, x; do { x = u[i++]; n |= (x & 127) << s; s += 7; } while (x > 127); return [n, i]; };
  for (const [icao, , , count] of airlines) {
    const m = new Map(); let n = 0, d;
    for (let i = 0; i < count; i++) { [d, a] = vi(a); n += d; const L = u[b++], ids = []; for (let j = 0; j < L; j++) { [d, c] = vi(c); ids.push(d); } m.set(n, ids); }
    out[icao] = m;
  } return out;
}
// Tickets show the big airline, but smaller partners often fly the route under their own code.
const PARTNERS = { UA: 'SKW RPA ASH GJS UCA', DL: 'EDV SKW RPA', AA: 'ENY JIA PDT SKW RPA ASH', AS: 'QXE SKW', AC: 'JZA ROU', WS: 'WEN', BA: 'CFE SHT EFW', LH: 'CLH DLA', KL: 'KLC', AF: 'HOP', IB: 'ANE IBS', QF: 'QLK QJE NWK', U2: 'EZY EJU EZS', W6: 'WZZ WMT WUK', FR: 'RYR RUK MAY', NH: 'AKX AJX', JL: 'JTA JAC', TK: 'TKJ', LX: 'EDW', DY: 'NOZ NSZ', AZ: 'CYL', NZ: 'RLK' };
function findFlight(q, data) {
  if (!q) return []; const seen = new Set(), out = [], take = (i, partner) => {
    const al = data.al.find(a => a[0] === i), ids = data.routes[i]?.get(q.num); if (!al || !ids || seen.has(i)) return; seen.add(i);
    out.push({ airline: al[2], icao: i, partner, ids, busy: al[3] });
  };
  data.al.filter(a => q.code.length === 3 ? a[0] === q.code : a[1] === q.code).sort((a, b) => b[3] - a[3]).forEach(a => take(a[0], false));
  (PARTNERS[q.code] || '').split(' ').forEach(i => i && take(i, true)); return out;
}
