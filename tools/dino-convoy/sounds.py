"""Mixes the game's sounds from freely licensed recordings (every source is listed in assets/CREDITS.md):
    python3 sounds.py <folder of ESC-50 clips> <0 A.D. public/audio folder> <shooter mod sounds folder> <out>
Needs numpy and ffmpeg. Every animal voice is a layered, re-pitched recording of a living animal."""
import glob, os, subprocess, sys
import numpy as np
ESC, OAD, GUN, OUT = sys.argv[1:5]
SR = 32000
os.makedirs(OUT, exist_ok=True)
rng = np.random.RandomState(5)

def load(f):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(r, '<f4').astype(float); return x / (np.abs(x).max() + 1e-9)
esc = lambda n: load(glob.glob('%s/%s-*.wav' % (ESC, n))[0])
fauna = lambda n: load('%s/actor/fauna/%s.ogg' % (OAD, n))
gun = lambda n: load('%s/shooter_%s.ogg' % (GUN, n))
sec = lambda t: int(t * SR)
def cut(x, a, b, out=.18): return fade(x[sec(a):sec(b)], .012, min(out, (b - a) * .35))
def die(x, k): return x * np.exp(-np.arange(len(x)) / SR * k)  # rings off quickly, like a blow
def fade(x, a=.01, b=.08):
    x = x.copy(); n, m = min(sec(a), len(x)), min(sec(b), len(x))
    x[:n] *= np.linspace(0, 1, n) ** 1.5; x[len(x) - m:] *= np.linspace(1, 0, m) ** 1.5; return x
def band(x, lo=0, hi=1e9, soft=.35):
    """Gentle filter: passes lo..hi"""
    F = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR) + 1e-3
    g = 1 / (1 + (lo / f) ** (1 / soft)) / (1 + (f / hi) ** (1 / soft)); return np.fft.irfft(F * g, len(x))
def pitch(x, r):
    """r below 1: slower and deeper, like a bigger animal. r may be a (start, end) glide"""
    a, b = r if isinstance(r, tuple) else (r, r)
    if max(a, b) > 1: x = band(x, 0, SR * .46 / max(a, b))
    n = int(len(x) / ((a + b) / 2)); p = np.cumsum(np.linspace(a, b, n)); return np.interp(p[p < len(x) - 1], np.arange(len(x)), x)
def mix(*layers):
    """(sound, level, start second), ..."""
    n = max(len(x) + sec(t) for x, g, t in layers); o = np.zeros(n)
    for x, g, t in layers: o[sec(t):sec(t) + len(x)] += x / (np.sqrt(np.mean(x ** 2)) * 4 + 1e-9) * g
    return o
def drive(x, k): return np.tanh(x / np.abs(x).max() * k) / np.tanh(k)
def air(x, wet=.18):
    """The faint wash of an open valley behind a loud sound"""
    n = sec(.9); t = np.arange(n) / SR; ir = rng.randn(n) * np.exp(-t * 6.5) * (t > .03); ir = band(ir, 150, 2600); ir /= np.sqrt((ir ** 2).sum())
    L = len(x) + n; w = np.fft.irfft(np.fft.rfft(x, L) * np.fft.rfft(ir, L), L); o = w * wet * 1.6; o[:len(x)] += fade(x, .002, .12); return fade(o, .001, .3)
def loop(x, length, over=.6):
    """Joins the end to the start, with a little extra on both ends so any player can loop it without a click"""
    n, m = sec(length), sec(over); y = x[:n].copy(); k = np.linspace(0, 1, m); y[:m] = x[n:n + m] * np.sqrt(1 - k) + y[:m] * np.sqrt(k)
    e = sec(.15); return np.concatenate([y[-e:], y, y[:e]])
def level(x):
    """Evens a long bed out so it doesn't pump when it loops"""
    m = sec(.5); e = np.sqrt(np.convolve(x ** 2, np.ones(m) / m, 'same')) + 1e-4; return x / e
total = 0
def save(name, x, peak=.9, kb=56):
    global total
    if len(x) > SR: x = band(x, 32, 1e9, .25)
    x = x if name in ('engine', 'road', 'wind', 'fire') else fade(x, .002, min(.25, len(x) / SR * .2)); x = x / np.abs(x).max() * peak; f = '%s/%s.mp3' % (OUT, name)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '%dk' % kb, '-map_metadata', '-1', f], input=x.astype('<f4').tobytes(), check=True)
    s = os.path.getsize(f); total += s; print('%-12s %.2fs %3d KB' % (name, len(x) / SR, s / 1024))

lion = {k: fauna(k) for k in ('animal/lion_attack1', 'animal/lion_attack2', 'animal/lion_select1', 'attack/lion1', 'attack/lion2', 'attack/lion3')}
el = {k: fauna('animal/elephant_' + k) for k in ('attack1', 'attack2', 'attack3', 'death1', 'death2', 'order1', 'select2', 'trained1')}
horse = {k: fauna(k) for k in ('animal/horse_attack1', 'animal/horse_attack2', 'animal/horse_attack3', 'animal/horse_death1', 'death/death_horse_12', 'death/death_horse_13')}
pigsq, pigsc, piggr, fight = esc('1-260640-A'), esc('3-233151-A'), esc('2-158746-A'), esc('4-132383-B')
cow1, cow2, catb, catt = esc('5-194899-A'), esc('5-194899-C'), esc('4-133047-B'), esc('3-146972-A')

# ---- the T. rex: elephant and lion slowed to under half speed, a pig's rumble for the chest
save('trex_1', air(drive(mix((pitch(cut(el['trained1'], .3, 2.5, .5), (.62, .48)), 1.0, .12), (pitch(cut(lion['animal/lion_attack2'], 2.9, 5.1, .6), (.62, .5)), 1.15, 0), (pitch(cut(piggr, 0, 1.9), .42), .7, .1), (band(pitch(lion['animal/lion_select1'], .36), 0, 170), 1.2, .1)), 1.6)), kb=64)
save('trex_2', air(drive(mix((pitch(el['attack1'], (.58, .68)), .8, 0), (pitch(lion['attack/lion3'], (.62, .50)), 1.2, .15), (pitch(cut(piggr, 2.4, 3.6), .36), .7, 0)), 1.6)), kb=64)
save('trex_bite', drive(mix((pitch(lion['attack/lion1'], (.66, .5)), 1.0, 0), (pitch(cut(piggr, 2.5, 3.5), .5), .8, .05)), 1.8))
# ---- Carnotaurus: lion and elephant
save('carno_1', air(drive(mix((pitch(lion['attack/lion3'], (.80, .66)), 1.1, 0), (pitch(cut(el['attack2'], .4, 2.6), (.92, .72)), .7, .1)), 1.5)))
save('carno_2', air(drive(mix((pitch(cut(lion['animal/lion_attack1'], 1.6, 3.5), (.78, .70)), 1.1, 0), (pitch(cut(cow1, .4, 1.25), .52), .6, .1)), 1.5)))
# ---- Triceratops: cattle, slowed, with snorts
save('trike_1', air(drive(mix((pitch(cut(cow2, .7, 2.6), (.62, .54)), 1.0, 0), (pitch(cut(piggr, 2.4, 3.5), .55), .7, .0), (pitch(el['select2'], .7), .4, .3)), 1.4)))
save('trike_2', air(drive(mix((pitch(cut(cow1, .3, 1.3), (.60, .50)), 1.0, 0), (pitch(cut(piggr, 3.6, 4.9), .60), .8, .1)), 1.4)))
# ---- raptors: short screams from horse, pig and cat over a lion's hiss
save('raptor_1', air(drive(mix((pitch(cut(horse['animal/horse_death1'], .15, .95), (1.10, 1.36)), 1.0, 0), (band(pitch(lion['attack/lion2'], 1.5), 700), .8, 0)), 1.5), .14))
save('raptor_2', air(drive(mix((pitch(cut(pigsc, .35, 1.15), (1.05, .82)), 1.0, 0), (pitch(cut(horse['death/death_horse_13'], .2, .8), 1.25), .7, .04)), 1.5), .14))
save('raptor_3', air(drive(mix((pitch(cut(catb, 2.42, 3.2), (.62, .74)), 1.0, 0), (pitch(cut(pigsq, .3, .9), .72), .8, .02), (band(lion['attack/lion2'], 900), .5, 0)), 1.6), .14))
save('raptor_4', air(drive(mix((pitch(cut(horse['animal/horse_attack3'], .1, .7), (1.45, 1.15)), 1.0, 0), (pitch(cut(pigsc, .1, .6), 1.2), .6, 0)), 1.5), .14))
# ---- Dilophosaurus: a hooting honk with a rasp
save('dilo_1', air(drive(mix((pitch(cut(cow2, .8, 2.3), (1.30, 1.62)), .9, 0), (pitch(lion['attack/lion2'], 1.05), .9, .05)), 1.6), .16))
save('dilo_2', air(drive(mix((pitch(cut(horse['animal/horse_attack2'], 0, 1.1), (.86, .74)), 1.0, 0), (pitch(cut(cow1, .4, 1.2), 1.36), .6, .1)), 1.6), .16))
# ---- close to the ear: snarl while hauling up, and dying
save('snarl_1', fade(drive(mix((lion['attack/lion1'], 1.0, 0), (pitch(cut(piggr, 2.5, 3.5), 1.05), .5, .1)), 1.7), .02, .2))
save('snarl_2', fade(drive(mix((pitch(lion['attack/lion2'], 1.15), 1.0, 0), (pitch(cut(catt, .1, 1.2), .6), .5, 0)), 1.7), .02, .2))
save('die_small', air(drive(mix((pitch(horse['death/death_horse_12'], (1.25, .80)), 1.0, 0), (pitch(cut(pigsq, .2, 1.4), (.9, .55)), .7, .05)), 1.4), .16))
save('die_big', air(drive(mix((pitch(el['death2'], (.72, .48)), 1.0, 0), (pitch(cut(lion['animal/lion_attack2'], 0, 1.4), (.65, .42)), 1.0, .1)), 1.5), .2), kb=64)

# ---- guns, blasts and metal
def shot(r, tail): x = mix((pitch(gun('rifle'), r), 1.0, 0), (band(pitch(gun('shotgun'), 1.15), 0, 700), .55, 0), (pitch(gun('pistol'), r * 1.1), .5, 0)); return air(drive(x * np.exp(-np.arange(len(x)) / SR * 5.5), 2.2), tail)
save('shot_1', shot(1.0, .10)); save('shot_2', shot(1.05, .10)); save('shot_3', shot(.95, .10))
save('reload_out', cut(gun('reload'), 0, .36), .6); save('reload_in', cut(gun('reload'), .33, .75), .7); save('empty', gun('click'), .5, 48); save('throw', gun('throw'), .5, 48)
fw = esc('2-117616-A')
save('blast', air(drive(mix((pitch(gun('explode'), (.80, .62)), 1.0, 0), (pitch(cut(fw, .7, 1.8), .6), .5, 0), (band(pitch(gun('explode'), .5), 0, 120), .9, 0)), 2.0), .3)[:sec(3.8)], kb=64)
knock, clang, creak = esc('4-165933-A'), esc('4-165845-A'), esc('3-103401-A')
save('thud_1', drive(die(mix((pitch(cut(knock, 2.67, 3.1), .8), 1.0, 0), (band(pitch(gun('shotgun'), .5), 0, 160)[:sec(.4)], .8, 0)), 7), 1.5)[:sec(.6)], .8, 48)
save('thud_2', drive(die(mix((pitch(cut(knock, 3.42, 3.85), .72), 1.0, 0), (pitch(cut(clang, .72, 1.1), .9), .4, .02)), 7), 1.5)[:sec(.6)], .8, 48)
save('land', fade(drive(die(mix((pitch(cut(knock, 2.67, 3.2), .55), 1.2, 0), (pitch(cut(clang, 1.42, 1.9), .75), .8, .01), (pitch(cut(creak, 1.8, 2.5), .8), .35, .15), (band(pitch(gun('shotgun'), .42), 0, 140)[:sec(.5)], 1.0, 0)), 3.2), 1.7), .002, .2))
saw1, saw2 = esc('1-9887-A'), esc('3-96606-A')
save('scratch_1', fade(drive(mix((pitch(cut(saw1, .58, .92), (1.25, .8)), 1.0, 0), (pitch(cut(creak, 2.4, 2.8), 1.9), .5, .03), (band(pitch(cut(saw2, .6, 1.0), 1.4), 1500), .7, .02)), 1.6), .005, .12), .8)
save('scratch_2', fade(drive(mix((pitch(cut(saw1, 1.22, 1.6), (.9, 1.25)), 1.0, 0), (band(pitch(cut(saw2, 1.4, 1.8), 1.3), 1500), .8, .03)), 1.6), .005, .12), .8)
leaves, boom = esc('4-218304-A'), die(band(pitch(gun('explode'), .55), 0, 110), 5)
save('step', fade(drive(mix((boom[:sec(.55)], 1.3, 0), (die(pitch(cut(leaves, .56, .85), .6), 5), .30, .0)), 1.6), .004, .3), .9, 48)
save('fall', fade(drive(mix((boom[:sec(.7)], 1.0, 0), (pitch(cut(leaves, .5, .9), .55), .8, .02), (pitch(cut(leaves, 1.9, 2.3), .5), .6, .25), (boom[:sec(.5)], .6, .28)), 1.5), .004, .4), .9, 48)
save('hit', fade(drive(die(mix((pitch(cut(leaves, .57, .74), .85), .7, 0), (band(gun('pistol')[:sec(.14)], 0, 900), 1.0, 0)), 16), 1.6), .001, .05), .7, 48)
gasp = esc('3-112557-A'); save('gasp', fade(cut(gasp, 2.62, 3.05), .02, .12), .7, 48)

# ---- beds that loop
save('engine', loop(level(mix((esc('5-243773-A'), 1.0, 0), (pitch(esc('5-243773-B'), 1.0), .5, 0))), 4.2), .8, 64)
wag, wind = esc('4-165791-A'), esc('5-117773-A')
save('road', loop(level(mix((band(wag, 60, 5000), .7, 0), (pitch(cut(esc('3-94342-A'), 0, 5), 1.0), .5, 0))), 4.2), .7)
save('wind', loop(level(mix((wind, 1.0, 0), (band(esc('3-117504-A'), 200, 3000), .3, 0))), 4.2), .7, 48)
save('fire', loop(drive(mix((level(esc('5-213802-A')), .6, 0), (esc('3-145774-A'), .8, 0)), 1.8), 4.2), .7, 48)

# ---- now and then, somewhere in the scenery
save('bird_1', fade(band(cut(esc('2-122616-A'), 2.2, 4.4), 900), .02, .4), .6, 48)
save('bird_2', fade(band(cut(esc('4-187769-B'), .9, 4.6), 1300), .05, .3), .6, 48)
save('crow', fade(cut(esc('4-138344-A'), 0, 2.0), .02, .4), .6, 48)
thunder = esc('4-156993-A'); save('rumble', fade(band(pitch(cut(thunder, .6, 4.6), .7), 0, 900), .3, 1.4), .8, 48)
print('total %d KB' % (total / 1024))
