(function (root) {
  'use strict';

  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function hash2(x, y) {
    var n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  // --- Organic Lofted Mesh Builder with Closed End Caps & Outward Normals ---
  function createLoftedMesh(THREE, rings, radialSegs, mat) {
    radialSegs = radialSegs || 16;
    var numRings = rings.length;
    var positions = [];
    var uvs = [];
    var indices = [];

    for (var i = 0; i < numRings; i++) {
      var r = rings[i];
      var v = i / Math.max(1, numRings - 1);
      var ridge = r.ridge || 0;
      var flatBottom = r.flatBottom || 0;

      for (var j = 0; j <= radialSegs; j++) {
        var u = j / radialSegs;
        var ang = u * Math.PI * 2;
        var ca = Math.cos(ang);
        var sa = Math.sin(ang);

        var x = ca * r.rx;
        var y = sa * r.ry;
        if (sa > 0.65 && ridge > 0) {
          y += Math.pow((sa - 0.65) / 0.35, 2) * ridge;
        }
        if (sa < 0 && flatBottom > 0) {
          y *= (1 - flatBottom * 0.28);
        }

        positions.push(x + (r.x || 0), y + (r.y || 0), r.z);
        uvs.push(u * 2, v * 3);
      }
    }

    var stride = radialSegs + 1;
    for (var ri = 0; ri < numRings - 1; ri++) {
      for (var sj = 0; sj < radialSegs; sj++) {
        var a = ri * stride + sj;
        var b = (ri + 1) * stride + sj;
        var c = (ri + 1) * stride + (sj + 1);
        var d = ri * stride + (sj + 1);
        indices.push(a, d, b);
        indices.push(b, d, c);
      }
    }

    var geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    var mesh = new THREE.Mesh(geom, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  // Inject subtle GPU vertex-shader wind sway into StandardMaterial foliage & undergrowth
  function applyWindShader(mat, windUniforms, strength, freq) {
    mat.onBeforeCompile = function (shader) {
      shader.uniforms.uTime = windUniforms.uTime;
      shader.uniforms.uWindStr = { value: strength };
      shader.uniforms.uWindFreq = { value: freq };
      shader.vertexShader =
        'uniform float uTime;\nuniform float uWindStr;\nuniform float uWindFreq;\n' +
        shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n' +
        'float wPhase = uTime * uWindFreq + position.x * 0.7 + position.z * 0.7;\n' +
        'float wFactor = max(0.0, uv.y) * uWindStr;\n' +
        'transformed.x += sin(wPhase) * wFactor;\n' +
        'transformed.z += cos(wPhase * 0.83) * wFactor * 0.6;\n'
      );
    };
  }

  // --- High-Resolution Procedural PBR Textures ---
  function createSkyEnvTexture(THREE, biomeId) {
    var c = makeCanvas(512, 256);
    var ctx = c.getContext('2d');
    var grad = ctx.createLinearGradient(0, 0, 0, 256);

    if (biomeId === 'canyon') {
      grad.addColorStop(0.0, '#183b66');
      grad.addColorStop(0.32, '#537ba1');
      grad.addColorStop(0.50, '#e3a264');
      grad.addColorStop(0.55, '#bd7542');
      grad.addColorStop(1.0, '#4d2816');
    } else if (biomeId === 'volcanic') {
      grad.addColorStop(0.0, '#100e14');
      grad.addColorStop(0.35, '#261c21');
      grad.addColorStop(0.49, '#a64120');
      grad.addColorStop(0.55, '#361f1b');
      grad.addColorStop(1.0, '#140f11');
    } else {
      // Atmospheric misty Pacific Northwest forest sky
      grad.addColorStop(0.0, '#2c4c6b');
      grad.addColorStop(0.28, '#628399');
      grad.addColorStop(0.48, '#cfc5b0');
      grad.addColorStop(0.54, '#7f9186');
      grad.addColorStop(1.0, '#222b1e');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    var sunX = biomeId === 'canyon' ? 350 : 310;
    var sunY = biomeId === 'volcanic' ? 124 : 96;
    var sunGrad = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, 74);
    if (biomeId === 'volcanic') {
      sunGrad.addColorStop(0, 'rgba(255,140,60,0.9)');
      sunGrad.addColorStop(0.3, 'rgba(220,70,25,0.45)');
      sunGrad.addColorStop(1, 'rgba(220,70,25,0)');
    } else {
      sunGrad.addColorStop(0, 'rgba(255,248,225,0.95)');
      sunGrad.addColorStop(0.25, 'rgba(255,222,162,0.45)');
      sunGrad.addColorStop(1, 'rgba(255,222,162,0)');
    }
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, 512, 256);

    for (var i = 0; i < 42; i++) {
      var cx = hash2(i, 1.3) * 512;
      var cy = 22 + hash2(i, 4.7) * 88;
      var rw = 26 + hash2(i, 7.1) * 64;
      var rh = 6 + hash2(i, 9.2) * 15;
      ctx.fillStyle = biomeId === 'volcanic'
        ? 'rgba(28,20,22,0.48)'
        : biomeId === 'canyon'
          ? 'rgba(255,226,195,0.22)'
          : 'rgba(235,242,246,0.28)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    var tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createDiamondPlateTextures(THREE) {
    var col = makeCanvas(512, 512);
    var cctx = col.getContext('2d');
    var bump = makeCanvas(512, 512);
    var bctx = bump.getContext('2d');

    cctx.fillStyle = '#262b30';
    cctx.fillRect(0, 0, 512, 512);
    bctx.fillStyle = '#383838';
    bctx.fillRect(0, 0, 512, 512);

    for (var x = 0; x < 512; x += 64) {
      var g = cctx.createLinearGradient(x, 0, x + 64, 0);
      g.addColorStop(0.0, '#191d21');
      g.addColorStop(0.15, '#343a42');
      g.addColorStop(0.5, '#2b3037');
      g.addColorStop(0.85, '#363d46');
      g.addColorStop(1.0, '#171b1f');
      cctx.fillStyle = g;
      cctx.fillRect(x, 0, 64, 512);

      var bg = bctx.createLinearGradient(x, 0, x + 64, 0);
      bg.addColorStop(0.0, '#141414');
      bg.addColorStop(0.18, '#888888');
      bg.addColorStop(0.82, '#888888');
      bg.addColorStop(1.0, '#141414');
      bctx.fillStyle = bg;
      bctx.fillRect(x, 0, 64, 512);
    }

    for (var gy = 10; gy < 512; gy += 20) {
      for (var gx = 10; gx < 512; gx += 20) {
        var ang = ((gx + gy) / 20) % 2 === 0 ? 0.785 : -0.785;
        cctx.save();
        cctx.translate(gx, gy);
        cctx.rotate(ang);
        cctx.fillStyle = 'rgba(180,192,206,0.20)';
        cctx.fillRect(-5, -1.6, 10, 3.2);
        cctx.restore();

        bctx.save();
        bctx.translate(gx, gy);
        bctx.rotate(ang);
        bctx.fillStyle = '#e8e8e8';
        bctx.fillRect(-5, -1.8, 10, 3.6);
        bctx.restore();
      }
    }

    for (var s = 0; s < 180; s++) {
      var sx = hash2(s, 2.1) * 512;
      var sy = hash2(s, 5.7) * 512;
      cctx.strokeStyle = 'rgba(195,205,215,0.16)';
      cctx.lineWidth = 1;
      cctx.beginPath();
      cctx.moveTo(sx, sy);
      cctx.lineTo(sx + (hash2(s, 8.3) - 0.5) * 44, sy + (hash2(s, 9.1) - 0.5) * 44);
      cctx.stroke();
    }
    for (var m = 0; m < 700; m++) {
      var mx = hash2(m, 3.3) * 512;
      var my = hash2(m, 6.4) * 512;
      cctx.fillStyle = m % 2 === 0 ? 'rgba(94,70,45,0.22)' : 'rgba(16,14,12,0.20)';
      cctx.beginPath();
      cctx.arc(mx, my, 1.5 + hash2(m, 1.9) * 5, 0, Math.PI * 2);
      cctx.fill();
    }

    var map = new THREE.CanvasTexture(col);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2, 2.5);
    var bumpMap = new THREE.CanvasTexture(bump);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(2, 2.5);
    return { map: map, bumpMap: bumpMap };
  }

  function createTruckPaintTexture(THREE) {
    var c = makeCanvas(256, 256);
    var ctx = c.getContext('2d');
    var g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0.0, '#3a4c3c');
    g.addColorStop(0.62, '#2d3c30');
    g.addColorStop(0.84, '#473b2d');
    g.addColorStop(1.0, '#55412d');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);

    for (var i = 0; i < 450; i++) {
      var x = hash2(i, 1.2) * 256;
      var y = 150 + hash2(i, 2.8) * 106;
      ctx.fillStyle = 'rgba(78,56,36,0.36)';
      ctx.beginPath();
      ctx.arc(x, y, 1 + hash2(i, 4.4) * 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  function createTireTexture(THREE) {
    var c = makeCanvas(256, 256);
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#141618';
    ctx.fillRect(0, 0, 256, 256);
    for (var y = 0; y < 256; y += 24) {
      ctx.fillStyle = '#25292e';
      ctx.fillRect(14, y + 3, 86, 13);
      ctx.fillRect(156, y + 12, 86, 13);
      ctx.fillStyle = '#362d24';
      ctx.fillRect(108, y, 40, 20);
    }
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 3);
    return tex;
  }

  // High-detail 512x512 multi-branch Douglas fir / redwood foliage cluster texture
  function createPineBoughTexture(THREE) {
    var c = makeCanvas(512, 512);
    var ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);

    function drawSubBranch(x0, y0, ang, len, depth) {
      var x1 = x0 + Math.cos(ang) * len;
      var y1 = y0 + Math.sin(ang) * len;

      // Woody twig core
      ctx.strokeStyle = depth === 0 ? '#3a2719' : '#4a3320';
      ctx.lineWidth = depth === 0 ? 9 : 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      // Dense overlapping realistic conifer needles along the twig
      var steps = Math.floor(len * (depth === 0 ? 0.55 : 0.72));
      for (var i = 0; i < steps; i++) {
        var t = i / Math.max(1, steps);
        var bx = x0 + (x1 - x0) * t;
        var by = y0 + (y1 - y0) * t;
        var nScale = (1 - t * 0.45) * (depth === 0 ? 34 : 26);

        for (var side = -1; side <= 1; side += 2) {
          var nAng = ang + side * (0.55 + hash2(i + depth * 91, side + t * 50) * 0.55);
          var nLen = nScale * (0.62 + hash2(bx, by + side) * 0.52);
          var shade = hash2(bx * 0.7, by * 0.9 + side);
          // Rich dark-evergreen interior AO transitioning to sunlit pine tips
          if (t < 0.3 && depth === 0) {
            ctx.strokeStyle = '#132415';
          } else if (shade > 0.72) {
            ctx.strokeStyle = '#385932';
          } else if (shade > 0.38) {
            ctx.strokeStyle = '#254122';
          } else {
            ctx.strokeStyle = '#193018';
          }
          ctx.lineWidth = 2.4 + shade * 1.6;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(nAng) * nLen, by + Math.sin(nAng) * nLen);
          ctx.stroke();
        }
      }

      // Recursive lateral sub-twigs for lush organic silhouette
      if (depth === 0) {
        for (var s = 0; s < 10; s++) {
          var st = 0.16 + (s / 10) * 0.76;
          var sx = x0 + (x1 - x0) * st;
          var sy = y0 + (y1 - y0) * st;
          var sSide = s % 2 === 0 ? 1 : -1;
          var sAng = ang + sSide * (0.55 + hash2(s, 3.7) * 0.35);
          var sLen = (1 - st * 0.52) * 148;
          drawSubBranch(sx, sy, sAng, sLen, 1);
        }
      }
    }

    // Main central bough + 2 flanking boughs for a full, volumetric cluster
    drawSubBranch(256, 488, -Math.PI / 2, 430, 0);
    drawSubBranch(256, 465, -Math.PI / 2 - 0.42, 310, 1);
    drawSubBranch(256, 465, -Math.PI / 2 + 0.42, 310, 1);

    var tex = new THREE.CanvasTexture(c);
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  // Prehistoric forest fern / undergrowth tuft texture for instanced ground cover
  function createFernTexture(THREE, biomeId) {
    var c = makeCanvas(256, 256);
    var ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);

    var fronds = 7;
    for (var f = 0; f < fronds; f++) {
      var frac = (f / (fronds - 1)) - 0.5;
      var baseAng = -Math.PI / 2 + frac * 1.35;
      var len = 165 + (1 - Math.abs(frac) * 1.4) * 58;
      var x0 = 128 + frac * 22;
      var y0 = 248;
      var x1 = x0 + Math.cos(baseAng) * len;
      var y1 = y0 + Math.sin(baseAng) * len;

      ctx.strokeStyle = biomeId === 'canyon' ? '#6c5a34' : biomeId === 'volcanic' ? '#3d3632' : '#2a4321';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo((x0 + x1) * 0.5, (y0 + y1) * 0.5 - 18, x1, y1);
      ctx.stroke();

      // Leaflets along each fern frond
      for (var k = 2; k < 18; k++) {
        var t = k / 18;
        var fx = x0 + (x1 - x0) * t;
        var fy = y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * 14;
        var leafLen = Math.sin(t * Math.PI) * (biomeId === 'canyon' ? 14 : 26);
        for (var side = -1; side <= 1; side += 2) {
          var la = baseAng + side * 0.95;
          var sh = hash2(f * 19 + k, side);
          ctx.strokeStyle = biomeId === 'canyon'
            ? (sh > 0.5 ? '#8c7648' : '#635232')
            : biomeId === 'volcanic'
              ? (sh > 0.5 ? '#524640' : '#332c28')
              : (sh > 0.55 ? '#3d612d' : '#253f1c');
          ctx.lineWidth = 4.2;
          ctx.beginPath();
          ctx.moveTo(fx, fy);
          ctx.lineTo(fx + Math.cos(la) * leafLen, fy + Math.sin(la) * leafLen);
          ctx.stroke();
        }
      }
    }
    var tex = new THREE.CanvasTexture(c);
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  // Detailed feather plume texture (rachis shaft + fine barbs + natural earth/rust/olive banding)
  function createFeatherTexture(THREE, tipHex, baseHex) {
    var c = makeCanvas(128, 256);
    var ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 256);

    // Central feather shaft (rachis)
    ctx.strokeStyle = '#29231b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(64, 248);
    ctx.quadraticCurveTo(68, 128, 60, 14);
    ctx.stroke();

    // Fine individual barbs radiating outward
    for (var y = 20; y < 235; y += 3) {
      var t = (y - 20) / 215;
      var width = Math.sin(Math.pow(t, 0.72) * Math.PI) * 52;
      var isBand = (Math.floor(t * 7) % 2 === 0);
      for (var side = -1; side <= 1; side += 2) {
        var jitter = (hash2(y, side) - 0.5) * 6;
        ctx.strokeStyle = t < 0.25 ? tipHex : (isBand ? baseHex : '#2a241c');
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(64, y);
        ctx.lineTo(64 + side * (width + jitter), y - 16 - (1 - t) * 10);
        ctx.stroke();
      }
    }
    var tex = new THREE.CanvasTexture(c);
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createBarkTexture(THREE) {
    var c = makeCanvas(256, 256);
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#38271b';
    ctx.fillRect(0, 0, 256, 256);
    for (var i = 0; i < 420; i++) {
      var x = hash2(i, 1.1) * 256;
      var y = hash2(i, 2.3) * 256;
      ctx.fillStyle = i % 3 === 0 ? '#1f150e' : '#523b29';
      ctx.fillRect(x, y, 2 + hash2(i, 3.4) * 6, 18 + hash2(i, 4.5) * 42);
    }
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 4);
    return tex;
  }

  function createSoftSmokeTexture(THREE) {
    var c = makeCanvas(128, 128);
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0.0, 'rgba(255,255,255,0.88)');
    g.addColorStop(0.35, 'rgba(245,240,232,0.52)');
    g.addColorStop(0.72, 'rgba(220,210,196,0.16)');
    g.addColorStop(1.0, 'rgba(200,190,176,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  function createDinoSkinTexture(THREE, baseHex, darkHex, stripeHex, bellyHex) {
    var col = makeCanvas(512, 512);
    var ctx = col.getContext('2d');
    var bump = makeCanvas(512, 512);
    var bctx = bump.getContext('2d');

    var grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0.0, darkHex);
    grad.addColorStop(0.35, baseHex);
    grad.addColorStop(0.72, baseHex);
    grad.addColorStop(1.0, bellyHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    bctx.fillStyle = '#505050';
    bctx.fillRect(0, 0, 512, 512);

    // Rich predatory camouflage stripes & organic mottling
    for (var s = 0; s < 38; s++) {
      var sx = hash2(s, 1.3) * 512;
      var sy = 30 + hash2(s, 2.7) * 340;
      ctx.save();
      ctx.globalAlpha = 0.28 + hash2(s, 4.1) * 0.26;
      ctx.fillStyle = s % 2 === 0 ? stripeHex : darkHex;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 12 + hash2(s, 5.5) * 26, 48 + hash2(s, 6.2) * 80, (hash2(s, 7.1) - 0.5) * 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Fine pebble reptile scales + skin creases
    for (var y = 5; y < 512; y += 8) {
      for (var x = 5; x < 512; x += 8) {
        var ox = (y % 16 === 0) ? 4 : 0;
        var jx = (hash2(x, y) - 0.5) * 2.0;
        var jy = (hash2(y, x) - 0.5) * 2.0;
        var rad = 2.4 + hash2(x + 7, y + 3) * 1.5;

        bctx.fillStyle = hash2(x + 11, y) > 0.65 ? '#dcdcdc' : '#a0a0a0';
        bctx.beginPath();
        bctx.arc(x + ox + jx, y + jy, rad, 0, Math.PI * 2);
        bctx.fill();

        ctx.strokeStyle = 'rgba(0,0,0,0.18)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x + ox + jx, y + jy, rad, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    var map = new THREE.CanvasTexture(col);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    if (THREE.sRGBEncoding) map.encoding = THREE.sRGBEncoding;
    var bumpMap = new THREE.CanvasTexture(bump);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    return { map: map, bumpMap: bumpMap };
  }

  function createTerrainTexture(THREE, biomeId) {
    var c = makeCanvas(512, 512);
    var ctx = c.getContext('2d');
    var bump = makeCanvas(512, 512);
    var bctx = bump.getContext('2d');

    var base = biomeId === 'canyon' ? '#9e5c35' : biomeId === 'volcanic' ? '#322e31' : '#514635';
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 512, 512);
    bctx.fillStyle = '#707070';
    bctx.fillRect(0, 0, 512, 512);

    for (var i = 0; i < 7200; i++) {
      var x = hash2(i, 1.4) * 512;
      var y = hash2(i, 3.8) * 512;
      var sz = 1 + hash2(i, 6.2) * 5;
      if (biomeId === 'canyon') {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(210,140,88,0.22)' : 'rgba(58,26,14,0.24)';
      } else if (biomeId === 'volcanic') {
        ctx.fillStyle = i % 4 === 0 ? 'rgba(95,86,88,0.22)' : 'rgba(12,10,12,0.34)';
      } else {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(126,108,78,0.22)' : 'rgba(24,32,18,0.26)';
      }
      ctx.fillRect(x, y, sz, sz);
      bctx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#3a3a3a';
      bctx.fillRect(x, y, sz, sz);
    }

    var map = new THREE.CanvasTexture(c);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(16, 20);
    if (THREE.sRGBEncoding) map.encoding = THREE.sRGBEncoding;
    var bumpMap = new THREE.CanvasTexture(bump);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(16, 20);
    return { map: map, bumpMap: bumpMap };
  }

  // --- Realistic Sculpted Pickup Truck with Contoured Bed, Rollbar, Lights & Detailed Carbine ---
  function createPickupTruck(THREE) {
    var rootGroup = new THREE.Group();
    var chassis = new THREE.Group();
    rootGroup.add(chassis);

    var bedTex = createDiamondPlateTextures(THREE);
    var paintTex = createTruckPaintTexture(THREE);
    var tireTex = createTireTexture(THREE);

    var paintMat = new THREE.MeshStandardMaterial({
      map: paintTex,
      roughness: 0.36,
      metalness: 0.58,
      envMapIntensity: 0.85,
    });
    var trimMat = new THREE.MeshStandardMaterial({
      color: 0x181c20,
      roughness: 0.65,
      metalness: 0.42,
      envMapIntensity: 0.7,
    });
    var chromeMat = new THREE.MeshStandardMaterial({
      color: 0xd0d6dc,
      roughness: 0.18,
      metalness: 0.92,
      envMapIntensity: 1.0,
    });
    var glassMat = new THREE.MeshStandardMaterial({
      color: 0x101c26,
      roughness: 0.08,
      metalness: 0.9,
      transparent: true,
      opacity: 0.78,
    });
    var bedSteelMat = new THREE.MeshStandardMaterial({
      map: bedTex.map,
      bumpMap: bedTex.bumpMap,
      bumpScale: 0.048,
      roughness: 0.52,
      metalness: 0.72,
      envMapIntensity: 0.8,
    });
    var brakeLightMat = new THREE.MeshStandardMaterial({
      color: 0x991515,
      emissive: 0x660606,
      emissiveIntensity: 0.9,
      roughness: 0.18,
    });
    var workLightMat = new THREE.MeshStandardMaterial({
      color: 0xfff7e0,
      emissive: 0xffd584,
      emissiveIntensity: 1.6,
      roughness: 0.12,
    });

    function beveledBox(w, h, d, bevel, mat) {
      var s = new THREE.Shape();
      var hw = w * 0.5 - bevel;
      var hh = h * 0.5 - bevel;
      s.moveTo(-hw, -hh);
      s.lineTo(hw, -hh);
      s.lineTo(hw, hh);
      s.lineTo(-hw, hh);
      s.closePath();
      var g = new THREE.ExtrudeGeometry(s, {
        depth: Math.max(0.02, d - bevel * 2),
        bevelEnabled: true,
        bevelSegments: 3,
        steps: 1,
        bevelSize: bevel,
        bevelThickness: bevel,
      });
      g.center();
      var m = new THREE.Mesh(g, mat);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    }

    var frame = beveledBox(1.42, 0.24, 4.9, 0.03, trimMat);
    frame.position.set(0, 0.28, 0.05);
    chassis.add(frame);

    var cabLower = beveledBox(2.06, 0.84, 1.86, 0.07, paintMat);
    cabLower.position.set(0, 0.84, 0.95);
    chassis.add(cabLower);

    var cabUpper = beveledBox(1.86, 0.76, 1.48, 0.09, paintMat);
    cabUpper.position.set(0, 1.56, 0.85);
    chassis.add(cabUpper);

    var rearWindow = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.50, 0.08), glassMat);
    rearWindow.position.set(0, 1.58, 0.11);
    chassis.add(rearWindow);

    var hood = beveledBox(1.98, 0.68, 1.44, 0.08, paintMat);
    hood.position.set(0, 0.86, 2.42);
    chassis.add(hood);

    // --- Separate Flexing Pickup Truck Bed ---
    var bedGroup = new THREE.Group();
    chassis.add(bedGroup);

    var bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.12, 2.66), bedSteelMat);
    bedFloor.position.set(0, 0.54, -1.28);
    bedFloor.receiveShadow = true;
    bedFloor.castShadow = true;
    bedGroup.add(bedFloor);

    [-0.99, 0.99].forEach(function (sx) {
      var sideWall = beveledBox(0.16, 0.74, 2.68, 0.035, paintMat);
      sideWall.position.set(sx, 0.92, -1.28);
      bedGroup.add(sideWall);

      var railCap = beveledBox(0.20, 0.08, 2.70, 0.02, trimMat);
      railCap.position.set(sx, 1.31, -1.28);
      bedGroup.add(railCap);

      var railBar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 2.15, 10), chromeMat);
      railBar.rotation.x = Math.PI / 2;
      railBar.position.set(sx, 1.43, -1.30);
      railBar.castShadow = true;
      bedGroup.add(railBar);

      [-0.35, -1.30, -2.25].forEach(function (pz) {
        var post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.13, 8), trimMat);
        post.position.set(sx, 1.37, pz);
        bedGroup.add(post);
      });

      var well = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.30, 14, 1, false, 0, Math.PI), bedSteelMat);
      well.rotation.z = Math.PI / 2;
      well.rotation.y = Math.PI / 2;
      well.position.set(sx * 0.78, 0.58, -1.72);
      well.receiveShadow = true;
      bedGroup.add(well);

      var lightHousing = beveledBox(0.18, 0.38, 0.12, 0.02, trimMat);
      lightHousing.position.set(sx * 0.96, 0.94, -2.62);
      bedGroup.add(lightHousing);

      var lightLens = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.30, 0.06), brakeLightMat);
      lightLens.position.set(sx * 0.96, 0.94, -2.66);
      bedGroup.add(lightLens);
    });

    var tailgate = beveledBox(1.90, 0.56, 0.13, 0.03, bedSteelMat);
    tailgate.position.set(0, 0.78, -2.59);
    tailgate.rotation.x = 0.22;
    bedGroup.add(tailgate);

    var tgCap = beveledBox(1.94, 0.07, 0.16, 0.02, trimMat);
    tgCap.position.set(0, 1.06, -2.65);
    tgCap.rotation.x = 0.22;
    bedGroup.add(tgCap);

    [-0.90, 0.90].forEach(function (sx) {
      var cable = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.55, 6), chromeMat);
      cable.position.set(sx, 1.03, -2.42);
      cable.rotation.x = -0.68;
      bedGroup.add(cable);
    });

    var rearBumper = beveledBox(2.16, 0.26, 0.26, 0.04, trimMat);
    rearBumper.position.set(0, 0.44, -2.68);
    bedGroup.add(rearBumper);

    var rollBarLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 1.05, 12), trimMat);
    rollBarLeft.position.set(-0.92, 1.72, -0.18);
    bedGroup.add(rollBarLeft);
    var rollBarRight = rollBarLeft.clone();
    rollBarRight.position.x = 0.92;
    bedGroup.add(rollBarRight);
    var rollBarTop = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 1.92, 12), trimMat);
    rollBarTop.rotation.z = Math.PI / 2;
    rollBarTop.position.set(0, 2.22, -0.18);
    bedGroup.add(rollBarTop);

    [-0.92, 0.92].forEach(function (sx) {
      var strut = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 1.32, 10), trimMat);
      strut.position.set(sx, 1.72, -0.74);
      strut.rotation.x = 0.76;
      bedGroup.add(strut);
    });

    [-0.45, 0.45].forEach(function (lx) {
      var lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.11, 0.12, 14), trimMat);
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(lx, 2.30, -0.22);
      bedGroup.add(lamp);
      var lens = new THREE.Mesh(new THREE.CircleGeometry(0.085, 14), workLightMat);
      lens.rotation.y = Math.PI;
      lens.position.set(lx, 2.30, -0.29);
      bedGroup.add(lens);
    });

    var spareGroup = new THREE.Group();
    spareGroup.position.set(-0.74, 0.96, -1.16);
    var spareMat = new THREE.MeshStandardMaterial({ map: tireTex, roughness: 0.85, metalness: 0.08, envMapIntensity: 0.4 });
    var spareRubber = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.13, 12, 22), spareMat);
    spareRubber.rotation.y = Math.PI / 2;
    spareGroup.add(spareRubber);
    var spareRim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 16), chromeMat);
    spareRim.rotation.z = Math.PI / 2;
    spareGroup.add(spareRim);
    bedGroup.add(spareGroup);

    var crateMat = new THREE.MeshStandardMaterial({ color: 0x3e452d, roughness: 0.78, metalness: 0.22, envMapIntensity: 0.4 });
    var ammoCrate = beveledBox(0.46, 0.32, 0.68, 0.025, crateMat);
    ammoCrate.position.set(0.64, 0.76, -1.68);
    bedGroup.add(ammoCrate);
    var crateStrap = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.34, 0.06), trimMat);
    crateStrap.position.set(0.64, 0.76, -1.68);
    bedGroup.add(crateStrap);

    // --- Detailed Swivel-Mounted Tactical Carbine Rig ---
    var gunPivot = new THREE.Group();
    gunPivot.rotation.order = 'YXZ';
    gunPivot.position.set(0.32, 1.46, -1.12);
    bedGroup.add(gunPivot);

    var pintle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 0.34, 10), trimMat);
    pintle.position.set(0, -0.22, -0.05);
    gunPivot.add(pintle);

    var gunBody = new THREE.Group();
    gunPivot.add(gunBody);

    var gunMetal = new THREE.MeshStandardMaterial({ color: 0x22272d, roughness: 0.32, metalness: 0.86, envMapIntensity: 0.9 });
    var gunPoly = new THREE.MeshStandardMaterial({ color: 0x30363d, roughness: 0.62, metalness: 0.35, envMapIntensity: 0.5 });
    var opticGlass = new THREE.MeshBasicMaterial({ color: 0x22ff88, transparent: true, opacity: 0.38 });

    var receiver = beveledBox(0.088, 0.115, 0.48, 0.015, gunMetal);
    receiver.position.set(0, 0, -0.16);
    gunBody.add(receiver);

    var shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.42, 12), gunPoly);
    shroud.rotation.x = Math.PI / 2;
    shroud.position.set(0, 0.015, -0.58);
    gunBody.add(shroud);

    var barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.56, 12), chromeMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.018, -0.82);
    gunBody.add(barrel);

    var brake = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.025, 0.11, 10), gunMetal);
    brake.rotation.x = Math.PI / 2;
    brake.position.set(0, 0.018, -1.11);
    gunBody.add(brake);

    var opticBase = beveledBox(0.058, 0.032, 0.14, 0.006, gunMetal);
    opticBase.position.set(0, 0.072, -0.16);
    gunBody.add(opticBase);
    [-0.026, 0.026].forEach(function (ox) {
      var side = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.055, 0.09), gunMetal);
      side.position.set(ox, 0.105, -0.16);
      gunBody.add(side);
    });
    var opticTop = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.008, 0.09), gunMetal);
    opticTop.position.set(0, 0.132, -0.16);
    gunBody.add(opticTop);
    var lensPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.044, 0.044), opticGlass);
    lensPlane.position.set(0, 0.105, -0.18);
    gunBody.add(lensPlane);

    var mag = beveledBox(0.042, 0.22, 0.08, 0.008, gunPoly);
    mag.position.set(0, -0.14, -0.26);
    mag.rotation.x = 0.24;
    gunBody.add(mag);

    var flashMat = new THREE.MeshBasicMaterial({
      color: 0xffd56e,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    var muzzleFlash = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.56, 8), flashMat);
    muzzleFlash.rotation.x = -Math.PI / 2;
    muzzleFlash.position.set(0, 0.018, -1.36);
    muzzleFlash.visible = false;
    gunBody.add(muzzleFlash);

    var muzzleLight = new THREE.PointLight(0xffaa44, 0, 16);
    muzzleLight.position.set(0, 0.06, -1.25);
    gunBody.add(muzzleLight);

    // --- 4 Independent Off-Road Suspension Wheels ---
    var wheelMeshes = [];
    var wheelSteerPivots = [];
    var wheelOffsets = [
      { x: -1.12, z: 1.85, front: true },
      { x: 1.12, z: 1.85, front: true },
      { x: -1.12, z: -1.75, front: false },
      { x: 1.12, z: -1.75, front: false },
    ];
    var wheelTireMat = new THREE.MeshStandardMaterial({
      map: tireTex,
      roughness: 0.88,
      metalness: 0.08,
      envMapIntensity: 0.35,
    });

    for (var i = 0; i < 4; i++) {
      var wo = wheelOffsets[i];
      var steerPivot = new THREE.Group();
      steerPivot.position.set(wo.x, 0.05, wo.z);
      rootGroup.add(steerPivot);

      var wheelSpinGroup = new THREE.Group();
      steerPivot.add(wheelSpinGroup);

      var tire = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.16, 12, 22), wheelTireMat);
      tire.rotation.y = Math.PI / 2;
      tire.castShadow = true;
      wheelSpinGroup.add(tire);

      var rim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.24, 14), chromeMat);
      rim.rotation.z = Math.PI / 2;
      wheelSpinGroup.add(rim);

      var strut = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.56, 10), chromeMat);
      strut.position.set(wo.x > 0 ? -0.18 : 0.18, 0.35, 0);
      steerPivot.add(strut);

      wheelSteerPivots.push(steerPivot);
      wheelMeshes.push(wheelSpinGroup);
    }

    return {
      root: rootGroup,
      chassis: chassis,
      bed: bedGroup,
      gunPivot: gunPivot,
      gunBody: gunBody,
      muzzleFlash: muzzleFlash,
      muzzleLight: muzzleLight,
      brakeLightMat: brakeLightMat,
      wheelSteerPivots: wheelSteerPivots,
      wheelMeshes: wheelMeshes,
    };
  }

  // --- Feathered, Anatomically Sculpted Dinosaurs with 3-Joint Digitigrade Locomotion ---
  var skinCache = {};
  var featherMatCache = {};

  function getDinoMaterial(THREE, type) {
    if (!skinCache[type]) {
      // Deep, rich realistic predator hues (low envMapIntensity prevents washed-out look)
      var palette = {
        raptor: ['#4a522c', '#1e2412', '#2c2214', '#8f8464'],
        dilo: ['#294a3c', '#11221b', '#173024', '#7a906b'],
        trike: ['#5e4936', '#2e2217', '#3f2e1e', '#998569'],
        carno: ['#63271d', '#2b0e09', '#42160f', '#946d52'],
        trex: ['#423a2e', '#1c1812', '#292219', '#7d7059'],
      }[type] || ['#4a522c', '#1e2412', '#2c2214', '#8f8464'];

      var tex = createDinoSkinTexture(THREE, palette[0], palette[1], palette[2], palette[3]);
      skinCache[type] = new THREE.MeshStandardMaterial({
        map: tex.map,
        bumpMap: tex.bumpMap,
        bumpScale: 0.09,
        roughness: 0.72,
        metalness: 0.05,
        envMapIntensity: 0.32,
      });
    }
    return skinCache[type].clone();
  }

  function getFeatherMaterial(THREE, type) {
    if (!featherMatCache[type]) {
      var fp = {
        raptor: ['#b85d28', '#52462d'], // russet-tipped feathered raptor plumage
        dilo: ['#c94d26', '#294a3c'],
        carno: ['#5e2a1e', '#261410'],
        trex: ['#3b3328', '#1f1b15'],
      }[type] || ['#8a5c32', '#3d3426'];
      var tex = createFeatherTexture(THREE, fp[0], fp[1]);
      featherMatCache[type] = new THREE.MeshStandardMaterial({
        map: tex,
        alphaTest: 0.32,
        side: THREE.DoubleSide,
        roughness: 0.82,
        metalness: 0.02,
        envMapIntensity: 0.25,
      });
    }
    return featherMatCache[type];
  }

  function addFeatherPlume(THREE, parent, mat, x, y, z, w, h, rx, ry, rz) {
    var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = false;
    parent.add(m);
    return m;
  }

  function createDinoMesh(THREE, type) {
    var g = new THREE.Group();
    var mat = getDinoMaterial(THREE, type);
    var featherMat = getFeatherMaterial(THREE, type);
    var boneMat = new THREE.MeshStandardMaterial({ color: 0xded5be, roughness: 0.42, envMapIntensity: 0.35 });
    var mouthMat = new THREE.MeshStandardMaterial({ color: 0x521d20, roughness: 0.35 });
    var eyeMat = new THREE.MeshStandardMaterial({
      color: 0xffb71c,
      emissive: 0xb85800,
      emissiveIntensity: 0.55,
      roughness: 0.08,
    });
    var pupilMat = new THREE.MeshBasicMaterial({ color: 0x080808 });
    var crestMat = new THREE.MeshStandardMaterial({ color: 0xb2341c, roughness: 0.55, envMapIntensity: 0.3 });

    var isQuad = type === 'trike';
    var sc = { raptor: 1.02, dilo: 1.14, trike: 1.32, carno: 1.48, trex: 2.05 }[type] || 1.0;

    var bodyGroup = new THREE.Group();
    bodyGroup.position.y = isQuad ? 1.08 : 1.32;
    g.add(bodyGroup);

    // 1. Continuous Lofted Organic Torso (sleek horizontal hunting posture for theropods)
    var bulk = type === 'trex' ? 1.25 : type === 'carno' ? 1.1 : isQuad ? 1.45 : 0.90;
    var torsoRings = isQuad
      ? [
          { z: -1.18, y: 0.04, rx: 0.36, ry: 0.34, ridge: 0.05 },
          { z: -0.78, y: 0.14, rx: 0.64, ry: 0.66, ridge: 0.08, flatBottom: 0.4 },
          { z: -0.20, y: 0.18, rx: 0.78, ry: 0.78, ridge: 0.10, flatBottom: 0.5 },
          { z: 0.45, y: 0.12, rx: 0.72, ry: 0.72, ridge: 0.07, flatBottom: 0.4 },
          { z: 0.98, y: 0.04, rx: 0.48, ry: 0.50, ridge: 0.04 },
        ]
      : [
          { z: -0.92, y: 0.04, rx: 0.22 * bulk, ry: 0.24 * bulk, ridge: 0.05 },
          { z: -0.46, y: 0.08, rx: 0.39 * bulk, ry: 0.44 * bulk, ridge: 0.08 },
          { z: 0.06, y: 0.08, rx: 0.43 * bulk, ry: 0.48 * bulk, ridge: 0.08, flatBottom: 0.35 },
          { z: 0.58, y: 0.12, rx: 0.35 * bulk, ry: 0.40 * bulk, ridge: 0.06 },
          { z: 0.94, y: 0.18, rx: 0.22 * bulk, ry: 0.26 * bulk, ridge: 0.04 },
        ];
    bodyGroup.add(createLoftedMesh(THREE, torsoRings, 14, mat));

    // Dorsal proto-feathers / fine quills along the spine & shoulders of theropods
    if (!isQuad) {
      var quillCount = type === 'raptor' ? 6 : 4;
      for (var q = 0; q < quillCount; q++) {
        var qt = q / Math.max(1, quillCount - 1);
        var qz = -0.58 + qt * 1.32;
        var qy = 0.42 * bulk + Math.sin(qt * Math.PI) * 0.10 * bulk;
        var qw = (type === 'raptor' ? 0.26 : 0.20) * bulk;
        var qh = (type === 'raptor' ? 0.48 : 0.34) * bulk;
        addFeatherPlume(THREE, bodyGroup, featherMat, 0, qy, qz, qw, qh, -0.78, Math.PI / 2, 0);
      }
      if (type === 'raptor') {
        // Flanking shoulder feather mantles
        addFeatherPlume(THREE, bodyGroup, featherMat, -0.22 * bulk, 0.34 * bulk, 0.35, 0.32, 0.52, -0.72, Math.PI / 2 + 0.4, 0.3);
        addFeatherPlume(THREE, bodyGroup, featherMat, 0.22 * bulk, 0.34 * bulk, 0.35, 0.32, 0.52, -0.72, Math.PI / 2 - 0.4, -0.3);
      }
    }

    // 2. Sculpted S-Curved Muscular Neck (pivots to stabilize head while running!)
    var neckPivot = new THREE.Group();
    neckPivot.position.set(0, isQuad ? 0.08 : 0.18, isQuad ? 0.82 : 0.82);
    bodyGroup.add(neckPivot);

    if (!isQuad) {
      var neckRings = [
        { z: -0.08, y: 0.00, rx: 0.22 * bulk, ry: 0.24 * bulk, ridge: 0.04 },
        { z: 0.18, y: 0.14, rx: 0.19 * bulk, ry: 0.21 * bulk, ridge: 0.04 },
        { z: 0.42, y: 0.30, rx: 0.16 * bulk, ry: 0.18 * bulk, ridge: 0.03 },
        { z: 0.62, y: 0.42, rx: 0.15 * bulk, ry: 0.17 * bulk, ridge: 0.03 },
      ];
      neckPivot.add(createLoftedMesh(THREE, neckRings, 12, mat));

      // Small nape feathers along back of neck
      for (var nf = 0; nf < 3; nf++) {
        var nt = nf / 2;
        addFeatherPlume(
          THREE, neckPivot, featherMat,
          0, 0.24 * bulk + nt * 0.30, 0.08 + nt * 0.40,
          0.18 * bulk, 0.38 * bulk,
          -0.95, Math.PI / 2, 0
        );
      }
    }

    var headGroup = new THREE.Group();
    headGroup.position.set(0, isQuad ? 0.06 : 0.44, isQuad ? 0.36 : 0.60);
    neckPivot.add(headGroup);

    var snoutLen = type === 'trex' ? 1.02 : type === 'carno' ? 0.72 : isQuad ? 0.92 : 0.84;
    var skullRings = [
      { z: -0.18, y: 0.08, rx: 0.22 * bulk, ry: 0.23 * bulk, ridge: 0.04 },
      { z: 0.06, y: 0.12, rx: 0.23 * bulk, ry: 0.22 * bulk, ridge: 0.05 },
      { z: snoutLen * 0.45, y: 0.09, rx: 0.15 * bulk, ry: 0.15 * bulk, ridge: 0.03 },
      { z: snoutLen * 0.85, y: 0.05, rx: 0.10 * bulk, ry: 0.10 * bulk },
      { z: snoutLen, y: 0.03, rx: 0.03 * bulk, ry: 0.04 * bulk },
    ];
    headGroup.add(createLoftedMesh(THREE, skullRings, 12, mat));

    // Raptor crown / head-crest feathers
    if (type === 'raptor') {
      for (var cf = 0; cf < 3; cf++) {
        addFeatherPlume(
          THREE, headGroup, featherMat,
          (cf - 1) * 0.065, 0.29 * bulk, -0.16 - Math.abs(cf - 1) * 0.03,
          0.16, 0.42,
          -1.08, Math.PI / 2 + (cf - 1) * 0.22, 0
        );
      }
    }

    var palate = new THREE.Mesh(new THREE.BoxGeometry(0.18 * bulk, 0.04, snoutLen * 0.72), mouthMat);
    palate.position.set(0, 0.01, snoutLen * 0.38);
    headGroup.add(palate);

    var jawPivot = new THREE.Group();
    jawPivot.position.set(0, -0.02, 0.02);
    headGroup.add(jawPivot);
    var jawRings = [
      { z: -0.10, y: -0.02, rx: 0.18 * bulk, ry: 0.085 * bulk },
      { z: snoutLen * 0.45, y: -0.03, rx: 0.12 * bulk, ry: 0.065 * bulk },
      { z: snoutLen * 0.88, y: -0.01, rx: 0.075 * bulk, ry: 0.045 * bulk },
      { z: snoutLen * 0.96, y: 0.00, rx: 0.025 * bulk, ry: 0.025 * bulk },
    ];
    jawPivot.add(createLoftedMesh(THREE, jawRings, 12, mat));

    if (!isQuad) {
      for (var ti = 0; ti < 5; ti++) {
        var tz = 0.14 + ti * (snoutLen * 0.15);
        var tx = (0.135 - ti * 0.014) * bulk;
        [-1, 1].forEach(function (side) {
          var ut = new THREE.Mesh(new THREE.ConeGeometry(0.018 * bulk, 0.08 * bulk, 6), boneMat);
          ut.rotation.x = Math.PI;
          ut.position.set(side * tx, -0.03, tz);
          headGroup.add(ut);
        });
      }
    }

    [-1, 1].forEach(function (side) {
      var eye = new THREE.Mesh(new THREE.SphereGeometry(0.050 * bulk, 10, 10), eyeMat);
      eye.position.set(side * 0.19 * bulk, 0.16 * bulk, 0.12);
      headGroup.add(eye);
      var pupil = new THREE.Mesh(new THREE.SphereGeometry(0.022 * bulk, 6, 6), pupilMat);
      pupil.scale.set(0.4, 1.3, 0.8);
      pupil.position.set(side * 0.225 * bulk, 0.16 * bulk, 0.14);
      headGroup.add(pupil);
    });

    if (type === 'dilo') {
      [-0.08, 0.08].forEach(function (cx) {
        var crestShape = new THREE.Shape();
        crestShape.moveTo(0, 0);
        crestShape.quadraticCurveTo(0.25, 0.34, 0.56, 0.04);
        crestShape.lineTo(0, 0);
        var cg = new THREE.ExtrudeGeometry(crestShape, { depth: 0.025, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008 });
        var crest = new THREE.Mesh(cg, crestMat);
        crest.rotation.y = -Math.PI / 2;
        crest.position.set(cx, 0.20, 0.02);
        headGroup.add(crest);
      });
    } else if (type === 'carno') {
      [-0.22, 0.22].forEach(function (hx) {
        var horn = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.42, 10), boneMat);
        horn.position.set(hx, 0.34, 0.06);
        horn.rotation.z = hx > 0 ? -0.58 : 0.58;
        horn.rotation.x = 0.22;
        headGroup.add(horn);
      });
    } else if (type === 'trike') {
      var frill = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.62, 0.14, 18), mat);
      frill.rotation.x = Math.PI / 2 - 0.34;
      frill.position.set(0, 0.38, -0.18);
      frill.castShadow = true;
      headGroup.add(frill);

      [-0.28, 0.28].forEach(function (hx) {
        var browHorn = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.96, 10), boneMat);
        browHorn.rotation.x = Math.PI / 2 - 0.18;
        browHorn.position.set(hx, 0.30, 0.66);
        headGroup.add(browHorn);
      });
      var noseHorn = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.42, 8), boneMat);
      noseHorn.rotation.x = Math.PI / 2 - 0.48;
      noseHorn.position.set(0, 0.24, 0.78);
      headGroup.add(noseHorn);
    }

    // 3. Three-Segment Dynamic Counter-Balancing Tail (RVC/Harvard biomechanical lateroflexion)
    var tail1 = new THREE.Group();
    tail1.position.set(0, 0.05, isQuad ? -1.05 : -0.82);
    bodyGroup.add(tail1);
    tail1.add(createLoftedMesh(THREE, [
      { z: 0.06, y: 0.0, rx: 0.24 * bulk, ry: 0.26 * bulk, ridge: 0.04 },
      { z: -0.50, y: 0.02, rx: 0.18 * bulk, ry: 0.20 * bulk, ridge: 0.03 },
      { z: -1.05, y: 0.03, rx: 0.13 * bulk, ry: 0.14 * bulk, ridge: 0.02 },
    ], 12, mat));

    var tail2 = new THREE.Group();
    tail2.position.set(0, 0.03, -1.02);
    tail1.add(tail2);
    tail2.add(createLoftedMesh(THREE, [
      { z: 0.04, y: 0.0, rx: 0.13 * bulk, ry: 0.14 * bulk },
      { z: -0.55, y: 0.02, rx: 0.085 * bulk, ry: 0.095 * bulk },
      { z: -1.10, y: 0.03, rx: 0.05 * bulk, ry: 0.055 * bulk },
    ], 10, mat));

    var tail3 = new THREE.Group();
    tail3.position.set(0, 0.03, -1.06);
    tail2.add(tail3);
    tail3.add(createLoftedMesh(THREE, [
      { z: 0.03, y: 0.0, rx: 0.05 * bulk, ry: 0.055 * bulk },
      { z: -0.50, y: 0.01, rx: 0.025 * bulk, ry: 0.03 * bulk },
      { z: -0.95, y: 0.02, rx: 0.01 * bulk, ry: 0.012 * bulk },
    ], 8, mat));

    // Feathered tail fan on Velociraptor!
    if (type === 'raptor') {
      for (var tf = 0; tf < 6; tf++) {
        var tfz = -0.18 - tf * 0.14;
        addFeatherPlume(THREE, tail3, featherMat, -0.16, 0.02, tfz, 0.20, 0.42, Math.PI / 2, 0, 1.15);
        addFeatherPlume(THREE, tail3, featherMat, 0.16, 0.02, tfz, 0.20, 0.42, Math.PI / 2, 0, -1.15);
      }
    }

    // 4. Three-Joint Digitigrade Theropod Legs (Femur -> Tibia -> Metatarsus/Ankle -> Clawed Foot)
    function buildDigitigradeLeg(isFront) {
      var hip = new THREE.Group();
      var lBulk = isFront ? bulk * 0.8 : bulk;
      var femurLen = isFront ? 0.56 : 0.62;
      var tibiaLen = isFront ? 0.48 : 0.56;
      var metaLen = isFront ? 0.24 : 0.44;

      var femurMesh = createLoftedMesh(THREE, [
        { z: 0.08, y: 0.0, rx: 0.21 * lBulk, ry: 0.26 * lBulk },
        { z: -femurLen * 0.45, y: 0.02, rx: 0.17 * lBulk, ry: 0.21 * lBulk },
        { z: -femurLen, y: 0.0, rx: 0.11 * lBulk, ry: 0.13 * lBulk },
      ], 12, mat);
      femurMesh.rotation.x = -Math.PI / 2;
      hip.add(femurMesh);

      var knee = new THREE.Group();
      knee.position.set(0, -femurLen, 0);
      hip.add(knee);

      var tibiaMesh = createLoftedMesh(THREE, [
        { z: 0.04, y: 0.0, rx: 0.12 * lBulk, ry: 0.14 * lBulk },
        { z: -tibiaLen * 0.45, y: 0.0, rx: 0.095 * lBulk, ry: 0.11 * lBulk },
        { z: -tibiaLen, y: 0.0, rx: 0.072 * lBulk, ry: 0.08 * lBulk },
      ], 10, mat);
      tibiaMesh.rotation.x = -Math.PI / 2;
      knee.add(tibiaMesh);

      // Digitigrade reverse-ankle (metatarsus) — key to realistic bird/raptor running!
      var ankle = new THREE.Group();
      ankle.position.set(0, -tibiaLen, 0);
      knee.add(ankle);

      var metaMesh = createLoftedMesh(THREE, [
        { z: 0.03, y: 0.0, rx: 0.07 * lBulk, ry: 0.078 * lBulk },
        { z: -metaLen * 0.55, y: 0.0, rx: 0.058 * lBulk, ry: 0.065 * lBulk },
        { z: -metaLen, y: 0.0, rx: 0.065 * lBulk, ry: 0.07 * lBulk },
      ], 8, mat);
      metaMesh.rotation.x = -Math.PI / 2;
      ankle.add(metaMesh);

      // Flexing 3-toed foot with curved talons (raptor gets raised sickle killer claw!)
      var foot = new THREE.Group();
      foot.position.set(0, -metaLen, 0);
      ankle.add(foot);
      [-0.11 * lBulk, 0, 0.11 * lBulk].forEach(function (tx, idx) {
        var toeLen = idx === 1 ? 0.34 * lBulk : 0.25 * lBulk;
        var toe = new THREE.Mesh(new THREE.CylinderGeometry(0.032 * lBulk, 0.046 * lBulk, toeLen, 8), mat);
        toe.rotation.x = Math.PI / 2;
        toe.position.set(tx, 0.03, toeLen * 0.42);
        foot.add(toe);

        var isSickle = (type === 'raptor' && idx === 0);
        var claw = new THREE.Mesh(
          new THREE.ConeGeometry(isSickle ? 0.032 : 0.025 * lBulk, isSickle ? 0.20 : 0.11 * lBulk, 6),
          boneMat
        );
        claw.rotation.x = isSickle ? (Math.PI / 2 - 0.55) : (Math.PI / 2 + 0.35);
        claw.position.set(tx, isSickle ? 0.09 : 0.01, toeLen * 0.90);
        foot.add(claw);
      });

      return { hip: hip, knee: knee, ankle: ankle, foot: foot };
    }

    var legL = buildDigitigradeLeg(false);
    legL.hip.position.set(-0.34 * bulk, -0.02, isQuad ? -0.58 : -0.14);
    bodyGroup.add(legL.hip);

    var legR = buildDigitigradeLeg(false);
    legR.hip.position.set(0.34 * bulk, -0.02, isQuad ? -0.58 : -0.14);
    bodyGroup.add(legR.hip);

    var frontL = null;
    var frontR = null;
    var arms = [];
    if (isQuad) {
      frontL = buildDigitigradeLeg(true);
      frontL.hip.position.set(-0.46 * bulk, -0.06, 0.62);
      bodyGroup.add(frontL.hip);

      frontR = buildDigitigradeLeg(true);
      frontR.hip.position.set(0.46 * bulk, -0.06, 0.62);
      bodyGroup.add(frontR.hip);
    } else {
      var armLen = type === 'trex' ? 0.26 : 0.50;
      [-1, 1].forEach(function (side) {
        var armPivot = new THREE.Group();
        armPivot.position.set(side * 0.28 * bulk, -0.04, 0.56);
        bodyGroup.add(armPivot);
        var arm = new THREE.Mesh(new THREE.CylinderGeometry(0.054 * bulk, 0.034 * bulk, armLen, 8), mat);
        arm.position.set(0, -armLen * 0.42, 0.14);
        arm.rotation.x = 0.85;
        armPivot.add(arm);

        // 3 curved razor claws at end of forearm (vividly visible while scratching on the truck deck!)
        if (type !== 'trex') {
          var handY = -armLen * 0.72;
          var handZ = 0.34;
          [-0.055, 0, 0.055].forEach(function (cx, ci) {
            var claw = new THREE.Mesh(new THREE.ConeGeometry(0.022 * bulk, (ci === 1 ? 0.20 : 0.16) * bulk, 6), boneMat);
            claw.position.set(cx * bulk, handY - 0.04, handZ + 0.08);
            claw.rotation.x = Math.PI * 0.72;
            armPivot.add(claw);
          });
        }

        // Feathered raptor forearm wing-quills
        if (type === 'raptor') {
          for (var af = 0; af < 2; af++) {
            addFeatherPlume(
              THREE, armPivot, featherMat,
              side * 0.06, -0.14 - af * 0.14, 0.02 + af * 0.08,
              0.20, 0.38,
              0.45, side * 0.35, side * 0.5
            );
          }
        }
        arms.push(armPivot);
      });
    }

    g.scale.setScalar(sc);
    g.userData = {
      mat: mat,
      bodyGroup: bodyGroup,
      neckPivot: neckPivot,
      headGroup: headGroup,
      jawPivot: jawPivot,
      tail1: tail1,
      tail2: tail2,
      tail3: tail3,
      legL: legL,
      legR: legR,
      frontL: frontL,
      frontR: frontR,
      arms: arms,
      isQuad: isQuad,
    };
    return g;
  }

  // Biomechanical 3-joint digitigrade running solver (asymmetric stance vs swing + bird head stabilization)
  function solveDigitigradeLeg(leg, phase, isQuad) {
    // Normalize phase to [0, 1)
    var p = ((phase / (Math.PI * 2)) % 1 + 1) % 1;
    var hipA, kneeA, ankleA, footA;

    if (isQuad) {
      var s = Math.sin(phase);
      var c = Math.cos(phase);
      hipA = -0.15 + s * 0.45;
      kneeA = 0.35 + Math.max(0, -c) * 0.55;
      ankleA = -0.20 - Math.max(0, -c) * 0.35;
      footA = -(hipA + kneeA + ankleA) * 0.7;
    } else if (p < 0.44) {
      var st = p / 0.44;
      var springDip = Math.sin(st * Math.PI);
      hipA = -0.62 + st * 1.12;
      kneeA = 0.58 + springDip * 0.34;
      ankleA = -0.58 - springDip * 0.26 + st * 0.25;
      footA = -(hipA + kneeA + ankleA) * 0.88;
    } else {
      var sw = (p - 0.44) / 0.56;
      var tuck = Math.sin(sw * Math.PI);
      hipA = 0.50 - sw * 1.12;
      kneeA = 0.58 + tuck * 0.78;
      ankleA = -0.33 - tuck * 0.65 - sw * 0.25;
      footA = 0.42 * tuck;
    }

    leg.hip.rotation.x = hipA;
    leg.knee.rotation.x = kneeA;
    leg.ankle.rotation.x = ankleA;
    leg.foot.rotation.x = footA;
  }

  function animateDinoMesh(mesh, dino, time, truck, bed) {
    var u = mesh.userData;
    mesh.position.set(dino.x, dino.y, dino.z);

    if (dino.state === 'defeated') {
      mesh.rotation.set(dino.tumbleRotX, dino.yaw, dino.tumbleRotZ);
      u.jawPivot.rotation.x = 0.55;
      u.mat.emissive.setHex(0x000000);
      return;
    }

    // --- Mid-Air Pounce onto the Pickup Truck Deck ---
    if (dino.state === 'boarding') {
      var bp = dino.boardProgress || 0;
      var arcPitch = (0.5 - bp) * 0.85;
      mesh.rotation.order = 'YXZ';
      mesh.rotation.set(arcPitch, dino.yaw, 0);

      u.bodyGroup.position.y = 1.18;
      u.bodyGroup.rotation.set(-0.22, 0, 0);
      // Hind legs stretched back during leap, forearms outstretched forward to grab the deck!
      [u.legL, u.legR].forEach(function (lg) {
        lg.hip.rotation.x = 0.72 - bp * 1.15;
        lg.knee.rotation.x = 0.65;
        lg.ankle.rotation.x = -0.55;
        lg.foot.rotation.x = 0.35;
      });
      for (var bi = 0; bi < u.arms.length; bi++) {
        u.arms[bi].rotation.set(-1.05, 0, (bi === 0 ? -0.25 : 0.25));
      }
      u.neckPivot.rotation.set(0.15, 0, 0);
      if (u.headGroup) u.headGroup.rotation.set(0.1, 0, 0);
      u.jawPivot.rotation.x = 0.68; // wide open snarl mid-leap!
      u.tail1.rotation.set(-0.25, Math.sin(time * 12) * 0.15, 0);
      u.tail2.rotation.set(-0.15, Math.sin(time * 12 - 0.6) * 0.2, 0);
      if (u.tail3) u.tail3.rotation.set(-0.1, Math.sin(time * 12 - 1.2) * 0.25, 0);
    }
    // --- On the Pickup Truck Deck: Crouched Clinging & Furious Claw Scratching! ---
    else if (dino.state === 'on_deck') {
      var deckPitch = truck && bed ? (truck.pitch + bed.pitch) : 0;
      var deckRoll = truck && bed ? -(truck.roll + bed.roll) : 0;
      mesh.rotation.order = 'YXZ';
      mesh.rotation.set(deckPitch, dino.yaw, deckRoll);

      // Slash cycle: rapid wind-up -> ferocious downward/inward claw rake!
      var sFrac = dino.scratchTimer > 0 ? (1 - dino.scratchTimer / 0.44) : 0;
      var isSlashing = dino.scratchTimer > 0;
      var slashWave = isSlashing ? Math.sin(sFrac * Math.PI) : 0;
      var side = dino.scratchSide || 1;
      var idleFrenzy = Math.sin(time * 9.5 + dino.id);

      // Deep crouched stance gripping the diamond-plate deck
      u.bodyGroup.position.y = 0.96 + (isSlashing ? (sFrac < 0.35 ? 0.16 : -0.06) : Math.abs(idleFrenzy) * 0.05);
      u.bodyGroup.rotation.set(
        0.34 + (isSlashing ? (sFrac < 0.35 ? -0.28 : 0.32) : idleFrenzy * 0.06),
        isSlashing ? side * slashWave * 0.28 : Math.sin(time * 5.2 + dino.id) * 0.10,
        isSlashing ? -side * slashWave * 0.18 : idleFrenzy * 0.05
      );

      // Planted hind legs gripping the shaking deck
      [u.legL, u.legR].forEach(function (lg, idx) {
        var bracing = Math.sin(time * 8 + idx * Math.PI) * 0.06;
        lg.hip.rotation.x = -0.58 + bracing;
        lg.knee.rotation.x = 1.18 - bracing;
        lg.ankle.rotation.x = -0.82;
        lg.foot.rotation.x = 0.22;
      });

      // Ferocious alternating claw-scratching forearm swipes!
      for (var ai = 0; ai < u.arms.length; ai++) {
        var armSide = ai === 0 ? -1 : 1;
        var activeArm = isSlashing && (armSide === side);
        if (activeArm) {
          // Wind up high (-1.45), then rake claws fiercely downward across the deck (+0.55)!
          var rakeX = sFrac < 0.32
            ? (-0.4 - (sFrac / 0.32) * 1.15)
            : (-1.55 + ((sFrac - 0.32) / 0.68) * 2.15);
          var rakeZ = -armSide * (0.25 + slashWave * 0.55);
          u.arms[ai].rotation.set(rakeX, armSide * slashWave * 0.4, rakeZ);
        } else {
          // Off-hand claw braces / scrapes rapidly against the bed rail
          var offScrape = Math.sin(time * 16 + ai * 2.1) * 0.32;
          u.arms[ai].rotation.set(-0.65 + offScrape, 0, armSide * 0.18);
        }
      }

      // Snapping jaws & lunging head right in the gunner's face!
      u.neckPivot.rotation.set(-0.18 + slashWave * 0.32, isSlashing ? -side * slashWave * 0.18 : 0, 0);
      if (u.headGroup) u.headGroup.rotation.set(-0.12 + slashWave * 0.15, 0, idleFrenzy * 0.08);
      u.jawPivot.rotation.x = 0.26 + Math.abs(Math.sin(time * 11 + dino.id)) * 0.32 + slashWave * 0.42;

      // Tail whips frantically behind the tailgate for balance
      u.tail1.rotation.set(-0.22, Math.sin(time * 10 + dino.id) * 0.32, 0);
      u.tail2.rotation.set(-0.12, Math.sin(time * 10 + dino.id - 0.7) * 0.42, 0);
      if (u.tail3) u.tail3.rotation.set(-0.08, Math.sin(time * 10 + dino.id - 1.4) * 0.48, 0);
    }
    // --- Chasing on the Trail ---
    else {
      mesh.rotation.set(0, dino.yaw, 0);

      var ph = dino.stridePhase;
      solveDigitigradeLeg(u.legL, ph, u.isQuad);
      solveDigitigradeLeg(u.legR, ph + Math.PI, u.isQuad);

      if (u.isQuad && u.frontL && u.frontR) {
        solveDigitigradeLeg(u.frontL, ph + Math.PI * 0.85, true);
        solveDigitigradeLeg(u.frontR, ph - Math.PI * 0.15, true);
      }

      var lungeBoost = dino.lungeTimer > 0 ? Math.sin((dino.lungeTimer / 0.35) * Math.PI) : 0;
      var hipBob = Math.abs(Math.sin(ph)) * 0.14;
      var torsoPitch = (u.isQuad ? 0.0 : 0.14) + Math.sin(ph * 2) * 0.06 + lungeBoost * 0.24;
      var torsoRoll = Math.sin(ph) * 0.075;
      var torsoYaw = Math.cos(ph) * 0.055;

      u.bodyGroup.position.y = (u.isQuad ? 1.08 : 1.32) + hipBob + lungeBoost * 0.22;
      u.bodyGroup.rotation.set(torsoPitch, torsoYaw, torsoRoll);

      u.neckPivot.rotation.set(-torsoPitch * 0.65 + lungeBoost * 0.18, -torsoYaw * 0.7, -torsoRoll * 0.6);
      if (u.headGroup) {
        u.headGroup.rotation.set(-torsoPitch * 0.35, -torsoYaw * 0.3, -torsoRoll * 0.35);
      }
      u.jawPivot.rotation.x = 0.08 + Math.abs(Math.sin(time * 4.2 + dino.id)) * 0.20 + lungeBoost * 0.58;

      u.tail1.rotation.set(-torsoPitch * 0.45 + Math.sin(ph * 2) * 0.05, Math.sin(ph) * 0.20, 0);
      u.tail2.rotation.set(Math.sin(ph * 2 - 0.7) * 0.06, Math.sin(ph - 0.85) * 0.28, 0);
      if (u.tail3) {
        u.tail3.rotation.set(Math.sin(ph * 2 - 1.4) * 0.07, Math.sin(ph - 1.7) * 0.36, 0);
      }

      for (var ci = 0; ci < u.arms.length; ci++) {
        u.arms[ci].rotation.set(Math.sin(ph + ci * Math.PI) * 0.18, 0, 0);
      }
    }

    if (dino.hitFlash > 0) {
      u.mat.emissive.setHex(0x994418);
      u.mat.emissiveIntensity = 0.75;
    } else if (dino.stunTimer > 0) {
      u.mat.emissive.setHex(0x554418);
      u.mat.emissiveIntensity = 0.35;
    } else {
      u.mat.emissive.setHex(0x000000);
      u.mat.emissiveIntensity = 0;
    }
  }

  // --- Realistic Environment: Sky Dome, Spherical-Normal Lush Pine Trees, Wind Shader & Instanced Ferns ---
  function createEnvironment(THREE, renderer, scene, engine, biomeId) {
    var skyTex = createSkyEnvTexture(THREE, biomeId);
    scene.background = skyTex;

    if (THREE.PMREMGenerator) {
      var pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      var envRT = pmrem.fromEquirectangular(skyTex);
      scene.environment = envRT.texture;
      pmrem.dispose();
    }

    var palette = {
      forest: {
        fog: 0x97a6a0,
        fogDensity: 0.0112,
        sunColor: 0xffe8c6,
        sunInt: 1.6,
        hemiSky: 0x9eb8c6,
        hemiGround: 0x2a3120,
        roadCol: new THREE.Color(0x634f39),
        rutCol: new THREE.Color(0x3a2c1d),
        sideCol: new THREE.Color(0x283b20),
      },
      canyon: {
        fog: 0xd49664,
        fogDensity: 0.0094,
        sunColor: 0xffdea8,
        sunInt: 1.75,
        hemiSky: 0xf0be8a,
        hemiGround: 0x57301a,
        roadCol: new THREE.Color(0xab683e),
        rutCol: new THREE.Color(0x744020),
        sideCol: new THREE.Color(0x8a4222),
      },
      volcanic: {
        fog: 0x362220,
        fogDensity: 0.012,
        sunColor: 0xff9456,
        sunInt: 1.4,
        hemiSky: 0x66403e,
        hemiGround: 0x1e1617,
        roadCol: new THREE.Color(0x40393c),
        rutCol: new THREE.Color(0x211d20),
        sideCol: new THREE.Color(0x272022),
      },
    }[biomeId] || {
      fog: 0x97a6a0,
      fogDensity: 0.0112,
      sunColor: 0xffe8c6,
      sunInt: 1.6,
      hemiSky: 0x9eb8c6,
      hemiGround: 0x2a3120,
      roadCol: new THREE.Color(0x634f39),
      rutCol: new THREE.Color(0x3a2c1d),
      sideCol: new THREE.Color(0x283b20),
    };

    scene.fog = new THREE.FogExp2(palette.fog, palette.fogDensity);

    var hemi = new THREE.HemisphereLight(palette.hemiSky, palette.hemiGround, 0.78);
    scene.add(hemi);

    var sun = new THREE.DirectionalLight(palette.sunColor, palette.sunInt);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.bias = -0.0005;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 140;
    sun.shadow.camera.left = -42;
    sun.shadow.camera.right = 42;
    sun.shadow.camera.top = 42;
    sun.shadow.camera.bottom = -42;
    scene.add(sun);
    scene.add(sun.target);

    var windUniforms = { uTime: { value: 0 } };

    // Deformable scrolling terrain mesh (rebuilt only when snap grid advances — huge CPU win!)
    var segX = 56;
    var segZ = 64;
    var sizeX = 112;
    var sizeZ = 140;
    var geom = new THREE.PlaneGeometry(sizeX, sizeZ, segX, segZ);
    geom.rotateX(-Math.PI / 2);

    var posAttr = geom.attributes.position;
    var colors = new Float32Array(posAttr.count * 3);
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    var tTex = createTerrainTexture(THREE, biomeId);
    var terrainMat = new THREE.MeshStandardMaterial({
      map: tTex.map,
      bumpMap: tTex.bumpMap,
      bumpScale: 0.16,
      vertexColors: true,
      roughness: 0.95,
      metalness: 0.02,
      envMapIntensity: 0.22,
    });
    var terrainMesh = new THREE.Mesh(geom, terrainMat);
    terrainMesh.receiveShadow = true;
    scene.add(terrainMesh);

    var tmpCol = new THREE.Color();
    var biomeDef = engine.BIOMES[biomeId] || engine.BIOMES.forest;
    var lastSnapX = NaN;
    var lastSnapZ = NaN;

    function updateTerrain(truckX, truckZ) {
      var snapX = Math.round(truckX / 2) * 2;
      var snapZ = Math.round((truckZ - 28) / 2) * 2;

      if (snapX !== lastSnapX || snapZ !== lastSnapZ) {
        lastSnapX = snapX;
        lastSnapZ = snapZ;
        terrainMesh.position.set(snapX, 0, snapZ);

        var pos = geom.attributes.position;
        var col = geom.attributes.color;
        var hw = biomeDef.roadHalfWidth;

        for (var i = 0; i < pos.count; i++) {
          var lx = pos.getX(i);
          var lz = pos.getZ(i);
          var wx = lx + snapX;
          var wz = lz + snapZ;
          var wy = engine.terrainHeight(wx, wz, biomeId);
          pos.setY(i, wy);

          var cx = engine.roadCenterX(wz, biomeId);
          var dist = Math.abs(wx - cx);
          if (dist < hw) {
            var rut = Math.min(Math.abs(Math.abs(wx - cx) - 1.15), 1.0);
            tmpCol.copy(palette.rutCol).lerp(palette.roadCol, rut);
          } else {
            var blend = Math.min(1, (dist - hw) / 3.8);
            tmpCol.copy(palette.roadCol).lerp(palette.sideCol, blend);
          }
          col.setXYZ(i, tmpCol.r, tmpCol.g, tmpCol.b);
        }
        pos.needsUpdate = true;
        col.needsUpdate = true;
        geom.computeVertexNormals();
      }

      sun.position.set(truckX + 28, 40, truckZ - 14);
      sun.target.position.set(truckX, 0, truckZ - 18);
      sun.target.updateMatrixWorld();
    }

    // --- Lush Volumetric Pine Trees (Merged Single-Draw-Call Canopy + Spherical Normals + Wind Sway) ---
    var props = [];
    var barkMat = new THREE.MeshStandardMaterial({
      map: createBarkTexture(THREE),
      roughness: 0.94,
      envMapIntensity: 0.2,
    });
    var boughTex = createPineBoughTexture(THREE);
    var boughMat = new THREE.MeshStandardMaterial({
      map: boughTex,
      alphaTest: 0.36,
      side: THREE.DoubleSide,
      roughness: 0.86,
      metalness: 0.02,
      envMapIntensity: 0.22,
    });
    applyWindShader(boughMat, windUniforms, 0.16, 1.7);

    // Build 3 reusable merged high-detail pine canopy geometries (1 draw call per tree instead of 38!)
    function createMergedPineCanopyGeo(variantSeed) {
      var baseBough = new THREE.PlaneGeometry(1.0, 1.0, 2, 2);
      var bp0 = baseBough.attributes.position;
      var bn0 = baseBough.attributes.normal;
      var v3 = new THREE.Vector3();
      for (var vi = 0; vi < bp0.count; vi++) {
        var bx = bp0.getX(vi);
        var by = bp0.getY(vi);
        var t = by + 0.5;
        var droop = -t * t * 0.16 - Math.abs(bx) * 0.12;
        bp0.setXYZ(vi, bx, by + 0.5, droop);
        v3.set(bx * 0.45, 0.74 + t * 0.32, 0.55).normalize();
        bn0.setXYZ(vi, v3.x, v3.y, v3.z);
      }

      var positions = [];
      var normals = [];
      var uvs = [];
      var indices = [];
      var vertOffset = 0;

      var dummyM = new THREE.Object3D();
      var tmpV = new THREE.Vector3();
      var tmpN = new THREE.Vector3();
      var normMat = new THREE.Matrix3();

      var tiers = 5;
      for (var ti = 0; ti < tiers; ti++) {
        var frac = ti / (tiers - 1);
        var ty = 0.22 + frac * 0.74;
        var rad = (0.33 - frac * 0.21) * (0.88 + hash2(variantSeed, ti) * 0.24);
        var branches = ti >= tiers - 1 ? 3 : 4;
        for (var bi = 0; bi < branches; bi++) {
          var ang = (bi / branches) * Math.PI * 2 + ti * 0.95 + variantSeed * 0.6;
          dummyM.position.set(Math.cos(ang) * 0.015, ty, Math.sin(ang) * 0.015);
          dummyM.rotation.order = 'YXZ';
          dummyM.rotation.set(1.76 - frac * 0.82 + (hash2(variantSeed + bi, ti) - 0.5) * 0.16, -ang + Math.PI / 2, 0);
          dummyM.scale.set(rad * 1.25, rad * 1.32, 1.0);
          dummyM.updateMatrix();
          normMat.getNormalMatrix(dummyM.matrix);

          var bPos = baseBough.attributes.position;
          var bNorm = baseBough.attributes.normal;
          var bUv = baseBough.attributes.uv;
          var bIdx = baseBough.index;

          for (var k = 0; k < bPos.count; k++) {
            tmpV.fromBufferAttribute(bPos, k).applyMatrix4(dummyM.matrix);
            tmpN.fromBufferAttribute(bNorm, k).applyMatrix3(normMat).normalize();
            positions.push(tmpV.x, tmpV.y, tmpV.z);
            normals.push(tmpN.x, tmpN.y, tmpN.z);
            uvs.push(bUv.getX(k), bUv.getY(k));
          }
          for (var ii = 0; ii < bIdx.count; ii++) {
            indices.push(bIdx.getX(ii) + vertOffset);
          }
          vertOffset += bPos.count;
        }
      }

      var merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      merged.setIndex(indices);
      return merged;
    }

    var canopyVariants = biomeId === 'forest'
      ? [createMergedPineCanopyGeo(1), createMergedPineCanopyGeo(2), createMergedPineCanopyGeo(3)]
      : [];
    var trunkUnitGeo = new THREE.CylinderGeometry(0.014, 0.044, 0.88, 8);
    trunkUnitGeo.translate(0, 0.44, 0);

    var rockMat = new THREE.MeshStandardMaterial({
      map: tTex.map,
      bumpMap: tTex.bumpMap,
      bumpScale: 0.18,
      color: biomeId === 'canyon' ? 0xb4623c : biomeId === 'volcanic' ? 0x3b363a : 0x676b64,
      roughness: 0.92,
      envMapIntensity: 0.2,
    });
    var lavaMat = new THREE.MeshBasicMaterial({ color: 0xff5a1f });

    function makeCraggyBoulder(radius, seed) {
      var bg = new THREE.IcosahedronGeometry(radius, 2);
      var bp = bg.attributes.position;
      for (var vi = 0; vi < bp.count; vi++) {
        var vx = bp.getX(vi);
        var vy = bp.getY(vi);
        var vz = bp.getZ(vi);
        var n = 0.78 + hash2(vx * 3.1 + seed, vz * 3.7 + vy * 2.3) * 0.44;
        bp.setXYZ(vi, vx * n * 1.15, vy * n * 0.78, vz * n);
      }
      bg.computeVertexNormals();
      var m = new THREE.Mesh(bg, rockMat);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    }

    function createProp(seedIdx) {
      var p = new THREE.Group();
      var isRock = seedIdx % 4 === 0;

      if (biomeId === 'forest' && !isRock) {
        var h = 10.5 + (seedIdx % 5) * 2.4;
        var trunk = new THREE.Mesh(trunkUnitGeo, barkMat);
        trunk.scale.setScalar(h);
        trunk.castShadow = true;
        p.add(trunk);

        var canopy = new THREE.Mesh(canopyVariants[seedIdx % canopyVariants.length], boughMat);
        canopy.scale.setScalar(h);
        canopy.castShadow = false; // avoids expensive alpha-test shadow overdraw on iPad/WebGL
        p.add(canopy);
      } else if (biomeId === 'canyon') {
        if (isRock) {
          var bld = makeCraggyBoulder(1.4 + (seedIdx % 3) * 0.7, seedIdx);
          bld.position.y = 0.7;
          p.add(bld);
        } else {
          var rw = 2.4 + (seedIdx % 4) * 1.3;
          var rh = 5.5 + (seedIdx % 5) * 2.2;
          var mesa = makeCraggyBoulder(rw, seedIdx + 17);
          mesa.scale.set(1.0, rh / rw, 1.0);
          mesa.position.y = rh * 0.38;
          p.add(mesa);
        }
      } else if (biomeId === 'volcanic') {
        var sp = makeCraggyBoulder(1.6 + (seedIdx % 3) * 0.65, seedIdx + 31);
        var sh = 2.6 + (seedIdx % 4) * 1.2;
        sp.scale.set(0.85, sh, 0.85);
        sp.position.y = sh * 0.7;
        p.add(sp);
        if (seedIdx % 4 === 0) {
          var glow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.55), lavaMat);
          glow.rotation.x = -Math.PI / 2;
          glow.position.y = 0.08;
          p.add(glow);
        }
      } else {
        var rock = makeCraggyBoulder(1.1 + (seedIdx % 3) * 0.6, seedIdx + 5);
        rock.position.y = 0.45;
        p.add(rock);
      }

      scene.add(p);
      return { mesh: p, z: 0, side: seedIdx % 2 === 0 ? 1 : -1, offset: 2.0 + ((seedIdx * 17) % 24) };
    }

    var PROP_COUNT = 54;
    for (var i = 0; i < PROP_COUNT; i++) {
      var pr = createProp(i);
      pr.z = -95 + i * 3.1;
      props.push(pr);
    }

    function placeProp(pr) {
      var cx = engine.roadCenterX(pr.z, biomeId);
      var wx = cx + pr.side * (biomeDef.roadHalfWidth + pr.offset);
      var wy = engine.terrainHeight(wx, pr.z, biomeId);
      pr.mesh.position.set(wx, wy - 0.18, pr.z);
    }
    for (var j = 0; j < props.length; j++) placeProp(props[j]);

    // --- Instanced Prehistoric Ferns & Grass Undergrowth (96 lush tufts in 1 draw call, lazy matrix updates!) ---
    var FERN_COUNT = 96;
    var fernTex = createFernTexture(THREE, biomeId);
    var fernMat = new THREE.MeshStandardMaterial({
      map: fernTex,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.88,
      envMapIntensity: 0.2,
    });
    applyWindShader(fernMat, windUniforms, 0.14, 2.3);

    var p1 = new THREE.PlaneGeometry(1.9, 1.35);
    p1.translate(0, 0.62, 0);
    var p2 = new THREE.PlaneGeometry(1.9, 1.35);
    p2.rotateY(Math.PI / 2);
    p2.translate(0, 0.62, 0);
    var fPos = new Float32Array(p1.attributes.position.array.length * 2);
    fPos.set(p1.attributes.position.array, 0);
    fPos.set(p2.attributes.position.array, p1.attributes.position.array.length);
    var fUv = new Float32Array(p1.attributes.uv.array.length * 2);
    fUv.set(p1.attributes.uv.array, 0);
    fUv.set(p2.attributes.uv.array, p1.attributes.uv.array.length);
    var fIdx = [0, 2, 1, 2, 3, 1, 4, 6, 5, 6, 7, 5];
    var fernGeo = new THREE.BufferGeometry();
    fernGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
    fernGeo.setAttribute('uv', new THREE.BufferAttribute(fUv, 2));
    fernGeo.setIndex(fIdx);
    fernGeo.computeVertexNormals();

    var fernInst = new THREE.InstancedMesh(fernGeo, fernMat, FERN_COUNT);
    fernInst.receiveShadow = false;
    fernInst.castShadow = false;
    scene.add(fernInst);

    var fernSlots = [];
    var dummy = new THREE.Object3D();
    for (var fi = 0; fi < FERN_COUNT; fi++) {
      var fs0 = {
        z: -95 + (fi / FERN_COUNT) * 148,
        side: fi % 2 === 0 ? 1 : -1,
        offset: 0.35 + hash2(fi, 4.1) * 14.0,
        rotY: hash2(fi, 7.3) * Math.PI * 2,
        scale: 0.8 + hash2(fi, 2.9) * 0.9,
      };
      fernSlots.push(fs0);
      var fcx0 = engine.roadCenterX(fs0.z, biomeId);
      var fwx0 = fcx0 + fs0.side * (biomeDef.roadHalfWidth + fs0.offset);
      var fwy0 = engine.terrainHeight(fwx0, fs0.z, biomeId);
      dummy.position.set(fwx0, fwy0 - 0.08, fs0.z);
      dummy.rotation.set(0, fs0.rotY, 0);
      dummy.scale.setScalar(fs0.scale);
      dummy.updateMatrix();
      fernInst.setMatrixAt(fi, dummy.matrix);
    }
    fernInst.instanceMatrix.needsUpdate = true;

    function updateFerns(truckZ) {
      var minZ = truckZ - 98;
      var maxZ = truckZ + 50;
      var dirty = false;
      for (var k = 0; k < FERN_COUNT; k++) {
        var fs = fernSlots[k];
        var moved = false;
        if (fs.z < minZ) { fs.z += (maxZ - minZ); moved = true; }
        else if (fs.z > maxZ) { fs.z -= (maxZ - minZ); moved = true; }
        if (moved) {
          var cx = engine.roadCenterX(fs.z, biomeId);
          var wx = cx + fs.side * (biomeDef.roadHalfWidth + fs.offset);
          var wy = engine.terrainHeight(wx, fs.z, biomeId);
          dummy.position.set(wx, wy - 0.08, fs.z);
          dummy.rotation.set(0, fs.rotY, 0);
          dummy.scale.setScalar(fs.scale);
          dummy.updateMatrix();
          fernInst.setMatrixAt(k, dummy.matrix);
          dirty = true;
        }
      }
      if (dirty) fernInst.instanceMatrix.needsUpdate = true;
    }

    function updateProps(truckZ) {
      var minZ = truckZ - 104;
      var maxZ = truckZ + 56;
      for (var k = 0; k < props.length; k++) {
        var pr = props[k];
        if (pr.z < minZ) {
          pr.z += (maxZ - minZ);
          placeProp(pr);
        } else if (pr.z > maxZ) {
          pr.z -= (maxZ - minZ);
          placeProp(pr);
        }
      }
    }

    return {
      smokeTexture: createSoftSmokeTexture(THREE),
      update: function (truckX, truckZ, time) {
        if (time !== undefined) windUniforms.uTime.value = time;
        updateTerrain(truckX, truckZ);
        updateProps(truckZ);
        updateFerns(truckZ);
      },
    };
  }

  root.DinoConvoyModels = {
    createPickupTruck: createPickupTruck,
    createDinoMesh: createDinoMesh,
    animateDinoMesh: animateDinoMesh,
    createEnvironment: createEnvironment,
  };
})(typeof window !== 'undefined' ? window : globalThis);
