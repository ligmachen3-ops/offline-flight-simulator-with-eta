# Joins everything in src/ into the single offline index.html. Run: python3 src/build.py
import json,base64,os
B=os.path.dirname(os.path.abspath(__file__))+'/'; OUT=os.path.dirname(B[:-1]); A=B+'assets/'; r=lambda f:open(B+f).read(); b=lambda f:base64.b64encode(open(f,'rb').read()).decode()
d=json.load(open(A+'data.json')); F=A+'b612-latin-'; T=A
font=''.join("@font-face{font-family:B612;font-weight:%d;src:url(data:font/woff2;base64,%s)}\n"%(w,b(F+'%d-normal.woff2'%w)) for w in(400,700))
blob=lambda i,x:'<script type="text/plain" id="%s">%s</script>\n'%(i,x)
html='''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Flight sim</title>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#16181b">
<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon.png"><link rel="icon" href="icon.png">
<style>
'''+r('style.css')+'</style></head><body class="setup">\n'+r('body.html')+'''<!-- Flight numbers, airlines, airports: Virtual Radar Server standing data (CC0). Shapes and cities: Natural Earth (public domain).
Earth images: NASA, via three-globe. Typeface: B612 (SIL Open Font License 1.1). -->
<script>
'''+r('core.js')+r('globe.js')+'''</script>
<style>'''+font+'</style>\n'+blob('dmeta',d['meta'])+blob('droutes',d['routes'])+blob('tday',b(T+'earth-blue-marble.jpg'))+blob('tnight',b(T+'earth-night.jpg'))+'<script>\n'+r('app.js')+'</script>\n</body></html>\n'
open(OUT+'/index.html','w').write(html); print(round(len(html)/1e6,2),'MB')
