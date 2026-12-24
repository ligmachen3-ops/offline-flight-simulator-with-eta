/* ---------- the page ---------- */
const $ = id => document.getElementById(id), b64 = id => Uint8Array.from(atob($(id).textContent.trim()), c => c.charCodeAt(0));
const unzip = async id => new Response(new Blob([b64(id)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
function G_load(ids, done) { ids.forEach((id, i) => { const im = new Image(); im.onload = () => done(im, i); im.src = 'data:image/jpeg;base64,' + $(id).textContent.trim(); }); }
const store = { get() { try { return JSON.parse(localStorage.getItem('flightsim')) || {}; } catch { return {}; } }, set(o) { try { localStorage.setItem('flightsim', JSON.stringify(o)); } catch { } } };
(async () => {
  const data = JSON.parse(new TextDecoder().decode(await unzip('dmeta'))); data.routes = readRoutes(await unzip('droutes'), data.al);
  const AP = data.ap.map(a => ({ iata: a[0], icao: a[1], city: a[2] || a[3], name: a[3], cc: a[4], lat: a[5], lon: a[6], tz: data.tz[a[7]], use: a[8], v: vec(a[5], a[6]), key: `${a[2]} ${a[3]}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() }));
  const byCode = c => AP.find(a => a.icao === c), code = a => a.iata || a.icao;
  const S = { from: null, to: null, f: null, view: 'map', pre: null, playing: false, units: /^en-(US|LR|MM)|^en$/.test(navigator.language) ? 'mi' : 'km', q: '' }, saved = store.get(); if (saved.units) S.units = saved.units;
  let globe = null; try { globe = makeGlobe($('gl'), $('lb'), data); } catch (e) { console.error(e); } if (!globe) { $('nogl').hidden = false; $('views').hidden = true; }
  const save = () => store.set({ units: S.units, q: $('num').value, from: S.from?.icao, to: S.to?.icao, date: $('date').value, dep: $('dep').value, arr: $('arr').value, off: S.f?.off, dur: S.f?.dur, fix: S.f?.fix });
  const clock = (t, tz) => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: tz }).format(t);
  const span = s => { const m = Math.max(0, Math.round(s / 60)), h = Math.floor(m / 60); return h ? `${h} h ${m % 60} min` : `${m} min`; };
  const dist = k => Math.round(S.units === 'mi' ? k * .621371 : k).toLocaleString() + ' ' + S.units;

  /* flight number and airports */
  const legs = r => { const o = []; for (let i = 0; i + 1 < r.ids.length; i++) o.push([r.ids[i], r.ids[i + 1]]); return o; };
  function setAp(id, a) { S[id] = a; $(id).value = a ? `${a.city} (${code(a)})` : ''; $(id + 'l').hidden = true; $(id).setAttribute('aria-expanded', false); note(); wake(); }
  function note() {
    if (S.from && S.to && S.from !== S.to) $('tznote').textContent = `Use the times on your ticket. About ${span(profile(S.from, S.to).T)} in the air.`; else $('tznote').textContent = 'Use the times on your ticket.';
    if (S.from && !$('date').dataset.set) $('date').value = parts(Date.now(), S.from.tz).date;
  }
  function search() {
    const q = parseFlight($('num').value), box = $('hits'); box.textContent = ''; if (!q) return;
    const opts = findFlight(q, data).flatMap(r => legs(r).map(l => ({ r, l }))).slice(0, 5);
    if (!opts.length) { const p = document.createElement('p'); p.className = 'note'; p.textContent = "Not in the offline list. Pick your airports below and it'll still work."; box.append(p); return; }
    const pick = (o, b) => { setAp('from', AP[o.l[0]]); setAp('to', AP[o.l[1]]); [...box.children].forEach(x => x.setAttribute('aria-pressed', x === b)); };
    opts.forEach((o, i) => {
      const b = document.createElement('button'), t = document.createElement('b'), s = document.createElement('span'); b.type = 'button'; t.textContent = `${AP[o.l[0]].city} to ${AP[o.l[1]].city}`;
      s.textContent = `${o.r.airline}${o.r.partner ? ' (partner airline)' : ''}, ${code(AP[o.l[0]])} to ${code(AP[o.l[1]])}`; b.append(t, s); b.onclick = () => pick(o, b); box.append(b); if (!i) pick(o, b);
    });
  }
  $('num').oninput = search;
  for (const id of ['from', 'to']) {
    const inp = $(id), ul = $(id + 'l'); let list = [], cur = 0;
    const show = () => { ul.textContent = ''; list.forEach((a, i) => { const li = document.createElement('li'); li.role = 'option'; li.setAttribute('aria-selected', i === cur); li.textContent = `${a.city} (${code(a)}) ${a.name !== a.city ? a.name : ''}`; li.onpointerdown = e => { e.preventDefault(); setAp(id, a); }; ul.append(li); }); ul.hidden = !list.length; inp.setAttribute('aria-expanded', !!list.length); };
    inp.oninput = () => { S[id] = null; cur = 0; const q = inp.value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), Q = q.toUpperCase();
      list = q.length < 2 ? [] : AP.map(a => [a.iata === Q || a.icao === Q ? 1e6 : a.key.startsWith(q) ? 1e5 + a.use : a.key.includes(' ' + q) ? a.use + 1 : 0, a]).filter(x => x[0]).sort((a, b) => b[0] - a[0]).slice(0, 5).map(x => x[1]); show(); };
    inp.onkeydown = e => { if (ul.hidden) return; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); cur = (cur + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length; show(); } else if (e.key === 'Enter') { e.preventDefault(); setAp(id, list[cur]); } else if (e.key === 'Escape') ul.hidden = true; };
    inp.onblur = () => { if (!S[id] && list.length && inp.value.trim().length > 1) setAp(id, list[cur]); ul.hidden = true; }; inp.onfocus = () => inp.select();
  }
  $('date').oninput = () => { $('date').dataset.set = 1; };
  $('setup').onsubmit = e => {
    e.preventDefault(); const say = (t, id) => { $('msg').textContent = t; $(id).focus(); };
    if (!S.from) return say('Where are you flying from?', 'from'); if (!S.to) return say('Where are you flying to?', 'to'); if (S.from === S.to) return say('From and To are the same airport.', 'to');
    if (!$('date').value) return say('Add your departure date.', 'date'); if (!$('dep').value) return say('Add the departure time on your ticket.', 'dep');
    const prof = profile(S.from, S.to), gate = toUTC($('date').value, $('dep').value, S.from.tz), off = gate + 17 * 6e4; let dur = prof.T;
    if ($('arr').value) { // ticket times are gate to gate: allow 17 min to get airborne, 8 to park
      let t = toUTC(parts(gate, S.to.tz).date, $('arr').value, S.to.tz) - 864e5; while (t - gate < (prof.T * .6 + 900) * 1000) t += 864e5;
      dur = (t - 8 * 6e4 - off) / 1000; if (dur > prof.T * 1.6 + 1800) return say(`That arrival time doesn't fit this route (usually about ${span(prof.T)} in the air). Check it, or leave it blank.`, 'arr');
    }
    $('msg').textContent = ''; const same = S.f && S.f.from === S.from && S.f.to === S.to && S.f.gate === gate && S.f.arr === $('arr').value;
    if (!same) S.f = { from: S.from, to: S.to, prof, off, dur, gate, arr: $('arr').value, fix: null }; S.pre = null; save(); open();
  };
  $('cancel').onclick = () => { setAp('from', S.f.from); setAp('to', S.f.to); open(); };
  $('edit').onclick = () => { $('setup').hidden = false; $('fly').hidden = true; $('cancel').hidden = false; document.body.className = 'setup'; stop(); S.pre = null; resize(); };
  function open() { $('setup').hidden = true; $('fly').hidden = false; document.body.className = ''; $('panel').scrollTop = 0; const q = parseFlight($('num').value); $('title').textContent = q ? `${q.code} ${q.num}` : `${code(S.f.from)} to ${code(S.f.to)}`; resize(); setView(S.view); tick(); }

  /* flight panel */
  const now = () => S.pre ?? Date.now(); let last = null;
  function place(p) {
    let best = null, bd = 1e9; for (const c of data.cities) { const d = angle(p.v, c.v ??= vec(c[1], c[2])) * R; if (d < bd) { bd = d; best = c; } }
    const land = inside(data.countries, p), sea = inside(data.seas, p)?.toLowerCase().replace(/(^| )(?!of )\w/g, x => x.toUpperCase()), over = (land && (/^(United|Philippines|Netherlands|Bahamas|Maldives|Democratic|Republic of|Gambia)| (Islands|Republic|Emirates)$/.test(land) ? 'the ' : '') + land) || (sea && `the ${sea}`);
    const dir = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round(bearing({ lat: best[1], lon: best[2] }, p) / 45) % 8];
    const near = bd < 25 ? `right by ${best[0]}` : `${dist(bd)} ${dir} of ${best[0]}`; return over ? `Over ${over}, ${near}` : near[0].toUpperCase() + near.slice(1);
  }
  const apt = a => a.name.includes(a.city) ? `At ${a.name} airport` : `At ${a.name} airport, ${a.city}`;
  function panel(s) {
    const f = S.f, real = Date.now(), z = f.to.tz, day = parts(s.land, z).date !== parts(real, z).date ? new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: z }).format(s.land) + ' ' : '';
    const gps = f.fix && real - f.fix.t < 3e5, chip = $('chip'); chip.textContent = S.pre != null ? 'Preview' : gps ? 'GPS' : f.fix ? 'Last GPS fix' : 'Estimate'; chip.className = S.pre != null ? 'pre' : gps ? 'gps' : '';
    $('etalab').textContent = `${s.phase === 'landed' ? 'Landed' : 'Lands'} in ${f.to.city}, local time`; $('eta').textContent = day + clock(s.land, z);
    $('left').textContent = s.phase === 'before' ? `Takeoff in ${span((f.off - now()) / 1000)}` : s.phase === 'landed' ? "You've arrived" : `${span(s.left)} to go`;
    $('where').textContent = s.phase === 'before' ? apt(f.from) : s.phase === 'landed' ? apt(f.to) : place(s);
    $('a').textContent = code(f.from); $('b').textContent = code(f.to); $('at').textContent = clock(f.off, f.from.tz); $('bt').textContent = clock(s.land, z);
    if (document.activeElement !== $('scrub') || S.pre == null || S.playing) $('scrub').value = s.frac * 1000; $('scrub').style.setProperty('--p', s.frac * 100 + '%'); $('scrub').setAttribute('aria-valuetext', `${span(s.left)} to go`);
    const mi = S.units === 'mi'; $('alt').textContent = mi ? (Math.round(s.alt * 3.28084 / 100) * 100).toLocaleString() + ' ft' : (Math.round(s.alt / 50) * 50).toLocaleString() + ' m'; $('spd').textContent = Math.round(s.speed * (mi ? .621371 : 1)).toLocaleString() + (mi ? ' mph' : ' km/h'); $('togo').textContent = dist(s.kmLeft);
    $('nowlab').textContent = `Time in ${f.to.city}`; $('now').textContent = clock(now(), z); $('units').textContent = mi ? 'Use km' : 'Use miles';
    $('est').hidden = !!gps; $('live').hidden = S.pre == null; $('play').textContent = S.playing ? 'Pause' : 'Preview flight'; $('off').hidden = S.pre != null || !!f.fix || real > f.off + 54e5;
  }
  function stop() { S.playing = false; }
  $('scrub').oninput = e => { stop(); const l = landing(S.f); S.pre = S.f.off + (l - S.f.off) * e.target.value / 1000; tick(); };
  $('live').onclick = () => { stop(); S.pre = null; tick(); };
  $('play').onclick = () => { S.playing = !S.playing; const l = landing(S.f); if (S.playing && (S.pre == null || S.pre >= l)) S.pre = S.f.off; tick(); };
  $('off').onclick = () => { S.f.off = Date.now(); S.f.fix = null; save(); tick(); };
  $('units').onclick = () => { S.units = S.units === 'mi' ? 'km' : 'mi'; save(); tick(); };

  /* GPS: works in aeroplane mode on phones. Checks about once a minute to spare the battery. */
  let watch = null, again = 0, prev = null, gpsOn = false; const gmsg = t => $('gpsmsg').textContent = t;
  const unwatch = () => { if (watch != null) navigator.geolocation.clearWatch(watch); watch = null; };
  function gpsStart() {
    clearTimeout(again); unwatch(); if (!gpsOn) return;
    watch = navigator.geolocation.watchPosition(p => {
      const c = p.coords; if (c.accuracy > 3000) return gmsg('Rough location only. Waiting for a proper GPS signal, so this is still the estimate.');
      const q = { lat: c.latitude, lon: c.longitude, t: Date.now(), speed: c.speed != null && c.speed >= 0 ? c.speed * 3.6 : null, alt: c.altitude }; unwatch(); again = setTimeout(gpsStart, 45e3);
      if (q.speed == null && prev && q.t - prev.t > 3e4 && q.t - prev.t < 6e5) q.speed = km(prev, q) / (q.t - prev.t) * 36e5; prev = q;
      const f = S.f; if (!f) return; if (!(q.speed > 180 || (q.alt > 3000 && q.speed !== 0))) return gmsg("GPS works. It'll take over once you're in the air.");
      const D = f.prof.D; if (km(f.from, q) + km(q, f.to) > D * 1.6 + 600) return gmsg("GPS puts you far from this route, so I'm keeping the estimate. Check the airports.");
      if (q.t < f.off) f.off = q.t - interp(f.prof.dist, f.prof.time, Math.max(0, D - km(q, f.to))) * 1000; f.fix = gpsFix(f, q); gmsg(''); save(); tick();
    }, e => {
      if (e.code === 1) { gpsOn = false; unwatch(); $('gps').setAttribute('aria-pressed', false); $('gps').textContent = 'Use GPS'; return gmsg('Location is blocked. Allow it for this page in your browser settings.'); }
      unwatch(); again = setTimeout(gpsStart, 2e4); gmsg('No GPS signal yet. Hold your phone near a window. Showing the estimate.');
    }, { enableHighAccuracy: true, maximumAge: 1e4, timeout: 9e4 });
  }
  $('gps').onclick = () => { if (!navigator.geolocation) return gmsg("This browser doesn't offer GPS, so you'll see the estimate."); gpsOn = !gpsOn; $('gps').setAttribute('aria-pressed', gpsOn); $('gps').textContent = gpsOn ? 'Stop GPS' : 'Use GPS'; gmsg(gpsOn ? 'Looking for GPS. Near a window works best.' : ''); clearTimeout(again); gpsOn ? gpsStart() : unwatch(); };

  /* camera */
  const cam = { v: vec(25, -30), h: 0, d: 2.6, tilt: 0, hdg: 0, px: 40 }, me = { map: null, spin: 0, tilt: 0, zoom: 1 }; let still = false, lastT = 0, raf = 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function goal(s) {
    const a = S.f && !$('fly').hidden ? S.f.from : S.from, b = S.f && !$('fly').hidden ? S.f.to : S.to, z = me.zoom;
    if (S.view === 'fly' && s) return { v: s.v, h: .018, d: clamp(.27 * z, .1, 1.5), tilt: clamp(62 + me.tilt, 5, 80), hdg: s.head + me.spin, px: Math.min(globe.W * .42, globe.H * .5, 300) / Math.sqrt(z) };
    if (a && b && a !== b) { const f = globe.fit(a.v, b.v); return { v: me.map || f.v, h: 0, d: clamp(f.d * z, .06, 8), tilt: 0, hdg: 0, px: 50 }; }
    return { v: me.map || (a || b)?.v || cam.v, h: 0, d: clamp(2.6 * z, .06, 8), tilt: 0, hdg: 0, px: 50 };
  }
  function setView(v) { S.view = v; me.map = null; me.spin = me.tilt = 0; me.zoom = 1; $('vmap').setAttribute('aria-pressed', v === 'map'); $('vfly').setAttribute('aria-pressed', v === 'fly'); wake(); }
  $('vmap').onclick = () => setView('map'); $('vfly').onclick = () => { if (!S.f || $('fly').hidden) return; setView('fly'); };
  function frame(t) {
    raf = 0; const dt = Math.min((t - lastT) / 1000, .1) || .016; lastT = t; const flying = S.f && !$('fly').hidden;
    if (S.playing) { const l = landing(S.f); S.pre += (l - S.f.off) / 45 * dt; if (S.pre >= l) { S.pre = l; stop(); } }
    const s = flying ? stateAt(S.f, now()) : null; if (s && (S.playing || last !== Math.floor(t / 250))) { last = Math.floor(t / 250); panel(s); }
    if (globe && !document.hidden) {
      const g = goal(s), k = calm || S.snap ? 1 : 1 - Math.exp(-dt * 5); S.snap = false; let move = angle(cam.v, g.v) / cam.d; cam.v = move > 1e-4 ? along(cam.v, g.v, k) : g.v;
      for (const x of ['h', 'd', 'tilt', 'px']) { move += Math.abs(g[x] - cam[x]) / (Math.abs(g[x]) + .01); cam[x] += (g[x] - cam[x]) * k; } const dh = ((g.hdg - cam.hdg + 540) % 360) - 180; cam.hdg = (cam.hdg + dh * k + 360) % 360; move += Math.abs(dh) / 90;
      const a = flying ? S.f.from : S.from, b = flying ? S.f.to : S.to, mi = S.units === 'mi', pl = s ? { v: s.v, head: s.head } : a && b && a !== b ? { v: a.v, head: bearing(a, b) } : null;
      if (pl) { pl.h = cam.h || .002; pl.pitch = s && s.phase === 'air' ? clamp((stateAt(S.f, now() + 6e4).alt - s.alt) / 60, -4, 9) : 0; }
      globe.draw(cam, { sun: sun(now()), px: cam.px, plane: pl, route: a && b && a !== b ? { from: a.v, to: b.v, a: code(a), b: code(b) } : a || b ? { from: (a || b).v, to: (a || b).v, a: code(a || b), b: '' } : null,
        hud: s && S.view === 'fly' ? { speed: s.speed * (mi ? .621371 : 1), alt: s.alt * (mi ? 3.28084 : 1), sstep: 20, astep: mi ? 500 : 200, su: mi ? 'mph' : 'km/h', au: mi ? 'ft' : 'm', head: s.head } : null });
      still = move < .002;
    } if (!still || S.playing) wake();
  }
  function wake() { still = false; if (!raf) raf = requestAnimationFrame(frame); }
  function tick() { last = null; wake(); }
  function resize() { if (globe) { globe.size(); wake(); } }
  if (globe) { globe.changed = wake; new ResizeObserver(resize).observe($('stage')); }
  setInterval(() => { if (!document.hidden) tick(); }, 1000); document.addEventListener('visibilitychange', tick);
  const pts = new Map(), lb = $('lb'); let pinch = 0;
  lb.onpointerdown = e => { lb.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; };
  lb.onpointerup = lb.onpointercancel = e => { pts.delete(e.pointerId); pinch = 0; };
  lb.onpointermove = e => {
    const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size > 1) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; return; }
    if (S.view === 'fly') { me.spin -= dx * .35; me.tilt = clamp(me.tilt - dy * .25, -57, 18); }
    else { const o = latlon(cam.v), r = Math.min(cam.d, 1.4) * 2 * globe.k.T[1] / globe.H / RAD; me.map = cam.v = vec(clamp(o.lat + dy * r, -85, 85), o.lon - dx * r / Math.max(Math.cos(o.lat * RAD), .2)); } wake();
  };
  const zoom = k => { me.zoom = clamp(me.zoom * k, .05, 6); wake(); }; lb.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * .0012)); }, { passive: false });

  /* start up: carry on with the saved flight if there is one */
  document.body.className = 'setup'; if (saved.q) { $('num').value = saved.q; search(); }
  if (saved.from && byCode(saved.from)) setAp('from', byCode(saved.from)); if (saved.to && byCode(saved.to)) setAp('to', byCode(saved.to));
  if (saved.off && S.from && S.to && S.from !== S.to) {
    $('date').value = saved.date || ''; $('dep').value = saved.dep || ''; $('arr').value = saved.arr || ''; const gate = saved.date && saved.dep ? toUTC(saved.date, saved.dep, S.from.tz) : 0;
    const f = { from: S.from, to: S.to, prof: profile(S.from, S.to), off: saved.off, dur: saved.dur, fix: saved.fix, gate, arr: saved.arr || '' }; if (Date.now() < landing(f) + 432e5) { S.f = f; open(); } else { $('date').value = parts(Date.now(), S.from.tz).date; $('dep').value = $('arr').value = ''; }
  }
  note(); wake(); document.fonts?.ready.then(wake); window.sim = { S, cam, me, findFlight, data, tick };
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });
})().catch(e => { console.error(e); $('msg').textContent = 'This browser is too old to open the offline data. Try an up-to-date Chrome, Safari, Edge or Firefox.'; });
