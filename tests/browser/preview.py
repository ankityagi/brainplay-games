import json,base64,os,sys
o=sys.argv[1]+'/'
p=o+'index.html'; s=open(p).read()
s=s.replace('<title>BrainPlay Games</title>','''<title>BrainPlay camera games preview</title>
    <meta name="claude:search" content="A preview of a kids' browser games site with a new area for camera games. Under a dinosaur valley there is a green lawn with a game card, a dancing dinosaur and a notice board on what a camera game needs; below it come big games, learning games and classics." />
    <script>try{if(!localStorage.getItem('brainplay:gate'))localStorage.setItem('brainplay:gate',JSON.stringify({enabled:true,bankSeconds:3600,freeUntil:null,pinHash:null,usedCodes:[]}))}catch(e){}</script>''').replace(' crossorigin','')
assert 'camera games preview' in s; open(p,'w').write(s)
# the body tracking model as a script, so the preview can load it
f=o+'fizzquake/'; j=json.load(open(f+'vendor/movenet.json')); b=base64.b64encode(open(f+'vendor/movenet.bin','rb').read()).decode()
open(f+'model.js','w').write('{ const text = %s; window.FIZZ_MODEL = { load: async () => { const s = atob(text), d = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) d[i] = s.charCodeAt(i); return { format: "graph-model", modelTopology: %s, signature: %s, weightSpecs: %s, weightData: d.buffer }; } }; }\n'%(json.dumps(b),json.dumps(j['modelTopology']),json.dumps(j['signature']),json.dumps(j['weightsManifest'][0]['weights'])))
h=open(f+'index.html').read(); assert '<script src="./game.js"></script>' in h or '<script src="game.js"></script>' in h, 'game.js tag'
h=h.replace('<script src="./game.js"></script>','<script src="./model.js"></script><script src="./game.js"></script>').replace('<script src="game.js"></script>','<script src="model.js"></script><script src="game.js"></script>'); open(f+'index.html','w').write(h)
g=open(f+'game.js').read(); a="If nothing asks, open this site\\'s settings in the browser, set Camera to Allow, and load the page again."; assert a in g
open(f+'game.js','w').write(g.replace(a,'This preview can use the camera only in a browser, not inside the Claude app.'))
