# Refreshes src/assets/data.json (airports, airlines, routes, country shapes, seas, cities). Only needed to update the flight list.
# Run: pip install timezonefinder && python3 src/pack.py DOWNLOADS src/assets/data.json
# DOWNLOADS holds:  sd/  a clone of github.com/vradarserver/standing-data
#   ne/  from github.com/nvkelso/natural-earth-vector, folder geojson: countries110.json = ne_50m_admin_0_countries, marine.json = ne_110m_geography_marine_polys,
#        states.json = ne_50m_admin_1_states_provinces_lines, borders.json = ne_50m_admin_0_boundary_lines_land, lakes.json = ne_50m_lakes, places.json = ne_50m_populated_places_simple
import csv,glob,json,re,gzip,base64,collections,sys,struct
from timezonefinder import TimezoneFinder
D=sys.argv[1]; OUT=sys.argv[2]
rd=lambda f:csv.DictReader(open(f,encoding='utf-8-sig'))
AL={r['Code']:r for r in rd(D+'/sd/airlines/schema-01/airlines.csv')}
AP={}
for f in glob.glob(D+'/sd/airports/schema-01/*/*.csv'):
    for r in rd(f): AP[r['Code']]=r
routes=collections.defaultdict(dict); used=collections.Counter()
for f in glob.glob(D+'/sd/routes/schema-01/*/*.csv'):
    for r in rd(f):
        a=AL.get(r['AirlineCode'])
        if not a or not a['IATA'] or not re.fullmatch(r'\d{1,4}',r['Number']): continue
        c=[x for i,x in enumerate(r['AirportCodes'].split('-')) if x in AP]
        c=[x for i,x in enumerate(c) if i==0 or x!=c[i-1]]
        n=int(r['Number'])
        if len(c)<2 or n==0: continue
        routes[r['AirlineCode']][n]=c
        for x in c: used[x]+=1
# airports: every one used by a route, or with a 3-letter code
keep=sorted([k for k,r in AP.items() if used[k] or r['IATA']],key=lambda k:-used[k])
idx={k:i for i,k in enumerate(keep)}
tf=TimezoneFinder(); tzs=[];tzi={}
aps=[]
for k in keep:
    r=AP[k]; la=float(r['Latitude']);lo=float(r['Longitude'])
    z=tf.timezone_at(lat=la,lng=lo) or 'UTC'
    if z not in tzi: tzi[z]=len(tzs);tzs.append(z)
    aps.append([r['IATA'],r['ICAO'],r['Location'],re.sub(r' (International )?Airport$','',r['Name']),r['CountryISO2'],round(la,3),round(lo,3),tzi[z],min(used[k],9999)])
alo=sorted(routes); airlines=[[AL[c]['ICAO'],AL[c]['IATA'],AL[c]['Name'],len(routes[c])] for c in alo]
# routes as varint columns: number deltas, leg counts, airport ids
def vi(b,n):
    while n>127: b.append(n&127|128); n>>=7
    b.append(n)
nums,legs,ids=bytearray(),bytearray(),bytearray()
for c in alo:
    p=0
    for n in sorted(routes[c]):
        L=routes[c][n]; vi(nums,n-p); p=n; legs.append(len(L))
        for x in L: vi(ids,idx[x])
bin_=struct.pack('<III',len(nums),len(legs),len(ids))+nums+legs+ids
# shapes
def simp(pts,tol):
    if len(pts)<5: return pts
    keepf=[False]*len(pts);keepf[0]=keepf[-1]=True;st=[(0,len(pts)-1)]
    while st:
        a,b=st.pop();(x1,y1),(x2,y2)=pts[a],pts[b];dx,dy=x2-x1,y2-y1;L=dx*dx+dy*dy;m=0;mi=0
        for i in range(a+1,b):
            x,y=pts[i]
            if L==0:d=(x-x1)**2+(y-y1)**2
            else:
                t=max(0,min(1,((x-x1)*dx+(y-y1)*dy)/L));d=(x-x1-t*dx)**2+(y-y1-t*dy)**2
            if d>m:m=d;mi=i
        if m>tol*tol: keepf[mi]=True;st+=[(a,mi),(mi,b)]
    return [p for p,k in zip(pts,keepf) if k]
def enc(ring,tol):
    o=[];px=py=0
    for x,y in simp([p[:2] for p in ring],tol):
        x,y=round(x*100),round(y*100);o+=[x-px,y-py];px,py=x,y
    return o
def polys(g): return [g['coordinates']] if g['type']=='Polygon' else g['coordinates']
def shapes(f,name,tol,props=None):
    out=[]
    for ft in json.load(open(f))['features']:
        n=name(ft['properties'])
        if not ft['geometry'] or not n: continue
        rs=[enc(p[0],tol) for p in polys(ft['geometry'])]
        out.append([n,[r for r in rs if len(r)>=8]])
    return out
countries=shapes(D+'/ne/countries110.json',lambda p:p['NAME_LONG'],.03)
seas=shapes(D+'/ne/marine.json',lambda p:p.get('name'),.05)
def lines(f,tol,ok=lambda p:True):
    o=[]
    for ft in json.load(open(f))['features']:
        g=ft['geometry']
        if not g or not ok(ft['properties']): continue
        for l in ([g['coordinates']] if g['type']=='LineString' else g['coordinates']): o.append(enc(l,tol))
    return o
states=lines(D+'/ne/states.json',.02,lambda p:p.get('ADM0_A3') in('USA','CAN','AUS','BRA'))
borders=lines(D+'/ne/borders.json',.02)
lakes=[r for _,rs in shapes(D+'/ne/lakes.json',lambda p:(p.get('scalerank')or 0)<=3 and (p.get('name') or 'Lake'),.03) for r in rs]
P=[p['properties'] for p in json.load(open(D+'/ne/places.json'))['features']]
cities=sorted([[p['name'],round(p['latitude'],2),round(p['longitude'],2),p['scalerank'],int(p['pop_max'])] for p in P],key=lambda c:(c[3],-c[4]))
meta=dict(tz=tzs,ap=aps,al=airlines,countries=countries,seas=seas,states=states,borders=borders,lakes=lakes,cities=cities)
j=json.dumps(meta,ensure_ascii=False,separators=(',',':')).encode()
G=lambda b:base64.b64encode(gzip.compress(b,9)).decode()
json.dump({'meta':G(j),'routes':G(bin_)},open(OUT,'w'))
print('airports',len(aps),'airlines',len(airlines),'routes',sum(map(len,routes.values())),'cities',len(cities),'seas',len(seas),'countries',len(countries))
print('meta raw',len(j),'gz64',len(G(j)),'routes raw',len(bin_),'gz64',len(G(bin_)))
for k,v in meta.items(): print(k,len(json.dumps(v)))
