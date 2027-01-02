/* Golden Goal 3D — procedural high-detail footballer rig.
   One shared set of high-segment geometries; per-player face, hair, build and kit. */
import * as THREE from '../../vendor/three/three.module.js';
import { makeKitTexture, makeNumberTexture, makeFaceTexture, faceFeatures } from './textures.js';
import { angleDelta, clamp, damp, hashStr, rngFor } from './common.js';

const TAU = Math.PI * 2;
const LEG_H = 0.945; // hip height in metres

const GEOS = {};
const geo = (key, make) => GEOS[key] || (GEOS[key] = make());

/* Merge static geometry parts into one buffer so a player needs fewer draw calls. */
function transformMatrix(x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz),
  );
}
function mergeParts(parts) {
  const prepared = [];
  let total = 0;
  for (const { geometry, matrix } of parts) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    if (matrix) g.applyMatrix4(matrix);
    prepared.push(g);
    total += g.attributes.position.count;
  }
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2);
  let offset = 0;
  for (const g of prepared) {
    pos.set(g.attributes.position.array, offset * 3);
    nor.set(g.attributes.normal.array, offset * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, offset * 2);
    offset += g.attributes.position.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}

const MATS = new Map();
function plainMat(color, rough = 0.78, extra = '') {
  const key = `${color}|${rough}|${extra}`;
  if (!MATS.has(key)) {
    MATS.set(key, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, flatShading: extra === 'flat' }));
  }
  return MATS.get(key);
}

const KIT_MATS = new Map();
function kitMat(team, isGK, aniso) {
  const key = `${team.id || 'x'}|${team.primary}|${team.secondary}|${team.keeper}|${team.keeperInk}|${team.pattern}|${isGK ? 'gk' : 'out'}`;
  if (!KIT_MATS.has(key)) {
    KIT_MATS.set(key, new THREE.MeshStandardMaterial({ map: makeKitTexture(team, isGK, aniso), roughness: 0.74, metalness: 0 }));
  }
  return KIT_MATS.get(key);
}

function resolveKit(team, isGK) {
  return isGK ? {
    primary: team.keeper, secondary: team.keeperInk, trim: team.keeperInk, sleeves: team.keeper,
    shorts: team.shorts || '#15171c', socks: team.keeper, socksTrim: team.keeperInk, ink: team.keeperInk,
  } : {
    primary: team.primary, secondary: team.secondary, trim: team.secondary, sleeves: team.primary,
    shorts: team.shorts || '#15171c', socks: team.primary, socksTrim: team.secondary, ink: team.ink,
  };
}

const BOOT_COLORS = ['#16181d', '#f1f2f5', '#16181d', '#f1f2f5', '#2b2f36'];
const HAIR_GEOS = {
  // Shell around the sides and back of the skull, leaving the face open.
  back: () => new THREE.SphereGeometry(0.112, 32, 16, Math.PI / 2 + 1.06, TAU - 2.12, 0, 1.84),
  // Lower hair at the back of the head down to the nape.
  nape: () => new THREE.SphereGeometry(0.110, 28, 14, Math.PI / 2 + 1.48, TAU - 2.96, 0, 2.2),
  // Spherical cap that ends at the forehead hairline.
  top: () => new THREE.SphereGeometry(0.113, 32, 12, 0, TAU, 0, 1.18),
  buzzBack: () => new THREE.SphereGeometry(0.111, 32, 14, Math.PI / 2 + 1.1, TAU - 2.2, 0, 1.7),
  buzzNape: () => new THREE.SphereGeometry(0.109, 24, 12, Math.PI / 2 + 1.5, TAU - 3.0, 0, 2.1),
  buzzTop: () => new THREE.SphereGeometry(0.112, 32, 10, 0, TAU, 0, 1.1),
  quiff: () => new THREE.SphereGeometry(0.076, 22, 14),
  curls: () => new THREE.IcosahedronGeometry(0.098, 2),
  bun: () => new THREE.SphereGeometry(0.052, 18, 12),
  longBack: () => new THREE.CapsuleGeometry(0.075, 0.11, 5, 14),
};

const HAIR_MERGED = new Map();
function hairGeo(style, part) {
  const key = `${style}|${style === 1 ? part : 0}`;
  if (HAIR_MERGED.has(key)) return HAIR_MERGED.get(key);
  const parts = [];
  const add = (name, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => parts.push({
    geometry: geo('hair_' + name, HAIR_GEOS[name]), matrix: transformMatrix(x, y, z, sx, sy, sz, rx, ry, rz),
  });
  if (style === 2) {
    add('buzzBack', 0, 0.108, -0.004, 0.985, 1.08, 1.01);
    add('buzzNape', 0, 0.106, -0.006, 0.985, 1.07, 1.0);
    add('buzzTop', 0, 0.112, 0, 0.99, 1.07, 1.01, -0.08);
  } else {
    add('back', 0, 0.108, -0.004, 0.99, 1.08, 1.02);
    add('nape', 0, 0.106, -0.006, 0.99, 1.07, 1.0);
    add('top', 0, 0.112, 0, 0.99, 1.08, 1.02, -0.08);
    if (style === 1) add('quiff', part * 0.03, 0.192, 0.056, 1.22, 0.56, 0.86, -0.14, 0, -part * 0.2);
    else if (style === 4) add('bun', 0, 0.2, -0.108);
    else if (style === 5) add('longBack', 0, 0.052, -0.066, 1.08, 1.0, 0.62, 0.08);
  }
  const merged = mergeParts(parts);
  HAIR_MERGED.set(key, merged);
  return merged;
}

function skinExtrasGeo() {
  return geo('skinExtras', () => {
    const ear = new THREE.SphereGeometry(0.024, 14, 10);
    const nose = new THREE.CapsuleGeometry(0.0145, 0.014, 5, 12);
    nose.rotateX(Math.PI / 2);
    const merged = mergeParts([
      { geometry: ear, matrix: transformMatrix(0.102, 0.108, -0.002, 0.6, 1.12, 0.8) },
      { geometry: ear, matrix: transformMatrix(-0.102, 0.108, -0.002, 0.6, 1.12, 0.8) },
      { geometry: nose, matrix: transformMatrix(0, 0.091, 0.105) },
    ]);
    ear.dispose();
    nose.dispose();
    return merged;
  });
}

/* Build a complete player visual and return the animated part handles. */
export function createPlayerVisual(player, team, opts = {}) {
  const { aniso = 8, isRef = false } = opts;
  const isGK = !isRef && !!player.isGK;
  const f = faceFeatures(player);
  const kit = resolveKit(team, isGK);
  const skinMat = plainMat(player.look.skin, 0.6);
  const hairMat = (flat) => plainMat(player.look.hair, 0.87, flat ? 'flat' : '');
  const shortsMat = plainMat(kit.shorts, 0.78);
  const sockMat = plainMat(kit.socks, 0.82);
  const trimMat = plainMat(kit.trim, 0.72);
  const sleeveMat = plainMat(kit.sleeves, 0.76);
  const bootRng = rngFor(hashStr(player.name + 'boot'));
  const bootColor = isRef ? '#121317' : BOOT_COLORS[Math.floor(bootRng() * BOOT_COLORS.length)];
  const bootMat = plainMat(bootColor, 0.42);
  const gloveMat = plainMat(isGK ? '#eef0f3' : player.look.skin, 0.58);

  const root = new THREE.Group();
  root.name = `player-${player.id}`;
  const tilt = new THREE.Group();
  root.add(tilt);

  const addCast = (mesh, cast = true, receive = false) => {
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    return mesh;
  };

  /* ---------------- Torso ---------------- */
  const torsoMesh = addCast(new THREE.Mesh(
    geo('torso', () => new THREE.LatheGeometry([
      new THREE.Vector2(0.186, 0.99), new THREE.Vector2(0.197, 1.07), new THREE.Vector2(0.212, 1.21),
      new THREE.Vector2(0.243, 1.35), new THREE.Vector2(0.255, 1.425), new THREE.Vector2(0.232, 1.485),
      new THREE.Vector2(0.105, 1.515),
    ], 36, Math.PI, TAU)),
    kitMat(team, isGK, aniso),
  ));
  torsoMesh.scale.z = 0.64;
  tilt.add(torsoMesh);

  const collar = new THREE.Mesh(
    geo('collar', () => new THREE.TorusGeometry(0.07, 0.011, 8, 28)),
    trimMat,
  );
  collar.position.set(0, 1.512, 0.004);
  collar.scale.set(1, 0.72, 1);
  collar.rotation.x = Math.PI / 2;
  collar.castShadow = false;
  tilt.add(collar);

  /* ---------------- Shorts ---------------- */
  const shortsMesh = addCast(new THREE.Mesh(
    geo('shorts', () => new THREE.LatheGeometry([
      new THREE.Vector2(0.192, 0.80), new THREE.Vector2(0.205, 0.87), new THREE.Vector2(0.211, 0.96),
      new THREE.Vector2(0.202, 1.03),
    ], 28, Math.PI, TAU)),
    shortsMat,
  ));
  shortsMesh.scale.z = 0.66;
  tilt.add(shortsMesh);

  /* ---------------- Back number / name ---------------- */
  let numberMat = null, numberTex = null;
  if (!isRef) {
    numberTex = makeNumberTexture(player.number, player.name, kit.ink, aniso);
    numberMat = new THREE.MeshStandardMaterial({
      map: numberTex, roughness: 0.8, metalness: 0, alphaTest: 0.06,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const nameMesh = new THREE.Mesh(
      geo('numberArc', () => new THREE.CylinderGeometry(0.252, 0.252, 0.34, 28, 1, true, Math.PI - 0.62, 1.24)),
      numberMat,
    );
    nameMesh.position.set(0, 1.305, 0);
    nameMesh.scale.z = 0.64;
    tilt.add(nameMesh);
  }

  /* ---------------- Arms ---------------- */
  function buildArm(side) { // side: -1 = left (-X), +1 = right (+X)
    const armRoot = new THREE.Group();
    armRoot.position.set(side * 0.258, 1.415, 0);
    armRoot.rotation.z = side * 0.1;
    const sleeveGeo = geo('sleeve', () => new THREE.CapsuleGeometry(0.062, 0.15, 5, 14));
    const sleeve = addCast(new THREE.Mesh(sleeveGeo, sleeveMat));
    sleeve.position.y = -0.105;
    armRoot.add(sleeve);
    const elbow = new THREE.Group();
    elbow.position.y = -0.245;
    armRoot.add(elbow);
    const forearm = new THREE.Mesh(geo('forearm', () => new THREE.CapsuleGeometry(0.046, 0.17, 4, 12)), skinMat);
    forearm.position.y = -0.1;
    elbow.add(forearm);
    const hand = new THREE.Mesh(
      isGK ? geo('glove', () => new THREE.SphereGeometry(0.062, 14, 10)) : geo('hand', () => new THREE.SphereGeometry(0.048, 14, 10)),
      isGK ? gloveMat : skinMat,
    );
    if (isGK) hand.scale.set(0.92, 1.08, 0.72);
    hand.position.y = -0.235;
    elbow.add(hand);
    tilt.add(armRoot);
    return { armRoot, elbow };
  }
  const armLp = buildArm(-1);
  const armRp = buildArm(1);

  /* ---------------- Legs ---------------- */
  function buildLeg(side) {
    const legRoot = new THREE.Group();
    legRoot.position.set(side * 0.094, LEG_H, 0);
    const shortsLeg = addCast(new THREE.Mesh(
      geo('shortsLeg', () => new THREE.CapsuleGeometry(0.088, 0.18, 6, 16)),
      shortsMat,
    ));
    shortsLeg.position.y = -0.17;
    legRoot.add(shortsLeg);
    const thigh = new THREE.Mesh(geo('thigh', () => new THREE.CapsuleGeometry(0.066, 0.10, 5, 14)), skinMat);
    thigh.position.y = -0.36;
    legRoot.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.42;
    legRoot.add(knee);
    const calf = new THREE.Mesh(geo('calf', () => new THREE.CapsuleGeometry(0.058, 0.09, 5, 14)), skinMat);
    calf.position.y = -0.035;
    knee.add(calf);
    const sock = addCast(new THREE.Mesh(geo('sock', () => new THREE.CapsuleGeometry(0.063, 0.21, 5, 16)), sockMat));
    sock.position.y = -0.275;
    knee.add(sock);
    const band = new THREE.Mesh(
      geo('sockBand', () => new THREE.CylinderGeometry(0.066, 0.066, 0.042, 16, 1, true)),
      trimMat,
    );
    band.position.y = -0.108;
    knee.add(band);
    const boot = new THREE.Mesh(
      geo('boot', () => { const gg = new THREE.CapsuleGeometry(0.052, 0.125, 5, 14); gg.rotateX(Math.PI / 2); return gg; }),
      bootMat,
    );
    boot.position.set(0, -0.46, 0.046);
    knee.add(boot);

    tilt.add(legRoot);
    return { legRoot, knee };
  }
  const legLp = buildLeg(-1);
  const legRp = buildLeg(1);

  /* ---------------- Neck, head and face ---------------- */
  const neck = new THREE.Mesh(geo('neck', () => new THREE.CapsuleGeometry(0.052, 0.055, 4, 14)), skinMat);
  neck.position.set(0, 1.54, 0.002);
  neck.castShadow = false;
  tilt.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 1.585, 0.008);
  tilt.add(head);

  const faceTex = makeFaceTexture(player, f, aniso);
  const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.56, metalness: 0 });
  const skull = new THREE.Mesh(geo('skull', () => new THREE.SphereGeometry(0.108, 40, 30)), faceMat);
  skull.position.set(0, 0.105, 0.004);
  skull.scale.set(0.905 * f.faceWidth, 1.17, 0.97);
  skull.castShadow = true;
  head.add(skull);

  // Ears and nose are merged into one skin mesh to save draw calls.
  const skinExtras = new THREE.Mesh(skinExtrasGeo(), skinMat);
  head.add(skinExtras);

  /* ---------------- Hair ---------------- */
  const hairGroup = new THREE.Group();
  head.add(hairGroup);
  const style = f.hairStyle;
  if (style !== 6) {
    const hairMesh = new THREE.Mesh(hairGeo(style, f.part), hairMat(false));
    hairMesh.castShadow = true;
    hairGroup.add(hairMesh);
    if (style === 3) {
      const curls = new THREE.Mesh(geo('hair_curls', HAIR_GEOS.curls), hairMat(true));
      curls.position.set(0, 0.208, -0.015);
      curls.scale.set(1.16, 0.62, 1.1);
      curls.rotation.x = -0.08;
      curls.castShadow = true;
      hairGroup.add(curls);
    }
  }

  const visual = {
    playerId: player.id,
    isRef,
    features: f,
    root, tilt,
    parts: {
      head, hairGroup,
      legL: legLp.legRoot, legR: legRp.legRoot, kneeL: legLp.knee, kneeR: legRp.knee,
      armL: armLp.armRoot, armR: armRp.armRoot, elbowL: armLp.elbow, elbowR: armRp.elbow,
    },
    tiltY: 0, headYaw: 0, headPitch: 0, idlePhase: bootRng() * TAU, diveSide: 1,
    numberMat, numberTex,
  };
  return visual;
}

export function disposePlayerVisual(v) {
  if (!v) return;
  v.root.removeFromParent();
  if (v.numberMat) v.numberMat.dispose();
  if (v.numberTex) v.numberTex.dispose();
  if (v.parts.head.children[0]) {
    const m = v.parts.head.children[0].material;
    if (m && m.map) m.map.dispose();
    if (m && m.dispose) m.dispose();
  }
}

/* Animate the rig from engine state. Root transform is set by the renderer. */
export function posePlayer(v, p, dt, env) {
  const P = v.parts;
  const t = env.time;
  const speed = Math.hypot(p.vx || 0, p.vy || 0);
  const m = clamp(speed / 200, 0, 1.25);
  const sprint = p.sprinting ? 1 : 0;
  const phase = p.anim || 0;

  let tiltY = 0, tiltRX = 0, tiltRZ = 0, tiltX = 0;
  let lL = 0, lR = 0, kL = 0, kR = 0, lzL = 0, lzR = 0;
  let aL = 0, aR = 0, eL = -0.3, eR = -0.3, azL = -0.12, azR = 0.12;

  if (p.state === 'tackle') {
    // Sliding tackle: low, leaning back, one leg extended.
    tiltY = -0.6;
    tiltRX = -0.62;
    lL = -0.9; lR = -0.32;
    kL = 0.14; kR = 0.95;
    lzL = -0.12; lzR = 0.12;
    aL = 0.55; aR = 0.72; eL = -0.3; eR = -0.3;
    azL = -0.6; azR = 0.55;
  } else if (p.state === 'stunned') {
    tiltY = -0.05;
    tiltRX = 0.3;
    lL = 0.18; lR = -0.12; kL = 0.32; kR = 0.3;
    lzL = -0.14; lzR = 0.14;
    aL = -0.25; aR = -0.2; eL = -0.5; eR = -0.5;
    azL = -0.55; azR = 0.55;
  } else if (m > 0.04) {
    const s = Math.sin(phase);
    const amp = Math.min(1, m) * (0.92 + 0.16 * sprint);
    lL = s * 0.82 * amp;
    lR = -s * 0.82 * amp;
    kL = Math.max(0, s + 0.25) * 1.12 * amp;
    kR = Math.max(0, -s + 0.25) * 1.12 * amp;
    aL = -s * 0.72 * amp;
    aR = s * 0.72 * amp;
    eL = -0.55 - 0.35 * amp - Math.max(0, -s) * 0.3;
    eR = -0.55 - 0.35 * amp - Math.max(0, s) * 0.3;
    azL = -0.1 - 0.07 * amp;
    azR = 0.1 + 0.07 * amp;
    tiltY = Math.abs(Math.sin(phase)) * 0.035 * amp - 0.012;
    tiltRX = 0.055 + 0.05 * amp;
    tiltRZ = Math.sin(phase) * 0.022 * amp;
  } else {
    const b = Math.sin(t * 1.7 + v.idlePhase);
    tiltY = b * 0.006;
    tiltRX = 0.02;
    tiltRZ = b * 0.008;
    lL = 0.03; lR = -0.03; kL = 0.06; kR = 0.06;
    lzL = -0.055; lzR = 0.055;
    aL = 0.04 + b * 0.022; aR = -0.04 - b * 0.022;
    eL = -0.32; eR = -0.32;
    azL = -0.16; azR = 0.16;
  }

  // Goalkeeper-specific body language.
  const dive = clamp(p.diving || 0, 0, 1);
  if (!v.isRef && p.isGK && p.state !== 'tackle' && p.state !== 'stunned') {
    if (dive > 0.02) {
      const dy = (env.ballMZ !== undefined && v.root) ? env.ballMZ - v.root.position.z : 0;
      let side = Math.abs(dy) > 0.5 ? Math.sign(dy) : Math.sign(p.vy || 0) || 1;
      if (p.team === 1) side *= -1; // mirrored facing
      v.diveSide = side;
      const d = dive;
      tiltRZ = side * 1.02 * d;
      tiltX = -side * 0.28 * d;
      tiltY = -0.34 * d + (1 - d) * tiltY * 0.5;
      tiltRX = -0.12 * d + (1 - d) * tiltRX * 0.5;
      lL = -0.25 * d; lR = -0.1 * d; kL = 0.35 * d; kR = 0.25 * d;
      lzL = -0.1; lzR = 0.1;
      azL = -side * 1.55 * d; azR = -side * 1.55 * d;
      aL = -0.25 * d; aR = -0.25 * d; eL = -0.2; eR = -0.2;
    } else if ((p.gkHold || 0) > 0.01 && m < 0.35) {
      aL = -1.15; aR = -1.15;
      eL = -0.85; eR = -0.85;
      azL = -0.36; azR = 0.36;
      tiltRX = 0.05;
      lL = -0.05; lR = -0.05; kL = 0.14; kR = 0.14;
    } else if (m < 0.2) {
      const b = Math.sin(t * 2.1 + v.idlePhase);
      tiltY = -0.055 + b * 0.012;
      tiltRX = 0.16;
      lL = -0.27; lR = -0.27; kL = 0.4; kR = 0.4;
      lzL = -0.17; lzR = 0.17;
      aL = -0.24; aR = -0.24; eL = -0.55; eR = -0.55;
      azL = -0.62; azR = 0.62;
    }
  }

  // Jockey stance: low centre of gravity, arms out, facing the ball carrier.
  if (p.jockeying && p.state !== 'tackle' && p.state !== 'stunned' && p.state !== 'windup') {
    tiltRX = 0.13;
    lL = lL * 0.62 - 0.17; lR = lR * 0.62 - 0.17;
    kL = Math.max(kL, 0.36); kR = Math.max(kR, 0.36);
    aL = -0.32; aR = -0.32; azL = -0.52; azR = 0.52;
    eL = -0.55; eR = -0.55;
  }

  // Charging or winding up a shot: plant and pull the kicking leg back.
  const ch = clamp(p.charging || 0, 0, 1);
  if (ch > 0.03 && p.state !== 'tackle' && p.state !== 'stunned') {
    lR = 0.34 + ch * 0.82;
    kR = 0.5 + ch * 0.5;
    aL = -0.48 * ch; aR = 0.58 * ch;
    azL = -0.22; azR = 0.3;
    eL = -0.5; eR = -0.6;
    tiltRX = -0.055 * ch;
    tiltY = -0.02 * ch;
    tiltRZ = 0;
  }

  // Follow-through after any kick (pass or shot, user or AI).
  if ((p.kickLock || 0) > 0.01 && p.state !== 'tackle' && p.state !== 'stunned') {
    const k = clamp(p.kickLock / 0.3, 0, 1);
    const sw = Math.sin(k * Math.PI);
    if (sw > 0.01) {
      lR = lR + (-1.02 - lR) * sw;
      kR = kR + (0.16 - kR) * sw;
      aL = aL + (-0.5 - aL) * sw * 0.7;
      aR = aR + (0.48 - aR) * sw * 0.7;
      tiltRX = tiltRX + 0.11 * sw;
    }
  }

  P.legL.rotation.x = lL;
  P.legR.rotation.x = lR;
  P.kneeL.rotation.x = kL;
  P.kneeR.rotation.x = kR;
  P.legL.rotation.z = lzL;
  P.legR.rotation.z = lzR;
  P.armL.rotation.x = aL;
  P.armR.rotation.x = aR;
  P.armL.rotation.z = azL;
  P.armR.rotation.z = azR;
  P.elbowL.rotation.x = eL;
  P.elbowR.rotation.x = eR;

  v.tiltY = damp(v.tiltY, tiltY, 14, dt);
  v.tiltRX = damp(v.tiltRX ?? 0, tiltRX, 12, dt);
  v.tiltRZ = damp(v.tiltRZ ?? 0, tiltRZ, 10, dt);
  v.tiltX = damp(v.tiltX ?? 0, tiltX, 10, dt);
  v.tilt.position.y = v.tiltY;
  v.tilt.position.x = v.tiltX;
  v.tilt.position.z = 0;
  v.tilt.rotation.set(v.tiltRX, 0, v.tiltRZ);

  // Head tracks the ball within a natural range.
  if (env.ballMX !== undefined) {
    const dx = env.ballMX - v.root.position.x;
    const dz = env.ballMZ - v.root.position.z;
    const ang = Math.atan2(dx, dz);
    const rel = angleDelta(ang, v.root.rotation.y);
    const yaw = clamp(rel, -0.62, 0.62);
    const dist = Math.max(1.0, Math.hypot(dx, dz));
    const pitch = clamp(Math.atan2(1.62 - (env.ballY || 0.25), dist), -0.32, 0.46);
    v.headYaw = damp(v.headYaw, yaw, 7, dt);
    v.headPitch = damp(v.headPitch, pitch, 7, dt);
  } else {
    v.headYaw = damp(v.headYaw, 0, 6, dt);
    v.headPitch = damp(v.headPitch, 0, 6, dt);
  }
  P.head.rotation.y = v.headYaw;
  P.head.rotation.x = v.headPitch * 0.75;
}
