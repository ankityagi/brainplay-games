# The whole site as a folder that works from any address, for the private preview.
set -e
OUT=${OUT:-/tmp/preview}; HERE=$(cd "$(dirname "$0")" && pwd); mkdir -p $OUT
npx vite build --base ./ --outDir $OUT --emptyOutDir 2>&1 | tail -1
cd $OUT; rm -f sw.js CNAME precache.json
G='zoom-valley|cricket|dino-duel|dino-trucks|jelly-jam|leaf-leap|court-kings|dino-convoy|fizzquake'
sed -i -E 's#`/cards/#`cards/#g; s#(["'"'"'])/(('"$G"')/index\.html)#\1\2#g; s#navigator\.serviceWorker\.register\("/sw\.js"\)#Promise.reject()#' assets/*.js
for d in ${G//|/ }; do sed -i -E "s#([\"'(])/$d/#\1./#g" $d/*.html $(ls $d/*.js | grep -v three); done
python3 -I "$HERE/preview.py" "$OUT"
du -sh .; find . -type f | wc -l
