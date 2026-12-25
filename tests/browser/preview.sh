set -e
OUT=${OUT:-/tmp/preview/deep/er}; mkdir -p $OUT
npx vite build --base ./ --outDir $OUT --emptyOutDir 2>&1 | tail -1
cd $OUT; rm -f sw.js CNAME precache.json
sed -i -E 's#`/cards/#`cards/#g; s#(["'"'"'])/((zoom-valley|cricket|dino-duel|dino-trucks|jelly-jam|leaf-leap|court-kings|dino-convoy)/index\.html)#\1\2#g; s#navigator\.serviceWorker\.register\("/sw\.js"\)#Promise.reject()#' assets/*.js
for d in zoom-valley cricket dino-duel dino-trucks jelly-jam leaf-leap court-kings dino-convoy; do sed -i -E "s#([\"'])/$d/#\1./#g" $d/*.html $(ls $d/*.js | grep -v three); done
python3 - <<'P'
p='index.html'; s=open(p).read()
s=s.replace('<title>BrainPlay Games</title>','''<title>BrainPlay new look preview</title>
    <meta name="claude:search" content="A preview of a redesigned kids' browser games site. The home page scrolls from a dinosaur valley with a dino in a race kart down through soil, a crystal cave and a fossil dig, with a card for each game; tap a card to play it or pick a stage egg." />
    <script>try{if(!localStorage.getItem('brainplay:gate'))localStorage.setItem('brainplay:gate',JSON.stringify({enabled:true,bankSeconds:3600,freeUntil:null,pinHash:null,usedCodes:[]}))}catch(e){}</script>''').replace(' crossorigin','')
open(p,'w').write(s)
P
cat index.html; grep -c 'serviceWorker' assets/index-*.js || true; grep -oE '["`(]/(cards|assets|[a-z-]+/)[^"`)]{0,30}' assets/index-*.js assets/*.css | sort | uniq -c | head; find . -type f | wc -l; du -sh .
