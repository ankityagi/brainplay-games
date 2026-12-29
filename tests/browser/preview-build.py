import shutil,os,json,base64
R=os.getcwd()+'/public/'; src=R+'paws-up/'; fz=R+'fizzquake/'; out='dist/paws-up/'
os.makedirs(out+'vendor',exist_ok=True)
for f in os.listdir(src):
    if f.endswith(('.js','.woff2')): shutil.copy(src+f,out+f)
shutil.copy(fz+'tracker.js',out+'tracker.js'); shutil.copy(fz+'vendor/tf.js',out+'vendor/tf.js'); shutil.copy(fz+'vendor/tfjs-backend-wasm-simd.wasm',out+'vendor/tfjs-backend-wasm-simd.wasm')
h=open(src+'index.html').read().replace('/paws-up/','').replace('/fizzquake/','')
h=h.replace('<title>Paws Up</title>','<title>Paws Up preview</title>\n<meta name="claude:search" content="Paws Up, a boxing game played in front of the camera. A child stands back, punches the air, ducks and leans to beat six cartoon animals in six comic-style rings, while a fox, panda, puppy or bunny in the corner does the same and looks more and more hurt. Bright drawn rings, big words. The camera picture stays on the device. A preview of a motion or body tracking sports game.">')
h=h.replace('<script src="game.js"></script>','<script src="model.js"></script>\n<script src="game.js"></script>')
assert 'model.js' in h
open(out+'index.html','w').write(h)
j=json.load(open(fz+'vendor/movenet.json')); b=base64.b64encode(open(fz+'vendor/movenet.bin','rb').read()).decode()
open(out+'model.js','w').write("""// Preview only: the body tracking model, written into a script so the preview page can load it.
{
  const text = %s;
  window.FIZZ_MODEL = { load: async () => { const s = atob(text), d = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) d[i] = s.charCodeAt(i); return { format: 'graph-model', modelTopology: %s, signature: %s, weightSpecs: %s, weightData: d.buffer }; } };
}
"""%(json.dumps(b),json.dumps(j['modelTopology']),json.dumps(j['signature']),json.dumps(j['weightsManifest'][0]['weights'])))
g=open(out+'game.js').read()
g=g.replace("['The camera is off', 'Paws Up needs to see you box. Press Try again and choose Allow. If nothing asks, open this site\\'s settings in the browser, set Camera to Allow, and load the page again.']","['The camera is off', 'This preview can use the camera only in a browser, not inside the Claude app. Open its link in Safari or Chrome. If you just chose Allow and the page loaded again, press Try again.']")
assert 'only in a browser' in g; open(out+'game.js','w').write(g)
for r,_,fs in os.walk(out):
    for f in fs: print(os.path.join(r,f)[len(out):],os.path.getsize(os.path.join(r,f)))
