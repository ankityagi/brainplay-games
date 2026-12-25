(function (root) {
  'use strict';

  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  // Deterministic pseudo-random helper for repeatable procedural textures & rock sculpting
  function hash2(x, y) {
    var n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  // --- Organic Lofted Mesh Builder (creates smooth, muscular, curved 3D meshes with zero boxiness) ---
  // rings: array of { z, y, rx, ry, ridge? } where cross-section is an organic ellipse with optional dorsal ridge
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

        // Organic dorsal ridge along top (sa near +1) and subtle belly flattening (sa < 0)
        var rx = r.rx;
        var ry = r.ry;
        var x = ca * rx;
        var y = sa * ry;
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
        indices.push(a, b, d);
        indices.push(b, c, d);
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

  // --- High-Resolution Procedural PBR Textures ---
  function createSkyEnvTexture(THREE, biomeId) {
    var c = makeCanvas(512, 256);
    var ctx = c.getContext('2d');
    var grad = ctx.createLinearGradient(0, 0, 0, 256);

    if (biomeId === 'canyon') {
      grad.addColorStop(0.0, '#1d4473');
      grad.addColorStop(0.32, '#5a83a8');
      grad.addColorStop(0.50, '#e3a66d');
      grad.addColorStop(0.55, '#c77f4d');
      grad.addColorStop(1.0, '#5a311c');
    } else if (biomeId === 'volcanic') {
      grad.addColorStop(0.0, '#121016');
      grad.addColorStop(0.35, '#2b2025');
      grad.addColorStop(0.49, '#a64424');
      grad.addColorStop(0.55, '#3b2420');
      grad.addColorStop(1.0, '#171214');
    } else {
      // Misty golden-hour forest sky
      grad.addColorStop(0.0, '#365878');
      grad.addColorStop(0.30, '#7294a8');
      grad.addColorStop(0.48, '#d4cbb8');
      grad.addColorStop(0.54, '#8fa197');
      grad.addColorStop(1.0, '#2c3627');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Glowing sun disc & atmospheric halo
    var sunX = biomeId === 'canyon' ? 350 : 310;
    var sunY = biomeId === 'volcanic' ? 124 : 96;
    var sunGrad = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, 72);
    if (biomeId === 'volcanic') {
      sunGrad.addColorStop(0, 'rgba(255,140,60,0.9)');
      sunGrad.addColorStop(0.3, 'rgba(220,70,25,0.45)');
      sunGrad.addColorStop(1, 'rgba(220,70,25,0)');
    } else {
      sunGrad.addColorStop(0, 'rgba(255,250,230,0.95)');
      sunGrad.addColorStop(0.25, 'rgba(255,226,170,0.45)');
      sunGrad.addColorStop(1, 'rgba(255,226,170,0)');
    }
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, 512, 256);

    // Layered realistic clouds
    for (var i = 0; i < 38; i++) {
      var cx = hash2(i, 1.3) * 512;
      var cy = 24 + hash2(i, 4.7) * 86;
      var rw = 26 + hash2(i, 7.1) * 62;
      var rh = 7 + hash2(i, 9.2) * 16;
      ctx.fillStyle = biomeId === 'volcanic'
        ? 'rgba(30,22,24,0.45)'
        : biomeId === 'canyon'
          ? 'rgba(255,230,200,0.22)'
          : 'rgba(240,245,248,0.26)';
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

    cctx.fillStyle = '#2d3238';
    cctx.fillRect(0, 0, 512, 512);
    bctx.fillStyle = '#383838';
    bctx.fillRect(0, 0, 512, 512);

    // Deep stamped pickup bed corrugations
    for (var x = 0; x < 512; x += 64) {
      var g = cctx.createLinearGradient(x, 0, x + 64, 0);
      g.addColorStop(0.0, '#1e2227');
      g.addColorStop(0.15, '#3b414a');
      g.addColorStop(0.5, '#32373f');
      g.addColorStop(0.85, '#3d444d');
      g.addColorStop(1.0, '#1c2025');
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

    // Fine diamond-plate raised lugs
    for (var gy = 10; gy < 512; gy += 20) {
      for (var gx = 10; gx < 512; gx += 20) {
        var ang = ((gx + gy) / 20) % 2 === 0 ? 0.785 : -0.785;
        cctx.save();
        cctx.translate(gx, gy);
        cctx.rotate(ang);
        cctx.fillStyle = 'rgba(185,198,212,0.22)';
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

    // Realistic scratches, wear marks, and dried mud dust
    for (var s = 0; s < 160; s++) {
      var sx = hash2(s, 2.1) * 512;
      var sy = hash2(s, 5.7) * 512;
      cctx.strokeStyle = 'rgba(190,200,210,0.16)';
      cctx.lineWidth = 1;
      cctx.beginPath();
      cctx.moveTo(sx, sy);
      cctx.lineTo(sx + (hash2(s, 8.3) - 0.5) * 44, sy + (hash2(s, 9.1) - 0.5) * 44);
      cctx.stroke();
    }
    for (var m = 0; m < 650; m++) {
      var mx = hash2(m, 3.3) * 512;
      var my = hash2(m, 6.4) * 512;
      cctx.fillStyle = m % 2 === 0 ? 'rgba(98,74,48,0.20)' : 'rgba(20,18,16,0.18)';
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
    g.addColorStop(0.0, '#445746');
    g.addColorStop(0.62, '#354538');
    g.addColorStop(0.84, '#4b3f31'); // lower mud splatter band
    g.addColorStop(1.0, '#5a4632');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);

    for (var i = 0; i < 420; i++) {
      var x = hash2(i, 1.2) * 256;
      var y = 155 + hash2(i, 2.8) * 101;
      ctx.fillStyle = 'rgba(84,62,40,0.34)';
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
    ctx.fillStyle = '#17191b';
    ctx.fillRect(0, 0, 256, 256);
    for (var y = 0; y < 256; y += 24) {
      ctx.fillStyle = '#2a2e33';
      ctx.fillRect(14, y + 3, 86, 13);
      ctx.fillRect(156, y + 12, 86, 13);
      ctx.fillStyle = '#383028'; // mud in tread grooves
      ctx.fillRect(108, y, 40, 20);
    }
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 3);
    return tex;
  }

  function createPineFrondTexture(THREE) {
    var c = makeCanvas(256, 256);
    var ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);

    // Central woody branch stem
    ctx.strokeStyle = '#3f2d1e';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(128, 246);
    ctx.lineTo(128, 18);
    ctx.stroke();

    // Hundreds of organic layered pine needles radiating from sub-twigs
    for (var i = 0; i < 420; i++) {
      var t = hash2(i, 1.7);
      var y = 26 + t * 204;
      var spread = Math.sin(t * Math.PI) * 108 + 14;
      var side = (i % 2 === 0 ? 1 : -1);
      var len = (0.35 + hash2(i, 3.1) * 0.65) * spread;
      var ang = side * (0.55 + hash2(i, 5.2) * 0.65);
      var shade = hash2(i, 8.9);
      ctx.strokeStyle = shade > 0.65 ? '#355733' : shade > 0.3 ? '#244024' : '#172b19';
      ctx.lineWidth = 2.2 + hash2(i, 4.1) * 2.2;
      ctx.beginPath();
      ctx.moveTo(128 + side * (hash2(i, 2.2) * 12), y);
      ctx.lineTo(128 + Math.sin(ang) * len, y - Math.cos(ang) * len * 0.55);
      ctx.stroke();
    }

    var tex = new THREE.CanvasTexture(c);
    return tex;
  }

  function createBarkTexture(THREE) {
    var c = makeCanvas(128, 256);
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#3f2e21';
    ctx.fillRect(0, 0, 128, 256);
    for (var i = 0; i < 240; i++) {
      var x = hash2(i, 1.1) * 128;
      var y = hash2(i, 2.3) * 256;
      ctx.fillStyle = i % 3 === 0 ? '#261b12' : '#57402e';
      ctx.fillRect(x, y, 2 + hash2(i, 3.4) * 5, 16 + hash2(i, 4.5) * 34);
    }
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 3);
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

    bctx.fillStyle = '#555555';
    bctx.fillRect(0, 0, 512, 512);

    // Organic mottled stripes & muscle shading
    for (var s = 0; s < 32; s++) {
      var sx = hash2(s, 1.3) * 512;
      var sy = 40 + hash2(s, 2.7) * 320;
      ctx.save();
      ctx.globalAlpha = 0.24 + hash2(s, 4.1) * 0.22;
      ctx.fillStyle = s % 2 === 0 ? stripeHex : darkHex;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 14 + hash2(s, 5.5) * 28, 45 + hash2(s, 6.2) * 75, (hash2(s, 7.1) - 0.5) * 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Fine pebble reptile scales + skin creases for realistic light-catching bump map
    for (var y = 5; y < 512; y += 9) {
      for (var x = 5; x < 512; x += 9) {
        var ox = (y % 18 === 0) ? 4.5 : 0;
        var jx = (hash2(x, y) - 0.5) * 2.2;
        var jy = (hash2(y, x) - 0.5) * 2.2;
        var rad = 2.6 + hash2(x + 7, y + 3) * 1.6;

        bctx.fillStyle = hash2(x + 11, y) > 0.65 ? '#d0d0d0' : '#a4a4a4';
        bctx.beginPath();
        bctx.arc(x + ox + jx, y + jy, rad, 0, Math.PI * 2);
        bctx.fill();

        ctx.strokeStyle = 'rgba(0,0,0,0.14)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x + ox + jx, y + jy, rad, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    var map = new THREE.CanvasTexture(col);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    var bumpMap = new THREE.CanvasTexture(bump);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    return { map: map, bumpMap: bumpMap };
  }

  function createTerrainTexture(THREE, biomeId) {
    var c = makeCanvas(512, 512);
    var ctx = c.getContext('2d');
    var bump = makeCanvas(512, 512);
    var bctx = bump.getContext('2d');

    var base = biomeId === 'canyon' ? '#a7633b' : biomeId === 'volcanic' ? '#363235' : '#574c39';
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 512, 512);
    bctx.fillStyle = '#707070';
    bctx.fillRect(0, 0, 512, 512);

    for (var i = 0; i < 6500; i++) {
      var x = hash2(i, 1.4) * 512;
      var y = hash2(i, 3.8) * 512;
      var sz = 1 + hash2(i, 6.2) * 5;
      if (biomeId === 'canyon') {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(218,148,96,0.22)' : 'rgba(64,30,16,0.22)';
      } else if (biomeId === 'volcanic') {
        ctx.fillStyle = i % 4 === 0 ? 'rgba(105,96,98,0.22)' : 'rgba(14,12,14,0.32)';
      } else {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(134,116,84,0.22)' : 'rgba(28,36,20,0.24)';
      }
      ctx.fillRect(x, y, sz, sz);
      bctx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#3a3a3a';
      bctx.fillRect(x, y, sz, sz);
    }

    var map = new THREE.CanvasTexture(c);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(16, 20);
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
      roughness: 0.34,
      metalness: 0.62,
    });
    var trimMat = new THREE.MeshStandardMaterial({
      color: 0x1a1e22,
      roughness: 0.65,
      metalness: 0.42,
    });
    var chromeMat = new THREE.MeshStandardMaterial({
      color: 0xd6dce2,
      roughness: 0.18,
      metalness: 0.92,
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
      bumpScale: 0.045,
      roughness: 0.52,
      metalness: 0.72,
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

    // Helper for rounded beveled panels via ExtrudeGeometry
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

    // Chassis Frame
    var frame = beveledBox(1.42, 0.24, 4.9, 0.03, trimMat);
    frame.position.set(0, 0.28, 0.05);
    chassis.add(frame);

    // Sculpted Forward Cab & Hood (+Z is front)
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

    // Corrugated diamond-plate bed floor
    var bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.12, 2.66), bedSteelMat);
    bedFloor.position.set(0, 0.54, -1.28);
    bedFloor.receiveShadow = true;
    bedFloor.castShadow = true;
    bedGroup.add(bedFloor);

    // Contoured beveled left & right bed sidewalls + fender flares + chrome tie-down rails
    [-0.99, 0.99].forEach(function (sx) {
      var sideWall = beveledBox(0.16, 0.74, 2.68, 0.035, paintMat);
      sideWall.position.set(sx, 0.92, -1.28);
      bedGroup.add(sideWall);

      // Textured rubberized bed rail cap
      var railCap = beveledBox(0.20, 0.08, 2.70, 0.02, trimMat);
      railCap.position.set(sx, 1.31, -1.28);
      bedGroup.add(railCap);

      // Tubular chrome tie-down side rail mounted above the bed cap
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

      // Curved inner wheel-well arch inside the bed
      var well = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.30, 14, 1, false, 0, Math.PI), bedSteelMat);
      well.rotation.z = Math.PI / 2;
      well.rotation.y = Math.PI / 2;
      well.position.set(sx * 0.78, 0.58, -1.72);
      well.receiveShadow = true;
      bedGroup.add(well);

      // Recessed multi-element taillight housing
      var lightHousing = beveledBox(0.18, 0.38, 0.12, 0.02, trimMat);
      lightHousing.position.set(sx * 0.96, 0.94, -2.62);
      bedGroup.add(lightHousing);

      var lightLens = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.30, 0.06), brakeLightMat);
      lightLens.position.set(sx * 0.96, 0.94, -2.66);
      bedGroup.add(lightLens);
    });

    // Sculpted Rear Tailgate with reinforced top lip, latch handle, and steel support cables
    var tailgate = beveledBox(1.90, 0.56, 0.13, 0.03, bedSteelMat);
    tailgate.position.set(0, 0.78, -2.59);
    tailgate.rotation.x = 0.22;
    bedGroup.add(tailgate);

    var tgCap = beveledBox(1.94, 0.07, 0.16, 0.02, trimMat);
    tgCap.position.set(0, 1.06, -2.65);
    tgCap.rotation.x = 0.22;
    bedGroup.add(tgCap);

    // Tailgate steel support cables on left & right
    [-0.90, 0.90].forEach(function (sx) {
      var cable = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.55, 6), chromeMat);
      cable.position.set(sx, 1.03, -2.42);
      cable.rotation.x = -0.68;
      bedGroup.add(cable);
    });

    // Heavy rear off-road bumper
    var rearBumper = beveledBox(2.16, 0.26, 0.26, 0.04, trimMat);
    rearBumper.position.set(0, 0.44, -2.68);
    bedGroup.add(rearBumper);

    // Tubular Steel Roll Bar & Work Lights behind cab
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

    // Detailed Spare Tire bolted to left bed wall (torus rubber + alloy rim + hub)
    var spareGroup = new THREE.Group();
    spareGroup.position.set(-0.74, 0.96, -1.16);
    var spareMat = new THREE.MeshStandardMaterial({ map: tireTex, roughness: 0.85, metalness: 0.08 });
    var spareRubber = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.13, 12, 22), spareMat);
    spareRubber.rotation.y = Math.PI / 2;
    spareGroup.add(spareRubber);
    var spareRim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 16), chromeMat);
    spareRim.rotation.z = Math.PI / 2;
    spareGroup.add(spareRim);
    bedGroup.add(spareGroup);

    // Weathered tactical ammo crate on right bed floor with straps & latches
    var crateMat = new THREE.MeshStandardMaterial({ color: 0x454d33, roughness: 0.76, metalness: 0.25 });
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

    // Pintle swivel post mounted to the bed side
    var pintle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 0.34, 10), trimMat);
    pintle.position.set(0, -0.22, -0.05);
    gunPivot.add(pintle);

    var gunBody = new THREE.Group();
    gunPivot.add(gunBody);

    var gunMetal = new THREE.MeshStandardMaterial({ color: 0x262b31, roughness: 0.32, metalness: 0.86 });
    var gunPoly = new THREE.MeshStandardMaterial({ color: 0x353b42, roughness: 0.62, metalness: 0.35 });
    var opticGlass = new THREE.MeshBasicMaterial({ color: 0x22ff88, transparent: true, opacity: 0.38 });

    // Upper & lower sculpted receivers
    var receiver = beveledBox(0.088, 0.115, 0.48, 0.015, gunMetal);
    receiver.position.set(0, 0, -0.16);
    gunBody.add(receiver);

    // Cylindrical ventilated shroud / handguard
    var shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.42, 12), gunPoly);
    shroud.rotation.x = Math.PI / 2;
    shroud.position.set(0, 0.015, -0.58);
    gunBody.add(shroud);

    // Fluted steel barrel + slotted muzzle brake
    var barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.56, 12), chromeMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.018, -0.82);
    gunBody.add(barrel);

    var brake = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.025, 0.11, 10), gunMetal);
    brake.rotation.x = Math.PI / 2;
    brake.position.set(0, 0.018, -1.11);
    gunBody.add(brake);

    // Holographic Reflex Sight (hollow frame + glowing green lens)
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

    // Curved magazine + ergonomic stock
    var mag = beveledBox(0.042, 0.22, 0.08, 0.008, gunPoly);
    mag.position.set(0, -0.14, -0.26);
    mag.rotation.x = 0.24;
    gunBody.add(mag);

    // Muzzle flash star + dynamic point light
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
    });

    for (var i = 0; i < 4; i++) {
      var wo = wheelOffsets[i];
      var steerPivot = new THREE.Group();
      steerPivot.position.set(wo.x, 0.05, wo.z);
      rootGroup.add(steerPivot);

      var wheelSpinGroup = new THREE.Group();
      steerPivot.add(wheelSpinGroup);

      // Chunky torus off-road tire + recessed alloy rim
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

  // --- Sculpted, Organic, High-Poly Dinosaurs ---
  var skinCache = {};
  function getDinoMaterial(THREE, type) {
    if (!skinCache[type]) {
      var palette = {
        raptor: ['#5b6639', '#2b3319', '#38401e', '#a99f7c'],
        dilo: ['#365e4c', '#182e24', '#1d3a2c', '#95ad84'],
        trike: ['#725b44', '#3f3021', '#4d3b29', '#b5a084'],
        carno: ['#743327', '#3b150f', '#4e1f16', '#b08466'],
        trex: ['#4f4638', '#252018', '#332c21', '#96886f'],
      }[type] || ['#5b6639', '#2b3319', '#38401e', '#a99f7c'];

      var tex = createDinoSkinTexture(THREE, palette[0], palette[1], palette[2], palette[3]);
      skinCache[type] = new THREE.MeshStandardMaterial({
        map: tex.map,
        bumpMap: tex.bumpMap,
        bumpScale: 0.08,
        roughness: 0.64,
        metalness: 0.08,
      });
    }
    return skinCache[type].clone();
  }

  function createDinoMesh(THREE, type) {
    var g = new THREE.Group();
    var mat = getDinoMaterial(THREE, type);
    var boneMat = new THREE.MeshStandardMaterial({ color: 0xe6dec8, roughness: 0.38, metalness: 0.06 });
    var mouthMat = new THREE.MeshStandardMaterial({ color: 0x5c2224, roughness: 0.35 });
    var eyeMat = new THREE.MeshStandardMaterial({
      color: 0xffb71c,
      emissive: 0xcc6600,
      emissiveIntensity: 0.65,
      roughness: 0.1,
      metalness: 0.2,
    });
    var pupilMat = new THREE.MeshBasicMaterial({ color: 0x0a0a0a });
    var crestMat = new THREE.MeshStandardMaterial({ color: 0xba3820, roughness: 0.5 });

    var isQuad = type === 'trike';
    var sc = { raptor: 1.0, dilo: 1.12, trike: 1.32, carno: 1.48, trex: 2.05 }[type] || 1.0;

    var bodyGroup = new THREE.Group();
    bodyGroup.position.y = isQuad ? 1.08 : 1.24;
    g.add(bodyGroup);

    // 1. Continuous Lofted Organic Torso (chest -> ribcage -> hips)
    var bulk = type === 'trex' ? 1.25 : type === 'carno' ? 1.1 : isQuad ? 1.45 : 0.92;
    var torsoRings = isQuad
      ? [
          { z: -1.18, y: 0.04, rx: 0.36, ry: 0.34, ridge: 0.05 },
          { z: -0.78, y: 0.14, rx: 0.64, ry: 0.66, ridge: 0.08, flatBottom: 0.4 },
          { z: -0.20, y: 0.18, rx: 0.78, ry: 0.78, ridge: 0.10, flatBottom: 0.5 },
          { z: 0.45, y: 0.12, rx: 0.72, ry: 0.72, ridge: 0.07, flatBottom: 0.4 },
          { z: 0.98, y: 0.04, rx: 0.48, ry: 0.50, ridge: 0.04 },
        ]
      : [
          { z: -0.88, y: 0.04, rx: 0.24 * bulk, ry: 0.26 * bulk, ridge: 0.05 },
          { z: -0.45, y: 0.08, rx: 0.40 * bulk, ry: 0.46 * bulk, ridge: 0.08 },
          { z: 0.05, y: 0.10, rx: 0.44 * bulk, ry: 0.50 * bulk, ridge: 0.08, flatBottom: 0.3 },
          { z: 0.55, y: 0.16, rx: 0.36 * bulk, ry: 0.42 * bulk, ridge: 0.06 },
          { z: 0.90, y: 0.24, rx: 0.24 * bulk, ry: 0.28 * bulk, ridge: 0.04 },
        ];
    bodyGroup.add(createLoftedMesh(THREE, torsoRings, 16, mat));

    // 2. Sculpted S-Curved Muscular Neck & Detailed Predator Head
    var neckPivot = new THREE.Group();
    neckPivot.position.set(0, isQuad ? 0.08 : 0.22, isQuad ? 0.82 : 0.78);
    bodyGroup.add(neckPivot);

    if (!isQuad) {
      var neckRings = [
        { z: -0.08, y: 0.00, rx: 0.24 * bulk, ry: 0.26 * bulk, ridge: 0.04 },
        { z: 0.16, y: 0.14, rx: 0.21 * bulk, ry: 0.23 * bulk, ridge: 0.04 },
        { z: 0.36, y: 0.32, rx: 0.18 * bulk, ry: 0.20 * bulk, ridge: 0.03 },
        { z: 0.54, y: 0.48, rx: 0.17 * bulk, ry: 0.19 * bulk, ridge: 0.03 },
      ];
      neckPivot.add(createLoftedMesh(THREE, neckRings, 14, mat));
    }

    var headGroup = new THREE.Group();
    headGroup.position.set(0, isQuad ? 0.06 : 0.50, isQuad ? 0.36 : 0.54);
    neckPivot.add(headGroup);

    // Sculpted Tapered Upper Skull & Snout
    var snoutLen = type === 'trex' ? 1.02 : type === 'carno' ? 0.72 : isQuad ? 0.92 : 0.84;
    var skullRings = [
      { z: -0.18, y: 0.08, rx: 0.23 * bulk, ry: 0.24 * bulk, ridge: 0.04 },
      { z: 0.06, y: 0.13, rx: 0.24 * bulk, ry: 0.23 * bulk, ridge: 0.05 },
      { z: snoutLen * 0.45, y: 0.10, rx: 0.16 * bulk, ry: 0.16 * bulk, ridge: 0.03 },
      { z: snoutLen * 0.85, y: 0.06, rx: 0.11 * bulk, ry: 0.11 * bulk },
      { z: snoutLen, y: 0.04, rx: 0.04 * bulk, ry: 0.05 * bulk },
    ];
    headGroup.add(createLoftedMesh(THREE, skullRings, 14, mat));

    // Inner mouth roof
    var palate = new THREE.Mesh(new THREE.BoxGeometry(0.18 * bulk, 0.04, snoutLen * 0.72), mouthMat);
    palate.position.set(0, 0.01, snoutLen * 0.38);
    headGroup.add(palate);

    // Sculpted Hinged Lower Jaw
    var jawPivot = new THREE.Group();
    jawPivot.position.set(0, -0.02, 0.02);
    headGroup.add(jawPivot);
    var jawRings = [
      { z: -0.10, y: -0.02, rx: 0.19 * bulk, ry: 0.09 * bulk },
      { z: snoutLen * 0.45, y: -0.03, rx: 0.13 * bulk, ry: 0.07 * bulk },
      { z: snoutLen * 0.88, y: -0.01, rx: 0.08 * bulk, ry: 0.05 * bulk },
      { z: snoutLen * 0.96, y: 0.00, rx: 0.03 * bulk, ry: 0.03 * bulk },
    ];
    jawPivot.add(createLoftedMesh(THREE, jawRings, 12, mat));

    // Curved conical teeth along upper & lower jaw
    if (!isQuad) {
      for (var ti = 0; ti < 5; ti++) {
        var tz = 0.14 + ti * (snoutLen * 0.15);
        var tx = (0.14 - ti * 0.014) * bulk;
        [-1, 1].forEach(function (side) {
          var ut = new THREE.Mesh(new THREE.ConeGeometry(0.02 * bulk, 0.085 * bulk, 6), boneMat);
          ut.rotation.x = Math.PI;
          ut.position.set(side * tx, -0.03, tz);
          headGroup.add(ut);
        });
      }
    }

    // Glossy amber predator eyes with vertical slit pupils
    [-1, 1].forEach(function (side) {
      var eye = new THREE.Mesh(new THREE.SphereGeometry(0.052 * bulk, 10, 10), eyeMat);
      eye.position.set(side * 0.20 * bulk, 0.17 * bulk, 0.12);
      headGroup.add(eye);
      var pupil = new THREE.Mesh(new THREE.SphereGeometry(0.024 * bulk, 6, 6), pupilMat);
      pupil.scale.set(0.4, 1.3, 0.8);
      pupil.position.set(side * 0.235 * bulk, 0.17 * bulk, 0.14);
      headGroup.add(pupil);
    });

    // Species-specific sculpted crests, horns & armored frills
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

    // 3. Articulated Muscular Lofted Tail (-Z)
    var tail1 = new THREE.Group();
    tail1.position.set(0, 0.06, isQuad ? -1.05 : -0.78);
    bodyGroup.add(tail1);
    var t1Rings = [
      { z: 0.05, y: 0.0, rx: 0.26 * bulk, ry: 0.28 * bulk, ridge: 0.05 },
      { z: -0.55, y: 0.02, rx: 0.19 * bulk, ry: 0.21 * bulk, ridge: 0.04 },
      { z: -1.25, y: 0.04, rx: 0.13 * bulk, ry: 0.15 * bulk, ridge: 0.03 },
    ];
    tail1.add(createLoftedMesh(THREE, t1Rings, 12, mat));

    var tail2 = new THREE.Group();
    tail2.position.set(0, 0.04, -1.22);
    tail1.add(tail2);
    var t2Rings = [
      { z: 0.04, y: 0.0, rx: 0.13 * bulk, ry: 0.15 * bulk },
      { z: -0.65, y: 0.02, rx: 0.08 * bulk, ry: 0.09 * bulk },
      { z: -1.35, y: 0.03, rx: 0.025 * bulk, ry: 0.03 * bulk },
    ];
    tail2.add(createLoftedMesh(THREE, t2Rings, 10, mat));

    // 4. Muscular Anatomical Lofted Legs (thick thigh -> angled calf -> 3-toed clawed foot)
    function buildMuscularLeg(isFront) {
      var hip = new THREE.Group();
      var lBulk = isFront ? bulk * 0.8 : bulk;
      var thighLen = isFront ? 0.68 : 0.80;
      var shinLen = isFront ? 0.58 : 0.72;

      // Sculpted muscular drumstick thigh (rotated along -Y)
      var thighRings = [
        { z: 0.0, y: 0.08, rx: 0.21 * lBulk, ry: 0.26 * lBulk },
        { z: 0.04, y: -thighLen * 0.42, rx: 0.18 * lBulk, ry: 0.22 * lBulk },
        { z: 0.08, y: -thighLen * 0.90, rx: 0.11 * lBulk, ry: 0.13 * lBulk },
      ];
      // Build vertical loft by rotating horizontal loft
      var thighGeoRings = thighRings.map(function (r) {
        return { z: r.y, y: r.z, rx: r.rx, ry: r.ry };
      });
      var thighMesh = createLoftedMesh(THREE, thighGeoRings, 12, mat);
      thighMesh.rotation.x = -Math.PI / 2;
      hip.add(thighMesh);

      var knee = new THREE.Group();
      knee.position.set(0, -thighLen * 0.86, 0.08);
      hip.add(knee);

      var shinGeoRings = [
        { z: 0.0, y: 0.0, rx: 0.11 * lBulk, ry: 0.13 * lBulk },
        { z: -shinLen * 0.45, y: -0.06, rx: 0.095 * lBulk, ry: 0.11 * lBulk },
        { z: -shinLen * 0.95, y: 0.02, rx: 0.08 * lBulk, ry: 0.09 * lBulk },
      ];
      var shinMesh = createLoftedMesh(THREE, shinGeoRings, 10, mat);
      shinMesh.rotation.x = -Math.PI / 2;
      knee.add(shinMesh);

      // 3-toed spreading foot with curved claws
      var footGroup = new THREE.Group();
      footGroup.position.set(0, -shinLen * 0.94, 0.05);
      knee.add(footGroup);
      [-0.12 * lBulk, 0, 0.12 * lBulk].forEach(function (tx, idx) {
        var toeLen = idx === 1 ? 0.34 * lBulk : 0.26 * lBulk;
        var toe = new THREE.Mesh(new THREE.CylinderGeometry(0.035 * lBulk, 0.05 * lBulk, toeLen, 8), mat);
        toe.rotation.x = Math.PI / 2;
        toe.position.set(tx, 0.03, toeLen * 0.42);
        footGroup.add(toe);

        var claw = new THREE.Mesh(new THREE.ConeGeometry(0.028 * lBulk, 0.12 * lBulk, 6), boneMat);
        claw.rotation.x = Math.PI / 2 + 0.35;
        claw.position.set(tx, 0.01, toeLen * 0.92);
        footGroup.add(claw);
      });

      return { hip: hip, knee: knee };
    }

    var legL = buildMuscularLeg(false);
    legL.hip.position.set(-0.36 * bulk, -0.04, isQuad ? -0.58 : -0.10);
    bodyGroup.add(legL.hip);

    var legR = buildMuscularLeg(false);
    legR.hip.position.set(0.36 * bulk, -0.04, isQuad ? -0.58 : -0.10);
    bodyGroup.add(legR.hip);

    var frontL = null;
    var frontR = null;
    if (isQuad) {
      frontL = buildMuscularLeg(true);
      frontL.hip.position.set(-0.46 * bulk, -0.08, 0.62);
      bodyGroup.add(frontL.hip);

      frontR = buildMuscularLeg(true);
      frontR.hip.position.set(0.46 * bulk, -0.08, 0.62);
      bodyGroup.add(frontR.hip);
    } else {
      var armLen = type === 'trex' ? 0.28 : 0.48;
      [-1, 1].forEach(function (side) {
        var arm = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * bulk, 0.035 * bulk, armLen, 8), mat);
        arm.position.set(side * 0.30 * bulk, -0.08, 0.52);
        arm.rotation.x = 0.85;
        bodyGroup.add(arm);
      });
    }

    g.scale.setScalar(sc);
    g.userData = {
      mat: mat,
      bodyGroup: bodyGroup,
      neckPivot: neckPivot,
      jawPivot: jawPivot,
      tail1: tail1,
      tail2: tail2,
      legL: legL,
      legR: legR,
      frontL: frontL,
      frontR: frontR,
      isQuad: isQuad,
    };
    return g;
  }

  function animateDinoMesh(mesh, dino, time) {
    var u = mesh.userData;
    mesh.position.set(dino.x, dino.y, dino.z);

    if (dino.state === 'defeated') {
      mesh.rotation.set(dino.tumbleRotX, dino.yaw, dino.tumbleRotZ);
      u.jawPivot.rotation.x = 0.55;
      u.mat.emissive.setHex(0x000000);
      return;
    }

    mesh.rotation.set(0, dino.yaw, 0);

    var ph = dino.stridePhase;
    var swing = Math.sin(ph) * 0.70;
    var swingOpp = Math.sin(ph + Math.PI) * 0.70;

    u.legL.hip.rotation.x = swing;
    u.legL.knee.rotation.x = Math.max(0, -Math.cos(ph)) * 0.68;
    u.legR.hip.rotation.x = swingOpp;
    u.legR.knee.rotation.x = Math.max(0, -Math.cos(ph + Math.PI)) * 0.68;

    if (u.isQuad && u.frontL && u.frontR) {
      u.frontL.hip.rotation.x = swingOpp * 0.85;
      u.frontR.hip.rotation.x = swing * 0.85;
    }

    var lungeBoost = dino.lungeTimer > 0 ? Math.sin((dino.lungeTimer / 0.35) * Math.PI) : 0;
    u.bodyGroup.position.y = (u.isQuad ? 1.08 : 1.24) + Math.abs(Math.sin(ph)) * 0.16 + lungeBoost * 0.25;
    u.bodyGroup.rotation.x = Math.sin(ph * 2) * 0.05 + lungeBoost * 0.28;
    u.bodyGroup.rotation.z = Math.sin(ph) * 0.06;

    u.neckPivot.rotation.x = -0.05 + Math.sin(ph * 2 + 0.5) * 0.06 + lungeBoost * 0.22;
    u.jawPivot.rotation.x = 0.10 + Math.abs(Math.sin(time * 4.5 + dino.id)) * 0.24 + lungeBoost * 0.55;

    u.tail1.rotation.y = Math.sin(ph) * 0.22;
    u.tail2.rotation.y = Math.sin(ph - 0.8) * 0.34;

    if (dino.hitFlash > 0) {
      u.mat.emissive.setHex(0xaa5522);
      u.mat.emissiveIntensity = 0.75;
    } else if (dino.stunTimer > 0) {
      u.mat.emissive.setHex(0x665522);
      u.mat.emissiveIntensity = 0.35;
    } else {
      u.mat.emissive.setHex(0x000000);
      u.mat.emissiveIntensity = 0;
    }
  }

  // --- Realistic Environment with Sky Dome, PMREM Reflections & Alpha-Textured Pine Trees ---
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
        fog: 0x9aa9a4,
        fogDensity: 0.0108,
        sunColor: 0xffecd0,
        sunInt: 1.55,
        hemiSky: 0xaac4d0,
        hemiGround: 0x353b27,
        roadCol: new THREE.Color(0x6a553e),
        rutCol: new THREE.Color(0x413222),
        sideCol: new THREE.Color(0x324628),
      },
      canyon: {
        fog: 0xd69b69,
        fogDensity: 0.0092,
        sunColor: 0xffe0ad,
        sunInt: 1.7,
        hemiSky: 0xf4c28e,
        hemiGround: 0x61361e,
        roadCol: new THREE.Color(0xb26f44),
        rutCol: new THREE.Color(0x7c4625),
        sideCol: new THREE.Color(0x944828),
      },
      volcanic: {
        fog: 0x3a2624,
        fogDensity: 0.0118,
        sunColor: 0xff985c,
        sunInt: 1.35,
        hemiSky: 0x704846,
        hemiGround: 0x22191a,
        roadCol: new THREE.Color(0x463f42),
        rutCol: new THREE.Color(0x252124),
        sideCol: new THREE.Color(0x2c2427),
      },
    }[biomeId] || {
      fog: 0x9aa9a4,
      fogDensity: 0.0108,
      sunColor: 0xffecd0,
      sunInt: 1.55,
      hemiSky: 0xaac4d0,
      hemiGround: 0x353b27,
      roadCol: new THREE.Color(0x6a553e),
      rutCol: new THREE.Color(0x413222),
      sideCol: new THREE.Color(0x324628),
    };

    scene.fog = new THREE.FogExp2(palette.fog, palette.fogDensity);

    var hemi = new THREE.HemisphereLight(palette.hemiSky, palette.hemiGround, 0.9);
    scene.add(hemi);

    var sun = new THREE.DirectionalLight(palette.sunColor, palette.sunInt);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.bias = -0.0004;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 150;
    sun.shadow.camera.left = -46;
    sun.shadow.camera.right = 46;
    sun.shadow.camera.top = 46;
    sun.shadow.camera.bottom = -46;
    scene.add(sun);
    scene.add(sun.target);

    // High-res deformable terrain mesh with bump-mapped dirt/rock texture
    var segX = 68;
    var segZ = 76;
    var sizeX = 116;
    var sizeZ = 144;
    var geom = new THREE.PlaneGeometry(sizeX, sizeZ, segX, segZ);
    geom.rotateX(-Math.PI / 2);

    var posAttr = geom.attributes.position;
    var colors = new Float32Array(posAttr.count * 3);
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    var tTex = createTerrainTexture(THREE, biomeId);
    var terrainMat = new THREE.MeshStandardMaterial({
      map: tTex.map,
      bumpMap: tTex.bumpMap,
      bumpScale: 0.14,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.03,
    });
    var terrainMesh = new THREE.Mesh(geom, terrainMat);
    terrainMesh.receiveShadow = true;
    scene.add(terrainMesh);

    var tmpCol = new THREE.Color();
    var biomeDef = engine.BIOMES[biomeId] || engine.BIOMES.forest;

    function updateTerrain(truckX, truckZ) {
      var snapX = Math.round(truckX / 2) * 2;
      var snapZ = Math.round((truckZ - 28) / 2) * 2;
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

      sun.position.set(truckX + 28, 40, truckZ - 14);
      sun.target.position.set(truckX, 0, truckZ - 18);
      sun.target.updateMatrixWorld();
    }

    // --- Realistic Roadside Props (Multi-Branch Alpha-Needle Pines, Craggy Sculpted Rocks, Mesas) ---
    var props = [];
    var barkMat = new THREE.MeshStandardMaterial({ map: createBarkTexture(THREE), roughness: 0.94 });
    var frondTex = createPineFrondTexture(THREE);
    var frondMat = new THREE.MeshStandardMaterial({
      map: frondTex,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.84,
      metalness: 0.02,
    });
    var rockMat = new THREE.MeshStandardMaterial({
      map: tTex.map,
      bumpMap: tTex.bumpMap,
      bumpScale: 0.16,
      color: biomeId === 'canyon' ? 0xb4623c : biomeId === 'volcanic' ? 0x3b363a : 0x6d7069,
      roughness: 0.92,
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
      var isRock = seedIdx % 3 === 0;

      if (biomeId === 'forest' && !isRock) {
        var h = 9.0 + (seedIdx % 5) * 2.2;
        var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.44, h * 0.82, 10), barkMat);
        trunk.position.y = h * 0.41;
        trunk.castShadow = true;
        p.add(trunk);

        // Layered drooping alpha-textured pine boughs radiating organically around the trunk
        var tiers = 6;
        for (var t = 0; t < tiers; t++) {
          var frac = t / (tiers - 1);
          var ty = h * (0.28 + frac * 0.68);
          var rad = (2.8 - frac * 1.9) * (0.85 + hash2(seedIdx, t) * 0.3);
          var branches = t === tiers - 1 ? 3 : 5;
          for (var b = 0; b < branches; b++) {
            var ang = (b / branches) * Math.PI * 2 + t * 0.8 + seedIdx * 0.4;
            var card = new THREE.Mesh(new THREE.PlaneGeometry(rad * 1.35, rad * 1.15), frondMat);
            card.position.set(Math.cos(ang) * rad * 0.42, ty, Math.sin(ang) * rad * 0.42);
            card.rotation.y = -ang + Math.PI / 2;
            card.rotation.x = 0.42 + frac * 0.18;
            card.castShadow = true;
            p.add(card);
          }
        }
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
      return { mesh: p, z: 0, side: seedIdx % 2 === 0 ? 1 : -1, offset: 2.2 + ((seedIdx * 17) % 24) };
    }

    var PROP_COUNT = 80;
    for (var i = 0; i < PROP_COUNT; i++) {
      var pr = createProp(i);
      pr.z = -95 + i * 2.3;
      props.push(pr);
    }

    function placeProp(pr) {
      var cx = engine.roadCenterX(pr.z, biomeId);
      var wx = cx + pr.side * (biomeDef.roadHalfWidth + pr.offset);
      var wy = engine.terrainHeight(wx, pr.z, biomeId);
      pr.mesh.position.set(wx, wy - 0.18, pr.z);
    }

    for (var j = 0; j < props.length; j++) placeProp(props[j]);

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
      update: function (truckX, truckZ) {
        updateTerrain(truckX, truckZ);
        updateProps(truckZ);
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
