(function (root) {
  'use strict';

  var BIOMES = {
    forest: {
      id: 'forest',
      name: 'Misty Pine Forest',
      roadHalfWidth: 5.4,
      curveAmp1: 11.5,
      curveFreq1: 0.015,
      curveAmp2: 5.2,
      curveFreq2: 0.037,
      hillAmp: 2.3,
      hillFreq: 0.019,
      roughness: 0.24,
      rutDepth: 0.22,
      bankHeight: 4.5,
    },
    canyon: {
      id: 'canyon',
      name: 'Dusty Badlands Canyon',
      roadHalfWidth: 5.8,
      curveAmp1: 14.0,
      curveFreq1: 0.013,
      curveAmp2: 6.4,
      curveFreq2: 0.031,
      hillAmp: 2.8,
      hillFreq: 0.016,
      roughness: 0.30,
      rutDepth: 0.26,
      bankHeight: 7.5,
    },
    volcanic: {
      id: 'volcanic',
      name: 'Volcanic Ash Valley',
      roadHalfWidth: 5.2,
      curveAmp1: 13.0,
      curveFreq1: 0.017,
      curveFreq2: 0.041,
      curveAmp2: 5.8,
      hillAmp: 3.1,
      hillFreq: 0.022,
      roughness: 0.35,
      rutDepth: 0.30,
      bankHeight: 6.5,
    },
  };

  var SPECIES = {
    raptor: {
      id: 'raptor',
      name: 'Velociraptor',
      hp: 48,
      speed: 24.5,
      radius: 1.15,
      height: 1.9,
      headOffsetY: 1.55,
      headRadius: 0.55,
      damage: 9,
      score: 100,
      weaveAmp: 2.4,
      weaveFreq: 2.1,
      attackRange: 4.2,
      attackCooldown: 1.35,
      frontArmor: 1.0,
      scale: 1.0,
      boss: false,
    },
    dilo: {
      id: 'dilo',
      name: 'Dilophosaurus',
      hp: 72,
      speed: 22.8,
      radius: 1.3,
      height: 2.25,
      headOffsetY: 1.9,
      headRadius: 0.62,
      damage: 11,
      score: 140,
      weaveAmp: 3.2,
      weaveFreq: 1.6,
      attackRange: 5.0,
      attackCooldown: 1.6,
      frontArmor: 1.0,
      scale: 1.12,
      boss: false,
    },
    trike: {
      id: 'trike',
      name: 'Triceratops',
      hp: 195,
      speed: 20.6,
      radius: 1.95,
      height: 2.75,
      headOffsetY: 1.75,
      headRadius: 0.95,
      damage: 19,
      score: 260,
      weaveAmp: 1.1,
      weaveFreq: 0.9,
      attackRange: 5.2,
      attackCooldown: 2.1,
      frontArmor: 0.65,
      scale: 1.35,
      boss: false,
    },
    carno: {
      id: 'carno',
      name: 'Carnotaurus',
      hp: 240,
      speed: 23.6,
      radius: 1.85,
      height: 3.3,
      headOffsetY: 2.75,
      headRadius: 0.85,
      damage: 22,
      score: 350,
      weaveAmp: 1.5,
      weaveFreq: 1.3,
      attackRange: 5.5,
      attackCooldown: 1.8,
      frontArmor: 0.85,
      scale: 1.48,
      boss: false,
    },
    trex: {
      id: 'trex',
      name: 'Tyrannosaurus Rex',
      hp: 680,
      speed: 22.4,
      radius: 2.7,
      height: 4.9,
      headOffsetY: 4.15,
      headRadius: 1.25,
      damage: 30,
      score: 1000,
      weaveAmp: 1.0,
      weaveFreq: 0.7,
      attackRange: 6.8,
      attackCooldown: 2.25,
      frontArmor: 0.88,
      scale: 2.0,
      boss: true,
    },
  };

  var LEVELS = [
    {
      id: 1,
      name: 'Timberline Run',
      biome: 'forest',
      subtitle: 'Outrun the raptor pack through misty redwoods',
      truckSpeed: 18.5,
      waves: [
        { label: 'Wave 1: Scout Pack', spawns: [{ type: 'raptor', count: 5, interval: 1.1 }] },
        { label: 'Wave 2: Flankers', spawns: [{ type: 'raptor', count: 5, interval: 0.95 }, { type: 'dilo', count: 3, interval: 1.4 }] },
        { label: 'Wave 3: Forest Ambush', spawns: [{ type: 'raptor', count: 7, interval: 0.8 }, { type: 'dilo', count: 4, interval: 1.2 }] },
      ],
    },
    {
      id: 2,
      name: 'Redwood Ambush',
      biome: 'forest',
      subtitle: 'Hold the tailgate against a horned Carnotaurus',
      truckSpeed: 19.2,
      waves: [
        { label: 'Wave 1: Trail Runners', spawns: [{ type: 'raptor', count: 6, interval: 0.9 }, { type: 'dilo', count: 3, interval: 1.3 }] },
        { label: 'Wave 2: Heavy Pursuit', spawns: [{ type: 'dilo', count: 5, interval: 1.0 }, { type: 'trike', count: 2, interval: 2.4 }] },
        { label: 'Wave 3: Horned Hunter', spawns: [{ type: 'carno', count: 1, interval: 0.5 }, { type: 'raptor', count: 6, interval: 0.85 }] },
      ],
    },
    {
      id: 3,
      name: 'Redrock Gorge',
      biome: 'canyon',
      subtitle: 'Weave through canyon ruts ahead of armored chargers',
      truckSpeed: 20.0,
      waves: [
        { label: 'Wave 1: Canyon Pack', spawns: [{ type: 'raptor', count: 6, interval: 0.85 }, { type: 'dilo', count: 4, interval: 1.1 }] },
        { label: 'Wave 2: Armored Charge', spawns: [{ type: 'trike', count: 3, interval: 2.0 }, { type: 'raptor', count: 5, interval: 0.9 }] },
        { label: 'Wave 3: Dust Storm', spawns: [{ type: 'carno', count: 1, interval: 1.0 }, { type: 'trike', count: 2, interval: 2.2 }, { type: 'dilo', count: 4, interval: 1.0 }] },
      ],
    },
    {
      id: 4,
      name: 'Canyon Stampede',
      biome: 'canyon',
      subtitle: 'Survive a full badlands stampede at high speed',
      truckSpeed: 20.6,
      waves: [
        { label: 'Wave 1: Badlands Rush', spawns: [{ type: 'raptor', count: 8, interval: 0.7 }, { type: 'dilo', count: 4, interval: 1.1 }] },
        { label: 'Wave 2: Horned Wall', spawns: [{ type: 'trike', count: 4, interval: 1.8 }, { type: 'raptor', count: 5, interval: 0.9 }] },
        { label: 'Wave 3: Twin Brutes', spawns: [{ type: 'carno', count: 2, interval: 2.6 }, { type: 'dilo', count: 5, interval: 0.95 }] },
        { label: 'Wave 4: Stampede Climax', spawns: [{ type: 'carno', count: 2, interval: 2.2 }, { type: 'trike', count: 2, interval: 2.0 }, { type: 'raptor', count: 6, interval: 0.75 }] },
      ],
    },
    {
      id: 5,
      name: 'Ashen Ridge',
      biome: 'volcanic',
      subtitle: 'Navigate rough volcanic basalt under relentless attack',
      truckSpeed: 21.0,
      waves: [
        { label: 'Wave 1: Ash Stalkers', spawns: [{ type: 'raptor', count: 8, interval: 0.68 }, { type: 'dilo', count: 5, interval: 1.0 }] },
        { label: 'Wave 2: Basalt Breakers', spawns: [{ type: 'trike', count: 3, interval: 1.8 }, { type: 'carno', count: 2, interval: 2.2 }] },
        { label: 'Wave 3: Fireline Assault', spawns: [{ type: 'carno', count: 2, interval: 2.0 }, { type: 'dilo', count: 6, interval: 0.85 }, { type: 'raptor', count: 6, interval: 0.7 }] },
      ],
    },
    {
      id: 6,
      name: 'Apex Escape',
      biome: 'volcanic',
      subtitle: 'Outrun and defeat the colossal Tyrannosaurus Rex',
      truckSpeed: 21.4,
      waves: [
        { label: 'Wave 1: Vanguard', spawns: [{ type: 'raptor', count: 8, interval: 0.65 }, { type: 'dilo', count: 5, interval: 0.95 }] },
        { label: 'Wave 2: Heavy Escort', spawns: [{ type: 'trike', count: 3, interval: 1.7 }, { type: 'carno', count: 2, interval: 2.1 }] },
        { label: 'Wave 3: APEX PREDATOR', spawns: [{ type: 'trex', count: 1, interval: 0.5 }, { type: 'raptor', count: 6, interval: 1.1 }, { type: 'dilo', count: 3, interval: 1.6 }] },
      ],
    },
  ];

  // Deterministic PRNG (Mulberry32)
  function createRng(seed) {
    var s = (seed >>> 0) || 1337;
    return function () {
      s = (s + 0x6d2b79f5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function roadCenterX(z, biomeId) {
    var b = BIOMES[biomeId] || BIOMES.forest;
    return (
      Math.sin(z * b.curveFreq1) * b.curveAmp1 +
      Math.sin(z * b.curveFreq2 + 1.35) * b.curveAmp2
    );
  }

  function roadSlopeX(z, biomeId) {
    var b = BIOMES[biomeId] || BIOMES.forest;
    return (
      Math.cos(z * b.curveFreq1) * b.curveAmp1 * b.curveFreq1 +
      Math.cos(z * b.curveFreq2 + 1.35) * b.curveAmp2 * b.curveFreq2
    );
  }

  // Deterministic localized bumps/rocks/dips on the road for realistic independent wheel articulation
  function roadMicroHeight(x, z, biomeId) {
    var b = BIOMES[biomeId] || BIOMES.forest;
    var r = b.roughness;
    // Asymmetric left/right washboard & root/rock bumps so FL/FR/RL/RR articulate independently
    var washboard = Math.sin(z * 0.72 + x * 0.25) * 0.08 * (r / 0.24);
    var crossBump = Math.sin(z * 0.29 + Math.sin(x * 0.62) * 1.4) * 0.19 * (r / 0.24);
    var rockLump = Math.sin(x * 0.95 + z * 0.18) * Math.cos(z * 0.43 - x * 0.45) * 0.16 * (r / 0.24);
    // Occasional bigger whoops / dips along the trail
    var whoop = Math.sin(z * 0.115) * Math.sin(z * 0.053 + 0.7) * 0.42;
    return washboard + crossBump + rockLump + whoop;
  }

  function terrainHeight(x, z, biomeId) {
    var b = BIOMES[biomeId] || BIOMES.forest;
    var cx = roadCenterX(z, biomeId);
    var dist = Math.abs(x - cx);
    var hw = b.roadHalfWidth;

    // Macro rolling hills
    var baseHill =
      Math.sin(z * b.hillFreq) * b.hillAmp +
      Math.cos(z * b.hillFreq * 0.47 + 0.8) * (b.hillAmp * 0.55);

    // Subtle road crown & twin wheel ruts
    var rut1 = Math.exp(-Math.pow((x - cx - 1.15) / 0.65, 2));
    var rut2 = Math.exp(-Math.pow((x - cx + 1.15) / 0.65, 2));
    var ruts = -(rut1 + rut2) * b.rutDepth;
    var crown = Math.exp(-Math.pow((x - cx) / 2.2, 2)) * 0.14;

    var micro = roadMicroHeight(x, z, biomeId);

    // Embankment rising outside the trail
    var bank = 0;
    if (dist > hw) {
      var over = dist - hw;
      var t = clamp(over / 16, 0, 1);
      var smooth = t * t * (3 - 2 * t);
      var ridge = (Math.sin(z * 0.08 + x * 0.14) * 0.5 + 0.5) * 1.8;
      bank = smooth * (b.bankHeight + ridge) + Math.sin(x * 0.25 + z * 0.17) * 0.45 * t;
    }

    return baseHill + crown + ruts + micro + bank;
  }

  function starsForRun(hp, maxHp, passed) {
    if (!passed) return 0;
    var frac = hp / Math.max(1, maxHp);
    if (frac >= 0.75) return 3;
    if (frac >= 0.4) return 2;
    return 1;
  }

  function generateEndlessWave(waveNum) {
    var raptors = 4 + Math.min(10, Math.floor(waveNum * 1.3));
    var dilos = waveNum >= 2 ? 2 + Math.min(6, Math.floor(waveNum * 0.8)) : 0;
    var trikes = waveNum >= 3 ? Math.min(4, Math.floor((waveNum - 1) / 2)) : 0;
    var carnos = waveNum >= 4 ? Math.min(3, Math.floor((waveNum - 2) / 2)) : 0;
    var hasBoss = waveNum % 5 === 0;
    var spawns = [];
    if (hasBoss) {
      spawns.push({ type: 'trex', count: 1, interval: 0.5 });
    }
    if (raptors > 0) spawns.push({ type: 'raptor', count: raptors, interval: Math.max(0.45, 1.0 - waveNum * 0.04) });
    if (dilos > 0) spawns.push({ type: 'dilo', count: dilos, interval: Math.max(0.65, 1.25 - waveNum * 0.04) });
    if (trikes > 0) spawns.push({ type: 'trike', count: trikes, interval: 1.9 });
    if (carnos > 0) spawns.push({ type: 'carno', count: carnos, interval: 2.1 });
    return {
      label: hasBoss ? 'Wave ' + waveNum + ': APEX BOSS' : 'Wave ' + waveNum,
      spawns: spawns,
    };
  }

  // Wheel offsets in truck local space: x = right/left, z = front(+)/rear(-)
  var WHEEL_OFFSETS = [
    { name: 'FL', x: -1.12, z: 1.85, front: true },
    { name: 'FR', x: 1.12, z: 1.85, front: true },
    { name: 'RL', x: -1.12, z: -1.75, front: false },
    { name: 'RR', x: 1.12, z: -1.75, front: false },
  ];

  function createGame(opts) {
    opts = opts || {};
    var endless = !!opts.endless;
    var levelIdx = clamp((opts.level || 1) - 1, 0, LEVELS.length - 1);
    var levelDef = LEVELS[levelIdx];
    var biomeId = opts.biome && BIOMES[opts.biome] ? opts.biome : levelDef.biome;
    var twoPlayer = !!opts.twoPlayer;
    var rng = createRng(opts.seed || (levelIdx + 1) * 7919);

    var startZ = 0;
    var startX = roadCenterX(startZ, biomeId);
    var startY = terrainHeight(startX, startZ, biomeId) + 0.92;
    var startYaw = Math.atan(roadSlopeX(startZ, biomeId));

    var baseSpeed = endless ? 19.6 : levelDef.truckSpeed;

    var state = {
      phase: 'playing', // 'playing' | 'won' | 'lost'
      level: levelDef.id,
      levelName: endless ? 'Endless Survival' : levelDef.name,
      biome: biomeId,
      endless: endless,
      twoPlayer: twoPlayer,
      time: 0,
      score: 0,
      kills: 0,
      shotsFired: 0,
      shotsHit: 0,
      headshots: 0,
      grenadesThrown: 0,
      combo: 0,
      comboTimer: 0,

      // Wave progression
      waveIndex: 0,
      totalWaves: endless ? 999 : levelDef.waves.length,
      waveLabel: '',
      waveClearTimer: 0,
      spawnQueue: [],

      // Truck chassis & 4-wheel suspension physics
      truck: {
        x: startX,
        y: startY,
        z: startZ,
        vx: Math.sin(startYaw) * baseSpeed,
        vy: 0,
        vz: Math.cos(startYaw) * baseSpeed,
        speed: baseSpeed,
        targetSpeed: baseSpeed,
        yaw: startYaw,
        yawRate: 0,
        steerAngle: 0,
        pitch: 0,
        pitchVel: 0,
        roll: 0,
        rollVel: 0,
        wheelDrop: [0, 0, 0, 0], // suspension compression relative to rest
        wheelGroundY: [startY - 0.92, startY - 0.92, startY - 0.92, startY - 0.92],
        wheelSpin: 0,
        braking: false,
        boosting: false,
        hp: 100,
        maxHp: 100,
        damageFlash: 0,
      },

      // Secondary truck bed & gunner platform dynamics (leaf-spring rear flex + camera/bed jolt)
      bed: {
        heave: 0,
        heaveVel: 0,
        pitch: 0,
        pitchVel: 0,
        roll: 0,
        rollVel: 0,
        shake: 0,
        recoil: 0,
        lastRearComp: 0,
      },

      // Gunner weapons
      weapon: {
        ammo: 30,
        maxAmmo: 30,
        reloading: false,
        reloadTimer: 0,
        reloadDuration: 1.35,
        fireCooldown: 0,
        fireInterval: 0.115,
        muzzleFlash: 0,
        grenades: 4,
        maxGrenades: 6,
        grenadeRecharge: 0,
        grenadeRechargeTime: 11.5,
        grenadeCooldown: 0,
      },

      dinos: [],
      bullets: [],
      grenades: [],
      acidSpits: [],
      explosions: [],
      events: [],
      nextId: 1,
    };

    function pushEvent(type, data) {
      var ev = { type: type };
      if (data) {
        for (var k in data) {
          if (Object.prototype.hasOwnProperty.call(data, k)) ev[k] = data[k];
        }
      }
      state.events.push(ev);
    }

    function loadWave(idx) {
      var wDef = endless ? generateEndlessWave(idx + 1) : levelDef.waves[idx];
      if (!wDef) return;
      state.waveIndex = idx;
      state.waveLabel = wDef.label;
      state.spawnQueue = [];
      var cursor = 0.8;
      for (var i = 0; i < wDef.spawns.length; i++) {
        var g = wDef.spawns[i];
        for (var c = 0; c < g.count; c++) {
          state.spawnQueue.push({
            type: g.type,
            delay: cursor + c * g.interval + rng() * 0.25,
          });
        }
        cursor += 0.7;
      }
      // Sort spawn queue by delay
      state.spawnQueue.sort(function (a, b) {
        return a.delay - b.delay;
      });
      pushEvent('wave_start', { wave: idx + 1, label: wDef.label });
    }

    loadWave(0);

    function spawnDino(type) {
      var sp = SPECIES[type] || SPECIES.raptor;
      var distBehind = 46 + rng() * 18;
      var dz = state.truck.z - distBehind;
      var cx = roadCenterX(dz, state.biome);
      var laneOffset = (rng() - 0.5) * 9.0;
      var dx = cx + laneOffset;
      var dy = terrainHeight(dx, dz, state.biome);
      var hpScale = endless ? 1 + state.waveIndex * 0.08 : 1.0;

      var dino = {
        id: state.nextId++,
        type: sp.id,
        name: sp.name,
        x: dx,
        y: dy,
        z: dz,
        vx: 0,
        vy: 0,
        vz: sp.speed,
        yaw: 0,
        hp: Math.round(sp.hp * hpScale),
        maxHp: Math.round(sp.hp * hpScale),
        speed: sp.speed * (0.94 + rng() * 0.12),
        radius: sp.radius,
        height: sp.height,
        headOffsetY: sp.headOffsetY,
        headRadius: sp.headRadius,
        damage: sp.damage,
        score: sp.score,
        scale: sp.scale,
        boss: sp.boss,
        frontArmor: sp.frontArmor,
        weaveAmp: sp.weaveAmp,
        weaveFreq: sp.weaveFreq,
        weavePhase: rng() * Math.PI * 2,
        lanePref: (rng() - 0.5) * 3.4,
        attackRange: sp.attackRange,
        attackCooldown: 0.6 + rng() * 0.5,
        attackInterval: sp.attackCooldown,
        lungeTimer: 0,
        hitFlash: 0,
        stridePhase: rng() * Math.PI * 2,
        stunTimer: 0,
        state: 'chasing', // 'chasing' | 'defeated'
        defeatTimer: 0,
        tumbleRotX: 0,
        tumbleRotZ: 0,
      };
      state.dinos.push(dino);
      if (sp.boss) {
        pushEvent('boss_spawn', { id: dino.id, name: dino.name });
      }
      return dino;
    }

    function getGunnerWorldPos() {
      var t = state.truck;
      var b = state.bed;
      var sinY = Math.sin(t.yaw);
      var cosY = Math.cos(t.yaw);
      // Gunner stands/sits in the pickup bed behind the cab (local z = -1.25, y = 1.65)
      var localZ = -1.25;
      var localY = 1.65 + b.heave;
      // Pitch tilts rear bed vertically
      var pitchLift = -Math.sin(t.pitch + b.pitch) * localZ;
      var rollShift = Math.sin(t.roll + b.roll) * localY * 0.45;
      return {
        x: t.x + sinY * localZ + cosY * rollShift,
        y: t.y + localY + pitchLift,
        z: t.z + cosY * localZ - sinY * rollShift,
      };
    }

    function fireBullet(dirX, dirY, dirZ) {
      if (state.phase !== 'playing') return false;
      var w = state.weapon;
      if (w.reloading || w.fireCooldown > 0) return false;
      if (w.ammo <= 0) {
        startReload();
        return false;
      }

      var len = Math.sqrt(dirX * dirX + dirY * dirY + dirZ * dirZ) || 1;
      dirX /= len;
      dirY /= len;
      dirZ /= len;

      var origin = getGunnerWorldPos();
      var muzzleSpeed = 135;
      var bullet = {
        id: state.nextId++,
        x: origin.x + dirX * 1.1,
        y: origin.y + dirY * 1.1 - 0.12,
        z: origin.z + dirZ * 1.1,
        prevX: origin.x,
        prevY: origin.y - 0.12,
        prevZ: origin.z,
        vx: dirX * muzzleSpeed,
        vy: dirY * muzzleSpeed,
        vz: dirZ * muzzleSpeed,
        damage: 24,
        life: 1.2,
      };
      state.bullets.push(bullet);
      w.ammo--;
      w.fireCooldown = w.fireInterval;
      w.muzzleFlash = 0.06;
      state.shotsFired++;

      // Subtle tactile weapon recoil onto bed mount
      state.bed.recoil = Math.min(1, state.bed.recoil + 0.35);
      state.bed.pitchVel += 0.18;

      pushEvent('shoot', { x: bullet.x, y: bullet.y, z: bullet.z });

      if (w.ammo === 0) {
        startReload();
      }
      return true;
    }

    function startReload() {
      var w = state.weapon;
      if (w.reloading || w.ammo === w.maxAmmo) return false;
      w.reloading = true;
      w.reloadTimer = w.reloadDuration;
      pushEvent('reload_start');
      return true;
    }

    function throwGrenade(dirX, dirY, dirZ) {
      if (state.phase !== 'playing') return false;
      var w = state.weapon;
      if (w.grenades <= 0 || w.grenadeCooldown > 0) return false;

      var len = Math.sqrt(dirX * dirX + dirY * dirY + dirZ * dirZ) || 1;
      dirX /= len;
      dirY /= len;
      dirZ /= len;

      var origin = getGunnerWorldPos();
      var throwSpeed = 34;
      // Add slight upward lob so grenades arc nicely down the trail
      var g = {
        id: state.nextId++,
        x: origin.x + dirX * 0.9,
        y: origin.y + 0.15,
        z: origin.z + dirZ * 0.9,
        vx: state.truck.vx * 0.45 + dirX * throwSpeed,
        vy: Math.max(4.5, dirY * throwSpeed + 7.2),
        vz: state.truck.vz * 0.45 + dirZ * throwSpeed,
        fuse: 1.45,
        bounces: 0,
        radius: 9.5,
        damage: 165,
        spin: 0,
      };
      state.grenades.push(g);
      w.grenades--;
      w.grenadeCooldown = 0.55;
      state.grenadesThrown++;
      pushEvent('grenade_throw', { x: g.x, y: g.y, z: g.z });
      return true;
    }

    function damageDino(dino, dmg, isHeadshot, knockX, knockY, knockZ) {
      if (dino.state !== 'chasing') return;
      dino.hp -= dmg;
      dino.hitFlash = 0.14;
      if (isHeadshot) state.headshots++;

      if (dino.hp <= 0) {
        dino.hp = 0;
        dino.state = 'defeated';
        dino.defeatTimer = 1.6;
        dino.vx = knockX || (rng() - 0.5) * 8;
        dino.vy = knockY || 6.5;
        dino.vz = (knockZ !== undefined ? knockZ : -6) + state.truck.vz * 0.1;
        state.kills++;
        state.combo++;
        state.comboTimer = 4.0;
        var mult = 1 + Math.min(2.0, (state.combo - 1) * 0.15);
        state.score += Math.round(dino.score * mult);
        pushEvent('dino_defeated', {
          id: dino.id,
          type: dino.type,
          x: dino.x,
          y: dino.y,
          z: dino.z,
          boss: dino.boss,
          headshot: isHeadshot,
        });
      } else {
        pushEvent('dino_hit', {
          id: dino.id,
          x: dino.x,
          y: dino.y + dino.headOffsetY * 0.7,
          z: dino.z,
          headshot: isHeadshot,
          dmg: Math.round(dmg),
        });
      }
    }

    function detonateGrenade(g) {
      state.explosions.push({
        id: state.nextId++,
        x: g.x,
        y: g.y,
        z: g.z,
        radius: g.radius,
        age: 0,
        duration: 0.65,
      });

      var hits = 0;
      for (var i = 0; i < state.dinos.length; i++) {
        var d = state.dinos[i];
        if (d.state !== 'chasing') continue;
        var dx = d.x - g.x;
        var dy = d.y + d.height * 0.5 - g.y;
        var dz = d.z - g.z;
        var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dist <= g.radius + d.radius) {
          var falloff = clamp(1 - (dist / (g.radius + d.radius)) * 0.65, 0.35, 1.0);
          var invD = dist > 0.01 ? 1 / dist : 1;
          var impulse = 14 * falloff;
          d.stunTimer = Math.max(d.stunTimer, d.boss ? 0.4 : 0.95);
          d.z -= 3.2 * falloff;
          damageDino(
            d,
            g.damage * falloff,
            false,
            dx * invD * impulse,
            7.5 + 4 * falloff,
            dz * invD * impulse - 6
          );
          hits++;
        }
      }

      // Shockwave shakes the truck suspension if nearby!
      var tx = state.truck.x - g.x;
      var tz = state.truck.z - g.z;
      var tDist = Math.sqrt(tx * tx + tz * tz);
      if (tDist < 28) {
        var shock = clamp(1 - tDist / 28, 0.15, 1.0);
        state.bed.shake = Math.min(1.2, state.bed.shake + shock * 0.85);
        state.bed.heaveVel += shock * 1.4;
        state.truck.pitchVel -= shock * 0.55;
      }

      pushEvent('grenade_explode', { x: g.x, y: g.y, z: g.z, hits: hits });
    }

    function updateTruckPhysics(dt, driverInput) {
      var t = state.truck;
      var b = state.bed;
      var biome = BIOMES[state.biome] || BIOMES.forest;

      var steerCmd = 0;
      var throttleCmd = 0;

      if (state.twoPlayer && driverInput) {
        steerCmd = clamp(driverInput.steer || 0, -1, 1);
        throttleCmd = clamp(driverInput.throttle || 0, -1, 1);
      } else {
        // Auto-driver AI: look ahead along the winding trail + add subtle natural off-road weaving
        var lookZ = t.z + 14.0;
        var weaveOffset = Math.sin(state.time * 0.65) * 1.15;
        var targetX = roadCenterX(lookZ, state.biome) + weaveOffset;
        var desiredYaw = Math.atan2(targetX - t.x, 14.0);
        var yawErr = desiredYaw - t.yaw;
        steerCmd = clamp(yawErr * 2.3, -1, 1);
        // Slightly modulate speed on tight curves for realistic suspension pitch
        throttleCmd = Math.abs(steerCmd) > 0.55 ? -0.25 : 0.1;
      }

      t.braking = throttleCmd < -0.2;
      t.boosting = throttleCmd > 0.35;

      // Speed dynamics (squat on accel, dive on brake)
      var prevSpeed = t.speed;
      var minSpd = baseSpeed * 0.68;
      var maxSpd = baseSpeed * 1.28;
      t.targetSpeed = clamp(baseSpeed + throttleCmd * 5.2, minSpd, maxSpd);
      t.speed = lerp(t.speed, t.targetSpeed, Math.min(1, dt * 3.2));
      var longAccel = (t.speed - prevSpeed) / Math.max(dt, 0.001);

      // Steering & yaw dynamics
      var maxSteer = 0.48;
      t.steerAngle = lerp(t.steerAngle, steerCmd * maxSteer, Math.min(1, dt * 8.5));
      var targetYawRate = (t.speed / 3.6) * Math.tan(t.steerAngle) * 0.42;
      t.yawRate = lerp(t.yawRate, targetYawRate, Math.min(1, dt * 6.5));
      t.yaw += t.yawRate * dt;
      t.yaw = clamp(t.yaw, -0.78, 0.78);

      // Move truck forward
      t.vx = Math.sin(t.yaw) * t.speed;
      t.vz = Math.cos(t.yaw) * t.speed;
      t.x += t.vx * dt;
      t.z += t.vz * dt;

      // Keep truck within the trail + shoulders (soft guardrail bounce off embankments)
      var cx = roadCenterX(t.z, state.biome);
      var maxOff = biome.roadHalfWidth - 0.65;
      var off = t.x - cx;
      if (Math.abs(off) > maxOff) {
        var sign = off > 0 ? 1 : -1;
        t.x = cx + sign * maxOff;
        // Softly nudge yaw back toward trail
        t.yaw = lerp(t.yaw, Math.atan(roadSlopeX(t.z, state.biome)), Math.min(1, dt * 6));
        b.shake = Math.min(1.0, b.shake + 0.12);
      }

      t.wheelSpin += (t.speed / 0.48) * dt;

      // --- 4-Wheel Independent Spring-Damper Suspension ---
      var sinY = Math.sin(t.yaw);
      var cosY = Math.cos(t.yaw);
      var restLen = 0.92;
      var maxTravel = 0.48;
      var springK = 52.0;
      var damperC = 9.2;

      var totalForceY = 0;
      var torquePitch = 0;
      var torqueRoll = 0;

      for (var i = 0; i < 4; i++) {
        var wo = WHEEL_OFFSETS[i];
        var wx = t.x + cosY * wo.x + sinY * wo.z;
        var wz = t.z - sinY * wo.x + cosY * wo.z;
        var groundY = terrainHeight(wx, wz, state.biome);
        t.wheelGroundY[i] = groundY;

        // Current height of this wheel's chassis mount point
        var mountY = t.y + t.pitch * wo.z + t.roll * wo.x;
        var distToGround = mountY - groundY;
        var compression = clamp(restLen - distToGround, -0.25, maxTravel);
        var prevComp = t.wheelDrop[i];
        var compVel = (compression - prevComp) / Math.max(dt, 0.001);
        t.wheelDrop[i] = lerp(prevComp, compression, Math.min(1, dt * 26));

        var wheelForce = Math.max(-8, springK * compression + damperC * clamp(compVel, -6, 6));
        totalForceY += wheelForce;
        // Positive pitch = nose up (+z mount rises)
        torquePitch += wheelForce * wo.z * 0.24;
        // Positive roll = right side up (+x mount rises)
        torqueRoll += wheelForce * wo.x * 0.34;
      }

      // Gravity & chassis heave
      var mass = 4.2;
      var ay = (totalForceY - mass * 9.81 * 0.18) / mass - t.vy * 4.5;
      t.vy += ay * dt;
      t.y += t.vy * dt;

      // Keep chassis gracefully tethered to average ground height so it never clips or flies off
      var avgGround = (t.wheelGroundY[0] + t.wheelGroundY[1] + t.wheelGroundY[2] + t.wheelGroundY[3]) * 0.25;
      var minChassisY = avgGround + 0.56;
      var maxChassisY = avgGround + 1.48;
      if (t.y < minChassisY) {
        t.y = minChassisY;
        if (t.vy < 0) t.vy *= -0.2;
      } else if (t.y > maxChassisY) {
        t.y = maxChassisY;
        if (t.vy > 0) t.vy *= 0.2;
      }

      // Centripetal body roll in turns + accel squat / brake dive
      var lateralAccel = t.speed * t.yawRate;
      var rollFromTurn = clamp(-lateralAccel * 0.022, -0.24, 0.24);
      var pitchFromAccel = clamp(longAccel * 0.012, -0.14, 0.14);

      t.pitchVel += (torquePitch / 5.5 + (pitchFromAccel - t.pitch) * 18.0 - t.pitchVel * 6.8) * dt;
      t.pitch = clamp(t.pitch + t.pitchVel * dt, -0.26, 0.26);

      t.rollVel += (torqueRoll / 4.2 + (rollFromTurn - t.roll) * 20.0 - t.rollVel * 7.2) * dt;
      t.roll = clamp(t.roll + t.rollVel * dt, -0.28, 0.28);

      // --- Secondary Truck Bed / Leaf-Spring Dynamics ---
      // Rear wheels (RL = 2, RR = 3) directly kick the pickup bed up/down & side-to-side!
      var rearAvg = (t.wheelDrop[2] + t.wheelDrop[3]) * 0.5;
      var rearDiff = t.wheelDrop[3] - t.wheelDrop[2];
      var rearJolt = (rearAvg - b.lastRearComp) / Math.max(dt, 0.001);
      b.lastRearComp = rearAvg;

      // Secondary spring-damper for the truck bed floor & gunner seat (realistic leaf-spring bounce)
      var bedK = 36.0;
      var bedC = 5.2;
      var bumpDrive = clamp(rearJolt * 1.15, -11.0, 11.0) + rearAvg * 14.0 - clamp(ay * 0.42, -6.0, 6.0);
      var bedAccelY = -bedK * b.heave - bedC * b.heaveVel + bumpDrive;
      b.heaveVel += bedAccelY * dt;
      b.heave = clamp(b.heave + b.heaveVel * dt, -0.22, 0.26);

      b.pitchVel += (-34.0 * b.pitch - 5.4 * b.pitchVel + clamp(rearJolt * 0.28 + rearAvg * 2.2, -3.5, 3.5)) * dt;
      b.pitch = clamp(b.pitch + b.pitchVel * dt, -0.14, 0.14);

      b.rollVel += (-38.0 * b.roll - 5.8 * b.rollVel + rearDiff * 11.5) * dt;
      b.roll = clamp(b.roll + b.rollVel * dt, -0.16, 0.16);

      b.shake = Math.max(0, b.shake - dt * 1.9);
      b.recoil = Math.max(0, b.recoil - dt * 6.5);
      t.damageFlash = Math.max(0, t.damageFlash - dt * 2.8);

      // Detect big suspension hit for audio thud
      if (rearJolt > 2.4 && state.time > 0.5) {
        pushEvent('suspension_thud', { strength: clamp(rearJolt / 6, 0.2, 1.0) });
      }
    }

    function updateWeapons(dt) {
      var w = state.weapon;
      if (w.fireCooldown > 0) w.fireCooldown = Math.max(0, w.fireCooldown - dt);
      if (w.muzzleFlash > 0) w.muzzleFlash = Math.max(0, w.muzzleFlash - dt);
      if (w.grenadeCooldown > 0) w.grenadeCooldown = Math.max(0, w.grenadeCooldown - dt);

      if (w.reloading) {
        w.reloadTimer -= dt;
        if (w.reloadTimer <= 0) {
          w.reloading = false;
          w.ammo = w.maxAmmo;
          pushEvent('reload_done');
        }
      }

      if (w.grenades < w.maxGrenades) {
        w.grenadeRecharge += dt;
        if (w.grenadeRecharge >= w.grenadeRechargeTime) {
          w.grenadeRecharge = 0;
          w.grenades++;
          pushEvent('grenade_ready');
        }
      } else {
        w.grenadeRecharge = 0;
      }
    }

    function updateBullets(dt) {
      for (var i = state.bullets.length - 1; i >= 0; i--) {
        var bl = state.bullets[i];
        bl.prevX = bl.x;
        bl.prevY = bl.y;
        bl.prevZ = bl.z;
        bl.vy -= 4.5 * dt; // slight realistic bullet drop
        bl.x += bl.vx * dt;
        bl.y += bl.vy * dt;
        bl.z += bl.vz * dt;
        bl.life -= dt;

        var hit = false;
        // Check against dinosaurs (segment-sphere intersection for fast bullets)
        for (var j = 0; j < state.dinos.length; j++) {
          var d = state.dinos[j];
          if (d.state !== 'chasing') continue;

          // Head sphere
          var hx = d.x;
          var hy = d.y + d.headOffsetY;
          var hz = d.z + d.radius * 0.45;
          if (segSphereHit(bl.prevX, bl.prevY, bl.prevZ, bl.x, bl.y, bl.z, hx, hy, hz, d.headRadius + 0.25)) {
            state.shotsHit++;
            damageDino(d, bl.damage * 2.0, true, bl.vx * 0.04, 5.5, -5.0);
            hit = true;
            break;
          }

          // Body sphere
          var bx = d.x;
          var by = d.y + d.height * 0.5;
          var bz = d.z;
          if (segSphereHit(bl.prevX, bl.prevY, bl.prevZ, bl.x, bl.y, bl.z, bx, by, bz, d.radius + 0.22)) {
            state.shotsHit++;
            damageDino(d, bl.damage * d.frontArmor, false, bl.vx * 0.03, 4.5, -4.0);
            hit = true;
            break;
          }
        }

        // Ground impact
        if (!hit && bl.y <= terrainHeight(bl.x, bl.z, state.biome)) {
          pushEvent('ground_hit', { x: bl.x, y: bl.y, z: bl.z });
          hit = true;
        }

        if (hit || bl.life <= 0) {
          state.bullets.splice(i, 1);
        }
      }
    }

    function segSphereHit(x1, y1, z1, x2, y2, z2, cx, cy, cz, r) {
      var dx = x2 - x1;
      var dy = y2 - y1;
      var dz = z2 - z1;
      var lenSq = dx * dx + dy * dy + dz * dz;
      var t = 0;
      if (lenSq > 0.00001) {
        t = clamp(((cx - x1) * dx + (cy - y1) * dy + (cz - z1) * dz) / lenSq, 0, 1);
      }
      var px = x1 + dx * t - cx;
      var py = y1 + dy * t - cy;
      var pz = z1 + dz * t - cz;
      return px * px + py * py + pz * pz <= r * r;
    }

    function updateGrenades(dt) {
      for (var i = state.grenades.length - 1; i >= 0; i--) {
        var g = state.grenades[i];
        g.vy -= 19.5 * dt;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        g.z += g.vz * dt;
        g.spin += 9.0 * dt;
        g.fuse -= dt;

        // Direct hit on any dinosaur detonates immediately!
        var directHit = false;
        for (var j = 0; j < state.dinos.length; j++) {
          var d = state.dinos[j];
          if (d.state !== 'chasing') continue;
          var dx = g.x - d.x;
          var dy = g.y - (d.y + d.height * 0.5);
          var dz = g.z - d.z;
          var rr = d.radius + 0.55;
          if (dx * dx + dy * dy + dz * dz <= rr * rr) {
            directHit = true;
            break;
          }
        }

        var gy = terrainHeight(g.x, g.z, state.biome) + 0.16;
        if (g.y <= gy) {
          g.y = gy;
          if (Math.abs(g.vy) > 1.8) {
            g.vy = -g.vy * 0.42;
            g.vx *= 0.72;
            g.vz *= 0.72;
            g.bounces++;
            pushEvent('grenade_bounce', { x: g.x, y: g.y, z: g.z });
          } else {
            g.vy = 0;
            g.vx *= 0.85;
            g.vz *= 0.85;
          }
        }

        if (directHit || g.fuse <= 0) {
          detonateGrenade(g);
          state.grenades.splice(i, 1);
        }
      }
    }

    function updateDinos(dt) {
      var t = state.truck;
      for (var i = state.dinos.length - 1; i >= 0; i--) {
        var d = state.dinos[i];
        if (d.hitFlash > 0) d.hitFlash = Math.max(0, d.hitFlash - dt);

        if (d.state === 'defeated') {
          d.defeatTimer -= dt;
          d.vy -= 22 * dt;
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          d.z += d.vz * dt;
          d.tumbleRotX += 6.2 * dt;
          d.tumbleRotZ += 4.1 * dt;
          var fg = terrainHeight(d.x, d.z, state.biome);
          if (d.y < fg) {
            d.y = fg;
            d.vy = Math.abs(d.vy) * 0.25;
            d.vx *= 0.7;
            d.vz *= 0.7;
          }
          if (d.defeatTimer <= 0) {
            state.dinos.splice(i, 1);
          }
          continue;
        }

        if (d.stunTimer > 0) {
          d.stunTimer = Math.max(0, d.stunTimer - dt);
        }

        // Target point is just behind the truck's tailgate
        var tailgateZ = t.z - 2.9;
        var distZ = tailgateZ - d.z;
        var weave = Math.sin(state.time * d.weaveFreq + d.weavePhase) * d.weaveAmp * clamp(distZ / 22, 0.12, 1.0);
        var desiredX = t.x + d.lanePref * clamp(distZ / 16, 0.2, 1.0) + weave;

        // Rubber-band catch-up so dinos close in thrillingly without teleporting
        var speedMult = d.stunTimer > 0 ? 0.35 : 1.0;
        var catchUp = distZ > 32 ? 1.38 : distZ > 12 ? 1.12 : 1.0;
        var desiredSpeed = Math.max(d.speed, t.speed + 2.6) * catchUp * speedMult;

        if (distZ < d.attackRange) {
          // Match truck speed right behind the tailgate and lunge!
          desiredSpeed = t.speed * (distZ < 1.2 ? 0.85 : 1.03);
        }

        var dx = desiredX - d.x;
        var dz = Math.max(0.5, distZ + 2.2);
        var angle = Math.atan2(dx, dz);
        d.yaw = lerp(d.yaw, angle, Math.min(1, dt * 6.0));

        d.vx = Math.sin(d.yaw) * desiredSpeed;
        d.vz = Math.cos(d.yaw) * desiredSpeed;
        d.x += d.vx * dt;
        d.z += d.vz * dt;

        // Keep behind truck bumper
        if (d.z > t.z - 2.4) {
          d.z = t.z - 2.4;
        }

        d.y = terrainHeight(d.x, d.z, state.biome);
        d.stridePhase += (desiredSpeed / (2.4 * d.scale)) * dt * Math.PI;

        // T-Rex footsteps add subtle ground rumble to the truck bed when close
        if (d.boss && distZ < 24) {
          var stepPulse = Math.abs(Math.sin(d.stridePhase));
          if (stepPulse > 0.96) {
            state.bed.shake = Math.max(state.bed.shake, 0.22 * (1 - distZ / 24));
          }
        }

        // Lunge & attack tailgate when in range
        if (d.lungeTimer > 0) d.lungeTimer = Math.max(0, d.lungeTimer - dt);
        d.attackCooldown -= dt;
        var distToTailgate = Math.sqrt(Math.pow(d.x - t.x, 2) + Math.pow(d.z - tailgateZ, 2));
        if (distToTailgate <= d.attackRange && d.attackCooldown <= 0 && d.stunTimer <= 0) {
          d.attackCooldown = d.attackInterval;
          d.lungeTimer = 0.35;
          t.hp = Math.max(0, t.hp - d.damage);
          t.damageFlash = 0.55;
          // Heavy slam rocks the truck bed & suspension!
          state.bed.shake = Math.min(1.3, state.bed.shake + (d.boss ? 1.0 : 0.65));
          state.bed.heaveVel += d.boss ? 2.2 : 1.3;
          state.truck.pitchVel += d.boss ? 0.9 : 0.5;
          state.truck.rollVel += (d.x > t.x ? -1 : 1) * (d.boss ? 0.8 : 0.45);
          state.combo = 0;

          pushEvent('truck_hit', {
            dinoId: d.id,
            type: d.type,
            damage: d.damage,
            hp: t.hp,
          });

          if (t.hp <= 0) {
            state.phase = 'lost';
            pushEvent('game_over', { score: state.score, kills: state.kills });
            return;
          }
        }
      }
    }

    function updateWaves(dt) {
      // Spawn queued dinos
      while (state.spawnQueue.length > 0 && state.spawnQueue[0].delay <= 0) {
        var next = state.spawnQueue.shift();
        spawnDino(next.type);
      }
      for (var i = 0; i < state.spawnQueue.length; i++) {
        state.spawnQueue[i].delay -= dt;
      }

      // Check if current wave is cleared
      var activeDinos = 0;
      for (var j = 0; j < state.dinos.length; j++) {
        if (state.dinos[j].state === 'chasing') activeDinos++;
      }

      if (state.spawnQueue.length === 0 && activeDinos === 0) {
        if (state.waveClearTimer <= 0) {
          state.waveClearTimer = 2.4;
          // Reward between waves: +2 grenades & slight field repair
          state.weapon.grenades = Math.min(state.weapon.maxGrenades, state.weapon.grenades + 2);
          state.truck.hp = Math.min(state.truck.maxHp, state.truck.hp + 12);
          pushEvent('wave_clear', { wave: state.waveIndex + 1 });
        } else {
          state.waveClearTimer -= dt;
          if (state.waveClearTimer <= 0) {
            if (!state.endless && state.waveIndex + 1 >= levelDef.waves.length) {
              state.phase = 'won';
              pushEvent('level_won', {
                level: state.level,
                score: state.score,
                stars: starsForRun(state.truck.hp, state.truck.maxHp, true),
              });
            } else {
              loadWave(state.waveIndex + 1);
            }
          }
        }
      }
    }

    function updateExplosions(dt) {
      for (var i = state.explosions.length - 1; i >= 0; i--) {
        state.explosions[i].age += dt;
        if (state.explosions[i].age >= state.explosions[i].duration) {
          state.explosions.splice(i, 1);
        }
      }
    }

    function update(dt, driverInput) {
      if (state.phase !== 'playing') return;
      dt = clamp(dt, 0, 0.05);
      // Substep at 1/60s for rock-solid suspension stability
      var steps = dt > 0.025 ? 2 : 1;
      var subDt = dt / steps;
      for (var s = 0; s < steps; s++) {
        state.time += subDt;
        if (state.comboTimer > 0) {
          state.comboTimer -= subDt;
          if (state.comboTimer <= 0) state.combo = 0;
        }
        updateTruckPhysics(subDt, driverInput);
        updateWeapons(subDt);
        updateBullets(subDt);
        updateGrenades(subDt);
        updateDinos(subDt);
        if (state.phase !== 'playing') break;
        updateWaves(subDt);
        updateExplosions(subDt);
      }
    }

    function drainEvents() {
      var out = state.events;
      state.events = [];
      return out;
    }

    return {
      state: state,
      update: update,
      fireBullet: fireBullet,
      startReload: startReload,
      throwGrenade: throwGrenade,
      getGunnerWorldPos: getGunnerWorldPos,
      drainEvents: drainEvents,
      spawnDino: spawnDino,
    };
  }

  var api = {
    BIOMES: BIOMES,
    SPECIES: SPECIES,
    LEVELS: LEVELS,
    WHEEL_OFFSETS: WHEEL_OFFSETS,
    roadCenterX: roadCenterX,
    roadSlopeX: roadSlopeX,
    terrainHeight: terrainHeight,
    starsForRun: starsForRun,
    createGame: createGame,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.DinoConvoyEngine = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
