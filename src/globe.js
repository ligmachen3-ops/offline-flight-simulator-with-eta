/* ---------- globe: satellite earth, day and night, route line, aeroplane ---------- */
function makeGlobe(glc, lbc, data) {
  const gl = glc.getContext('webgl2', { antialias: true, alpha: false }); const c2 = lbc.getContext('2d'); if (!gl) return null;
  const CAM = 'uniform vec3 E,F,X,U;uniform vec2 T;vec4 proj(vec3 p){vec3 v=p-E;float w=dot(v,F);return vec4(dot(v,X)/T.x,dot(v,U)/T.y,w*1.0002-.004,w);}';
  const prog = (v, f) => {
    const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
      const h = gl.createShader(t); gl.shaderSource(h, '#version 300 es\nprecision highp float;' + s); gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h);
    } gl.linkProgram(p); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i).name; u[a] = gl.getUniformLocation(p, a); } return { p, u };
  };
  const earth = prog('out vec2 q;void main(){q=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.;gl_Position=vec4(q,0,1);}', `
in vec2 q;out vec4 o;uniform vec3 E,F,X,U,S;uniform vec2 T;uniform sampler2D day,night;uniform float ready;
float h1(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*ns(p);p=p*2.03+7.1;a*=.5;}return s;}
void main(){
 vec3 d=normalize(F+q.x*T.x*X+q.y*T.y*U);float b=dot(E,d),h=b*b-dot(E,E)+1.;
 float t=-b-sqrt(max(h,0.));vec3 n=normalize(E+d*t);
 float x=atan(n.y,n.x)/6.2831853+.5,y=.5-asin(clamp(n.z,-1.,1.))/3.1415927,x2=fract(x+.5)-.5;
 vec2 uv=vec2(fwidth(x)<=fwidth(x2)+1e-5?x:x2,y);vec3 D=texture(day,uv).rgb,N=texture(night,uv).rgb;
 vec3 c;
 if(h>0.&&b<0.){
  D=mix(vec3(.05,.12,.2),D,ready);D=pow(D,vec3(.86))*1.12;
  float water=smoothstep(.02,.12,D.b-max(D.r,D.g*.9)),near=1.-smoothstep(.15,.9,t);
  if(near>0.){float k=fb(n*170.);D*=mix(1.,.62+.76*k,near*(1.-water*.75));}
  float s=dot(n,S),dl=smoothstep(-.1,.16,s);
  vec3 lights=vec3(1.,.74,.42)*smoothstep(.2,.75,N.r)*1.7*ready;
  vec3 dark=D*vec3(.24,.30,.44)+lights;
  c=mix(dark,D*(.42+.75*max(s,0.)),dl);
  c+=water*dl*vec3(1.,.93,.8)*pow(max(dot(reflect(d,n),S),0.),38.)*.45;
  float rim=pow(1.-max(dot(n,-d),0.),3.2);c=mix(c,vec3(.42,.66,.98)*(.06+.94*dl),rim*.72);
 }else{
  float m=sqrt(max(dot(E,E)-b*b,0.));vec3 p=normalize(E-d*b);float g=b<0.?exp(-(m-1.)*34.):0.;
  float dl=smoothstep(-.22,.2,dot(p,S));c=vec3(.36,.62,1.)*g*(.05+.95*dl);
  vec3 z=d*140.,i=floor(z);float r=h1(i+3.7);if(r>.985){float s=length(fract(z)-.5);c+=smoothstep(.16,.0,s)*(r-.985)*50.*(1.-g);}
 }o=vec4(c,1);}`);
  const line = prog(CAM + 'in vec3 p;out float v;void main(){v=dot(p,E)-1.;gl_Position=proj(p*1.0004);}', 'in float v;out vec4 o;uniform vec4 C;void main(){if(v<0.)discard;o=C;}');
  const road = prog(CAM + `in vec3 a,b;in vec3 k;uniform vec2 px;uniform float W;out float v,g;out vec2 e;
void main(){vec4 A=proj(a),B=proj(b),P=k.x<.5?A:B;vec2 d=(B.xy/max(B.w,1e-4)-A.xy/max(A.w,1e-4))*px;d=length(d)>0.?normalize(d):vec2(1,0);
v=dot(k.x<.5?a:b,E)-1.;g=k.z;e=vec2(k.y,0);if(A.w<.002||B.w<.002){gl_Position=vec4(2,2,2,1);return;}P.xy+=vec2(-d.y,d.x)*k.y*W/px*P.w;gl_Position=P;}`,
    'in float v,g;in vec2 e;out vec4 o;uniform vec4 C;uniform float dash;void main(){if(v<0.||(dash>0.&&fract(g*dash)>.58))discard;float s=1.-smoothstep(.55,1.,abs(e.x));o=vec4(C.rgb,C.a*s);}');
  const ship = prog(CAM + 'in vec3 p,n,c;uniform vec3 O,A,B,Z;uniform float s;out vec3 N,K;void main(){N=A*n.x+B*n.y+Z*n.z;K=c;gl_Position=proj(O+s*(A*p.x+B*p.y+Z*p.z));}',
    'in vec3 N,K;out vec4 o;uniform vec3 L,V;uniform float amb;void main(){vec3 n=normalize(N);float d=max(dot(n,L),0.),r=pow(max(dot(reflect(V,n),L),0.),24.);o=vec4(K*(amb+(1.05-amb)*d)+r*.25,1);}');
  const vao = (pr, parts) => { // parts: [name, size, data, stride, offset, usage]
    const a = gl.createVertexArray(), bufs = {}; gl.bindVertexArray(a);
    for (const [key, arr, attrs, use] of parts) {
      const b = bufs[key] = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, arr, use || gl.STATIC_DRAW);
      const st = attrs.reduce((s, x) => s + x[1], 0) * 4; let o = 0;
      for (const [n, sz] of attrs) { const l = gl.getAttribLocation(pr.p, n); if (l >= 0) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, sz, gl.FLOAT, false, st, o); } o += sz * 4; }
    } return { a, bufs };
  };
  // borders and coasts
  const seg = rings => {
    const o = []; for (const r of rings) {
      let x = r[0], y = r[1]; for (let i = 2; i < r.length; i += 2) {
        const dx = r[i], dy = r[i + 1], n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 100));
        for (let j = 0; j < n; j++) o.push(...vec((y + dy * j / n) / 100, (x + dx * j / n) / 100), ...vec((y + dy * (j + 1) / n) / 100, (x + dx * (j + 1) / n) / 100)); x += dx; y += dy;
      }
    } const f = new Float32Array(o); return { ...vao(line, [['p', f, [['p', 3]]]]), n: f.length / 3 };
  };
  const coast = seg(data.countries.flatMap(c => c[1])), states = seg([...data.states, ...data.lakes]);
  // route ribbon, refilled whenever the aeroplane moves
  const NP = 128, rb = new Float32Array(NP * 6 * 9), ribbon = vao(road, [['p', rb, [['a', 3], ['b', 3], ['k', 3]], gl.DYNAMIC_DRAW]]);
  function fill(a, b) {
    const w = angle(a, b) * R; let o = 0, p = a; for (let i = 0; i < NP; i++) {
      const q = along(a, b, (i + 1) / NP);
      for (const [e, s] of [[0, -1], [0, 1], [1, -1], [1, -1], [0, 1], [1, 1]]) { rb.set(mul(p, 1.0007), o); rb.set(mul(q, 1.0007), o + 3); rb[o + 6] = e; rb[o + 7] = s; rb[o + 8] = (i + e) / NP * w; o += 9; } p = q;
    } gl.bindBuffer(gl.ARRAY_BUFFER, ribbon.bufs.p); gl.bufferSubData(gl.ARRAY_BUFFER, 0, rb);
  }
  // aeroplane: nose along +x, left wing +y, up +z
  const m = [], white = [.95, .95, .93], grey = [.72, .74, .77], dark = [.16, .18, .21], tail = [1, .37, .82];
  const tri = (a, b, c, col, ns) => { const n = norm(cross(add(b, mul(a, -1)), add(c, mul(a, -1)))); [a, b, c].forEach((p, i) => m.push(...p, ...(ns ? ns[i] : n), ...col)); };
  const quad = (a, b, c, d, col, ns) => { tri(a, b, c, col, ns && [ns[0], ns[1], ns[2]]); tri(a, c, d, col, ns && [ns[0], ns[2], ns[3]]); };
  const tube = (prof, cy, cz, col, S = 20) => {
    for (let i = 0; i + 1 < prof.length; i++) for (let j = 0; j < S; j++) {
      const P = (k, l) => { const [x, r, z = 0] = prof[k], t = l / S * 2 * Math.PI; return [x, cy + r * Math.cos(t), cz + z + r * Math.sin(t)]; };
      const Nn = (k, l) => { const u = prof[Math.max(0, k - 1)], w = prof[Math.min(prof.length - 1, k + 1)], sl = (w[1] - u[1]) / ((u[0] - w[0]) || 1), t = l / S * 2 * Math.PI; return norm([sl, Math.cos(t), Math.sin(t)]); };
      const cc = typeof col === 'function' ? col(i, (j + .5) / S) : col; quad(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), cc, [Nn(i, j), Nn(i + 1, j), Nn(i + 1, j + 1), Nn(i, j + 1)]);
    }
  };
  tube([[1, .004, -.02], [.985, .03, -.018], [.95, .055, -.012], [.9, .076, -.006], [.82, .092], [.72, .1], [-.42, .1], [-.62, .085, .012], [-.8, .055, .034], [-.94, .024, .056], [-1, .006, .064]], 0, 0,
    (i, t) => i === 2 && t > .12 && t < .38 ? dark : t > .58 && t < .92 ? grey : white, 28);
  const slab = (r, t, col) => { // r,t: [leading x, trailing x, y, z, thickness]
    const U = s => [[s[0], s[2], s[3]], [(s[0] * .65 + s[1] * .35), s[2], s[3] + s[4]], [s[1], s[2], s[3]], [(s[0] * .65 + s[1] * .35), s[2], s[3] - s[4]]], a = U(r), b = U(t), f = t[2] > r[2];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; f ? quad(a[i], a[j], b[j], b[i], col) : quad(a[j], a[i], b[i], b[j], col); }
  };
  for (const s of [1, -1]) {
    slab([.3, -.16, s * .07, -.05, .018], [.02, -.2, s * .38, -.02, .011], grey); slab([.02, -.2, s * .38, -.02, .011], [-.34, -.44, s * .92, .045, .004], grey);
    slab([-.34, -.44, s * .92, .045, .004], [-.43, -.48, s * .95, .13, .003], tail);
    slab([-.72, -.9, s * .03, .05, .008], [-.92, -1.0, s * .35, .075, .003], grey);
    tube([[.24, .038], [.255, .046], [.2, .05], [.06, .044], [-.04, .026]], s * .32, -.095, white, 16); tube([[.24, .038], [.21, .004]], s * .32, -.095, dark, 16);
  }
  { const r = [[-.6, 0, .08], [-.9, 0, .06]], t = [[-.9, 0, .4], [-1.03, 0, .4]], w = .011; // fin
    const sh = (p, y) => [p[0], y, p[2]]; quad(sh(r[0], 0), sh(r[1], w), sh(t[1], w * .4), sh(t[0], 0), tail); quad(sh(r[0], 0), sh(t[0], 0), sh(t[1], -w * .4), sh(r[1], -w), tail); }
  const mesh = vao(ship, [['p', new Float32Array(m), [['p', 3], ['n', 3], ['c', 3]]]]), mn = m.length / 9;
  // textures
  const tex = [0, 1].map(i => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); return t; });
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic'); let loaded = 0;
  G_load(['tday', 'tnight'], (img, i) => {
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[i]); let src = img; const mx = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    if (img.width > mx) { src = document.createElement('canvas'); src.width = mx; src.height = mx / 2; src.getContext('2d').drawImage(img, 0, 0, mx, mx / 2); }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); loaded++; api.changed();
  });
  let W = 1, H = 1, dpr = 1;
  function size() { const r = glc.parentElement.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, 2); W = Math.max(r.width, 1); H = Math.max(r.height, 1); for (const c of [glc, lbc]) { c.width = W * dpr; c.height = H * dpr; } }
  const TAN = Math.tan(19 * RAD);
  function camera(c) { // c: {v target direction, h height, d distance, tilt, hdg}
    const up = c.v, e = norm(cross([0, 0, 1], up)), n = cross(up, e), hd = c.hdg * RAD, fw = add(mul(n, Math.cos(hd)), mul(e, Math.sin(hd))), tl = c.tilt * RAD;
    const O = mul(up, 1 + c.h), Eye = add(O, add(mul(up, Math.cos(tl) * c.d), mul(fw, -Math.sin(tl) * c.d))), F = norm(add(O, mul(Eye, -1)));
    const U0 = add(mul(up, Math.sin(tl)), mul(fw, Math.cos(tl))), X = norm(cross(F, U0)), U = cross(X, F), a = W / H, ty = TAN * (a < 1 ? 1 / Math.max(a, .55) : 1);
    return { E: Eye, F, X, U, T: [ty * a, ty] };
  }
  const project = (k, p) => { const v = add(p, mul(k.E, -1)), w = dot(v, k.F); return w <= 0 ? null : [(dot(v, k.X) / k.T[0] / w * .5 + .5) * W, (.5 - dot(v, k.U) / k.T[1] / w * .5) * H, w]; };
  const seen = (k, p) => dot(p, k.E) > 1.0005;
  const setCam = (pr, k) => { gl.useProgram(pr.p); gl.uniform3fv(pr.u.E, k.E); gl.uniform3fv(pr.u.F, k.F); gl.uniform3fv(pr.u.X, k.X); gl.uniform3fv(pr.u.U, k.U); gl.uniform2fv(pr.u.T, k.T); };
  function draw(cam, s) { // s: {sun, route:{from,to,a,b}, plane:{v,head,h,pitch}, px, hud}
    const k = api.k = camera(cam); gl.viewport(0, 0, glc.width, glc.height); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    setCam(earth, k); gl.uniform3fv(earth.u.S, s.sun); gl.uniform1i(earth.u.day, 0); gl.uniform1i(earth.u.night, 1); gl.uniform1f(earth.u.ready, loaded > 1 ? 1 : 0); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    setCam(line, k); for (const [g, al] of [[states, clamp(.42 - cam.d * .2, 0, .3)], [coast, .42]]) if (al > .02) { gl.uniform4f(line.u.C, 1, 1, 1, al); gl.bindVertexArray(g.a); gl.drawArrays(gl.LINES, 0, g.n); }
    if (s.plane) {
      setCam(road, k); gl.uniform2f(road.u.px, W / 2, H / 2); const pxkm = R * 2 * k.T[1] * cam.d / H, ds = 1 / (pxkm * 16);
      for (const [a, b, col, dash, w] of [[s.plane.v, s.route.to, [1, 1, 1, .95], ds, 2], [s.route.from, s.plane.v, [1, .37, .82, 1], 0, 2.6]]) {
        if (angle(a, b) < 1e-5) continue; fill(a, b); gl.uniform4fv(road.u.C, col); gl.uniform1f(road.u.dash, dash); gl.uniform1f(road.u.W, w); gl.bindVertexArray(ribbon.a); gl.drawArrays(gl.TRIANGLES, 0, NP * 6);
      }
      const v = s.plane.v; if (seen(k, v)) {
        gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); const O = mul(v, 1 + s.plane.h), w = dot(add(O, mul(k.E, -1)), k.F), sc = s.px / H * k.T[1] * w;
        const e = norm(cross([0, 0, 1], v)), n = cross(v, e), hd = s.plane.head * RAD, f0 = add(mul(n, Math.cos(hd)), mul(e, Math.sin(hd))), pt = s.plane.pitch * RAD;
        const A = add(mul(f0, Math.cos(pt)), mul(v, Math.sin(pt))), B = cross(v, f0), Z = cross(A, B), day = clamp(dot(v, s.sun) * 3 + .5, 0, 1);
        setCam(ship, k); gl.uniform3fv(ship.u.O, O); gl.uniform3fv(ship.u.A, A); gl.uniform3fv(ship.u.B, B); gl.uniform3fv(ship.u.Z, Z); gl.uniform1f(ship.u.s, sc);
        gl.uniform3fv(ship.u.L, norm(add(mul(s.sun, day * .9), add(mul(v, .8), mul(k.X, -.35))))); gl.uniform3fv(ship.u.V, k.F); gl.uniform1f(ship.u.amb, .36 + .12 * day); gl.bindVertexArray(mesh.a); gl.drawArrays(gl.TRIANGLES, 0, mn);
      }
    }
    labels(k, cam, s);
  }
  function labels(k, cam, s) {
    c2.setTransform(dpr, 0, 0, dpr, 0, 0); c2.clearRect(0, 0, W, H); const boxes = []; c2.lineJoin = 'round'; c2.textBaseline = 'middle';
    const views = document.getElementById('views').getBoundingClientRect(), st = glc.getBoundingClientRect(); boxes.push([views.left - st.left - 6, views.top - st.top - 6, views.right - st.left + 6, views.bottom - st.top + 6]);
    if (s.hud) boxes.push([0, 0, 78, H], [W - 84, 0, W, H], [0, 0, W, 64]);
    const free = b => b[0] > 4 && b[1] > 4 && b[2] < W - 4 && b[3] < H - 4 && !boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
    const put = (p, text, big, must) => {
      const q = seen(k, p) && project(k, p); if (!q) return false; c2.font = (big ? '700 15px' : '13px') + ' B612,Verdana,sans-serif'; const w = c2.measureText(text).width, h = big ? 20 : 16;
      const gp = big ? 13 : 10, opts = [[gp, 0], [-gp - w, 0], [-w / 2, 16], [-w / 2, -16]].map(([x, y]) => [q[0] + x - 3, q[1] + y - h / 2, q[0] + x + w + 3, q[1] + y + h / 2]);
      const b = opts.find(free); if (!b && !must) return false; const inB = q[0] > 0 && q[0] < W && q[1] > 0 && q[1] < H; if (!inB) return false;
      c2.fillStyle = big ? '#ff5fd2' : '#fff'; c2.strokeStyle = '#000b'; c2.lineWidth = 3; c2.beginPath(); c2.arc(q[0], q[1], big ? 5 : 2.2, 0, 7); c2.stroke(); c2.fill(); const bx = b || opts[0]; boxes.push(bx, [q[0] - 6, q[1] - 6, q[0] + 6, q[1] + 6]);
      c2.fillStyle = '#fff'; c2.strokeText(text, bx[0] + 3, (bx[1] + bx[3]) / 2); c2.fillText(text, bx[0] + 3, (bx[1] + bx[3]) / 2); return true;
    };
    if (s.plane && seen(k, s.plane.v)) { const q = project(k, mul(s.plane.v, 1 + s.plane.h)), r = s.px * .55; if (q) boxes.push([q[0] - r, q[1] - r * .7, q[0] + r, q[1] + r * .7]); }
    if (s.route) { put(s.route.from, s.route.a, true, true); put(s.route.to, s.route.b, true, true); }
    const max = cam.d > 1.6 ? 1 : cam.d > .8 ? 2 : cam.d > .4 ? 4 : 9; let n = 0;
    for (const c of data.cities) { if (c[3] > max || n >= (W < 500 ? 9 : 20)) break; c.v ??= vec(c[1], c[2]); if (s.route && [s.route.from, s.route.to].some(v => angle(v, c.v) < .008)) continue; if (put(c.v, c[0])) n++; }
    if (s.hud) hud(s.hud);
  }
  function hud(h) { // speed tape left, altitude tape right, compass on top: laid out like an airliner's main display
    const mid = H / 2, half = Math.min(H * .3, 150); c2.font = '13px B612,Verdana,sans-serif';
    const tape = (x, w, val, step, per, right) => {
      c2.save(); c2.fillStyle = '#16181bb8'; c2.fillRect(x, mid - half, w, half * 2); c2.beginPath(); c2.rect(x, mid - half, w, half * 2); c2.clip(); c2.fillStyle = c2.strokeStyle = '#fff'; c2.lineWidth = 1.5; c2.textAlign = right ? 'left' : 'right';
      for (let v = Math.ceil((val - half / per) / step) * step; v <= val + half / per; v += step) { if (v < 0) continue; const y = mid - (v - val) * per; c2.beginPath(); c2.moveTo(right ? x : x + w, y); c2.lineTo(right ? x + 8 : x + w - 8, y); c2.stroke(); if (Math.abs(y - mid) > 20) c2.fillText(v, right ? x + 12 : x + w - 12, y); }
      c2.restore(); c2.fillStyle = '#000'; c2.strokeStyle = '#fff'; c2.lineWidth = 1.5; c2.beginPath(); c2.rect(x, mid - 15, w, 30); c2.fill(); c2.stroke(); c2.fillStyle = '#7ddc6a'; c2.font = '700 15px B612,Verdana,sans-serif'; c2.textAlign = 'center'; c2.fillText(Math.round(val).toLocaleString(), x + w / 2, mid); c2.font = '13px B612,Verdana,sans-serif';
    };
    tape(10, 60, h.speed, h.sstep, 2 / h.sstep * 20, false); tape(W - 74, 64, h.alt, h.astep, 2 / h.astep * 20, true);
    c2.fillStyle = '#fff'; c2.textAlign = 'center'; c2.strokeStyle = '#000b'; c2.lineWidth = 3; for (const [t, x] of [[h.su, 40], [h.au, W - 42]]) { c2.strokeText(t, x, mid + half + 14); c2.fillText(t, x, mid + half + 14); }
    const vb = document.getElementById('views').getBoundingClientRect(), sb = glc.getBoundingClientRect(), cw = Math.min(260, 2 * (vb.left - sb.left - 12 - W / 2)), narrow = cw < 130, cx = narrow ? (vb.left - sb.left) / 2 : W / 2, ww = narrow ? vb.left - sb.left - 24 : cw, cy = vb.top - sb.top;
    c2.save(); c2.fillStyle = '#16181bb8'; c2.fillRect(cx - ww / 2, cy, ww, 44); c2.beginPath(); c2.rect(cx - ww / 2, cy, ww, 44); c2.clip(); c2.strokeStyle = c2.fillStyle = '#fff'; c2.lineWidth = 1.5;
    for (let a = -60; a <= 420; a += 10) { const x = cx + (a - h.head) * 3.2; if (Math.abs(x - cx) > ww / 2 + 10) continue; const n = (a + 360) % 360; c2.beginPath(); c2.moveTo(x, cy); c2.lineTo(x, cy + (n % 30 ? 6 : 10)); c2.stroke(); if (n % 30 === 0) c2.fillText({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[n] || n, x, cy + 21); }
    c2.fillStyle = '#ff5fd2'; c2.beginPath(); c2.moveTo(cx, cy + 32); c2.lineTo(cx - 7, cy + 43); c2.lineTo(cx + 7, cy + 43); c2.fill(); c2.restore(); c2.textAlign = 'left';
  }
  function fit(a, b) { // camera distance at which both airports are comfortably in frame
    const vb = document.getElementById('views').getBoundingClientRect(), sb = glc.getBoundingClientRect(), clear = q => !(q[0] > vb.left - sb.left - 50 && q[0] < vb.right - sb.left + 14 && q[1] < vb.bottom - sb.top + 16);
    const v = along(a, b, .5); for (let d = .12; d < 7; d *= 1.05) { const k = camera({ v, h: 0, d, tilt: 0, hdg: 0 }); if ([a, b].every(p => { const q = seen(k, p) && project(k, p); return q && q[0] > W * .13 && q[0] < W * .84 && q[1] > H * .17 && q[1] < H * .86 && clear(q); })) return { v, d }; } return { v, d: 7 };
  }
  const api = { size, draw, fit, changed() {}, get W() { return W; }, get H() { return H; } }; size(); return api;
}
