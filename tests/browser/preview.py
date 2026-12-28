# builds the private preview (every file beside the page). usage, from the repo: preview.py <out folder>/
import shutil,os,json,base64,sys
R=os.getcwd()+'/public/'; src=R+'run-hop-bop/'; fz=R+'fizzquake/'; out=sys.argv[1]
os.makedirs(out+'vendor',exist_ok=True)
for f in os.listdir(src):
    if f.endswith('.js'): shutil.copy(src+f,out+f)
for f in ('lilita-one.woff2','nunito.woff2','tracker.js'): shutil.copy(fz+f,out+f)
shutil.copy(fz+'vendor/tf.js',out+'vendor/tf.js'); shutil.copy(fz+'vendor/tfjs-backend-wasm-simd.wasm',out+'vendor/tfjs-backend-wasm-simd.wasm')
h=open(src+'index.html').read().replace('/run-hop-bop/','').replace('/fizzquake/','')
h=h.replace('<title>Run Hop Bop</title>','<title>Run Hop Bop preview</title>\n<meta name="claude:search" content="Run Hop Bop, a side-scrolling adventure played with the whole body in front of the camera. A child jogs on the spot to make a little goat run, jumps for real to clear gaps, and punches the air to box Snaggles, through ten stages with changing scenery. The camera picture stays on the device. A preview of a motion or body tracking platform game.">')
h=h.replace('<script src="game.js"></script>','<script src="model.js"></script>\n<script src="game.js"></script>')
assert 'model.js' in h and 'claude:search' in h
open(out+'index.html','w').write(h)
j=json.load(open(fz+'vendor/movenet.json')); b=base64.b64encode(open(fz+'vendor/movenet.bin','rb').read()).decode()
open(out+'model.js','w').write("""// Preview only: the body tracking model, written into a script so the preview page can load it.
{
  const text = %s;
  window.FIZZ_MODEL = { load: async () => { const s = atob(text), d = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) d[i] = s.charCodeAt(i); return { format: 'graph-model', modelTopology: %s, signature: %s, weightSpecs: %s, weightData: d.buffer }; } };
}
"""%(json.dumps(b),json.dumps(j['modelTopology']),json.dumps(j['signature']),json.dumps(j['weightsManifest'][0]['weights'])))
g=open(out+'game.js').read()
a="['The camera is off', 'Run Hop Bop needs to see you move. Press Try again and choose Allow. If nothing asks, open this site\\'s settings in the browser, set Camera to Allow, and load the page again.']"
assert a in g
g=g.replace(a,"['The camera is off', 'This preview can use the camera only in a browser, not inside the Claude app. Open its link in Safari or Chrome. If you just chose Allow and the page loaded again, press Try again.']")
open(out+'game.js','w').write(g)
for r,_,fs in os.walk(out):
    for f in fs: print(os.path.join(r,f)[len(out):],os.path.getsize(os.path.join(r,f)))
