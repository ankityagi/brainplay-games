# finds short, freely licensed films of people exercising on Wikimedia Commons
import json, urllib.parse, urllib.request, subprocess, os, re
UA = {'User-Agent': 'fizz-check/1.0'}
seen = {}
for term in ['jumping jacks', 'burpee', 'jumping exercise person', 'aerobics', 'squat jump', 'star jump', 'warm up exercise', 'dance solo']:
    q = urllib.parse.urlencode({'action': 'query', 'format': 'json', 'generator': 'search', 'gsrsearch': 'filetype:video ' + term, 'gsrnamespace': 6, 'gsrlimit': 12, 'prop': 'videoinfo', 'viprop': 'url|size|extmetadata'})
    try: r = json.load(urllib.request.urlopen(urllib.request.Request('https://commons.wikimedia.org/w/api.php?' + q, headers=UA), timeout=20))
    except Exception as e: print(term, e); continue
    for p in r.get('query', {}).get('pages', {}).values():
        v = p['videoinfo'][0]; d = v.get('duration', 0)
        if 3 < d < 90 and v['size'] < 25e6: seen[p['title']] = (v['url'], round(d), v['size'] // 1000, v['extmetadata'].get('LicenseShortName', {}).get('value'), term)
for t, i in seen.items(): print('CAND', t, i[1:])
keep = 0
for t, i in seen.items():
    if keep >= 14: break
    n = re.sub(r'\W+', '_', t[5:])[:28]
    try:
        open('/tmp/raw/' + n, 'wb').write(urllib.request.urlopen(urllib.request.Request(i[0], headers=UA), timeout=40).read())
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/raw/' + n, '-t', '16', '-an', '-vf', 'scale=-2:360', '-c:v', 'libvpx', '-deadline', 'realtime', '-b:v', '1M', '-g', '10', f'dist/films/{n}.webm'], check=True, timeout=60); keep += 1
    except Exception as e: print('skip', t, str(e)[:80])
