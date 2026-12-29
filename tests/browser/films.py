# finds a few short, freely licensed films of people boxing and exercising on Wikimedia Commons, slowly, so as not to be a nuisance
import json, urllib.parse, urllib.request, subprocess, re, sys, time
part = int(sys.argv[1]) if len(sys.argv) > 1 else 0
UA = {'User-Agent': 'boxing-check/1.0'}
seen = {}
terms = [['shadowboxing', 'shadow boxing', 'boxing technique', 'boxing lesson', 'boxing fitness'], ['punching technique', 'karate training', 'kickboxing', 'martial arts training punch', 'boxing stance']][part]
for term in terms:
    q = urllib.parse.urlencode({'action': 'query', 'format': 'json', 'generator': 'search', 'gsrsearch': 'filetype:video ' + term, 'gsrnamespace': 6, 'gsrlimit': 20, 'prop': 'videoinfo', 'viprop': 'url|size|extmetadata'})
    try: r = json.load(urllib.request.urlopen(urllib.request.Request('https://commons.wikimedia.org/w/api.php?' + q, headers=UA), timeout=20))
    except Exception as e: print('RESULT', term, e); time.sleep(6); continue
    for p in r.get('query', {}).get('pages', {}).values():
        v = p['videoinfo'][0]; d = v.get('duration', 0)
        if 4 < d < 900: seen.setdefault(p['title'], (v['url'], round(d), v['size'] // 1000, v['extmetadata'].get('LicenseShortName', {}).get('value'), term))
    time.sleep(3)
for t, i in seen.items(): print('CAND', t, i[1:])
good = sorted(seen.items(), key=lambda k: (0 if re.search(r'shadow|box|punch|karate|jab|kick', k[0], re.I) and not re.search(r'boxer dog|music|box office|inbox|Boxers|news', k[0], re.I) else 1, k[1][2]))
keep = 0
for t, i in good[:9]:
    if keep >= 5: break
    n = re.sub(r'\W+', '_', t[5:])[:28]; time.sleep(5)
    try:
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-user_agent', UA['User-Agent'], '-ss', str(max(0, min(20, i[1] * .3))), '-i', i[0], '-t', '9', '-an', '-vf', 'scale=-2:480', '-r', '30', '-c:v', 'libvpx', '-deadline', 'realtime', '-b:v', '2M', '-g', '8', f'dist/films/{n}.webm'], check=True, timeout=70, capture_output=True); keep += 1
    except subprocess.CalledProcessError as e: print('skip', t, e.stderr.decode()[-120:])
    except Exception as e: print('skip', t, str(e)[:80])
