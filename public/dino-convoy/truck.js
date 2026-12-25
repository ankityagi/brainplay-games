/* Dino Convoy pickup, seen from the gunner's place in the bed looking back over the tailgate. */
(function (root) {
  'use strict';
  var tex = {};
  var NAMES = ['paint', 'paint_n', 'bed', 'bed_n'];

  function load(THREE, base, loadTexture, step) {
    return Promise.all(NAMES.map(function (n) {
      return loadTexture(base + n + '.webp', !/_n$/.test(n)).then(function (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; tex[n] = t; if (step) step(); });
    }));
  }

  function createPickupTruck(THREE) {
    var lin = function (c) { return new THREE.Color(c).convertSRGBToLinear(); };
    var rootGroup = new THREE.Group(), chassis = new THREE.Group(), bed = new THREE.Group();
    rootGroup.add(chassis); chassis.add(bed);

    // Boxy projection keeps scratches and grain at one size on every part
    function boxUV(g, s) {
      var p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2), o = Math.random() * 3;
      for (var i = 0; i < p.count; i++) {
        var ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i), u, v;
        if (ax >= ay && ax >= az) { u = z; v = y; } else if (ay >= az) { u = x; v = z; } else { u = x; v = y; }
        uv[i * 2] = u * s + o; uv[i * 2 + 1] = v * s + o * 0.7;
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      return g;
    }
    function worn(map, nrm, o) {
      var m = new THREE.MeshStandardMaterial({ map: map, color: lin(o.color || 0xffffff), metalness: o.metal || 0, roughness: o.rough === undefined ? 1 : o.rough, envMapIntensity: o.env || 1 });
      m.extensions = { derivatives: true };
      m.onBeforeCompile = function (sh) {
        sh.uniforms.tN = { value: nrm }; sh.uniforms.uBump = { value: o.bump || 0.8 };
        sh.fragmentShader = 'uniform sampler2D tN; uniform float uBump;\n' + sh.fragmentShader
          .replace('#include <roughnessmap_fragment>', 'vec3 nr = texture2D( tN, vUv ).xyz; float roughnessFactor = clamp( roughness * nr.b, 0.08, 1.0 );')
          .replace('#include <normal_fragment_maps>', [
            'vec2 nt = ( nr.xy * 2.0 - 1.0 ) * uBump;',
            'vec3 q0 = dFdx( -vViewPosition ), q1 = dFdy( -vViewPosition ); vec2 s0 = dFdx( vUv ), s1 = dFdy( vUv );',
            'vec3 sT = normalize( q0 * s1.y - q1 * s0.y + 1e-7 ), sB = normalize( -q0 * s1.x + q1 * s0.x + 1e-7 ); float sg = ( s1.y * s0.x - s0.y * s1.x ) < 0.0 ? -1.0 : 1.0;',
            'normal = normalize( normal + ( sT * nt.x + sB * nt.y ) * sg );',
          ].join('\n'));
      };
      m.customProgramCacheKey = function () { return 'convoy-worn'; };
      return m;
    }
    var paint = worn(tex.paint, tex.paint_n, { color: 0x56614f, metal: 0.08, rough: 0.95 });
    var steel = worn(tex.bed, tex.bed_n, { metal: 0.45, rough: 0.95, bump: 1.0 });
    var dark = worn(tex.paint, tex.paint_n, { color: 0x25282a, metal: 0.35, rough: 1.0 });
    var gunM = worn(tex.paint, tex.paint_n, { color: 0x1f2124, metal: 0.72, rough: 0.82, bump: 0.35, env: 1.3 });
    var poly = worn(tex.bed, tex.bed_n, { color: 0x6d6b62, metal: 0.0, rough: 0.92, bump: 0.7 });
    var olive = worn(tex.paint, tex.paint_n, { color: 0x4c4d35, metal: 0.05, rough: 1.05 });
    var red = worn(tex.paint, tex.paint_n, { color: 0x6e231c, metal: 0.05, rough: 1.0 });
    var bright = worn(tex.paint, tex.paint_n, { color: 0x9a9a98, metal: 0.85, rough: 0.85 });
    var rubber = new THREE.MeshStandardMaterial({ color: lin(0x2a2a29), roughness: 0.92, metalness: 0 });
    var canvasM = worn(tex.bed, tex.bed_n, { color: 0xb8a37a, metal: 0, rough: 1.1, bump: 1.2 });
    var strapM = new THREE.MeshStandardMaterial({ color: lin(0x8a5a1c), roughness: 0.9 });
    var glass = new THREE.MeshStandardMaterial({ color: lin(0x0c1418), roughness: 0.04, metalness: 0.2, envMapIntensity: 1.6 });
    var brakeLightMat = new THREE.MeshStandardMaterial({ color: lin(0x4a0808), emissive: lin(0xd01a10), emissiveIntensity: 0.7, roughness: 0.18 });

    function add(par, g, m, x, y, z, rx, ry, rz) {
      var o = new THREE.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0);
      o.castShadow = true; o.receiveShadow = true; par.add(o); return o;
    }
    // Box with rounded edges
    function rbox(w, h, d, r, s) {
      s = s || 3; r = Math.min(r, w / 2, h / 2, d / 2);
      var g = new THREE.BoxGeometry(w, h, d, s * 2 + 1, s * 2 + 1, s * 2 + 1), p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(), c = new THREE.Vector3();
      var snap = function (x, half) { // pack the grid lines into the rounded corners
        var t = Math.round((x / half * 0.5 + 0.5) * (s * 2 + 1)); return t <= s ? -half + r * t / s : half - r * (s * 2 + 1 - t) / s;
      };
      for (var i = 0; i < p.count; i++) {
        v.set(snap(p.getX(i), w / 2), snap(p.getY(i), h / 2), snap(p.getZ(i), d / 2));
        c.set(Math.max(-w / 2 + r, Math.min(w / 2 - r, v.x)), Math.max(-h / 2 + r, Math.min(h / 2 - r, v.y)), Math.max(-d / 2 + r, Math.min(d / 2 - r, v.z)));
        v.sub(c); if (v.lengthSq() > 1e-12) { v.normalize(); n.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(r); }
        v.add(c); p.setXYZ(i, v.x, v.y, v.z);
      }
      return boxUV(g, 0.9);
    }
    function tube(r0, r1, l, seg, open) { return boxUV(new THREE.CylinderGeometry(r0, r1, l, seg || 14, 1, !!open), 0.9); }
    // Pull a cross-section (x,y pairs) along z, keeping hard folds crisp
    function pull(pts, z0, z1, segs) {
      var P = [], N = [], I = [];
      for (var i = 0; i < pts.length - 1; i++) {
        var a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
        var na = [nx, ny], nb = [nx, ny], pr = pts[i - 1], nxp = pts[i + 2], soft = function (q, w, o) { var ex = w[0] - q[0], ey = w[1] - q[1], m = Math.hypot(ex, ey) || 1, x2 = -ey / m, y2 = ex / m; if (x2 * nx + y2 * ny > 0.55) { o[0] += x2; o[1] += y2; var k = Math.hypot(o[0], o[1]); o[0] /= k; o[1] /= k; } };
        if (pr) soft(pr, a, na); if (nxp) soft(b, nxp, nb);
        for (var k = 0; k <= segs; k++) { var z = z0 + (z1 - z0) * k / segs; P.push(a[0], a[1], z, b[0], b[1], z); N.push(na[0], na[1], 0, nb[0], nb[1], 0); var o = P.length / 3 - 2; if (k) I.push(o - 2, o, o - 1, o - 1, o, o + 1); }
      }
      var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return boxUV(g, 0.9);
    }

    // ---- bed: ribbed floor, folded side walls, rolled rails, flared outer panels
    var half = [], x = 0.03;
    while (x < 0.80) { half.push([x, 0.602], [x + 0.052, 0.602], [x + 0.064, 0.584], [x + 0.094, 0.584], [x + 0.106, 0.602]); x += 0.106; }
    half.push([0.885, 0.602], [0.898, 0.615]);
    var wall = [[0.898, 0.615], [0.900, 0.86], [0.884, 0.885], [0.884, 1.02], [0.900, 1.045], [0.900, 1.235], [0.886, 1.255]];
    var rail = [[0.886, 1.255], [0.868, 1.275], [0.864, 1.318], [0.876, 1.338], [0.90, 1.346], [1.02, 1.346], [1.048, 1.336], [1.064, 1.312], [1.070, 1.26], [1.066, 1.06], [1.088, 0.985], [1.096, 0.90], [1.080, 0.62], [1.05, 0.46]];
    var flip = function (a) { return a.map(function (p) { return [-p[0], p[1]]; }).reverse(); };
    var z0 = 0.02, z1 = -2.56;
    var floor = flip(half).concat(half);
    // winding: sections run right to left so faces point up / inwards
    add(bed, pull(floor.slice().reverse(), z1, z0, 6), steel).castShadow = false;
    [1, -1].forEach(function (s) {
      var w = s > 0 ? wall.slice().reverse() : flip(wall).reverse(), rl = s > 0 ? rail.slice().reverse() : flip(rail).reverse();
      add(bed, pull(s > 0 ? w : w, z1, z0, 5), steel).material.side = THREE.DoubleSide;
      add(bed, pull(rl, z1, z0, 5), paint).material.side = THREE.DoubleSide;
      // plastic rail cap with stake pockets, wheel tub, tie-down rings
      add(bed, rbox(0.158, 0.018, 2.50, 0.008), poly, s * 0.962, 1.353, -1.29);
      [-0.32, -1.30, -2.28].forEach(function (z) { add(bed, rbox(0.070, 0.012, 0.115, 0.005, 2), dark, s * 0.962, 1.360, z); });
      add(bed, rbox(0.25, 0.42, 0.94, 0.10, 4), steel, s * 0.80, 0.655, -1.72);
      [-0.55, -2.32].forEach(function (z) {
        add(bed, rbox(0.02, 0.07, 0.07, 0.008, 2), bright, s * 0.895, 0.72, z);
        add(bed, new THREE.TorusGeometry(0.034, 0.006, 6, 16), bright, s * 0.872, 0.695, z, 0, 0.5 * s, 0);
      });
      // bed corner post and tail lamp
      add(bed, rbox(0.20, 0.82, 0.10, 0.03), paint, s * 0.985, 0.92, -2.60);
      add(bed, rbox(0.105, 0.36, 0.05, 0.018), brakeLightMat, s * 1.00, 0.93, -2.645);
      // tailgate chains
      for (var c = 0; c < 9; c++) add(bed, new THREE.TorusGeometry(0.0125, 0.0036, 5, 10), bright, s * (0.880 - 0.001 * c), 1.20 - c * 0.021, -2.49 - c * 0.0075, 0, c % 2 ? Math.PI / 2 : 0, 0.3);
    });
    // tailgate with pressed panels
    var gate = new THREE.Group(); gate.position.set(0, 0.60, -2.585); gate.rotation.x = 0.05; bed.add(gate);
    add(gate, rbox(1.80, 0.54, 0.045, 0.015), paint, 0, 0.27, 0);
    add(gate, rbox(1.82, 0.055, 0.085, 0.022, 4), poly, 0, 0.55, -0.004);
    [-0.56, 0, 0.56].forEach(function (px) { add(gate, rbox(0.47, 0.30, 0.022, 0.010), steel, px, 0.265, 0.022); add(gate, rbox(0.40, 0.030, 0.018, 0.008, 2), steel, px, 0.32, 0.034); add(gate, rbox(0.40, 0.030, 0.018, 0.008, 2), steel, px, 0.21, 0.034); });
    add(gate, rbox(0.20, 0.07, 0.02, 0.01), dark, 0, 0.462, 0.028);
    add(bed, rbox(2.10, 0.20, 0.24, 0.05, 4), bright, 0, 0.46, -2.76);
    add(bed, rbox(0.80, 0.02, 0.18, 0.008, 2), dark, 0, 0.565, -2.76);

    // ---- things lashed down in the bed
    function wheelGeo() {
      var g = new THREE.Group(), prof = [], R = 0.44, W = 0.145;
      [[0.255, -0.125], [0.275, -0.142], [0.33, -W], [0.39, -W + 0.006], [0.425, -W + 0.028], [R - 0.004, -W + 0.058], [R, 0], [R - 0.004, W - 0.058], [0.425, W - 0.028], [0.39, W - 0.006], [0.33, W], [0.275, 0.142], [0.255, 0.125]].forEach(function (p) { prof.push(new THREE.Vector2(p[0], p[1])); });
      add(g, new THREE.LatheGeometry(prof, 40), rubber, 0, 0, 0, 0, 0, Math.PI / 2);
      var lug = rbox(0.060, 0.016, 0.030, 0.003, 1), n = 38, im = new THREE.InstancedMesh(lug, rubber, n * 4), d = new THREE.Object3D(), k = 0;
      for (var i = 0; i < n; i++) for (var j = 0; j < 4; j++) {
        var a = (i + (j % 2) * 0.5) / n * Math.PI * 2, rr = j === 0 || j === 3 ? R - 0.010 : R + 0.004;
        d.position.set((j - 1.5) * 0.072, Math.cos(a) * rr, Math.sin(a) * rr); d.rotation.set(a, 0, 0); d.rotateY((j < 2 ? 1 : -1) * 0.30); if (j === 0 || j === 3) d.rotateZ(j ? -0.5 : 0.5); d.updateMatrix(); im.setMatrixAt(k++, d.matrix);
      }
      im.castShadow = true; im.receiveShadow = true; g.add(im);
      var rim = []; [[0.0, 0.055], [0.075, 0.058], [0.085, 0.036], [0.165, 0.020], [0.205, 0.045], [0.225, 0.105], [0.258, 0.128], [0.262, 0.118], [0.235, 0.09], [0.235, -0.12]].forEach(function (p) { rim.push(new THREE.Vector2(p[0], p[1])); });
      var rg = boxUV(new THREE.LatheGeometry(rim, 32), 0.9), rm = dark.clone(); rm.onBeforeCompile = dark.onBeforeCompile; rm.customProgramCacheKey = dark.customProgramCacheKey; rm.side = THREE.DoubleSide;
      add(g, rg, rm, 0, 0, 0, 0, 0, -Math.PI / 2);
      for (i = 0; i < 6; i++) { a = i / 6 * 6.283; add(g, new THREE.CylinderGeometry(0.013, 0.013, 0.03, 6), bright, 0.055, Math.cos(a) * 0.055, Math.sin(a) * 0.055, 0, 0, Math.PI / 2); add(g, new THREE.CylinderGeometry(0.026, 0.026, 0.02, 12), rubber, 0.036, Math.cos(a + 0.5) * 0.128, Math.sin(a + 0.5) * 0.128, 0, 0, Math.PI / 2); }
      return g;
    }
    var spare = wheelGeo(); spare.position.set(-0.655, 1.035, -0.98); spare.rotation.set(0.35, 0, -0.17); bed.add(spare);
    var strap = add(bed, rbox(0.42, 0.006, 0.045, 0.002, 1), strapM, -0.70, 1.30, -0.98, 0, 0, 0.55);
    strap.castShadow = false;

    function crate(w, h, d) {
      var g = new THREE.Group(); add(g, rbox(w, h * 0.80, d, 0.012), olive, 0, h * 0.40, 0); add(g, rbox(w + 0.016, h * 0.22, d + 0.016, 0.014), olive, 0, h * 0.89, 0);
      [-1, 1].forEach(function (s) { add(g, rbox(0.012, h * 0.30, 0.045, 0.004, 1), bright, s * (w / 2 + 0.008), h * 0.76, d * 0.28); add(g, rbox(0.012, h * 0.30, 0.045, 0.004, 1), bright, s * (w / 2 + 0.008), h * 0.76, -d * 0.28); add(g, new THREE.TorusGeometry(0.045, 0.007, 6, 14, Math.PI), dark, 0, h * 0.60, s * (d / 2 + 0.006), Math.PI, 0, 0); });
      [0.18, 0.42].forEach(function (y) { add(g, rbox(w + 0.006, 0.012, d + 0.006, 0.005, 1), olive, 0, h * y, 0); });
      return g;
    }
    var c1 = crate(0.36, 0.25, 0.52); c1.position.set(0.50, 0.602, -2.12); c1.rotation.y = 0.05; bed.add(c1);
    var c2 = crate(0.17, 0.19, 0.30); c2.position.set(0.47, 0.862, -2.16); c2.rotation.y = -0.22; bed.add(c2);
    // fuel can
    var can = new THREE.Group(); can.position.set(-0.50, 0.602, -2.26); can.rotation.y = 0.12; bed.add(can);
    add(can, rbox(0.17, 0.42, 0.34, 0.035, 4), red, 0, 0.21, 0);
    [-1, 1].forEach(function (s) { add(can, rbox(0.012, 0.36, 0.030, 0.006, 1), red, s * 0.086, 0.21, 0, 0.62, 0, 0); add(can, rbox(0.012, 0.36, 0.030, 0.006, 1), red, s * 0.086, 0.21, 0, -0.62, 0, 0); });
    [-0.045, 0, 0.045].forEach(function (hx) { add(can, rbox(0.018, 0.018, 0.20, 0.008, 2), red, hx, 0.462, 0.0); add(can, rbox(0.018, 0.05, 0.018, 0.006, 1), red, hx, 0.44, 0.09); add(can, rbox(0.018, 0.05, 0.018, 0.006, 1), red, hx, 0.44, -0.09); });
    add(can, tube(0.030, 0.030, 0.05, 14), dark, 0, 0.44, 0.135, 0.3, 0, 0);
    // rolled tarp under two straps
    var tg = new THREE.CylinderGeometry(0.105, 0.105, 0.92, 26, 22), tp = tg.attributes.position;
    for (var i = 0; i < tp.count; i++) { var tx = tp.getX(i), ty = tp.getY(i), tz = tp.getZ(i), rr = Math.hypot(tx, tz), an = Math.atan2(tz, tx), pinch = 1 - 0.16 * Math.exp(-Math.pow((Math.abs(ty) - 0.24) / 0.035, 2)), wr = 1 + 0.05 * Math.sin(an * 7 + ty * 16) + 0.035 * Math.sin(ty * 41 + an * 3); if (rr > 0.01) tp.setXYZ(i, tx * pinch * wr, ty, tz * pinch * wr * 0.86); }
    tg.computeVertexNormals(); add(bed, boxUV(tg, 1.3), canvasM, -0.06, 0.695, -2.42, 0, 0, Math.PI / 2);
    [-0.24, 0.24].forEach(function (sx) { add(bed, new THREE.TorusGeometry(0.094, 0.008, 6, 22), strapM, -0.06 + sx, 0.695, -2.42, 0, Math.PI / 2, 0).scale.set(1, 1, 2.6); });
    // rope coil
    for (i = 0; i < 4; i++) add(bed, new THREE.TorusGeometry(0.135 - 0.006 * (i % 2), 0.0135, 7, 30), canvasM, -0.24 + 0.006 * i, 0.617 + i * 0.022, -1.62, Math.PI / 2 + 0.03 * Math.sin(i * 3), 0, i);
    // spent shells rolling about
    for (i = 0; i < 16; i++) { var a1 = i * 2.4; add(bed, new THREE.CylinderGeometry(0.0055, 0.006, 0.042, 8), shellMat(), 0.20 + 0.30 * Math.sin(a1) * (i / 16), 0.609, -1.30 - 0.34 * Math.cos(a1 * 1.3) * (i / 16) - 0.1, Math.PI / 2, 0, a1).castShadow = false; }
    var _sm; function shellMat() { return _sm || (_sm = new THREE.MeshStandardMaterial({ color: lin(0xa8792c), metalness: 0.9, roughness: 0.32 })); }

    // ---- cab and cage (behind the viewer: they matter for shadow and reflections)
    add(chassis, rbox(2.0, 0.80, 3.3, 0.12), paint, 0, 0.86, 1.72); add(chassis, rbox(1.76, 0.72, 1.45, 0.16), paint, 0, 1.55, 0.86);
    add(chassis, rbox(1.40, 0.20, 4.9, 0.03), dark, 0, 0.26, 0.05);
    [-0.92, 0.92].forEach(function (sx) { add(bed, tube(0.036, 0.036, 0.98, 14), dark, sx, 1.80, -0.10); });
    add(bed, tube(0.036, 0.036, 1.88, 14), dark, 0, 2.28, -0.10, 0, 0, Math.PI / 2);

    // ---- mounted rifle
    var post = new THREE.Group(); post.position.set(0.32, 0, -1.12); bed.add(post);
    add(post, tube(0.13, 0.15, 0.025, 20), dark, 0, 0.615, 0); add(post, tube(0.030, 0.036, 0.66, 16), dark, 0, 0.94, 0); add(post, tube(0.045, 0.045, 0.07, 16), bright, 0, 1.255, 0);
    for (i = 0; i < 6; i++) { a1 = i / 6 * 6.283; add(post, new THREE.CylinderGeometry(0.010, 0.010, 0.014, 6), bright, Math.cos(a1) * 0.105, 0.632, Math.sin(a1) * 0.105); }
    [0.4, 2.5, 4.6].forEach(function (q) { add(post, tube(0.012, 0.012, 0.36, 8), dark, Math.cos(q) * 0.066, 0.77, Math.sin(q) * 0.066, Math.sin(q) * 0.36, 0, -Math.cos(q) * -0.36); });

    var gunPivot = new THREE.Group(); gunPivot.rotation.order = 'YXZ'; gunPivot.position.set(0.32, 1.46, -1.12); bed.add(gunPivot);
    [-1, 1].forEach(function (s) { add(gunPivot, rbox(0.014, 0.16, 0.055, 0.005, 1), dark, s * 0.048, -0.075, -0.10); add(gunPivot, new THREE.CylinderGeometry(0.016, 0.016, 0.012, 10), bright, s * 0.058, -0.02, -0.10, 0, 0, Math.PI / 2); });
    add(gunPivot, rbox(0.11, 0.022, 0.07, 0.006, 1), dark, 0, -0.158, -0.10);
    var gunBody = new THREE.Group(); gunPivot.add(gunBody);
    var G = function (g, m, px, py, pz, rx, ry, rz) { return add(gunBody, g, m, px, py, pz, rx, ry, rz); };
    G(rbox(0.056, 0.074, 0.34, 0.010), gunM, 0, 0.018, -0.12); G(rbox(0.050, 0.058, 0.24, 0.010), gunM, 0, -0.040, -0.09);
    G(rbox(0.060, 0.030, 0.10, 0.006, 2), gunM, 0.004, 0.014, -0.13); G(rbox(0.006, 0.024, 0.075, 0.002, 1), bright, 0.031, 0.026, -0.13);
    G(rbox(0.050, 0.092, 0.34, 0.012), poly, 0, 0.010, -0.46); G(rbox(0.066, 0.052, 0.335, 0.016), poly, 0, 0.012, -0.46);
    for (i = 0; i < 5; i++) [-1, 1].forEach(function (s) { G(rbox(0.004, 0.018, 0.036, 0.0018, 1), dark, s * 0.0335, 0.012, -0.335 - i * 0.062); });
    for (i = 0; i < 30; i++) G(rbox(0.021, 0.006, 0.0085, 0.0015, 1), gunM, 0, 0.0605, 0.02 - i * 0.0215);
    G(rbox(0.015, 0.008, 0.64, 0.002, 1), gunM, 0, 0.054, -0.31);
    G(tube(0.0115, 0.0125, 0.40, 14), gunM, 0, 0.016, -0.80, Math.PI / 2); G(tube(0.0065, 0.0065, 0.20, 8), gunM, 0, 0.038, -0.72, Math.PI / 2); G(rbox(0.024, 0.036, 0.030, 0.006, 2), gunM, 0, 0.026, -0.83);
    G(tube(0.0175, 0.0155, 0.072, 14), gunM, 0, 0.016, -1.02, Math.PI / 2); for (i = 0; i < 3; i++) G(rbox(0.037, 0.0065, 0.009, 0.002, 1), dark, 0, 0.016, -1.00 - i * 0.017);
    // curved magazine in three steps
    [[0, -0.095, -0.165, 0.10], [0, -0.155, -0.176, 0.22], [0, -0.212, -0.194, 0.36]].forEach(function (m) { G(rbox(0.026, 0.070, 0.062, 0.006, 2), poly, m[0], m[1], m[2], -m[3]); });
    G(rbox(0.030, 0.012, 0.070, 0.004, 1), poly, 0, -0.246, -0.207, -0.40);
    // spade grips, trigger bar, shoulder plate on the gunner's side
    [-1, 1].forEach(function (s) { G(tube(0.0135, 0.0150, 0.105, 12), poly, s * 0.060, -0.004, 0.155, 0.10); G(rbox(0.070, 0.016, 0.020, 0.005, 1), dark, s * 0.032, 0.046, 0.152); G(rbox(0.070, 0.016, 0.020, 0.005, 1), dark, s * 0.032, -0.054, 0.146); });
    G(rbox(0.030, 0.050, 0.10, 0.008, 2), dark, 0, 0.004, 0.10);
    // sight: tube, mount, lenses
    G(rbox(0.030, 0.020, 0.060, 0.004, 1), gunM, 0, 0.074, -0.10); G(tube(0.0235, 0.0235, 0.105, 20), gunM, 0, 0.106, -0.10, Math.PI / 2); G(tube(0.0265, 0.0265, 0.014, 20), dark, 0, 0.106, -0.048, Math.PI / 2); G(tube(0.0265, 0.0265, 0.014, 20), dark, 0, 0.106, -0.152, Math.PI / 2);
    G(new THREE.CircleGeometry(0.0215, 20), glass, 0, 0.106, -0.0405); G(new THREE.CylinderGeometry(0.009, 0.009, 0.014, 10), dark, 0.027, 0.112, -0.10, 0, 0, Math.PI / 2); G(new THREE.CylinderGeometry(0.009, 0.009, 0.014, 10), dark, 0, 0.133, -0.10);

    // muzzle flash: hot core plus a ragged star, both turned to face the viewer
    var fc = document.createElement('canvas'); fc.width = fc.height = 128; var fx = fc.getContext('2d');
    var fg = fx.createRadialGradient(64, 64, 2, 64, 64, 62); fg.addColorStop(0, 'rgba(255,252,235,1)'); fg.addColorStop(0.16, 'rgba(255,224,150,0.95)'); fg.addColorStop(0.42, 'rgba(255,150,50,0.38)'); fg.addColorStop(1, 'rgba(255,90,10,0)');
    fx.fillStyle = fg; fx.beginPath();
    for (i = 0; i <= 40; i++) { var fa = i / 40 * 6.283, fr = i % 2 ? 20 + 8 * Math.sin(i * 5.1) : 44 + 18 * Math.sin(i * 2.7); fx[i ? 'lineTo' : 'moveTo'](64 + Math.cos(fa) * fr, 64 + Math.sin(fa) * fr); }
    fx.fill();
    var flashMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(fc), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false });
    var muzzleFlash = new THREE.Sprite(flashMat); muzzleFlash.scale.setScalar(0.42); muzzleFlash.position.set(0, 0.016, -1.12); muzzleFlash.visible = false; gunBody.add(muzzleFlash);
    var muzzleLight = new THREE.PointLight(0xffb060, 0, 9, 2); muzzleLight.position.set(0, 0.06, -1.15); gunBody.add(muzzleLight);

    // ---- road wheels
    var pivots = [], wheels = [];
    [[-1.0, 1.85], [1.0, 1.85], [-1.0, -1.75], [1.0, -1.75]].forEach(function (w, k) {
      var pv = new THREE.Group(); pv.position.set(w[0], 0.05, w[1]); rootGroup.add(pv);
      var sp = new THREE.Group(); pv.add(sp); var wh = wheelGeo(); if (w[0] < 0) wh.rotation.y = Math.PI; sp.add(wh);
      pivots.push(pv); wheels.push(sp);
    });

    // One draw call per material instead of hundreds of small parts
    [bed, gunBody, gunPivot, chassis].forEach(function (g) { merge(THREE, g, [bed, gunPivot, gunBody, muzzleFlash, muzzleLight]); });

    return { root: rootGroup, chassis: chassis, bed: bed, gunPivot: gunPivot, gunBody: gunBody, muzzleFlash: muzzleFlash, muzzleLight: muzzleLight, muzzle: new THREE.Vector3(0, 0.016, -1.08), brakeLightMat: brakeLightMat, wheelSteerPivots: pivots, wheelMeshes: wheels };
  }

  // Bakes the static meshes under a group (stopping at groups that move on their own) into one mesh per material
  function merge(THREE, group, stop) {
    var by = new Map(), rm = [];
    group.updateMatrixWorld(true);
    var inv = group.matrixWorld.clone().invert();
    (function walk(o) {
      o.children.forEach(function (c) {
        if (stop.indexOf(c) >= 0) return;
        if (c.isMesh && !c.isInstancedMesh && !c.userData.keep) { if (!by.has(c.material)) by.set(c.material, []); by.get(c.material).push(c); rm.push(c); }
        walk(c);
      });
    })(group);
    by.forEach(function (list, mat) {
      var P = [], N = [], U = [], I = [], v = new THREE.Vector3(), nm = new THREE.Matrix3(), m4 = new THREE.Matrix4();
      list.forEach(function (o) {
        var g = o.geometry, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, b = P.length / 3; m4.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(m4);
        for (var i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m4); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); U.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); }
        if (g.index) for (i = 0; i < g.index.count; i++) I.push(g.index.getX(i) + b); else for (i = 0; i < p.count; i++) I.push(i + b);
      });
      var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(P.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1));
      var o = new THREE.Mesh(g, mat); o.castShadow = o.receiveShadow = true; o.userData.keep = true; group.add(o);
    });
    rm.forEach(function (o) { if (o.parent) o.parent.remove(o); });
  }

  root.DinoConvoyTruck = { load: load, createPickupTruck: createPickupTruck };
})(typeof window !== 'undefined' ? window : globalThis);
