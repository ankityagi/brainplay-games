// test only: a drawn child who watches the hero and moves: jogs, runs, stands, jumps, punches. Body moves only.
(function (root) {
  function make(E, o) {
    o = Object.assign({ jog: 3, run: 4.4, sd: 0.07, see: 0.12, lag: 0.15, skill: 1, seed: 3 }, o);
    const k = Jogger.make(o), r = k.rnd, g = () => (r() + r() + r() + r() - 2) * 0.87; let key = null, err = 0, nextPunch = 0, hand = 1, restUntil = 0, stuck = 0; k.jumps = 0; k.why = ''; k.slow = 1; k.lag = o.lag;
    const ideal = (v, need) => v; void ideal;
    /** decides what to do from what is on the screen now */
    k.watch = (s) => {
      const t = k.t, p = s.hero; k.why = '';
      if (o.idle) return;
      if (s.phase === 'gong') { k.want = 0; if (t > nextPunch) { k.punch(hand, 'straight'); hand = -hand; nextPunch = t + 0.6; } return; }
      if (s.phase !== 'play') { k.want = 0; restUntil = t + 0.5 + r() * 0.4; return; }
      if (s.fight >= 0) {
        k.want = 0; const f = s.foes[s.fight];
        if (f.act === 'lift' && f.until - s.t < (0.18 + k.lag + 0.14) * k.slow && key !== f.at) { key = f.at; if (r() < o.skill) k.jump(o.jumpH || 0.45, 0.18); nextPunch = t + 1.1; return; }
        if (f.act === 'lift' && f.until - s.t < 0.9) return;
        if (t > nextPunch && s.t - f.fightT > 0.5) { k.punch(hand, r() < 0.7 ? 'straight' : 'hook'); hand = -hand; nextPunch = t + (o.gap || 0.5) * (0.85 + 0.3 * r()); } return;
      }
      if (t < restUntil) { k.want = 0; return; }
      const v = Math.max(p.vx, 1.2), list = E.ahead(s); let want = o.jog; const lead = (k.gather + k.lag + 0.08) * k.slow; // from deciding to the hero's jump
      for (const a of list.slice(0, 6)) {
        if (a.what === 'gap' && a.d < 9) { const wide = a.w > 3.1 && !s.lv.pads.some((q) => Math.abs(q.x + q.w - a.x) < 0.3); if (wide && a.d < 8) want = o.run; }
        if (a.what === 'bridge' && a.d < 2.5) want = o.run;
        if (a.what === 'roller' && a.d < 4 && a.d > 0) want = Math.min(want, o.jog);
      }
      const need = list.find((a) => (a.what === 'gap' || a.what === 'block' || a.what === 'step' || a.what === 'roller') && a.d > -0.3);
      const vent = list.find((a) => a.what === 'vent');
      if (vent && vent.d < 2.6 && vent.d > 0.35 && (!need || need.d > vent.d)) { const ph = E.ventPhase(s, vent.vent), left = E.VENT.off - ph; const cross = (vent.d + E.VENT.w + 0.8) / 3; if (ph > E.VENT.off || left < cross + 0.45) { if (vent.d < 1.9) want = 0; else want = Math.min(want, 1.8); } }
      if (need && p.ground) {
        const id = need.what + Math.round(need.what === 'roller' ? 0 : need.x) + (need.what === 'roller' ? s.rollers.filter((q) => q.over || q.state === 'done').length : '') + '/' + p.jumps + '/' + s.lost; if (id !== key) { key = id; err = g() * o.sd; }
        // where the hero should be when the jump comes through; a gathering child coasts a little
        const pad = need.what === 'gap' && s.lv.pads.some((q) => Math.abs(q.x + q.w - need.x) < 0.3);
        const at = need.what === 'gap' ? (pad ? 0.9 : 0.55) : need.what === 'roller' ? 1.9 : need.what === 'step' ? 1.1 : 1.35;
        const closing = need.what === 'roller' ? v + need.v : v; const when = (need.d - at) / closing + err;
        if (when < lead && need.d > -0.3 && !k.busy()) { k.jump(o.jumpH || 0.4 + 0.15 * r()); k.jumps++; k.why = need.what; return; }
      }
      if (k.busy()) return; // back on the ground first
      k.want = want;
    };
    return k;
  }
  root.KidBot = { make };
})(typeof window !== 'undefined' ? window : globalThis);
