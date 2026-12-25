/* Dino Convoy effects: dust, smoke, sparks, flying dirt, shells and explosions, all pooled. */
(function (root) {
  'use strict';
  var R = Math.random;

  function createFx(THREE, scene, world, engine) {
    var K = world.look, biome = world.biome, puffTex = root.DinoConvoyWorld.tex.puff;
    var lin = function (c) { return new THREE.Color(c).convertSRGBToLinear(); };
    var dustC = lin(K.dust), light = lin(K.sun).multiplyScalar(K.sunI * 0.15).add(lin(K.fog).multiplyScalar(0.55)), lum = (light.r + light.g + light.b) / 3;
    light.lerp(new THREE.Color(lum, lum, lum), 0.6);

    // Camera-facing quads; a puff keeps its spin, a streak lines up with its motion
    function system(max, additive) {
      var g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
      var A = { aPos: 4, aCol: 4, aVel: 4 }, buf = {};
      Object.keys(A).forEach(function (k) { buf[k] = new THREE.InstancedBufferAttribute(new Float32Array(max * A[k]), A[k]).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, buf[k]); });
      g.instanceCount = 0;
      var m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        uniforms: { tP: { value: puffTex }, uFog: { value: scene.fog.color }, uD: { value: K.density } },
        vertexShader: [
          'attribute vec4 aPos, aCol, aVel; varying vec4 vC; varying vec2 vUv; varying float vF; varying float vK;',
          'void main() { vec4 mv = viewMatrix * vec4( aPos.xyz, 1.0 ); vec2 q = position.xy; vK = aVel.w < 0.0 ? 1.0 : 0.0; vC = aCol;',
          ' if ( vK > 0.5 ) { vec3 v = ( viewMatrix * vec4( aVel.xyz, 0.0 ) ).xyz; vec2 d = normalize( v.xy + 1e-5 ); mv.xyz += v * q.y * 0.5; mv.xy += vec2( d.y, -d.x ) * q.x * aPos.w; vUv = q * 0.5 + 0.5; }',
          ' else { float c = cos( aVel.x ), s = sin( aVel.x ); mv.xy += mat2( c, s, -s, c ) * q * aPos.w; float t = aVel.w; vUv = ( vec2( mod( t, 2.0 ), floor( t * 0.5 ) ) + 0.02 + 0.96 * ( q * 0.5 + 0.5 ) ) * 0.5; }',
          ' vF = 1.0 - exp( -uD_ * max( length( mv.xyz ) - 5.0, 0.0 ) ); gl_Position = projectionMatrix * mv; }',
        ].join('\n').replace('uD_', 'uD').replace('attribute vec4', 'uniform float uD;\nattribute vec4'),
        fragmentShader: [
          'uniform sampler2D tP; uniform vec3 uFog; varying vec4 vC; varying vec2 vUv; varying float vF; varying float vK;',
          'void main() { vec4 c = vC; if ( vK > 0.5 ) { float x = abs( vUv.x - 0.5 ) * 2.0; c.a *= ( 1.0 - x * x ) * smoothstep( 0.0, 0.7, vUv.y ) * smoothstep( 1.0, 0.9, vUv.y ); } else { vec4 t = texture2D( tP, vUv ); c.rgb *= t.rgb; c.a *= t.a; }',
          additive ? ' c.a *= 1.0 - vF; c.rgb *= c.a; c.a = 1.0;' : ' c.rgb = mix( c.rgb, uFog, vF );',
          ' gl_FragColor = c;',
          ' #include <tonemapping_fragment>',
          ' #include <encodings_fragment>',
          '}',
        ].join('\n'),
      });
      var mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = additive ? 7 : 6; scene.add(mesh);
      return { max: max, list: [], buf: buf, g: g, m: m };
    }
    var soft = system(260, false), hot = system(150, true);

    // o: life, size0, size1, colour, alpha, gravity, drag, streak, fadeIn
    function emit(S, x, y, z, vx, vy, vz, o) {
      if (S.list.length >= S.max) S.list.shift();
      S.list.push({ x: x, y: y, z: z, vx: vx, vy: vy, vz: vz, t: 0, life: o.life, s0: o.s0, s1: o.s1, c: o.c, a: o.a, g: o.g || 0, d: o.d || 0, k: !!o.k, in: o.in || 0.08, rot: R() * 6.28, spin: (R() - 0.5) * (o.spin || 0.8), tile: Math.floor(R() * 4), floor: o.floor });
    }
    var tint = function (c, m) { return [c.r * light.r * m, c.g * light.g * m, c.b * light.b * m]; };

    function step(S, dt, cam) {
      var L = S.list, P = S.buf.aPos.array, C = S.buf.aCol.array, V = S.buf.aVel.array, n = 0;
      for (var i = L.length - 1; i >= 0; i--) {
        var p = L[i]; p.t += dt;
        if (p.t >= p.life) { L.splice(i, 1); continue; }
        var dr = Math.max(0, 1 - p.d * dt); p.vx *= dr; p.vy = p.vy * dr - p.g * dt; p.vz *= dr;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
        if (p.floor !== undefined && p.y < p.floor) { p.y = p.floor; p.vy *= -0.25; p.vx *= 0.5; p.vz *= 0.5; }
      }
      if (S === soft) L.forEach(function (p) { var dx = p.x - cam.x, dy = p.y - cam.y, dz = p.z - cam.z; p.q = dx * dx + dy * dy + dz * dz; });
      if (S === soft) L.sort(function (a, b) { return a.t0 === b.t0 ? b.q - a.q : b.q - a.q; });
      for (i = 0; i < L.length; i++) {
        p = L[i]; var u = p.t / p.life, a = p.a * Math.min(1, u / p.in) * (1 - u) * (1.4 - 0.4 * u), o = n * 4;
        if (S === soft) a *= Math.min(1, Math.max(0, (Math.sqrt(p.q) - 0.9) / 1.8)); // never smother the view
        P[o] = p.x; P[o + 1] = p.y; P[o + 2] = p.z; P[o + 3] = p.s0 + (p.s1 - p.s0) * (1 - Math.pow(1 - u, 2.2));
        C[o] = p.c[0]; C[o + 1] = p.c[1]; C[o + 2] = p.c[2]; C[o + 3] = a;
        if (p.k) { var s = 0.022; V[o] = (p.vx - ride.x) * s; V[o + 1] = p.vy * s; V[o + 2] = (p.vz - ride.z) * s; V[o + 3] = -1; } else { V[o] = p.rot; V[o + 1] = 0; V[o + 2] = 0; V[o + 3] = p.tile; }
        n++;
      }
      S.g.instanceCount = n; S.buf.aPos.needsUpdate = S.buf.aCol.needsUpdate = S.buf.aVel.needsUpdate = true;
    }

    var ride = { x: 0, z: 0 }; // streaks blur along their motion as seen from the moving truck
    var H = function (x, z) { return engine.terrainHeight(x, z, biome); };

    // ---- solid bits: clods of earth and brass shells
    var clodG = new THREE.IcosahedronGeometry(1, 0), clodM = new THREE.MeshStandardMaterial({ color: dustC.clone().multiplyScalar(0.55), roughness: 1, envMapIntensity: 0.6 });
    var shellG = new THREE.CylinderGeometry(0.0075, 0.0085, 0.046, 8), shellM = new THREE.MeshStandardMaterial({ color: 0xa8792c, metalness: 0.9, roughness: 0.3 });
    function bits(geo, mat, max) { var m = new THREE.InstancedMesh(geo, mat, max); m.count = 0; m.frustumCulled = false; m.castShadow = true; scene.add(m); return { m: m, l: [], max: max }; }
    var clods = bits(clodG, clodM, 90), shells = bits(shellG, shellM, 24), dm = new THREE.Object3D();
    function throwBit(B, x, y, z, vx, vy, vz, s, life) { if (B.l.length >= B.max) B.l.shift(); B.l.push({ x: x, y: y, z: z, vx: vx, vy: vy, vz: vz, s: s, t: 0, life: life, rx: R() * 6, ry: R() * 6, w: (R() - 0.5) * 24 }); }
    function stepBits(B, dt) {
      for (var i = B.l.length - 1; i >= 0; i--) {
        var p = B.l[i]; p.t += dt; if (p.t > p.life) { B.l.splice(i, 1); continue; }
        p.vy -= 13 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += p.w * dt; p.ry += p.w * 0.7 * dt;
        var f = H(p.x, p.z) + p.s * 0.4; if (p.y < f) { p.y = f; p.vy *= -0.3; p.vx *= 0.55; p.vz *= 0.55; p.w *= 0.5; }
      }
      for (i = 0; i < B.l.length; i++) { p = B.l[i]; dm.position.set(p.x, p.y, p.z); dm.rotation.set(p.rx, p.ry, 0); dm.scale.setScalar(p.s * Math.min(1, (p.life - p.t) * 4)); dm.updateMatrix(); B.m.setMatrixAt(i, dm.matrix); }
      B.m.count = B.l.length; B.m.instanceMatrix.needsUpdate = true;
    }

    var boomLight = new THREE.PointLight(0xffa050, 0, 34, 2); scene.add(boomLight); var boom = 0, amb = 0, tyre = 0;
    var dust = tint(dustC, 1.0), dustDark = tint(dustC, 0.55), smoke = tint(lin(0x4a4744), 0.8);

    var api = {
      dispose: function () { [soft, hot].forEach(function (S) { S.g.dispose(); S.m.dispose(); }); [clodG, clodM, shellG, shellM, clods.m, shells.m].forEach(function (o) { o.dispose(); }); },
      reset: function () { soft.list.length = hot.list.length = clods.l.length = shells.l.length = 0; boom = 0; },
      update: function (dt, st, truckRig, camera) {
        var t = st.truck; ride.x = t.vx || 0; ride.z = t.vz || 0;
        // tyres lift dust that hangs where it was raised, so the road behind fills in naturally
        tyre += dt * t.speed;
        while (tyre > 0.62) {
          tyre -= 0.62;
          for (var s = -1; s <= 1; s += 2) {
            var sy = Math.sin(t.yaw), cy = Math.cos(t.yaw), lz = -1.75 - R() * 0.9, x = t.x + cy * s * 1.0 + sy * lz, z = t.z - sy * s * 1.0 + cy * lz;
            emit(soft, x + (R() - 0.5) * 0.3, H(x, z) + 0.15, z, (R() - 0.5) * 1.2 + s * 0.5, 0.5 + R() * 0.9, t.vz * 0.10 + (R() - 0.5), { life: 1.5 + R() * 1.1, s0: 0.28, s1: 1.7 + R() * 1.1, c: dust, a: K.dustA, d: 1.1, g: -0.05 });
            if (R() < 0.22) throwBit(clods, x, H(x, z) + 0.2, z, (R() - 0.5) * 2 + s, 2 + R() * 3, t.vz * 0.35 - R() * 3, 0.012 + R() * 0.022, 0.9);
          }
        }
        // motes in the light, or embers over the lava fields
        amb += dt * (biome === 'volcanic' ? 26 : 9);
        while (amb > 1) {
          amb -= 1; var az = t.z - 3 - R() * 26, ax = engine.roadCenterX(az, biome) + (R() - 0.5) * 18, ay = H(ax, az) + 0.3 + R() * 4.5;
          if (biome === 'volcanic') emit(hot, ax, ay, az, (R() - 0.5) * 1.5, 0.8 + R() * 1.4, (R() - 0.5) * 1.5, { life: 1.6 + R(), s0: 0.016, s1: 0.010, c: [3.2, 0.9, 0.18], a: 0.9 });
          else emit(hot, ax, ay, az, (R() - 0.5) * 0.4, (R() - 0.5) * 0.2, (R() - 0.5) * 0.4, { life: 2.2, s0: 0.013, s1: 0.013, c: [0.9, 0.8, 0.5], a: 0.32, in: 0.3 });
        }
        boom = Math.max(0, boom - dt * 3.4); boomLight.intensity = boom * boom * 60;
        step(soft, dt, camera.position); step(hot, dt, camera.position); stepBits(clods, dt); stepBits(shells, dt);
      },
      // a foot coming down
      footfall: function (x, z, size, heavy) {
        var y = H(x, z);
        for (var i = 0; i < (heavy ? 3 : 1); i++) emit(soft, x + (R() - 0.5) * size, y + 0.08, z + (R() - 0.5) * size, (R() - 0.5) * 1.8 * size, 0.5 + R() * 0.8, 1.5 + R() * 2, { life: 0.7 + R() * 0.5, s0: 0.12 * size, s1: 0.75 * size, c: dust, a: K.dustA * 1.7, d: 2 });
        for (i = 0; i < (heavy ? 4 : 1); i++) throwBit(clods, x, y + 0.05, z, (R() - 0.5) * 3, 1.5 + R() * 2.6, 3 + R() * 6, (0.012 + R() * 0.03) * Math.sqrt(size), 0.9);
      },
      dirtHit: function (x, y, z) {
        for (var i = 0; i < 3; i++) emit(soft, x, y + 0.1, z, (R() - 0.5) * 1.4, 1.6 + R() * 2.2, (R() - 0.5) * 1.4, { life: 0.5 + R() * 0.4, s0: 0.08, s1: 0.55, c: dust, a: 0.55, d: 2.4, g: 2 });
        for (i = 0; i < 4; i++) throwBit(clods, x, y + 0.05, z, (R() - 0.5) * 3, 2 + R() * 3.5, (R() - 0.5) * 3, 0.010 + R() * 0.018, 0.8);
      },
      // a hit raises dust from hide or loose down from plumage; nothing gory
      dinoHit: function (x, y, z, vz, feathered, big) {
        var c = feathered ? tint(lin(0x8a7458), 1) : dustDark;
        for (var i = 0; i < (big ? 5 : 3); i++) emit(soft, x + (R() - 0.5) * 0.3, y + (R() - 0.5) * 0.3, z + 0.3, (R() - 0.5) * 2.2, 0.6 + R() * 1.4, vz * 0.75 + (R() - 0.5) * 2, { life: 0.45 + R() * 0.35, s0: 0.07, s1: big ? 0.6 : 0.36, c: c, a: 0.5, d: 2 });
      },
      fall: function (x, z, size) {
        for (var i = 0; i < 9; i++) { var a = R() * 6.28; emit(soft, x + Math.cos(a) * size * 0.5, H(x, z) + 0.15, z + Math.sin(a) * size * 0.5, Math.cos(a) * 1.8, 0.8 + R(), Math.sin(a) * 1.8 + 2, { life: 1.3 + R() * 0.8, s0: 0.3 * size, s1: 1.4 * size, c: dust, a: K.dustA * 2.2, d: 1.8 }); }
        for (i = 0; i < 10; i++) throwBit(clods, x, H(x, z) + 0.1, z, (R() - 0.5) * 5, 2 + R() * 3, (R() - 0.5) * 5 + 3, 0.02 + R() * 0.04, 1.1);
      },
      sparks: function (x, y, z, vx, vz, n) {
        for (var i = 0; i < n; i++) emit(hot, x + (R() - 0.5) * 0.25, y + (R() - 0.5) * 0.06, z + (R() - 0.5) * 0.08, vx + (R() - 0.5) * 3.4, 0.8 + R() * 2.6, vz + (R() - 0.5) * 2.6 + 0.8, { life: 0.16 + R() * 0.26, s0: 0.0045, s1: 0.002, c: [6, 3.2, 1.1], a: 1, g: 12, k: true, in: 0.01 });
      },
      shot: function (p, d, vx, vz) {
        emit(soft, p.x + d.x * 0.2, p.y + d.y * 0.2, p.z + d.z * 0.2, vx * 0.92 + d.x * 2, 0.4, vz * 0.92 + d.z * 2, { life: 0.35 + R() * 0.25, s0: 0.035, s1: 0.26, c: tint(lin(0x9a9894), 1), a: 0.16, d: 1 });
        if (R() < 0.5) emit(hot, p.x, p.y, p.z, vx + d.x * 14 + (R() - 0.5) * 3, d.y * 14 + (R() - 0.5) * 3, vz + d.z * 14 + (R() - 0.5) * 3, { life: 0.07, s0: 0.004, s1: 0.002, c: [7, 4, 1.4], a: 1, k: true, in: 0.01 });
      },
      shell: function (x, y, z, vx, vy, vz) { throwBit(shells, x, y, z, vx, vy, vz, 1, 1.2); },
      explode: function (x, y, z) {
        var g = H(x, z), i, a, sp; y = Math.max(y, g + 0.2); boom = 1; boomLight.position.set(x, y + 1.2, z);
        for (i = 0; i < 12; i++) { a = R() * 6.28; sp = 2 + R() * 6; emit(hot, x, y - 0.2 + R() * 0.8, z, Math.cos(a) * sp, 0.5 + R() * 6, Math.sin(a) * sp, { life: 0.20 + R() * 0.30, s0: 0.4, s1: 1.2 + R() * 1.4, c: i < 3 ? [3.2, 2.0, 0.9] : [1.9, 0.62 + R() * 0.3, 0.10], a: 0.8, d: 4, in: 0.04, spin: 3 }); }
        for (i = 0; i < 16; i++) { a = R() * 6.28; sp = 1.5 + R() * 4.5; emit(soft, x, y + 0.5, z, Math.cos(a) * sp, 2 + R() * 5.5, Math.sin(a) * sp, { life: 1.6 + R() * 1.6, s0: 0.5, s1: 2.4 + R() * 1.6, c: i % 3 ? smoke : dustDark, a: 0.62, d: 2.1, g: -0.5, in: 0.05 }); }
        for (i = 0; i < 14; i++) { a = i / 14 * 6.28; emit(soft, x, g + 0.2, z, Math.cos(a) * 11, 0.5 + R(), Math.sin(a) * 11, { life: 0.9 + R() * 0.6, s0: 0.4, s1: 2.0, c: dust, a: 0.42, d: 3.6 }); }
        for (i = 0; i < 26; i++) { a = R() * 6.28; sp = 3 + R() * 8; throwBit(clods, x, g + 0.2, z, Math.cos(a) * sp, 4 + R() * 9, Math.sin(a) * sp, 0.03 + R() * 0.09, 1.8); }
        for (i = 0; i < 16; i++) { a = R() * 6.28; sp = 6 + R() * 12; emit(hot, x, y + 0.3, z, Math.cos(a) * sp, 3 + R() * 10, Math.sin(a) * sp, { life: 0.3 + R() * 0.4, s0: 0.012, s1: 0.004, c: [6, 2.6, 0.7], a: 1, g: 14, k: true, in: 0.01 }); }
      },
    };
    return api;
  }

  root.DinoConvoyFx = { createFx: createFx };
})(typeof window !== 'undefined' ? window : globalThis);
