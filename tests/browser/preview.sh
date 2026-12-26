set -e
cd "$GITHUB_WORKSPACE"
OUT=/tmp/preview/deep/er; mkdir -p $OUT
npx vite build --base ./ --outDir $OUT --emptyOutDir 2>&1 | tail -1
cd $OUT; rm -f sw.js CNAME precache.json
sed -i -E 's#`/cards/#`cards/#g; s#(["'"'"'])/((zoom-valley|cricket|dino-duel|dino-trucks|jelly-jam|leaf-leap|court-kings|dino-convoy)/index\.html)#\1\2#g; s#navigator\.serviceWorker\.register\("/sw\.js"\)#Promise.reject()#' assets/*.js
for d in zoom-valley cricket dino-duel dino-trucks jelly-jam leaf-leap court-kings dino-convoy; do sed -i -E "s#([\"'])/$d/#\1./#g" $d/*.html $(ls $d/*.js | grep -v three); done
python3 -I - <<'P'
p='index.html'; s=open(p).read()
s=s.replace('<title>BrainPlay Games</title>','''<title>Code Quest preview</title>
    <meta name="claude:search" content="A preview of a kids' block-coding game maker. Drag picture blocks together, with if and or else, repeat, questions and score, to build a game, then play it full screen. Ten short lessons and six ready-made games to change." />
    <script>if(!location.hash)location.hash='#/coding';try{if(!localStorage.getItem('brainplay:gate'))localStorage.setItem('brainplay:gate',JSON.stringify({enabled:true,bankSeconds:3600,freeUntil:null,pinHash:null,usedCodes:[]}))}catch(e){}</script>''').replace(' crossorigin','')
open(p,'w').write(s)
P
cat index.html; find . -type f | wc -l; du -sh .; grep -oE '["`(]/(cards|assets|[a-z-]+/)[^"`)]{0,30}' assets/index-*.js assets/*.css | sort | uniq -c | head
