(function (root) {
  'use strict';

  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function createDiamondPlateTextures(THREE) {
    var col = makeCanvas(256, 256);
    var cctx = col.getContext('2d');
    cctx.fillStyle = '#363b42';
    cctx.fillRect(0, 0, 256, 256);

    var bump = makeCanvas(256, 256);
    var bctx = bump.getContext('2d');
    bctx.fillStyle = '#404040';
    bctx.fillRect(0, 0, 256, 256);

    // Bed ribs + diamond treads + subtle dirt scuffs
    for (var x = 0; x < 256; x += 32) {
      cctx.fillStyle = 'rgba(20,23,28,0.45)';
      cctx.fillRect(x, 0, 6, 256);
      cctx.fillStyle = 'rgba(130,142,155,0.22)';
      cctx.fillRect(x + 6, 0, 4, 256);
      bctx.fillStyle = '#181818';
      bctx.fillRect(x, 0, 6, 256);
      bctx.fillStyle = '#909090';
      bctx.fillRect(x + 6, 0, 4, 256);
    }

    for (var gy = 8; gy < 256; gy += 16) {
      for (var gx = 8; gx < 256; gx += 16) {
        var ang = ((gx + gy) / 16) % 2 === 0 ? 0.78 : -0.78;
        cctx.save();
        cctx.translate(gx, gy);
        cctx.rotate(ang);
        cctx.fillStyle = 'rgba(180,192,204,0.26)';
        cctx.fillRect(-4, -1.3, 8, 2.6);
        cctx.restore();

        bctx.save();
        bctx.translate(gx, gy);
        bctx.rotate(ang);
        bctx.fillStyle = '#d8d8d8';
        bctx.fillRect(-4, -1.5, 8, 3);
        bctx.restore();
      }
    }

    // Muddy dust specks in bed
    for (var i = 0; i < 420; i++) {
      var rx = (i * 73) % 256;
      var ry = (i * 137) % 256;
      cctx.fillStyle = i % 3 === 0 ? 'rgba(92,72,50,0.22)' : 'rgba(18,20,22,0.18)';
      cctx.fillRect(rx, ry, 3 + (i % 5), 2 + (i % 4));
    }

    var map = new THREE.CanvasTexture(col);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2, 3);

    var bumpMap = new THREE.CanvasTexture(bump);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(2, 3);

    return { map: map, bumpMap: bumpMap };
  }

  function createTireTexture(THREE) {
    var c = makeCanvas(128, 256);
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#1b1d1f';
    ctx.fillRect(0, 0, 128, 256);
    ctx.fillStyle = '#2d3136';
    for (var y = 0; y < 256; y += 22) {
      ctx.fillRect(8, y + 2, 46, 12);
      ctx.fillRect(74, y + 10, 46, 12);
    }
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 3);
    return tex;
  }

  function createDinoSkinTexture(THREE, baseHex, stripeHex, bellyHex) {
    var col = makeCanvas(256, 256);
    var ctx = col.getContext('2d');
    var bump = makeCanvas(256, 256);
    var bctx = bump.getContext('2d');

    var grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, baseHex);
    grad.addColorStop(0.68, baseHex);
    grad.addColorStop(1, bellyHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    bctx.fillStyle = '#606060';
    bctx.fillRect(0, 0, 256, 256);

    // Organic tiger/reptile mottling stripes
    ctx.fillStyle = stripeHex;
    for (var s = 0; s < 14; s++) {
      var sx = (s * 23) % 256;
      ctx.globalAlpha = 0.38;
      ctx.beginPath();
      ctx.ellipse(sx, 72 + (s % 3) * 28, 10 + (s % 4) * 5, 48 + (s % 5) * 10, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;

    // Fine pebble scales for realistic bump mapping
    for (var y = 4; y < 256; y += 8) {
      for (var x = 4; x < 256; x += 8) {
        var ox = (y % 16 === 0) ? 4 : 0;
        bctx.fillStyle = ((x + y) % 24 === 0) ? '#b5b5b5' : '#969696';
        bctx.beginPath();
        bctx.arc(x + ox, y, 2.6, 0, Math.PI * 2);
        bctx.fill();

        ctx.fillStyle = 'rgba(0,0,0,0.08)';
        ctx.beginPath();
        ctx.arc(x + ox, y, 2.4, 0, Math.PI * 2);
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
    var c = makeCanvas(256, 256);
    var ctx = c.getContext('2d');
    var base = biomeId === 'canyon' ? '#a7663e' : biomeId === 'volcanic' ? '#3a373a' : '#584e3c';
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 256, 256);

    for (var i = 0; i < 2400; i++) {
      var x = (i * 97) % 256;
      var y = (i * 193) % 256;
      var sz = 1 + (i % 4);
      if (biomeId === 'canyon') {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(210,145,95,0.22)' : 'rgba(65,32,18,0.20)';
      } else if (biomeId === 'volcanic') {
        ctx.fillStyle = i % 4 === 0 ? 'rgba(95,88,92,0.22)' : 'rgba(18,16,18,0.28)';
      } else {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(128,112,84,0.20)' : 'rgba(32,38,24,0.22)';
      }
      ctx.fillRect(x, y, sz, sz);
    }

    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(14, 18);
    return tex;
  }

  // Build detailed Pickup Truck with independent 4-wheel suspension & separate flexing bed
  function createPickupTruck(THREE) {
    var rootGroup = new THREE.Group();
    var chassis = new THREE.Group();
    rootGroup.add(chassis);

    var bedTex = createDiamondPlateTextures(THREE);
    var tireTex = createTireTexture(THREE);

    var paintMat = new THREE.MeshStandardMaterial({
      color: 0x3b4d3e, // rugged forest ranger olive metallic
      roughness: 0.42,
      metalness: 0.55,
    });
    var trimMat = new THREE.MeshStandardMaterial({
      color: 0x1e2226,
      roughness: 0.72,
      metalness: 0.35,
    });
    var chromeMat = new THREE.MeshStandardMaterial({
      color: 0xd0d6dc,
      roughness: 0.22,
      metalness: 0.9,
    });
    var glassMat = new THREE.MeshStandardMaterial({
      color: 0x16222c,
      roughness: 0.12,
      metalness: 0.85,
      transparent: true,
      opacity: 0.78,
    });
    var bedSteelMat = new THREE.MeshStandardMaterial({
      map: bedTex.map,
      bumpMap: bedTex.bumpMap,
      bumpScale: 0.04,
      roughness: 0.58,
      metalness: 0.65,
    });
    var brakeLightMat = new THREE.MeshStandardMaterial({
      color: 0x771111,
      emissive: 0x440000,
      emissiveIntensity: 0.8,
      roughness: 0.25,
    });
    var workLightMat = new THREE.MeshStandardMaterial({
      color: 0xfff3d4,
      emissive: 0xffd27d,
      emissiveIntensity: 1.4,
      roughness: 0.15,
    });

    // --- Chassis Frame & Underbody ---
    var frame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.24, 4.9), trimMat);
    frame.position.set(0, 0.28, 0.05);
    frame.castShadow = true;
    chassis.add(frame);

    // --- Forward Cab & Hood (+Z is front of truck) ---
    var cabLower = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.82, 1.85), paintMat);
    cabLower.position.set(0, 0.84, 0.95);
    cabLower.castShadow = true;
    cabLower.receiveShadow = true;
    chassis.add(cabLower);

    var cabUpper = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.76, 1.48), paintMat);
    cabUpper.position.set(0, 1.56, 0.85);
    cabUpper.castShadow = true;
    cabUpper.receiveShadow = true;
    chassis.add(cabUpper);

    // Rear cab window (visible if gunner looks forward, frames the cockpit)
    var rearWindow = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.52, 0.08), glassMat);
    rearWindow.position.set(0, 1.58, 0.10);
    chassis.add(rearWindow);

    // Front hood
    var hood = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.68, 1.42), paintMat);
    hood.position.set(0, 0.86, 2.42);
    hood.castShadow = true;
    chassis.add(hood);

    // Heavy front bull bar & bumper
    var frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.34, 0.26), trimMat);
    frontBumper.position.set(0, 0.55, 3.16);
    chassis.add(frontBumper);

    // Side mirrors
    [-1.12, 1.12].forEach(function (sx) {
      var mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.14), trimMat);
      mirror.position.set(sx, 1.38, 1.5);
      chassis.add(mirror);
    });

    // --- Separate Flexing Pickup Truck Bed (receives secondary leaf-spring dynamics!) ---
    var bedGroup = new THREE.Group();
    chassis.add(bedGroup);

    // Ribbed steel floor of truck bed (z from -2.55 to +0.05)
    var bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.12, 2.62), bedSteelMat);
    bedFloor.position.set(0, 0.54, -1.28);
    bedFloor.receiveShadow = true;
    bedFloor.castShadow = true;
    bedGroup.add(bedFloor);

    // Left & right bed sidewalls (visible on screen edges!)
    [-0.98, 0.98].forEach(function (sx) {
      var sideOuter = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 2.66), paintMat);
      sideOuter.position.set(sx, 0.92, -1.28);
      sideOuter.castShadow = true;
      sideOuter.receiveShadow = true;
      bedGroup.add(sideOuter);

      // Top black rubberized bed rail cap
      var railCap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 2.68), trimMat);
      railCap.position.set(sx, 1.30, -1.28);
      bedGroup.add(railCap);

      // Inner wheel-well humps inside bed
      var well = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.96), bedSteelMat);
      well.position.set(sx * 0.80, 0.72, -1.72);
      well.receiveShadow = true;
      bedGroup.add(well);

      // Tailgate brake lights at the rear corners
      var light = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.10), brakeLightMat);
      light.position.set(sx * 0.96, 0.92, -2.62);
      bedGroup.add(light);
    });

    // Rear tailgate (lowered slightly / heavy hinged panel so gunner has clear firing line!)
    var tailgate = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.56, 0.12), bedSteelMat);
    tailgate.position.set(0, 0.78, -2.58);
    tailgate.rotation.x = 0.24; // slightly tilted back like a fortified gun-truck tailgate
    tailgate.castShadow = true;
    tailgate.receiveShadow = true;
    bedGroup.add(tailgate);

    // Rear steel bumper & tow shackles
    var rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.26, 0.24), trimMat);
    rearBumper.position.set(0, 0.44, -2.66);
    rearBumper.castShadow = true;
    bedGroup.add(rearBumper);

    // Roll bar / sport bar behind cab with rear-facing floodlights
    var rollBarLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.05, 10), trimMat);
    rollBarLeft.position.set(-0.92, 1.72, -0.18);
    bedGroup.add(rollBarLeft);
    var rollBarRight = rollBarLeft.clone();
    rollBarRight.position.x = 0.92;
    bedGroup.add(rollBarRight);
    var rollBarTop = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.92, 10), trimMat);
    rollBarTop.rotation.z = Math.PI / 2;
    rollBarTop.position.set(0, 2.22, -0.18);
    bedGroup.add(rollBarTop);

    // Diagonal rear roll bar struts along bed sides
    [-0.92, 0.92].forEach(function (sx) {
      var strut = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1.32, 8), trimMat);
      strut.position.set(sx, 1.72, -0.74);
      strut.rotation.x = 0.76;
      bedGroup.add(strut);
    });

    // Work lights on rollbar
    [-0.45, 0.45].forEach(function (lx) {
      var lampHousing = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.12), trimMat);
      lampHousing.position.set(lx, 2.30, -0.22);
      bedGroup.add(lampHousing);
      var lampLens = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.04), workLightMat);
      lampLens.position.set(lx, 2.30, -0.28);
      bedGroup.add(lampLens);
    });

    // Spare tire bolted to left bed wall (adds awesome depth & realism in peripheral view)
    var spareMat = new THREE.MeshStandardMaterial({ map: tireTex, roughness: 0.88, metalness: 0.08 });
    var spareTire = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.24, 18), spareMat);
    spareTire.rotation.z = Math.PI / 2;
    spareTire.position.set(-0.74, 0.95, -1.15);
    bedGroup.add(spareTire);

    // Strapped olive tactical ammo crate on right bed floor
    var crateMat = new THREE.MeshStandardMaterial({ color: 0x4b5336, roughness: 0.75, metalness: 0.2 });
    var ammoCrate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.32, 0.68), crateMat);
    ammoCrate.position.set(0.64, 0.76, -1.68);
    ammoCrate.castShadow = true;
    bedGroup.add(ammoCrate);

    // --- Swivel-Mounted Gunner Rifle Rig ---
    var gunPivot = new THREE.Group();
    gunPivot.rotation.order = 'YXZ';
    gunPivot.position.set(0.32, 1.46, -1.12);
    bedGroup.add(gunPivot);

    var gunBody = new THREE.Group();
    gunPivot.add(gunBody);

    var gunMetal = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.35, metalness: 0.82 });
    var gunAccent = new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.5, metalness: 0.6 });

    var receiver = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.56), gunMetal);
    receiver.position.set(0, 0, -0.18);
    gunBody.add(receiver);

    var barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.68, 10), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.68);
    gunBody.add(barrel);

    var handguard = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.10, 0.36), gunAccent);
    handguard.position.set(0, 0.01, -0.56);
    gunBody.add(handguard);

    var optic = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.16), gunMetal);
    optic.position.set(0, 0.10, -0.16);
    gunBody.add(optic);

    var mag = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.09), gunAccent);
    mag.position.set(0, -0.15, -0.26);
    mag.rotation.x = 0.22;
    gunBody.add(mag);

    // Muzzle flash cone + light
    var flashMat = new THREE.MeshBasicMaterial({
      color: 0xffd26a,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    var muzzleFlash = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.52, 7), flashMat);
    muzzleFlash.rotation.x = -Math.PI / 2;
    muzzleFlash.position.set(0, 0.02, -1.16);
    muzzleFlash.visible = false;
    gunBody.add(muzzleFlash);

    var muzzleLight = new THREE.PointLight(0xffaa44, 0, 14);
    muzzleLight.position.set(0, 0.05, -1.15);
    gunBody.add(muzzleLight);

    // --- 4 Independent Suspension Wheels ---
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
      metalness: 0.06,
    });

    for (var i = 0; i < 4; i++) {
      var wo = wheelOffsets[i];
      var steerPivot = new THREE.Group();
      steerPivot.position.set(wo.x, 0.05, wo.z);
      rootGroup.add(steerPivot);

      var wheelSpinGroup = new THREE.Group();
      steerPivot.add(wheelSpinGroup);

      var tire = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.36, 20), wheelTireMat);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      wheelSpinGroup.add(tire);

      var rim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.38, 12), chromeMat);
      rim.rotation.z = Math.PI / 2;
      wheelSpinGroup.add(rim);

      // Visible coil spring strut connecting chassis to wheel hub
      var strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.55, 8), chromeMat);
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

  // Build articulated, textured 3D dinosaur rigs for each species
  var skinCache = {};
  function getDinoMaterial(THREE, type) {
    if (!skinCache[type]) {
      var palette = {
        raptor: ['#5d6b3c', '#2a3319', '#a69d7a'],
        dilo: ['#3c6654', '#1d362d', '#9bb08a'],
        trike: ['#7a6149', '#453425', '#b8a284'],
        carno: ['#7c382c', '#3d1912', '#b88c6c'],
        trex: ['#544a3b', '#262118', '#9b8d72'],
      }[type] || ['#5d6b3c', '#2a3319', '#a69d7a'];

      var tex = createDinoSkinTexture(THREE, palette[0], palette[1], palette[2]);
      skinCache[type] = new THREE.MeshStandardMaterial({
        map: tex.map,
        bumpMap: tex.bumpMap,
        bumpScale: 0.06,
        roughness: 0.72,
        metalness: 0.05,
      });
    }
    return skinCache[type].clone();
  }

  function createDinoMesh(THREE, type) {
    var g = new THREE.Group();
    var mat = getDinoMaterial(THREE, type);
    var boneMat = new THREE.MeshStandardMaterial({ color: 0xe6dec8, roughness: 0.45 });
    var eyeMat = new THREE.MeshStandardMaterial({ color: 0xffb822, emissive: 0xdd7700, emissiveIntensity: 0.85 });
    var crestMat = new THREE.MeshStandardMaterial({ color: 0xc94228, roughness: 0.55 });

    var isQuad = type === 'trike';
    var sc = { raptor: 1.0, dilo: 1.12, trike: 1.32, carno: 1.48, trex: 2.05 }[type] || 1.0;

    var bodyGroup = new THREE.Group();
    bodyGroup.position.y = isQuad ? 1.05 : 1.18;
    g.add(bodyGroup);

    // Torso (organic sculpted capsule-like blend of chest + hips)
    var torsoLen = isQuad ? 2.1 : 1.55;
    var torsoRad = isQuad ? 0.68 : (type === 'trex' ? 0.58 : 0.42);
    var torso = new THREE.Mesh(new THREE.SphereGeometry(torsoRad, 14, 10), mat);
    torso.scale.set(0.92, 1.0, torsoLen / (torsoRad * 1.4));
    torso.castShadow = true;
    torso.receiveShadow = true;
    bodyGroup.add(torso);

    // Neck + Head Pivot (+Z is forward toward the truck)
    var neckPivot = new THREE.Group();
    neckPivot.position.set(0, isQuad ? 0.12 : 0.25, torsoLen * 0.48);
    bodyGroup.add(neckPivot);

    if (!isQuad) {
      var neck = new THREE.Mesh(new THREE.CylinderGeometry(torsoRad * 0.42, torsoRad * 0.62, 0.72, 10), mat);
      neck.rotation.x = 0.65;
      neck.position.set(0, 0.28, 0.26);
      neck.castShadow = true;
      neckPivot.add(neck);
    }

    var headGroup = new THREE.Group();
    headGroup.position.set(0, isQuad ? 0.08 : 0.52, isQuad ? 0.48 : 0.54);
    neckPivot.add(headGroup);

    // Upper skull & snout
    var skull = new THREE.Mesh(
      new THREE.BoxGeometry(torsoRad * 0.78, torsoRad * 0.58, torsoRad * 1.45),
      mat
    );
    skull.position.set(0, 0.08, 0.22);
    skull.castShadow = true;
    headGroup.add(skull);

    // Hinged lower jaw with teeth
    var jawPivot = new THREE.Group();
    jawPivot.position.set(0, -0.08, 0.04);
    headGroup.add(jawPivot);
    var jaw = new THREE.Mesh(
      new THREE.BoxGeometry(torsoRad * 0.66, torsoRad * 0.24, torsoRad * 1.32),
      mat
    );
    jaw.position.set(0, -0.04, 0.24);
    jawPivot.add(jaw);

    // Teeth row
    for (var ti = 0; ti < 4; ti++) {
      var tz = 0.12 + ti * 0.14;
      [-1, 1].forEach(function (side) {
        var tooth = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.09, 5), boneMat);
        tooth.rotation.x = Math.PI;
        tooth.position.set(side * torsoRad * 0.30, -0.06, tz);
        headGroup.add(tooth);
      });
    }

    // Glowing amber predator eyes
    [-1, 1].forEach(function (side) {
      var eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat);
      eye.position.set(side * torsoRad * 0.39, 0.16, 0.16);
      headGroup.add(eye);
    });

    // Species-specific signature anatomy
    if (type === 'dilo') {
      // Twin colorful head crests
      [-0.12, 0.12].forEach(function (cx) {
        var crest = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.48), crestMat);
        crest.position.set(cx, 0.30, 0.22);
        crest.rotation.z = cx > 0 ? -0.18 : 0.18;
        headGroup.add(crest);
      });
    } else if (type === 'carno') {
      // Iconic Carnotaurus bull horns over eyes
      [-0.22, 0.22].forEach(function (hx) {
        var horn = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.36, 7), boneMat);
        horn.position.set(hx, 0.32, 0.08);
        horn.rotation.z = hx > 0 ? -0.55 : 0.55;
        horn.rotation.x = 0.25;
        headGroup.add(horn);
      });
    } else if (type === 'trike') {
      // Armored neck frill + 3 horns
      var frill = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.58, 0.14, 12), mat);
      frill.rotation.x = Math.PI / 2 - 0.32;
      frill.position.set(0, 0.36, -0.16);
      frill.castShadow = true;
      headGroup.add(frill);

      [-0.26, 0.26].forEach(function (hx) {
        var browHorn = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.85, 8), boneMat);
        browHorn.rotation.x = Math.PI / 2 - 0.2;
        browHorn.position.set(hx, 0.28, 0.62);
        headGroup.add(browHorn);
      });
      var noseHorn = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.38, 7), boneMat);
      noseHorn.rotation.x = Math.PI / 2 - 0.5;
      noseHorn.position.set(0, 0.24, 0.72);
      headGroup.add(noseHorn);
    }

    // Articulated multi-segment tail (-Z)
    var tail1 = new THREE.Group();
    tail1.position.set(0, 0.06, -torsoLen * 0.48);
    bodyGroup.add(tail1);
    var tSeg1 = new THREE.Mesh(new THREE.ConeGeometry(torsoRad * 0.52, 1.35, 10), mat);
    tSeg1.rotation.x = -Math.PI / 2;
    tSeg1.position.z = -0.64;
    tSeg1.castShadow = true;
    tail1.add(tSeg1);

    var tail2 = new THREE.Group();
    tail2.position.set(0, 0, -1.22);
    tail1.add(tail2);
    var tSeg2 = new THREE.Mesh(new THREE.ConeGeometry(torsoRad * 0.26, 1.15, 8), mat);
    tSeg2.rotation.x = -Math.PI / 2;
    tSeg2.position.z = -0.55;
    tail2.add(tSeg2);

    // Legs (2 powerful hind legs, plus front legs for Trike or clawed arms for theropods)
    function buildLeg(isFront) {
      var hip = new THREE.Group();
      var thighLen = isFront ? 0.65 : 0.76;
      var shinLen = isFront ? 0.55 : 0.68;
      var thigh = new THREE.Mesh(new THREE.CylinderGeometry(torsoRad * 0.34, torsoRad * 0.24, thighLen, 9), mat);
      thigh.position.y = -thighLen * 0.45;
      thigh.castShadow = true;
      hip.add(thigh);

      var knee = new THREE.Group();
      knee.position.y = -thighLen * 0.85;
      hip.add(knee);

      var shin = new THREE.Mesh(new THREE.CylinderGeometry(torsoRad * 0.22, torsoRad * 0.16, shinLen, 8), mat);
      shin.position.y = -shinLen * 0.45;
      shin.castShadow = true;
      knee.add(shin);

      var foot = new THREE.Mesh(new THREE.BoxGeometry(torsoRad * 0.42, 0.14, torsoRad * 0.68), mat);
      foot.position.set(0, -shinLen * 0.9, 0.12);
      knee.add(foot);

      return { hip: hip, knee: knee };
    }

    var legL = buildLeg(false);
    legL.hip.position.set(-torsoRad * 0.78, -0.05, isQuad ? -0.55 : -0.05);
    bodyGroup.add(legL.hip);

    var legR = buildLeg(false);
    legR.hip.position.set(torsoRad * 0.78, -0.05, isQuad ? -0.55 : -0.05);
    bodyGroup.add(legR.hip);

    var frontL = null;
    var frontR = null;
    if (isQuad) {
      frontL = buildLeg(true);
      frontL.hip.position.set(-torsoRad * 0.82, -0.1, 0.65);
      bodyGroup.add(frontL.hip);

      frontR = buildLeg(true);
      frontR.hip.position.set(torsoRad * 0.82, -0.1, 0.65);
      bodyGroup.add(frontR.hip);
    } else {
      // Theropod forearms
      var armLen = type === 'trex' ? 0.26 : 0.46;
      [-1, 1].forEach(function (side) {
        var arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, armLen, 6), mat);
        arm.position.set(side * torsoRad * 0.62, -0.14, 0.48);
        arm.rotation.x = 0.8;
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
    var swing = Math.sin(ph) * 0.72;
    var swingOpp = Math.sin(ph + Math.PI) * 0.72;

    // Leg stride + knee bend
    u.legL.hip.rotation.x = swing;
    u.legL.knee.rotation.x = Math.max(0, -Math.cos(ph)) * 0.65;
    u.legR.hip.rotation.x = swingOpp;
    u.legR.knee.rotation.x = Math.max(0, -Math.cos(ph + Math.PI)) * 0.65;

    if (u.isQuad && u.frontL && u.frontR) {
      u.frontL.hip.rotation.x = swingOpp * 0.85;
      u.frontR.hip.rotation.x = swing * 0.85;
    }

    // Dynamic torso gallop bob & lunge lean
    var lungeBoost = dino.lungeTimer > 0 ? Math.sin((dino.lungeTimer / 0.35) * Math.PI) : 0;
    u.bodyGroup.position.y = (u.isQuad ? 1.05 : 1.18) + Math.abs(Math.sin(ph)) * 0.16 + lungeBoost * 0.25;
    u.bodyGroup.rotation.x = Math.sin(ph * 2) * 0.05 + lungeBoost * 0.28;
    u.bodyGroup.rotation.z = Math.sin(ph) * 0.06;

    // Neck & snarling jaw
    u.neckPivot.rotation.x = -0.06 + Math.sin(ph * 2 + 0.5) * 0.06 + lungeBoost * 0.22;
    u.jawPivot.rotation.x = 0.12 + Math.abs(Math.sin(time * 4.5 + dino.id)) * 0.22 + lungeBoost * 0.55;

    // Counter-balancing tail wave
    u.tail1.rotation.y = Math.sin(ph) * 0.22;
    u.tail2.rotation.y = Math.sin(ph - 0.8) * 0.32;

    // Hit flash feedback
    if (dino.hitFlash > 0) {
      u.mat.emissive.setHex(0xaa5522);
      u.mat.emissiveIntensity = 0.85;
    } else if (dino.stunTimer > 0) {
      u.mat.emissive.setHex(0x665522);
      u.mat.emissiveIntensity = 0.35;
    } else {
      u.mat.emissive.setHex(0x000000);
      u.mat.emissiveIntensity = 0;
    }
  }

  // Build biome-specific scrolling terrain mesh + realistic roadside scenery props
  function createEnvironment(THREE, scene, engine, biomeId) {
    var palette = {
      forest: {
        sky: 0x7a96a3,
        fog: 0x8ea3a6,
        fogDensity: 0.0115,
        sunColor: 0xfff0d4,
        sunInt: 1.35,
        hemiSky: 0x9ec0cc,
        hemiGround: 0x3b3d2b,
        roadCol: new THREE.Color(0x6c5842),
        rutCol: new THREE.Color(0x473828),
        sideCol: new THREE.Color(0x374c2d),
      },
      canyon: {
        sky: 0xd99f6c,
        fog: 0xd89d6b,
        fogDensity: 0.0098,
        sunColor: 0xffe4b5,
        sunInt: 1.55,
        hemiSky: 0xf4c28e,
        hemiGround: 0x6b3d24,
        roadCol: new THREE.Color(0xb47348),
        rutCol: new THREE.Color(0x824c2a),
        sideCol: new THREE.Color(0x9a4d2c),
      },
      volcanic: {
        sky: 0x2d2328,
        fog: 0x382828,
        fogDensity: 0.0125,
        sunColor: 0xffa06a,
        sunInt: 1.2,
        hemiSky: 0x6b4b4c,
        hemiGround: 0x261d1e,
        roadCol: new THREE.Color(0x4a4345),
        rutCol: new THREE.Color(0x282426),
        sideCol: new THREE.Color(0x2f282a),
      },
    }[biomeId] || {
      sky: 0x7a96a3,
      fog: 0x8ea3a6,
      fogDensity: 0.0115,
      sunColor: 0xfff0d4,
      sunInt: 1.35,
      hemiSky: 0x9ec0cc,
      hemiGround: 0x3b3d2b,
      roadCol: new THREE.Color(0x6c5842),
      rutCol: new THREE.Color(0x473828),
      sideCol: new THREE.Color(0x374c2d),
    };

    scene.background = new THREE.Color(palette.sky);
    scene.fog = new THREE.FogExp2(palette.fog, palette.fogDensity);

    var hemi = new THREE.HemisphereLight(palette.hemiSky, palette.hemiGround, 0.85);
    scene.add(hemi);

    var sun = new THREE.DirectionalLight(palette.sunColor, palette.sunInt);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 140;
    sun.shadow.camera.left = -45;
    sun.shadow.camera.right = 45;
    sun.shadow.camera.top = 45;
    sun.shadow.camera.bottom = -45;
    scene.add(sun);
    scene.add(sun.target);

    // High-res deformable scrolling terrain mesh
    var segX = 64;
    var segZ = 72;
    var sizeX = 112;
    var sizeZ = 140;
    var geom = new THREE.PlaneGeometry(sizeX, sizeZ, segX, segZ);
    geom.rotateX(-Math.PI / 2);

    var posAttr = geom.attributes.position;
    var colors = new Float32Array(posAttr.count * 3);
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    var terrainMat = new THREE.MeshStandardMaterial({
      map: createTerrainTexture(THREE, biomeId),
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.04,
    });
    var terrainMesh = new THREE.Mesh(geom, terrainMat);
    terrainMesh.receiveShadow = true;
    scene.add(terrainMesh);

    var tmpCol = new THREE.Color();
    var biomeDef = engine.BIOMES[biomeId] || engine.BIOMES.forest;

    function updateTerrain(truckX, truckZ) {
      // Snap terrain grid to 2m steps to eliminate vertex swimming
      var snapX = Math.round(truckX / 2) * 2;
      var snapZ = Math.round((truckZ - 28) / 2) * 2; // extend further behind truck where player looks!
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

      // Move sun with truck so shadows stay crisp around the action
      sun.position.set(truckX + 26, 38, truckZ - 14);
      sun.target.position.set(truckX, 0, truckZ - 18);
      sun.target.updateMatrixWorld();
    }

    // --- Pooled Roadside Scenery Props (Trees / Canyon Rocks / Volcanic Spires) ---
    var props = [];
    var trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3526, roughness: 0.92 });
    var pineMat1 = new THREE.MeshStandardMaterial({ color: 0x223b26, roughness: 0.85 });
    var pineMat2 = new THREE.MeshStandardMaterial({ color: 0x2c4a30, roughness: 0.85 });
    var rockMat = new THREE.MeshStandardMaterial({
      color: biomeId === 'canyon' ? 0x994a29 : biomeId === 'volcanic' ? 0x2d292d : 0x5d625d,
      roughness: 0.9,
      flatShading: true,
    });
    var lavaMat = new THREE.MeshBasicMaterial({ color: 0xff5a1f });

    function createProp(seedIdx) {
      var p = new THREE.Group();
      var isRock = seedIdx % 3 === 0;

      if (biomeId === 'forest' && !isRock) {
        var h = 7.5 + (seedIdx % 5) * 1.9;
        var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.42, h * 0.45, 7), trunkMat);
        trunk.position.y = h * 0.22;
        trunk.castShadow = true;
        p.add(trunk);

        for (var tier = 0; tier < 3; tier++) {
          var cone = new THREE.Mesh(
            new THREE.ConeGeometry(2.4 - tier * 0.52, h * 0.36, 8),
            tier % 2 === 0 ? pineMat1 : pineMat2
          );
          cone.position.y = h * (0.42 + tier * 0.21);
          cone.castShadow = true;
          p.add(cone);
        }
      } else if (biomeId === 'canyon') {
        var rw = 2.2 + (seedIdx % 4) * 1.4;
        var rh = isRock ? (1.8 + (seedIdx % 3) * 0.9) : (5.5 + (seedIdx % 5) * 2.2);
        var mesa = new THREE.Mesh(new THREE.CylinderGeometry(rw * 0.65, rw, rh, 7), rockMat);
        mesa.position.y = rh * 0.46;
        mesa.castShadow = true;
        mesa.receiveShadow = true;
        p.add(mesa);
      } else if (biomeId === 'volcanic') {
        var sh = 3.5 + (seedIdx % 5) * 2.1;
        var spire = new THREE.Mesh(new THREE.ConeGeometry(1.4 + (seedIdx % 3) * 0.7, sh, 6), rockMat);
        spire.position.y = sh * 0.46;
        spire.castShadow = true;
        p.add(spire);
        if (seedIdx % 4 === 0) {
          var glow = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.6), lavaMat);
          glow.rotation.x = -Math.PI / 2;
          glow.position.y = 0.08;
          p.add(glow);
        }
      } else {
        // Forest mossy boulder
        var bRad = 1.0 + (seedIdx % 3) * 0.65;
        var rock = new THREE.Mesh(new THREE.DodecahedronGeometry(bRad, 0), rockMat);
        rock.scale.set(1.2, 0.75, 1.0);
        rock.position.y = bRad * 0.4;
        rock.castShadow = true;
        p.add(rock);
      }

      scene.add(p);
      return { mesh: p, z: 0, side: seedIdx % 2 === 0 ? 1 : -1, offset: 2.2 + ((seedIdx * 17) % 24) };
    }

    var PROP_COUNT = 84;
    for (var i = 0; i < PROP_COUNT; i++) {
      var pr = createProp(i);
      pr.z = -95 + i * 2.2;
      props.push(pr);
    }

    function placeProp(pr) {
      var cx = engine.roadCenterX(pr.z, biomeId);
      var wx = cx + pr.side * (biomeDef.roadHalfWidth + pr.offset);
      var wy = engine.terrainHeight(wx, pr.z, biomeId);
      pr.mesh.position.set(wx, wy - 0.15, pr.z);
    }

    for (var j = 0; j < props.length; j++) placeProp(props[j]);

    function updateProps(truckZ) {
      var minZ = truckZ - 102;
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
