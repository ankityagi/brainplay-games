/* Dino Convoy scenery: photo-textured ground, instanced forest, rocks, sky, light and mist.
   Everything here only draws; road shape and heights come from engine.js. */
(function (root) {
  'use strict';

  function h1(n) { var s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
  function h2(a, b) { return h1(a * 1.37 + b * 17.13); }
  function mix(a, b, t) { return a + (b - a) * t; }

  var LOOKS = {
    forest: {
      env: 'forest', envI: 0.62, exposure: 0.86, fog: 0xa6b0a8, density: 0.0165, sun: 0xffe0b0, sunI: 3.9, sunDir: [-0.62, 0.62, -0.62], hemi: [0xb9cad2, 0x3c3a28, 0.30],
      zenith: 0x8fa3ab, skyMix: 0.35, ridge: 1.0, ridgeCol: 0x6d7f78,
      base: 'leaves', over: 'moss', road: 'dirt', baseTint: [0.30, 0.225, 0.165], overTint: [0.21, 0.235, 0.12], roadTint: [0.50, 0.41, 0.31], wet: 1.0, rock: 'cliff', rockTint: [0.34, 0.345, 0.325], moss: 1.0,
      dust: 0x8d7b62, dustA: 0.16,
    },
    canyon: {
      env: 'canyon', envI: 0.85, exposure: 0.80, fog: 0xc9a987, density: 0.0058, sun: 0xffdcae, sunI: 4.0, sunDir: [-0.72, 0.52, -0.46], hemi: [0xbcc9d8, 0x8a5636, 0.30],
      zenith: 0x4377ab, skyMix: 0.8, ridge: 0.8, ridgeCol: 0xb08a6d,
      base: 'dirt', over: 'rocks', road: 'dirt', baseTint: [0.62, 0.30, 0.17], overTint: [0.64, 0.35, 0.215], roadTint: [0.72, 0.39, 0.24], wet: 0.0, rock: 'cliff', rockTint: [0.52, 0.25, 0.15], moss: 0.0,
      dust: 0xd9ab7c, dustA: 0.34,
    },
    volcanic: {
      env: 'volcanic', envI: 1.15, exposure: 1.05, fog: 0x4f433f, density: 0.0125, sun: 0xffa468, sunI: 2.6, sunDir: [-0.66, 0.42, -0.62], hemi: [0x7d7470, 0x2c1c16, 0.45],
      zenith: 0x2b2725, skyMix: 0.7, ridge: 1.3, ridgeCol: 0x332b29,
      base: 'rocks', over: 'dirt', road: 'dirt', baseTint: [0.105, 0.098, 0.102], overTint: [0.10, 0.088, 0.088], roadTint: [0.17, 0.15, 0.145], wet: 0.25, rock: 'cliff', rockTint: [0.10, 0.092, 0.092], moss: 0.0, lava: 1.0,
      dust: 0xa0928a, dustA: 0.30,
    },
  };

  var tex = {}, envBin = {};
  var SRGB = { g_moss: 1, g_leaves: 1, g_dirt: 1, g_rocks: 1, g_cliff: 1, bark: 1, bough: 1, fern: 1, grass: 1, sky_day: 1, puff: 1 };
  var NAMES = ['g_moss', 'g_leaves', 'g_dirt', 'g_rocks', 'g_cliff', 'n_moss', 'n_leaves', 'n_dirt', 'n_rocks', 'n_cliff', 'bark', 'bark_n', 'bough', 'fern', 'grass', 'noise', 'puff', 'sky_day'];

  function load(THREE, base, loadTexture, step) {
    var jobs = NAMES.map(function (n) {
      return loadTexture(base + n + '.webp', !!SRGB[n]).then(function (t) {
        if (n !== 'bough' && n !== 'fern' && n !== 'grass' && n !== 'puff') t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 8;
        tex[n] = t; if (step) step();
      });
    });
    ['forest', 'canyon', 'volcanic'].forEach(function (n) {
      jobs.push(fetch(base + 'env_' + n + '.bin').then(function (r) { return r.arrayBuffer(); }).then(function (b) { envBin[n] = new Uint8Array(b); }));
    });
    return Promise.all(jobs);
  }

  // Mist that thins with height and glows towards the sun. Applies to every material that takes fog.
  function installFog(THREE) {
    var C = THREE.ShaderChunk;
    if (C.fog_pars_vertex.indexOf('vFogV') >= 0) return;
    C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogV;\n#endif';
    C.fog_vertex = '#ifdef USE_FOG\n vFogV = mvPosition.xyz;\n#endif';
    C.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor;\n varying vec3 vFogV;\n #ifdef FOG_EXP2\n uniform float fogDensity;\n #else\n uniform float fogNear;\n uniform float fogFar;\n #endif\n#endif';
    C.fog_fragment = [
      '#ifdef USE_FOG',
      ' float fDist = length( vFogV );',
      ' vec3 fDir = ( vec4( vFogV / fDist, 0.0 ) * viewMatrix ).xyz;',
      ' float fUp = max( fDir.y, 0.0 ) * fDist * 0.055;',
      ' float fThin = fUp > 0.001 ? ( 1.0 - exp( -fUp ) ) / fUp : 1.0;',
      ' float fogFactor = 1.0 - exp( - fogDensity * max( fDist - 5.0, 0.0 ) * fThin );',
      ' vec3 fogC = fogColor;',
      ' #if NUM_DIR_LIGHTS > 0',
      '  float fSun = max( dot( vFogV / fDist, directionalLights[ 0 ].direction ), 0.0 );',
      '  fogC += directionalLights[ 0 ].color * ( pow( fSun, 5.0 ) * 0.075 + pow( fSun, 24.0 ) * 0.05 );',
      ' #endif',
      ' gl_FragColor.rgb = mix( gl_FragColor.rgb, FOG_OUT( fogC ), fogFactor );',
      '#endif',
    ].join('\n');
    // fog is mixed after tone mapping in this three.js release, so bring the mist colour to the same space
    C.fog_pars_fragment += '\n#ifdef USE_FOG\n#ifdef TONE_MAPPING\n #define FOG_OUT( c ) linearToOutputTexel( vec4( toneMapping( c ), 1.0 ) ).rgb\n#else\n #define FOG_OUT( c ) linearToOutputTexel( vec4( c, 1.0 ) ).rgb\n#endif\n#endif';
  }

  var GLSL_NOISE = 'float n1( vec2 p ) { return texture2D( tNoise, p ).r; }\n';

  function createEnvironment(THREE, renderer, scene, engine, biomeId, quality) {
    var K = LOOKS[biomeId] || LOOKS.forest, biome = engine.BIOMES[biomeId] || engine.BIOMES.forest;
    var rich = quality !== 'low';
    var uTime = { value: 0 };
    var col = function (c) { return new THREE.Color(c).convertSRGBToLinear(); };
    var v3 = function (a) { return new THREE.Vector3(a[0], a[1], a[2]); };
    var disposables = [];
    var keep = function (o) { disposables.push(o); return o; };

    // ---- light
    renderer.toneMappingExposure = K.exposure;
    var envTex = keep(new THREE.DataTexture(envBin[K.env], 128, 64, THREE.RGBEFormat || THREE.RGBAFormat, THREE.UnsignedByteType));
    envTex.encoding = THREE.RGBEEncoding; envTex.mapping = THREE.EquirectangularReflectionMapping; envTex.minFilter = envTex.magFilter = THREE.NearestFilter; envTex.flipY = true; envTex.generateMipmaps = false; envTex.needsUpdate = true;
    var pm = new THREE.PMREMGenerator(renderer), envRT = keep(pm.fromEquirectangular(envTex));
    scene.environment = envRT.texture; pm.dispose();
    scene.fog = new THREE.FogExp2(0xffffff, K.density); scene.fog.color.copy(col(K.fog));
    var hemi = new THREE.HemisphereLight(K.hemi[0], K.hemi[1], K.hemi[2]); scene.add(hemi);
    var sunDir = v3(K.sunDir).normalize();
    var sun = new THREE.DirectionalLight(K.sun, K.sunI);
    sun.castShadow = true;
    sun.shadow.mapSize.set(rich ? 2048 : 1024, rich ? 2048 : 1024);
    var sc = sun.shadow.camera; sc.near = 1; sc.far = 110; sc.left = -27; sc.right = 27; sc.top = 27; sc.bottom = -27;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.035; sun.shadow.radius = 1.6;
    scene.add(sun, sun.target);

    // ---- sky dome with soft distant ridgelines that sink into the mist
    var skyMat = keep(new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      uniforms: { tSky: { value: tex.sky_day }, tNoise: { value: tex.noise }, uFog: { value: scene.fog.color }, uZen: { value: col(K.zenith) }, uMix: { value: K.skyMix }, uSun: { value: sunDir }, uSunC: { value: col(K.sun).multiplyScalar(K.sunI) }, uRidge: { value: K.ridge }, uRidgeC: { value: col(K.ridgeCol) }, uKind: { value: biomeId === 'forest' ? 0 : biomeId === 'canyon' ? 1 : 2 }, uTime: uTime },
      vertexShader: 'varying vec3 vD;\nvoid main() { vD = position; vec4 p = projectionMatrix * mat4( mat3( modelViewMatrix ) ) * vec4( position, 1.0 ); gl_Position = p.xyww; }',
      fragmentShader: [
        'uniform sampler2D tSky, tNoise; uniform vec3 uFog, uZen, uSun, uSunC, uRidgeC; uniform float uMix, uRidge, uKind, uTime; varying vec3 vD;',
        'float ridge( float a, float s, float f ) { float n = texture2D( tNoise, vec2( a * f, s ) ).r + 0.5 * texture2D( tNoise, vec2( a * f * 3.1, s + 0.3 ) ).g; float j = uKind < 0.5 ? texture2D( tNoise, vec2( a * f * 26.0, s + 0.6 ) ).b * 0.32 : ( uKind < 1.5 ? 0.0 : texture2D( tNoise, vec2( a * f * 9.0, s + 0.6 ) ).b * 0.25 ); return n * 0.7 + j; }',
        'void main() {',
        '  vec3 d = normalize( vD ); float az = atan( d.z, d.x ) / 6.2831853 + 0.5; float el = asin( clamp( d.y, -1.0, 1.0 ) ) / 1.5707963;',
        '  vec3 ph = texture2D( tSky, vec2( az + 0.17, clamp( el * 0.96 + 0.03, 0.0, 1.0 ) ) ).rgb;',
        '  ph = ph / max( 1.0 - 0.55 * ph, 0.35 );',
        '  vec3 c = mix( uFog, mix( uZen, ph * mix( vec3( 1.0 ), uZen * 2.4, 0.35 ), uMix ), smoothstep( 0.02, 0.42, el ) );',
        '  float s = max( dot( d, uSun ), 0.0 );',
        '  c += uSunC * ( pow( s, 6.0 ) * 0.045 + pow( s, 48.0 ) * 0.10 + ( uKind > 1.5 ? 0.0 : smoothstep( 0.9993, 0.9997, s ) * 3.0 ) );',
        '  for ( int i = 0; i < 2; i ++ ) { float fi = float( i ); float r = ( ridge( az, 0.13 + fi * 0.37, 1.0 + fi ) * ( 0.17 - 0.06 * fi ) - 0.035 ) * uRidge; float m = 1.0 - smoothstep( r - 0.004, r + 0.004, el ); vec3 rc = mix( uFog, uRidgeC, ( 0.22 + 0.25 * fi ) * smoothstep( -0.02, max( r, 0.02 ), el ) ); c = mix( c, rc, m ); }',
        '  if ( uKind > 1.5 ) { float g = texture2D( tNoise, vec2( az * 3.0, 0.7 ) ).r; c += vec3( 1.0, 0.25, 0.05 ) * 0.10 * g * exp( -max( el, 0.0 ) * 14.0 ); }',
        '  gl_FragColor = vec4( c, 1.0 );',
        '  #include <tonemapping_fragment>',
        '  #include <encodings_fragment>',
        '}',
      ].join('\n'),
    }));
    var sky = new THREE.Mesh(keep(new THREE.SphereGeometry(1, 40, 24)), skyMat);
    sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

    // ---- ground: rows follow the road so ruts stay crisp
    var U = [0, 0.4, 0.75, 1.0, 1.25, 1.55, 1.95, 2.5, 3.2, 4.0, 4.8, 5.6, 6.5, 7.6, 9, 10.8, 13, 16, 20, 25, 32, 42, 56];
    var us = U.slice(1).map(function (x) { return -x; }).reverse().concat(U), NC = us.length;
    var STEP = 1.0, AHEAD = 44, NR = 160, base0 = NaN;
    var gpos = new Float32Array(NC * NR * 3), gnor = new Float32Array(NC * NR * 3), gu = new Float32Array(NC * NR);
    var gi = [];
    for (var r = 0; r < NR - 1; r++) for (var c = 0; c < NC - 1; c++) { var a = r * NC + c; gi.push(a, a + 1, a + NC, a + 1, a + NC + 1, a + NC); }
    var ggeo = keep(new THREE.BufferGeometry());
    ggeo.setAttribute('position', new THREE.BufferAttribute(gpos, 3).setUsage(THREE.DynamicDrawUsage));
    ggeo.setAttribute('normal', new THREE.BufferAttribute(gnor, 3).setUsage(THREE.DynamicDrawUsage));
    ggeo.setAttribute('aU', new THREE.BufferAttribute(gu, 1).setUsage(THREE.DynamicDrawUsage));
    ggeo.setIndex(gi);

    var H = function (x, z) { return engine.terrainHeight(x, z, biomeId); };
    function fillRow(row, z) {
      var cx = engine.roadCenterX(z, biomeId), e = 0.35;
      for (var i = 0; i < NC; i++) {
        var x = cx + us[i], o = row * NC + i, y = H(x, z), ee = Math.max(e, Math.abs(us[i]) * 0.06);
        gpos[o * 3] = x; gpos[o * 3 + 1] = y; gpos[o * 3 + 2] = z; gu[o] = us[i];
        var nx = -(H(x + ee, z) - H(x - ee, z)) / (2 * ee), nz = -(H(x, z + ee) - H(x, z - ee)) / (2 * ee), l = 1 / Math.sqrt(nx * nx + nz * nz + 1);
        gnor[o * 3] = nx * l; gnor[o * 3 + 1] = l; gnor[o * 3 + 2] = nz * l;
      }
    }
    // row 0 is nearest the front of the truck; rows run backwards
    function updateGround(tz) {
      var b = Math.round((tz + AHEAD) / STEP), shift = b - base0;
      if (shift === 0) return;
      if (!(shift > 0 && shift < NR)) { for (var r = 0; r < NR; r++) fillRow(r, (b - r) * STEP); }
      else {
        var n = shift * NC;
        gpos.copyWithin(n * 3, 0, gpos.length - n * 3); gnor.copyWithin(n * 3, 0, gnor.length - n * 3); gu.copyWithin(n, 0, gu.length - n);
        for (r = 0; r < shift; r++) fillRow(r, (b - r) * STEP);
      }
      base0 = b;
      ggeo.attributes.position.needsUpdate = ggeo.attributes.normal.needsUpdate = ggeo.attributes.aU.needsUpdate = true;
    }

    var gmat = keep(new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, envMapIntensity: K.envI }));
    gmat.extensions = { derivatives: true };
    var layers = { tBase: tex['g_' + K.base], tBaseN: tex['n_' + K.base], tOver: tex['g_' + K.over], tOverN: tex['n_' + K.over], tRoad: tex['g_' + K.road], tRoadN: tex['n_' + K.road], tCliff: tex.g_cliff, tCliffN: tex.n_cliff, tNoise: tex.noise };
    gmat.onBeforeCompile = function (sh) {
      Object.keys(layers).forEach(function (k) { sh.uniforms[k] = { value: layers[k] }; });
      sh.uniforms.cBase = { value: v3(K.baseTint) }; sh.uniforms.cOver = { value: v3(K.overTint) }; sh.uniforms.cRoad = { value: v3(K.roadTint) }; sh.uniforms.cCliff = { value: v3(K.rockTint) };
      sh.uniforms.uHalf = { value: biome.roadHalfWidth }; sh.uniforms.uWet = { value: K.wet }; sh.uniforms.uLava = { value: K.lava || 0 }; sh.uniforms.uTime = uTime;
      sh.vertexShader = 'attribute float aU;\nvarying float vU;\nvarying vec3 vW;\nvarying vec3 vWN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvU = aU;\nvW = position;\nvWN = normal;\n');
      sh.fragmentShader = [
        'uniform sampler2D tBase, tBaseN, tOver, tOverN, tRoad, tRoadN, tCliff, tCliffN, tNoise;',
        'uniform vec3 cBase, cOver, cRoad, cCliff; uniform float uHalf, uWet, uLava, uTime;',
        'varying float vU; varying vec3 vW; varying vec3 vWN;', GLSL_NOISE,
        // two copies at different scale and angle hide the repeat
        'vec4 two( sampler2D a, vec2 p, float k ) { return mix( texture2D( a, p ), texture2D( a, vec2( p.y, -p.x ) * 0.37 + 0.31 ), k ); }',
        '',
      ].join('\n') + sh.fragmentShader
        .replace('#include <map_fragment>', [
          'vec2 P = vW.xz; float big = n1( P * 0.011 ), med = n1( P * 0.047 + 0.3 ), sm = n1( P * 0.21 );',
          'float kk = smoothstep( 0.35, 0.65, n1( P * 0.031 + 0.6 ) );',
          'vec4 b = two( tBase, P * 0.36, kk ), bn = two( tBaseN, P * 0.36, kk ), o = two( tOver, P * 0.30, kk ), on = two( tOverN, P * 0.30, kk ), r = two( tRoad, P * 0.40, kk ), rn = two( tRoadN, P * 0.40, kk );',
          'float au = abs( vU );',
          'float wOver = smoothstep( 0.42, 0.60, med * 0.65 + big * 0.35 + ( on.b - bn.b ) * 0.22 );',
          'vec3 cb = b.rgb * cBase; float lb = dot( cb, vec3( 0.33 ) );',
          'vec3 co = o.rgb * cOver;',
          'vec3 gcol = mix( cb, co, wOver ); vec3 gn = mix( bn.xyz, on.xyz, wOver ); float gr = 0.93;',
          // road: packed dirt, darker wheel ruts, litter creeping in from the sides and along the crown
          'float edge = au + ( sm - 0.5 ) * 2.2 + ( med - 0.5 ) * 2.4;',
          'float road = 1.0 - smoothstep( uHalf - 2.4, uHalf - 0.2, edge );',
          'float rq = ( au - 1.18 + ( med - 0.5 ) * 0.35 ) / 0.42, rut = exp( - rq * rq );',
          'float crown = ( 1.0 - smoothstep( 0.25, 0.75, au + ( sm - 0.5 ) * 0.9 ) ) * uWet;',
          'road *= 1.0 - 0.72 * crown * smoothstep( 0.35, 0.6, med + 0.12 );',
          'road = clamp( road + ( rn.b - gn.b ) * 0.55 * road * ( 1.0 - road ) * 4.0, 0.0, 1.0 );',
          'vec3 rc = r.rgb * cRoad * ( 0.78 + 0.45 * sm ); rc *= mix( 1.0, 0.62, rut * ( 0.55 + 0.45 * uWet ) );',
          'gcol = mix( gcol, rc, road ); gn = mix( gn, rn.xyz, road );',
          // tyre tread prints in the ruts
          'float near = 1.0 - smoothstep( 6.0, 26.0, length( vViewPosition ) );',
          'float tread = smoothstep( 0.25, 0.75, sin( vW.z * 34.0 + abs( fract( au * 3.2 ) - 0.5 ) * 9.0 ) * 0.5 + 0.5 ) * rut * road * near;',
          'gcol *= 1.0 - 0.16 * tread;',
          // damp earth and standing water
          'float damp = uWet * road * smoothstep( 0.40, 0.62, big * 0.5 + med * 0.5 + rut * 0.16 ); gcol *= 1.0 - 0.38 * damp; gr = mix( gr, 0.62, damp );',
          'float pud = uWet * smoothstep( 0.60, 0.66, med * 0.55 + big * 0.25 + rut * 0.24 - gn.b * 0.10 ) * rut * road;',
          'gcol = mix( gcol, gcol * 0.32, pud ); gr = mix( gr, 0.05, pud );',
          // bare rock on steep banks
          'float steep = smoothstep( 0.80, 0.62, vWN.y + ( gn.b - 0.5 ) * 0.14 );',
          'vec2 cu = abs( vWN.x ) > abs( vWN.z ) ? vW.zy : vW.xy; vec4 cl = texture2D( tCliff, cu * 0.17 ), cn = texture2D( tCliffN, cu * 0.17 );',
          'gcol = mix( gcol, cl.rgb * cCliff, steep ); gn = mix( gn, cn.xyz, steep * 0.8 );',
          'float cav = mix( 0.60, 1.0, smoothstep( 0.05, 0.55, gn.b ) );',
          'diffuseColor.rgb = gcol * mix( 1.0, cav, 1.0 - pud ) * ( 0.80 + 0.40 * big );',
          'float crack = 0.0;',
          'if ( uLava > 0.0 ) { float l1 = abs( n1( P * 0.055 + 0.21 ) - 0.5 ), l2 = abs( n1( P * 0.13 + 0.7 ) - 0.5 ); crack = ( 1.0 - smoothstep( 0.0, 0.020, l1 ) ) * smoothstep( uHalf + 0.6, uHalf + 3.2, au ) * smoothstep( 0.42, 0.6, big ) + 0.5 * ( 1.0 - smoothstep( 0.0, 0.012, l2 ) ) * smoothstep( uHalf + 2.0, uHalf + 5.0, au ) * smoothstep( 0.5, 0.62, big ); diffuseColor.rgb *= 1.0 - 0.6 * clamp( crack, 0.0, 1.0 ); }',
        ].join('\n'))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gr;')
        .replace('#include <normal_fragment_maps>', [
          'vec2 nt = ( gn.xy * 2.0 - 1.0 ) * mix( 1.15, 0.03, pud ); nt.y += tread * 0.0; nt *= 1.0 - smoothstep( 20.0, 70.0, length( vViewPosition ) ) * 0.6;',
          'vec3 wn = normalize( mix( vWN, vec3( 0.0, 1.0, 0.0 ), pud * 0.9 ) + vec3( nt.x, 0.0, -nt.y ) + vec3( 0.0, 0.0, tread * 0.22 ) );',
          'normal = normalize( ( viewMatrix * vec4( wn, 0.0 ) ).xyz );',
        ].join('\n'))
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3( 2.6, 0.55, 0.07 ) * crack * crack * ( 0.8 + 0.4 * sin( uTime * 1.3 + vW.x ) );')
        .replace('#include <aomap_fragment>', 'reflectedLight.directSpecular *= mix( 0.10, 1.0, pud ); reflectedLight.indirectDiffuse *= cav; reflectedLight.indirectSpecular *= mix( 0.35, 1.0, max( pud, 0.0 ) );');
    };
    gmat.customProgramCacheKey = function () { return 'convoy-ground'; };
    var ground = new THREE.Mesh(ggeo, gmat);
    ground.receiveShadow = true; ground.frustumCulled = false; scene.add(ground);

    // ---- shared plant shading: wind, light coming through the leaves
    function leafMaterial(map, o) {
      var m = keep(new THREE.MeshStandardMaterial({ map: map, alphaTest: o.cut || 0.4, side: THREE.DoubleSide, roughness: 0.85, metalness: 0, envMapIntensity: K.envI * 0.9, color: col(o.color || 0xffffff) }));
      m.onBeforeCompile = function (sh) {
        sh.uniforms.uTime = uTime; sh.uniforms.uSway = { value: o.sway }; sh.uniforms.uTrans = { value: o.trans };
        sh.vertexShader = 'uniform float uTime, uSway;\nattribute float aBend;\nvarying float vShade;\n' + sh.vertexShader
          .replace('#include <begin_vertex>', ['#include <begin_vertex>', 'vShade = 1.0;', '#ifdef USE_INSTANCING', 'float wp = uTime * 1.7 + instanceMatrix[ 3 ].x * 0.35 + instanceMatrix[ 3 ].z * 0.27;', 'vShade = 0.80 + 0.40 * fract( instanceMatrix[ 3 ].x * 3.17 + instanceMatrix[ 3 ].z * 1.93 );', '#else', 'float wp = uTime * 1.7;', '#endif', 'transformed.x += ( sin( wp + position.y ) + 0.5 * sin( wp * 2.3 + position.x * 2.0 ) ) * uSway * aBend;', 'transformed.z += cos( wp * 0.83 + position.y ) * uSway * 0.7 * aBend;'].join('\n'));
        sh.fragmentShader = 'uniform float uTrans;\nvarying float vShade;\n' + sh.fragmentShader
          .replace('#include <map_fragment>', 'vec4 texelColor = mapTexelToLinear( texture2D( map, vUv, -1.6 ) );\ndiffuseColor *= texelColor;\ndiffuseColor.rgb *= vShade;\n')
          .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal );\nvec3 geometryNormal = normal;\n')
          .replace('#include <aomap_fragment>', ['reflectedLight.directSpecular *= 0.22;', '#if NUM_DIR_LIGHTS > 0', ' float bk = max( dot( normalize( -vViewPosition ), directionalLights[ 0 ].direction ), 0.0 );', ' reflectedLight.directDiffuse += diffuseColor.rgb * vec3( 1.0, 1.08, 0.55 ) * directionalLights[ 0 ].color * uTrans * ( 0.10 + 0.55 * pow( bk, 4.0 ) ) * shT;', '#endif'].join('\n'))
          .replace('#include <lights_fragment_begin>', 'float shT = 1.0;\n#include <lights_fragment_begin>\n#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0\n shT = getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] );\n#endif');
      };
      m.customProgramCacheKey = function () { return 'convoy-leaf'; };
      return m;
    }
    function leafDepth(map, cut) { return keep(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: map, alphaTest: cut, side: THREE.DoubleSide })); }

    // ---- geometry builders
    function Soup() { this.p = []; this.n = []; this.u = []; this.b = []; this.i = []; }
    Soup.prototype.v = function (p, n, u, v, b) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.u.push(u, v); this.b.push(b); return this.b.length - 1; };
    Soup.prototype.geo = function () {
      var g = keep(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aBend', new THREE.Float32BufferAttribute(this.b, 1)); g.setIndex(this.i); return g;
    };
    // A strip of leaf texture that leaves the stem at angle and droops along its length
    function strip(s, root, yaw, rise, len, wid, droop, segs, nUp, bend0, center) {
      var cy = Math.cos(yaw), sy = Math.sin(yaw), prev = null, x = root[0], y = root[1], z = root[2];
      for (var k = 0; k <= segs; k++) {
        var t = k / segs, ang = rise - droop * t;
        if (k) { x += cy * Math.cos(ang) * len / segs; z += sy * Math.cos(ang) * len / segs; y += Math.sin(ang) * len / segs; }
        var w = wid * 0.5, nx = mix(x - center[0], 0, nUp), ny = mix(y - center[1], 1, nUp), nz = mix(z - center[2], 0, nUp), l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
        var n = [nx * l, ny * l, nz * l], sag = -0.24 * wid, b = bend0 + t * (1 - bend0);
        var a = [s.v([x - sy * w, y + sag, z + cy * w], n, 0.02, t, b), s.v([x, y, z], n, 0.5, t, b), s.v([x + sy * w, y + sag, z - cy * w], n, 0.98, t, b)];
        if (prev) s.i.push(prev[0], prev[1], a[0], a[0], prev[1], a[1], prev[1], prev[2], a[1], a[1], prev[2], a[2]);
        prev = a;
      }
    }
    function firTree(seed) {
      var s = new Soup(), tr = new Soup(), Ht = mix(15, 23, h1(seed)), rad = mix(0.24, 0.40, h1(seed + 1)), bare = mix(0.16, 0.34, h1(seed + 2));
      var lx = (h1(seed + 3) - 0.5) * 0.8, lz = (h1(seed + 4) - 0.5) * 0.8, seg = 9, rows = 9;
      var at = function (t) { return [lx * t * t, Ht * t, lz * t * t]; };
      for (var r = 0; r <= rows; r++) {
        var t = Math.pow(r / rows, 1.5), c = at(t), rr = rad * (1 - t * 0.93) * (1 + 0.9 * Math.exp(-t * 60)) + 0.01;
        for (var k = 0; k <= seg; k++) {
          var q = k / seg * Math.PI * 2, fl = 1 + 0.10 * Math.sin(q * 5 + seed) * Math.exp(-t * 40);
          tr.v([c[0] + Math.cos(q) * rr * fl, c[1] - (r === 0 ? 0.6 : 0), c[2] + Math.sin(q) * rr * fl], [Math.cos(q), 0.05, Math.sin(q)], k / seg * 2, c[1] / 2.2, 0);
          if (r && k) { var o = tr.b.length - 1, w = seg + 1; tr.i.push(o - w - 1, o - 1, o - w, o - w, o - 1, o); }
        }
      }
      var whorls = rich ? 17 : 12;
      for (var i = 0; i < whorls; i++) {
        var f = i / (whorls - 1), ty = mix(bare, 0.985, Math.pow(f, 0.86)), n = f > 0.9 ? 3 : 5, L = mix(3.7, 0.7, Math.pow(f, 0.9)) * mix(0.85, 1.15, h2(seed, i)) * (f < 0.12 ? 0.75 : 1), root = at(ty);
        for (k = 0; k < n; k++) {
          var yaw = (k + h2(seed + 5, i * 7 + k) * 0.7) / n * Math.PI * 2 + i * 1.1, ll = L * mix(0.72, 1.12, h2(seed + 9, i * 5 + k));
          strip(s, [root[0], root[1] + (h2(seed, k * 3 + i) - 0.5) * 0.5, root[2]], yaw, mix(-0.02, 0.62, f), ll, ll * 0.86, mix(0.62, 0.35, f), 3, 0.45, 0.10, at(ty - 0.10));
        }
      }
      // a few dead, bare stubs below the crown
      for (i = 0; i < 7; i++) {
        var y = Ht * mix(0.09, bare + 0.04, h2(seed + 21, i)), aa = h2(seed + 23, i) * 6.28, len = mix(0.5, 1.5, h2(seed + 25, i)), b0 = tr.b.length, R = 0.028;
        for (r = 0; r < 2; r++) for (k = 0; k < 3; k++) { q = k / 3 * 6.28; var e = r ? 0.25 : 1; tr.v([Math.cos(aa) * len * r + Math.cos(q) * R * e * Math.sin(aa), y - r * len * 0.28 + Math.sin(q) * R * e, Math.sin(aa) * len * r - Math.cos(q) * R * e * Math.cos(aa)], [0, 1, 0], k * 0.1, r * 0.6, 0); }
        for (k = 0; k < 3; k++) { var k2 = (k + 1) % 3; tr.i.push(b0 + k, b0 + 3 + k, b0 + k2, b0 + k2, b0 + 3 + k, b0 + 3 + k2); }
      }
      return { crown: s.geo(), trunk: tr.geo() };
    }
    function fernPlant(seed) {
      var s = new Soup(), n = 9;
      for (var i = 0; i < n; i++) { var yaw = (i + h2(seed, i) * 0.8) / n * 6.283, L = mix(0.62, 1.0, h2(seed + 1, i)); strip(s, [0, 0.03, 0], yaw, mix(0.95, 1.25, h2(seed + 2, i)), L, L * 0.42, mix(1.3, 1.9, h2(seed + 3, i)), 4, 0.75, 0.0, [0, -0.5, 0]); }
      return s.geo();
    }
    function grassTuft(seed) {
      var s = new Soup();
      for (var i = 0; i < 3; i++) {
        var a = i / 3 * Math.PI + h1(seed + i) * 0.6, c = Math.cos(a) * 0.5, z = Math.sin(a) * 0.5, lean = (h1(seed + i + 9) - 0.5) * 0.25;
        var q = [s.v([-c, -0.04, -z], [0, 1, 0], 0, 0, 0), s.v([c, -0.04, z], [0, 1, 0], 1, 0, 0), s.v([-c - z * lean, 0.8, -z + c * lean], [0, 1, 0], 0, 1, 1), s.v([c - z * lean, 0.8, z + c * lean], [0, 1, 0], 1, 1, 1)];
        s.i.push(q[0], q[1], q[2], q[2], q[1], q[3]);
      }
      return s.geo();
    }
    function noise3(x, y, z, s) {
      return Math.sin(x * 1.7 + s) * Math.cos(y * 1.3 - s * 0.7) * 0.5 + Math.sin(z * 2.1 + x * 0.9 + s * 1.3) * 0.3 + Math.sin((x + y - z) * 3.7 + s * 2.1) * 0.16 + Math.sin(x * 7.1 - y * 6.3 + s) * Math.sin(z * 6.7 + s) * 0.09;
    }
    function rockGeo(seed, detail, tall, strata) {
      var g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3();
      // cut by a few random planes for flat, broken faces, then roughen
      var planes = []; for (var i = 0; i < 15; i++) { v.set(h2(seed, i) - 0.5, h2(seed + 1, i) - 0.42, h2(seed + 2, i) - 0.5).normalize(); planes.push([v.clone(), mix(0.50, 0.88, h2(seed + 3, i))]); }
      for (i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).normalize(); var d = 1;
        for (var k = 0; k < planes.length; k++) { var dt = v.dot(planes[k][0]); if (dt > 0.01) d = Math.min(d, planes[k][1] / dt); }
        d *= 1 + noise3(v.x * 2, v.y * 2, v.z * 2, seed) * (strata ? 0.15 : 0.09);
        v.multiplyScalar(d); v.y *= tall;
        if (strata) { var st = Math.sin(v.y * 9 + seed) * 0.5 + Math.sin(v.y * 21 + seed * 2) * 0.25; v.x *= 1 + st * 0.11; v.z *= 1 + st * 0.11; }
        p.setXYZ(i, v.x, v.y, v.z);
      }
      // smooth normals across the split triangles
      var map = {}, key = function (i) { return Math.round(p.getX(i) * 400) + '_' + Math.round(p.getY(i) * 400) + '_' + Math.round(p.getZ(i) * 400); };
      g.computeVertexNormals(); var n = g.attributes.normal;
      for (i = 0; i < p.count; i++) { var kk = key(i), m = map[kk] || (map[kk] = new THREE.Vector3()); m.x += n.getX(i); m.y += n.getY(i); m.z += n.getZ(i); }
      for (i = 0; i < p.count; i++) { m = map[key(i)]; var l = 1 / m.length(); n.setXYZ(i, mix(n.getX(i), m.x * l, 0.45), mix(n.getY(i), m.y * l, 0.45), mix(n.getZ(i), m.z * l, 0.45)); }
      return keep(g);
    }
    var rockMat = keep(new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, envMapIntensity: K.envI }));
    rockMat.onBeforeCompile = function (sh) {
      sh.uniforms.tCliff = { value: tex.g_cliff }; sh.uniforms.tCliffN = { value: tex.n_cliff }; sh.uniforms.tMoss = { value: tex.g_moss }; sh.uniforms.cRock = { value: v3(K.rockTint) }; sh.uniforms.uMoss = { value: K.moss }; sh.uniforms.tNoise = { value: tex.noise };
      sh.vertexShader = 'varying vec3 vW;\nvarying vec3 vWN;\nvarying float vTone;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n vW = ( instanceMatrix * vec4( position, 1.0 ) ).xyz; vWN = normalize( mat3( instanceMatrix ) * normal ); vTone = 0.82 + 0.36 * fract( instanceMatrix[ 3 ].x * 1.7 );\n#else\n vW = position; vWN = normal; vTone = 1.0;\n#endif\n');
      sh.fragmentShader = 'uniform sampler2D tCliff, tCliffN, tMoss, tNoise; uniform vec3 cRock; uniform float uMoss;\nvarying vec3 vW;\nvarying vec3 vWN;\nvarying float vTone;\n' + sh.fragmentShader
        .replace('#include <map_fragment>', [
          'vec3 wn0 = normalize( vWN ); vec3 bw = pow( abs( wn0 ), vec3( 5.0 ) ); bw /= bw.x + bw.y + bw.z; float sc = 0.22;',
          'vec3 cx = texture2D( tCliff, vW.zy * sc ).rgb, cy = texture2D( tCliff, vW.xz * sc ).rgb, cz = texture2D( tCliff, vW.xy * sc ).rgb;',
          'vec3 nx = texture2D( tCliffN, vW.zy * sc ).xyz, ny = texture2D( tCliffN, vW.xz * sc ).xyz, nz = texture2D( tCliffN, vW.xy * sc ).xyz;',
          'vec3 rk = ( cx * bw.x + cy * bw.y + cz * bw.z ) * cRock * vTone; float hh = nx.b * bw.x + ny.b * bw.y + nz.b * bw.z;',
          'rk *= mix( 0.55, 1.08, smoothstep( 0.05, 0.6, hh ) );',
          'float ms = uMoss * smoothstep( 0.30, 0.75, wn0.y + ( texture2D( tNoise, vW.xz * 0.21 ).r - 0.5 ) * 1.1 - ( hh - 0.5 ) * 0.3 );',
          'rk = mix( rk, texture2D( tMoss, vW.xz * 0.5 ).rgb * vec3( 0.36, 0.42, 0.20 ), ms );',
          'diffuseColor.rgb = rk;',
        ].join('\n'))
        .replace('#include <normal_fragment_maps>', [
          'vec3 tx = nx * 2.0 - 1.0, ty = ny * 2.0 - 1.0, tz = nz * 2.0 - 1.0; float st = 1.35 * ( 1.0 - 0.5 * ms );',
          'vec3 pn = wn0 + st * ( vec3( 0.0, tx.y, tx.x ) * bw.x + vec3( ty.x, 0.0, ty.y ) * bw.y + vec3( tz.x, tz.y, 0.0 ) * bw.z );',
          'normal = normalize( ( viewMatrix * vec4( pn, 0.0 ) ).xyz );',
        ].join('\n'))
        .replace('#include <aomap_fragment>', 'reflectedLight.directSpecular *= 0.15; reflectedLight.indirectDiffuse *= mix( 0.55, 1.0, smoothstep( -0.6, 0.5, wn0.y ) );');
    };
    rockMat.customProgramCacheKey = function () { return 'convoy-rock'; };
    var barkMat = keep(new THREE.MeshStandardMaterial({ map: tex.bark, normalMap: tex.bark_n, roughness: 0.94, metalness: 0, envMapIntensity: K.envI, color: col(biomeId === 'volcanic' ? 0x4a4442 : 0xb3a897) }));

    // ---- scattering: every kind has slots that hop to the front once the truck has left them behind
    var FAR = 108, NEAR = 42, SPAN = FAR + NEAR, sets = [], dm = new THREE.Object3D();
    function scatter(count, meshes, place) {
      var slots = [], used = [];
      meshes.forEach(function (list) { list.forEach(function (m) { m.count = 0; m.frustumCulled = false; scene.add(m); }); });
      for (var i = 0; i < count; i++) { var v = i % meshes.length; slots.push({ v: v, k: used[v] = (used[v] === undefined ? 0 : used[v] + 1), z: 0, lap: NaN, n: i }); }
      meshes.forEach(function (list, v) { list.forEach(function (m) { m.count = (used[v] || 0) + 1; }); });
      sets.push({ slots: slots, meshes: meshes, place: place, count: count });
    }
    function inst(geo, mat, n, shadow, receive, depth) {
      var m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = !!shadow; m.receiveShadow = receive !== false; if (depth) m.customDepthMaterial = depth; keep(m); return m;
    }
    function updateScatter(tz) {
      for (var q = 0; q < sets.length; q++) {
        var S = sets[q], dirty = {};
        for (var i = 0; i < S.count; i++) {
          var s = S.slots[i], phase = (i + 0.5) / S.count * SPAN;
          var lap = Math.floor((tz + NEAR - phase) / SPAN);
          if (lap === s.lap) continue;
          s.lap = lap;
          var z = phase + lap * SPAN, seed = S.slots[i].n * 7.31 + lap * 91.7 + q * 13.1;
          z += (h1(seed + 0.5) - 0.5) * SPAN / S.count * 0.9;
          dm.rotation.set(0, h1(seed + 1.5) * 6.283, 0);
          S.place(s, z, seed, dm);
          dm.updateMatrix(); dirty[s.v] = 1;
          var L = S.meshes[s.v]; for (var k = 0; k < L.length; k++) L[k].setMatrixAt(s.k, dm.matrix);
        }
        for (var v in dirty) S.meshes[v].forEach(function (m) { m.instanceMatrix.needsUpdate = true; });
      }
    }
    var hw = biome.roadHalfWidth;
    function onSide(z, seed, off, sink) {
      var sd = h1(seed + 2.5) < 0.5 ? -1 : 1, x = engine.roadCenterX(z, biomeId) + sd * (hw + off);
      dm.position.set(x, H(x, z) - sink, z);
    }
    var N = rich ? 1 : 0.6, cnt = function (n) { return Math.max(3, Math.round(n * N)); };
    var grassM = leafMaterial(tex.grass, { sway: 0.05, trans: 0.55, cut: 0.35, color: biomeId === 'forest' ? 0xb8c49a : biomeId === 'canyon' ? 0xe6cf96 : 0x6d6258 });

    if (biomeId === 'forest') {
      var crownM = leafMaterial(tex.bough, { sway: 0.10, trans: 0.42, cut: 0.42, color: 0xb9b793 }), crownD = leafDepth(tex.bough, 0.42);
      var nT = cnt(168), V = 4, trees = [];
      for (var t = 0; t < V; t++) { var ft = firTree(11 + t * 37), per = Math.ceil(nT / V); trees.push([inst(ft.trunk, barkMat, per, true), inst(ft.crown, crownM, per, true, true, crownD)]); }
      scatter(nT, trees, function (s, z, seed, o) {
        var ring = h1(seed + 4.5), off = ring < 0.42 ? mix(1.0, 7, h1(seed + 5.5)) : ring < 0.75 ? mix(6, 20, h1(seed + 5.5)) : mix(18, 44, h1(seed + 5.5));
        onSide(z, seed, off, 0.15); o.scale.setScalar(mix(0.72, 1.18, h1(seed + 6.5)));
      });
      // young firs whose boughs reach the ground
      var yg = new Soup(); for (var w = 0; w < 7; w++) for (var b = 0; b < 5; b++) { var fw = w / 6; strip(yg, [0, 0.15 + fw * 2.4, 0], (b + h2(3, w * 5 + b) * 0.6) / 5 * 6.283 + w, mix(0.05, 0.9, fw), mix(1.25, 0.45, fw), mix(1.15, 0.42, fw), 0.4, 2, 0.45, 0.1, [0, 0.6 + fw, 0]); }
      scatter(cnt(46), [[inst(yg.geo(), crownM, cnt(46), true, true, crownD)]], function (s, z, seed, o) { onSide(z, seed, mix(0.6, 13, h1(seed + 5.5)), 0.05); o.scale.setScalar(mix(0.5, 1.35, h1(seed + 6.5))); });
      var fernM = leafMaterial(tex.fern, { sway: 0.035, trans: 0.5, cut: 0.35, color: 0xb9c69c });
      var fA = fernPlant(1), fB = fernPlant(2);
      scatter(cnt(330), [[inst(fA, fernM, cnt(170), false)], [inst(fB, fernM, cnt(170), false)]], function (s, z, seed, o) { onSide(z, seed, -0.5 + 17 * Math.pow(h1(seed + 5.5), 1.7), 0.04); o.scale.setScalar(mix(0.7, 1.55, h1(seed + 6.5))); });
      // fallen, mossy logs
      var logG = keep(new THREE.CylinderGeometry(0.30, 0.38, 6.5, 12, 6)); logG.rotateZ(Math.PI / 2); var lu = logG.attributes.uv; for (var i = 0; i < lu.count; i++) lu.setXY(i, lu.getX(i) * 2, lu.getY(i) * 3);
      scatter(7, [[inst(logG, barkMat, 7, true)]], function (s, z, seed, o) { onSide(z, seed, mix(3.6, 10, h1(seed + 5.5)), -0.12); o.rotation.z = (h1(seed + 8) - 0.5) * 0.16; o.scale.setScalar(mix(0.7, 1.25, h1(seed + 6.5))); });
    }
    if (biomeId === 'volcanic') {
      var snag = firTree(48);
      scatter(cnt(44), [[inst(snag.trunk, barkMat, cnt(44), true)]], function (s, z, seed, o) { onSide(z, seed, mix(1.2, 26, h1(seed + 5.5)), 0.2); o.rotation.x = (h1(seed + 8) - 0.5) * 0.22; o.rotation.z = (h1(seed + 9) - 0.5) * 0.22; o.scale.setScalar(mix(0.28, 0.72, h1(seed + 6.5))); });
    }
    // big formations
    if (biomeId !== 'forest') {
      var tall = biomeId === 'canyon' ? 1.15 : 1.5, big = [rockGeo(3, 5, tall, true), rockGeo(8, 5, tall, true), rockGeo(14, 5, tall * 1.2, true)], nb = cnt(54);
      scatter(nb, big.map(function (g) { return [inst(g, rockMat, Math.ceil(nb / 3), true)]; }), function (s, z, seed, o) {
        var f = h1(seed + 5.5), off = mix(4.5, 40, f), sz = mix(2.2, biomeId === 'canyon' ? 9.5 : 6.5, f) * mix(0.75, 1.25, h1(seed + 6.5));
        onSide(z, seed, off + sz * 0.8, sz * 0.25); o.scale.set(sz, sz * mix(0.8, 1.5, h1(seed + 7.5)), sz);
      });
    }
    var small = [rockGeo(21, 3, 0.72), rockGeo(33, 3, 0.62), rockGeo(45, 3, 0.8)], ns = cnt(biomeId === 'forest' ? 66 : 150);
    scatter(ns, small.map(function (g) { return [inst(g, rockMat, Math.ceil(ns / 3), true)]; }), function (s, z, seed, o) {
      var f = h1(seed + 6.5), sz = mix(0.12, 0.95, f * f * f); onSide(z, seed, -0.4 + 18 * Math.pow(h1(seed + 5.5), 1.5) + sz, sz * 0.22); o.rotation.set(h1(seed + 8) * 0.6, h1(seed + 9) * 6.28, h1(seed + 10) * 0.6); o.scale.setScalar(sz);
    });
    var ng = cnt(biomeId === 'forest' ? 620 : biomeId === 'canyon' ? 220 : 90), gA = grassTuft(1), gB = grassTuft(5);
    scatter(ng, [[inst(gA, grassM, Math.ceil(ng / 2), false)], [inst(gB, grassM, Math.ceil(ng / 2), false)]], function (s, z, seed, o) {
      var f = h1(seed + 5.5);
      if (biomeId === 'forest' && h1(seed + 11) < 0.16) { var x = engine.roadCenterX(z, biomeId) + (f - 0.5) * 0.7; dm.position.set(x, H(x, z) - 0.02, z); o.scale.set(0.45, 0.24 + 0.16 * f, 0.45); return; }
      onSide(z, seed, -0.9 + 15 * Math.pow(f, 1.9), 0.02); var sc = mix(0.45, 1.0, h1(seed + 6.5)); o.scale.set(sc * 1.1, sc * 0.75, sc * 1.1);
    });

    // ---- drifting mist sheets and shafts of light between the trees
    var shafts = [];
    if (biomeId === 'forest' && rich) {
      var smat = keep(new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: col(K.sun) }, uTime: uTime },
        vertexShader: 'varying vec2 vUv; varying float vS; varying float vN; void main() { vUv = uv; vec4 wp = modelMatrix * vec4( position, 1.0 ); vS = wp.z; vN = smoothstep( 8.0, 24.0, distance( wp.xyz, cameraPosition ) ); gl_Position = projectionMatrix * viewMatrix * wp; }',
        fragmentShader: 'uniform vec3 uC; uniform float uTime; varying vec2 vUv; varying float vS; varying float vN; void main() { float e = smoothstep( 0.0, 0.5, vUv.x ) * smoothstep( 1.0, 0.5, vUv.x ); float a = e * e * smoothstep( 0.0, 0.35, vUv.y ) * smoothstep( 1.0, 0.55, vUv.y ) * ( 0.75 + 0.25 * sin( uTime * 0.7 + vS ) ); gl_FragColor = vec4( uC * a * vN * 0.075, 1.0 ); }',
      }));
      var sg = keep(new THREE.PlaneGeometry(1, 1)); sg.translate(0, 0.5, 0);
      for (i = 0; i < 12; i++) { var m = new THREE.Mesh(sg, smat); m.scale.set(mix(1.0, 2.6, h1(i + 60)), 22, 1); m.renderOrder = 5; scene.add(m); shafts.push(m); }
    }
    var up = new THREE.Vector3(0, 1, 0), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
    function updateShafts(tz) {
      for (var i = 0; i < shafts.length; i++) {
        var m = shafts[i], sp = 90, ph = i / shafts.length * sp, lap = Math.floor((tz + 22 - ph) / sp), z = ph + lap * sp, seed = i * 3.3 + lap * 7.7;
        if (m.userData.z === z) continue; m.userData.z = z;
        var x = engine.roadCenterX(z, biomeId) + (h1(seed) - 0.5) * 22; m.position.set(x, H(x, z) - 0.5, z);
        qa.setFromUnitVectors(up, sunDir); qb.setFromAxisAngle(up, 0.6 + h1(seed + 1) * 0.6); m.quaternion.copy(qa).multiply(qb);
      }
    }

    return {
      look: K, sun: sun, biome: biomeId,
      update: function (tx, tz, time, cam) {
        if (time !== undefined) uTime.value = time;
        updateGround(tz); updateScatter(tz); updateShafts(tz);
        if (cam) sky.position.copy(cam.position);
        // follow the road behind the truck; snap to whole shadow texels so edges don't crawl
        var cx = engine.roadCenterX(tz - 11, biomeId), cy = H(cx, tz - 11), g = 54 / sun.shadow.mapSize.x * 8;
        cx = Math.round(cx / g) * g; var cz = Math.round((tz - 11) / g) * g; cy = Math.round(cy);
        sun.target.position.set(cx, cy, cz); sun.position.set(cx + sunDir.x * 55, cy + sunDir.y * 55, cz + sunDir.z * 55); sun.target.updateMatrixWorld();
      },
      dispose: function () { disposables.forEach(function (d) { if (d.dispose) d.dispose(); }); },
    };
  }

  root.DinoConvoyWorld = { LOOKS: LOOKS, tex: tex, load: load, installFog: installFog, createEnvironment: createEnvironment };
})(typeof window !== 'undefined' ? window : globalThis);
