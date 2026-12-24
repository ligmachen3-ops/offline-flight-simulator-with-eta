// Flight maths and flight-number lookup. Run: node tests/test.mjs
import fs from 'fs';import zlib from 'zlib';import vm from 'vm';import assert from 'assert';
const src=fs.readFileSync(new URL('../src/core.js',import.meta.url),'utf8');
const api=new Function(src+';return{profile,km,findFlight,parseFlight,readRoutes,toUTC,parts,sun,latlon,inside,stateAt,landing,gpsFix,along,vec,bearing}')();
const raw=JSON.parse(fs.readFileSync(new URL('../src/assets/data.json',import.meta.url)));
const un=s=>zlib.gunzipSync(Buffer.from(s,'base64'));const D=JSON.parse(un(raw.meta));const b=un(raw.routes);
D.routes=api.readRoutes(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),D.al);
const ap=c=>{const a=D.ap.find(a=>a[0]===c);return{lat:a[5],lon:a[6],tz:D.tz[a[7]],iata:c}};
// usual airborne minutes (approx.)
const known={'JFK-LHR':380,'LHR-JFK':445,'SFO-SIN':960,'SIN-SFO':870,'LAX-JFK':285,'JFK-LAX':330,'LHR-CDG':50,'SYD-LAX':780,'LAX-SYD':865,'DXB-LHR':420,'LHR-DXB':390,'ATL-MCO':65,'DEN-ORD':120,'ORD-DEN':140,'MAD-BCN':55,'LHR-SIN':760,'SEA-HNL':350,'BOS-DCA':75,'MIA-GRU':485,'JNB-LHR':660};
let worst=0;for(const[k,m]of Object.entries(known)){const[a,c]=k.split('-').map(ap);const p=api.profile(a,c);const e=(p.T/60-m)/m;worst=Math.max(worst,Math.abs(e));console.log(k,Math.round(p.D)+'km',Math.floor(p.T/3600)+':'+String(Math.round(p.T/60%60)).padStart(2,0),'usual',Math.floor(m/60)+':'+String(m%60).padStart(2,0),(e*100).toFixed(0)+'%')}
console.log('worst',(worst*100).toFixed(0)+'%');
const q=s=>api.findFlight(api.parseFlight(s),D).map(r=>r.icao+':'+r.ids.map(i=>D.ap[i][0]).join('-'));
for(const s of['UA1','ua 0001','BA117','QF1','B6 615','UAL1','U2 1','EK1','LH400','UA5432','AA3456','3K511','DL100','WN1','ZZ9999','hello','KL643','SQ12'])console.log(s,JSON.stringify(api.parseFlight(s)),q(s).slice(0,4).join(' | '));
assert.deepEqual(q('BA117')[0],'BAW:LHR-JFK');assert.equal(q('UA1')[0],'UAL:SFO-SIN');assert.equal(q('ZZ9999').length,0);
// zones, incl. DST and date line
assert.equal(new Date(api.toUTC('2026-07-01','18:30','America/New_York')).toISOString(),'2026-07-01T22:30:00.000Z');
assert.equal(new Date(api.toUTC('2026-12-24','23:10','Asia/Kolkata')).toISOString(),'2026-12-24T17:40:00.000Z');
assert.deepEqual(api.parts(Date.parse('2026-12-24T17:40Z'),'Pacific/Auckland'),{date:'2026-12-25',time:'06:40'});
// sun: overhead near 23.4S at the December solstice noon UTC, near lon 0
const s=api.latlon(api.sun(Date.parse('2026-12-21T12:00Z')));assert(Math.abs(s.lat+23.43)<.1&&Math.abs(s.lon)<1.5,JSON.stringify(s));
const s2=api.latlon(api.sun(Date.parse('2026-06-21T00:00Z')));assert(Math.abs(s2.lat-23.43)<.1&&Math.abs(Math.abs(s2.lon)-180)<1.5,JSON.stringify(s2));
// flight state
const A=ap('JFK'),B=ap('LHR'),p=api.profile(A,B),f={from:A,to:B,prof:p,off:1e12,dur:p.T};
let st=api.stateAt(f,1e12-5000);assert.equal(st.phase,'before');assert(api.km(st,A)<1);
st=api.stateAt(f,1e12+p.T*1000+1);assert.equal(st.phase,'landed');assert(api.km(st,B)<1);
let last=1e9;for(let i=1;i<100;i++){const x=api.stateAt(f,1e12+p.T*10*i);assert(x.kmLeft<last);last=x.kmLeft;assert(x.alt>=0&&x.alt<13000&&x.speed>200&&x.speed<1150,JSON.stringify(x))}
// speed shown must agree with how fast the dot moves (within routing slack)
{const t=1e12+p.T*500,a=api.stateAt(f,t),c=api.stateAt(f,t+6e5);const v=api.km(a,c)*6;assert(Math.abs(v/a.speed-1)<.08,v+' vs '+a.speed)}
// GPS: a fix exactly on schedule should barely move the ETA; a fix further back should delay it
{const t=1e12+p.T*500,a=api.stateAt(f,t);const fx=api.gpsFix(f,{lat:a.lat,lon:a.lon,t,speed:a.speed,alt:10900});const shift=(fx.t+fx.left*1000-api.landing(f))/6e4;console.log('on-schedule GPS shift min',shift.toFixed(1));assert(Math.abs(shift)<8);
const back=api.stateAt(f,t-18e5);const g={...f,fix:api.gpsFix(f,{lat:back.lat+2,lon:back.lon,t,speed:back.speed,alt:10900})};const late=(api.landing(g)-api.landing(f))/6e4;console.log('30-min-late GPS shift min',late.toFixed(1));assert(late>20&&late<45);
const at=api.stateAt(g,t);assert(api.km(at,g.fix)<1);const e=api.stateAt(g,api.landing(g)+1);assert.equal(e.phase,'landed');assert(api.km(e,B)<1);let l=1e9;for(let i=0;i<=50;i++){const x=api.stateAt(g,t+(api.landing(g)-t)*i/50);assert(x.kmLeft<=l+1e-6);l=x.kmLeft}}
for(const[c,la,lo]of[['France',46,2],['United States',39,-105],['ocean',35,-40],['pacific',10,-160],['Greenland',72,-40]])console.log(c,'=>',api.inside(D.countries,{lat:la,lon:lo})||api.inside(D.seas,{lat:la,lon:lo}));
console.log('ALL PASSED');
