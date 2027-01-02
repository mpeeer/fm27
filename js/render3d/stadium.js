/* Golden Goal 3D — fictional stadium, goals, crowd, floodlights and big screen.
   Every ground is generated from the home club's colours and identity. */
import * as THREE from '../../vendor/three/three.module.js';
import { matchClock } from '../engine.js';
import {
  PITCH_HX, PITCH_HZ, GOAL_HALF, GOAL_HEIGHT, GOAL_DEPTH, APRON_HX, APRON_HZ,
  BOARD_Z, BOARD_X, STAND_FRONT_Z, STAND_FRONT_X,
  clamp, shade, mixCss, rngFor, hashStr,
} from './common.js';
import {
  makeGrassTexture, makeAdTexture, makeBannerTexture, makeTifoTexture, makeNetTexture,
  makeGlowTexture, makeScreenTexture,
} from './textures.js';

const TAU = Math.PI * 2;

const GROUNDS = {
  harbour: { name: 'Harbour Park', est: 'EST. 1908', variant: 0 },
  camden: { name: 'Camden Lane', est: 'EST. 1911', variant: 1 },
  vale: { name: 'Vale Meadow', est: 'EST. 1897', variant: 2 },
  kingsport: { name: 'Kingsport Arena', est: 'EST. 1923', variant: 0 },
  rivermouth: { name: 'Riverside Stadium', est: 'EST. 1905', variant: 1 },
  northgate: { name: 'Northgate Park', est: 'EST. 1899', variant: 2 },
  estrella: { name: 'Estadio Estrella', est: 'EST. 1917', variant: 0 },
  olympia: { name: 'Olympia Stadium', est: 'EST. 1921', variant: 1 },
  stonebridge: { name: 'Stonebridge Park', est: 'EST. 1913', variant: 2 },
  larkfield: { name: 'Larkfield Stadium', est: 'EST. 1902', variant: 1 },
  westmoor: { name: 'Westmoor Lane', est: 'EST. 1925', variant: 0 },
  redcliffe: { name: 'Redcliffe Park', est: 'EST. 1898', variant: 0 },
};

const SKIN_TONES = ['#f2c9a0', '#e6b58a', '#d29c70', '#b9825b', '#96633f', '#7a4d31', '#5c3a25', '#f5d6b5'];
const NEUTRALS = ['#2c313a', '#444a55', '#77746c', '#6b2a2a', '#26364f', '#d6d1c6', '#3b4c3b', '#8a6a3f', '#575e6c'];

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function makeLampTexture() {
  const W = 256, H = 128;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  x.fillStyle = '#12161d';
  x.fillRect(0, 0, W, H);
  for (let r = 0; r < 3; r++) {
    for (let col = 0; col < 7; col++) {
      const px = 14 + col * 34, py = 12 + r * 38;
      const g = x.createRadialGradient(px + 12, py + 12, 1, px + 12, py + 12, 22);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.45, '#dbeaff');
      g.addColorStop(1, 'rgba(140,180,255,0)');
      x.fillStyle = g;
      x.fillRect(px - 8, py - 8, 42, 42);
      x.fillStyle = '#f6faff';
      x.fillRect(px, py, 25, 17);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function netSurface(fn, nx, ny, texBase, repeatU, repeatV, dir) {
  const positions = [], origins = [], weights = [], uvs = [], idx = [];
  for (let j = 0; j <= ny; j++) {
    const v = j / ny;
    for (let i = 0; i <= nx; i++) {
      const u = i / nx;
      const p = fn(u, v);
      positions.push(p[0], p[1], p[2]);
      origins.push(p[0], p[1], p[2]);
      weights.push(Math.sin(Math.PI * u) * Math.sin(Math.PI * v) * (0.55 + 0.45 * Math.sin(Math.PI * v * 0.5 + 0.4)));
      uvs.push(u * repeatU, v * repeatV);
    }
  }
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  const tex = texBase.clone();
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  const mat = new THREE.MeshBasicMaterial({
    map: tex, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false,
    color: 0xdde7f5, toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 2;
  return { mesh, geo, tex, mat, origins, weights, dir, count: positions.length / 3 };
}

export function createStadium({ home, away, aniso = 8 }) {
  const group = new THREE.Group();
  group.name = 'stadium';
  const texs = [];
  const mats = [];
  const geos = [];
  const track = (list, item) => { list.push(item); return item; };
  const std = (color, rough = 0.8, metal = 0, extra = {}) => track(mats, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra }));
  const disposeAll = () => {
    for (const t of texs) t.dispose();
    for (const m of mats) m.dispose();
    for (const g of geos) g.dispose();
  };

  const ground = GROUNDS[home.id] || { name: `${home.city} Park`, est: 'EST. 1900', variant: 0 };
  const variant = ground.variant;
  const rng = rngFor(hashStr(home.id + '|' + away.id));
  const sideRows = variant === 1 ? 11 : variant === 2 ? 13 : 12;
  const endRows = variant === 1 ? 10 : variant === 2 ? 12 : 11;
  const roofEnds = variant !== 1;
  const ROW_D = 0.9, RISE = 0.66, BASE_Y = 1.05;

  const unitBox = track(geos, new THREE.BoxGeometry(1, 1, 1));
  const unitCyl = track(geos, new THREE.CylinderGeometry(1, 1, 1, 12));

  /* ------------------------------------------------------------------ */
  /* Sky surroundings and pitch                                          */
  /* ------------------------------------------------------------------ */

  const outer = new THREE.Mesh(
    track(geos, new THREE.PlaneGeometry(320, 280)),
    std('#070c14', 0.95, 0),
  );
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.06;
  group.add(outer);

  const grassTex = track(texs, makeGrassTexture(aniso));
  const pitch = new THREE.Mesh(
    track(geos, new THREE.PlaneGeometry(APRON_HX * 2, APRON_HZ * 2)),
    track(mats, new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.92, metalness: 0 })),
  );
  pitch.rotation.x = -Math.PI / 2;
  pitch.receiveShadow = true;
  group.add(pitch);

  // Low barrier around the apron.
  const barrierMat = std('#1c222c', 0.8, 0.1);
  for (const s of [-1, 1]) {
    const b = new THREE.Mesh(unitBox, barrierMat);
    b.scale.set(APRON_HX * 2 + 0.6, 0.55, 0.25);
    b.position.set(0, 0.275, s * (APRON_HZ + 0.5));
    group.add(b);
    const b2 = new THREE.Mesh(unitBox, barrierMat);
    b2.scale.set(0.25, 0.55, APRON_HZ * 2 + 0.6);
    b2.position.set(s * (APRON_HX + 0.5), 0.275, 0);
    group.add(b2);
  }

  /* ------------------------------------------------------------------ */
  /* LED advertising boards                                              */
  /* ------------------------------------------------------------------ */

  const adBase = track(texs, makeAdTexture(home, away, aniso));
  const ledMat = std('#0a1019', 0.7, 0.2);
  const boards = [];
  function addBoard(axis, side, width, posAlong) {
    // axis 'z': board runs along X at Z = side * BOARD_Z; axis 'x': runs along Z at X = side * BOARD_X.
    const tex = track(texs, adBase.clone());
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(width / 22, 1);
    tex.needsUpdate = true;
    const mat = track(mats, new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: 0xf2f2f2 }));
    const mesh = new THREE.Mesh(track(geos, new THREE.PlaneGeometry(width, 0.92)), mat);
    const housing = new THREE.Mesh(unitBox, ledMat);
    housing.castShadow = false;
    if (axis === 'z') {
      const z = side * BOARD_Z;
      mesh.position.set(posAlong, 0.57, z - side * 0.025);
      mesh.rotation.y = side < 0 ? 0 : Math.PI;
      housing.scale.set(width + 0.2, 0.98, 0.14);
      housing.position.set(posAlong, 0.55, z + side * 0.03);
    } else {
      const x = side * BOARD_X;
      mesh.position.set(x - side * 0.025, 0.57, posAlong);
      mesh.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      housing.scale.set(0.14, 0.98, width + 0.2);
      housing.position.set(x + side * 0.03, 0.55, posAlong);
    }
    group.add(housing, mesh);
    boards.push({ tex, speed: (boards.length % 2 ? -1 : 1) * 0.028 });
  }
  addBoard('z', -1, 111, 0);
  addBoard('z', 1, 111, 0);
  addBoard('x', -1, 68, 0);
  addBoard('x', 1, 68, 0);

  /* ------------------------------------------------------------------ */
  /* Stands: terraces, crowd, walls, roofs                               */
  /* ------------------------------------------------------------------ */

  const stands = [
    { id: 'far', axis: 'z', sign: -1, front: STAND_FRONT_Z, length: 112, rows: sideRows, roof: true, team: home, homeShare: 0.6, awayShare: 0.14, skip: 0.56, seatA: mixCss(home.primary, '#0d1016', 0.4), seatB: '#1c212a' },
    { id: 'near', axis: 'z', sign: 1, front: STAND_FRONT_Z, length: 112, rows: 9, roof: true, team: home, homeShare: 0.58, awayShare: 0.18, skip: 0.72, seatA: mixCss(home.primary, '#0d1016', 0.42), seatB: '#1a1f27' },
    { id: 'homeEnd', axis: 'x', sign: 1, front: STAND_FRONT_X, length: 70, rows: endRows, roof: roofEnds, team: home, homeShare: 0.82, awayShare: 0.08, skip: 0.58, seatA: mixCss(home.primary, '#0d1016', 0.34), seatB: '#1b2029' },
    { id: 'awayEnd', axis: 'x', sign: -1, front: STAND_FRONT_X, length: 70, rows: endRows, roof: roofEnds, team: away, homeShare: 0.1, awayShare: 0.78, skip: 0.58, seatA: mixCss(away.primary, '#0d1016', 0.38), seatB: '#1b2029' },
  ];

  const terraceData = [];
  const fans = [];
  const roofFascia = [];
  const concrete = std('#1a2029', 0.86, 0.05);
  const roofMat = std('#121821', 0.82, 0.25);
  const wallDark = std('#0f141c', 0.88, 0.05);
  const steelMat = std('#2a313b', 0.55, 0.55);

  function fanPalette(team) {
    return [team.primary, team.primary, team.primary, team.secondary, shade(team.primary, 0.24), '#e7e3da', '#20242c'];
  }

  for (const st of stands) {
    const { axis, sign, front, length, rows, roof, team } = st;
    const half = length / 2;
    const P = (u, d, y) => (axis === 'z'
      ? new THREE.Vector3(u, y, sign * (front + d))
      : new THREE.Vector3(sign * (front + d), y, u));
    const S = (along, h, depth) => (axis === 'z' ? new THREE.Vector3(along, h, depth) : new THREE.Vector3(depth, h, along));

    // Front wall.
    const fw = new THREE.Mesh(unitBox, concrete);
    fw.position.copy(P(0, -0.06, 0.52));
    fw.scale.copy(S(length, 1.04, 0.24));
    group.add(fw);
    const fwTrim = new THREE.Mesh(unitBox, std(mixCss(team.primary, '#0b0d11', 0.2), 0.55, 0.15));
    fwTrim.position.copy(P(0, -0.2, 0.9));
    fwTrim.scale.copy(S(length, 0.16, 0.12));
    group.add(fwTrim);

    // Terraces split into blocks for a seated-colour checker pattern.
    const nSeg = Math.max(2, Math.round(length / 13));
    const segLen = length / nSeg;
    const colA = new THREE.Color(st.seatA), colB = new THREE.Color(st.seatB);
    for (let r = 0; r < rows; r++) {
      const topY = BASE_Y + r * RISE;
      const d = ROW_D * (r + 0.5);
      for (let j = 0; j < nSeg; j++) {
        const u = -half + (j + 0.5) * segLen;
        terraceData.push({
          pos: P(u, d, topY - 0.33),
          scale: S(segLen - 0.02, 0.66, ROW_D),
          color: (r + j) % 2 ? colA : colB,
        });
      }

      // Crowd in this row.
      const spacing = 1.14;
      const n = Math.floor(length / spacing);
      const homePal = fanPalette(home);
      const awayPal = fanPalette(away);
      for (let i = 0; i < n; i++) {
        if (rng() < st.skip) continue;
        const u = -half + 0.5 + i * spacing + (rng() - 0.5) * 0.34;
        const dd = d + (rng() - 0.5) * 0.24;
        const roll = rng();
        let col;
        if (roll < st.homeShare) col = homePal[Math.floor(rng() * homePal.length)];
        else if (roll < st.homeShare + st.awayShare) col = awayPal[Math.floor(rng() * awayPal.length)];
        else col = NEUTRALS[Math.floor(rng() * NEUTRALS.length)];
        const hVar = rng() * 0.14;
        const wVar = rng();
        const p = P(u, dd, 0);
        fans.push({
          x: p.x, z: p.z,
          torsoY: topY + 0.31 + hVar * 0.7,
          headY: topY + 0.67 + hVar,
          sx: 0.82 + wVar * 0.28, sy: 0.92 + hVar * 1.1,
          torsoColor: new THREE.Color(col),
          skinColor: new THREE.Color(SKIN_TONES[Math.floor(rng() * SKIN_TONES.length)]),
        });
      }
    }

    // Back wall and roof.
    const backD = rows * ROW_D + 0.35;
    const topLast = BASE_Y + (rows - 1) * RISE;
    const wallH = topLast + 2.7;
    const bw = new THREE.Mesh(unitBox, wallDark);
    bw.position.copy(P(0, backD, wallH / 2));
    bw.scale.copy(S(length + 0.6, wallH, 0.42));
    group.add(bw);

    if (roof) {
      const dFront = -1.5;
      const dBack = backD + 0.5;
      const depth = dBack - dFront;
      const dC = (dFront + dBack) / 2;
      const yF = 12.85, yB = 14.25;
      const slope = Math.atan2(yB - yF, depth);
      const rf = new THREE.Mesh(unitBox, roofMat);
      rf.position.copy(P(0, dC, (yF + yB) / 2));
      rf.scale.copy(S(length + 2.4, 0.22, depth));
      if (axis === 'z') rf.rotation.x = -sign * slope;
      else rf.rotation.z = sign * slope;
      group.add(rf);

      // Coloured fascia along the roof edge.
      const fMat = std(mixCss(team.primary, '#0b0d11', 0.12), 0.5, 0.2, { emissive: new THREE.Color(team.primary), emissiveIntensity: 0.22 });
      const fascia = new THREE.Mesh(unitBox, fMat);
      fascia.position.copy(P(0, dFront - 0.02, yF - 0.14));
      fascia.scale.copy(S(length + 2.4, 0.42, 0.2));
      group.add(fascia);
      roofFascia.push({ st, yF, dFront });

      // Support columns.
      for (let k = 0; k < 5; k++) {
        const u = -half + 4 + k * ((length - 8) / 4);
        const col = new THREE.Mesh(unitCyl, steelMat);
        col.position.copy(P(u, dBack - 0.2, yB / 2));
        col.scale.set(0.17, yB, 0.17);
        group.add(col);
      }
    }
  }

  // Instanced terraces.
  const terraceMesh = new THREE.InstancedMesh(unitBox, track(mats, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0 })), terraceData.length);
  const dummy = new THREE.Object3D();
  terraceData.forEach((d, i) => {
    dummy.position.copy(d.pos);
    dummy.scale.copy(d.scale);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    terraceMesh.setMatrixAt(i, dummy.matrix);
    terraceMesh.setColorAt(i, d.color);
  });
  terraceMesh.instanceMatrix.needsUpdate = true;
  if (terraceMesh.instanceColor) terraceMesh.instanceColor.needsUpdate = true;
  group.add(terraceMesh);

  // Instanced crowd.
  const torsoGeo = track(geos, new THREE.CapsuleGeometry(0.17, 0.24, 1, 6));
  const headGeo = track(geos, new THREE.SphereGeometry(0.1, 7, 5));
  const torsoMesh = new THREE.InstancedMesh(torsoGeo, track(mats, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 })), fans.length);
  const headMesh = new THREE.InstancedMesh(headGeo, track(mats, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0 })), fans.length);
  fans.forEach((f, i) => {
    dummy.position.set(f.x, f.torsoY, f.z);
    dummy.scale.set(f.sx, f.sy, f.sx);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    torsoMesh.setMatrixAt(i, dummy.matrix);
    torsoMesh.setColorAt(i, f.torsoColor);
    dummy.position.set(f.x, f.headY, f.z);
    dummy.scale.set(f.sx * 0.98, f.sy, f.sx * 0.98);
    dummy.updateMatrix();
    headMesh.setMatrixAt(i, dummy.matrix);
    headMesh.setColorAt(i, f.skinColor);
  });
  torsoMesh.instanceMatrix.needsUpdate = true;
  headMesh.instanceMatrix.needsUpdate = true;
  if (torsoMesh.instanceColor) torsoMesh.instanceColor.needsUpdate = true;
  if (headMesh.instanceColor) headMesh.instanceColor.needsUpdate = true;
  group.add(torsoMesh, headMesh);

  /* ------------------------------------------------------------------ */
  /* Roof banners and end tifos                                          */
  /* ------------------------------------------------------------------ */

  const farFascia = roofFascia.find((r) => r.st.id === 'far');
  if (farFascia) {
    const bTex = track(texs, makeBannerTexture(ground.name, `${ground.est}  ·  ${home.city.toUpperCase()}  ·  GOLDEN GOAL`, home, aniso));
    const bMat = track(mats, new THREE.MeshStandardMaterial({ map: bTex, roughness: 0.7, metalness: 0, emissive: new THREE.Color(0xffffff), emissiveMap: bTex, emissiveIntensity: 0.35 }));
    const zFront = -(farFascia.st.front + farFascia.dFront) + 0.12;
    const banner = new THREE.Mesh(track(geos, new THREE.PlaneGeometry(26, 2.6)), bMat);
    banner.position.set(0, farFascia.yF - 1.35, zFront);
    group.add(banner);
  }

  for (const r of roofFascia) {
    if (r.st.axis !== 'x') continue;
    const isHomeEnd = r.st.id === 'homeEnd';
    const team = isHomeEnd ? home : away;
    const tTex = track(texs, makeTifoTexture(team.city, isHomeEnd ? 'This is our home' : 'Away end', team, isHomeEnd, aniso));
    const tMat = track(mats, new THREE.MeshStandardMaterial({ map: tTex, roughness: 0.75, metalness: 0, emissive: new THREE.Color(0xffffff), emissiveMap: tTex, emissiveIntensity: 0.22 }));
    const x = r.st.sign * (r.st.front + r.dFront - 0.12);
    const tifo = new THREE.Mesh(track(geos, new THREE.PlaneGeometry(15, 5.2)), tMat);
    tifo.position.set(x, r.yF - 2.2, 0);
    tifo.rotation.y = r.st.sign > 0 ? -Math.PI / 2 : Math.PI / 2;
    group.add(tifo);
  }

  /* ------------------------------------------------------------------ */
  /* Floodlights                                                         */
  /* ------------------------------------------------------------------ */

  const lampTex = track(texs, makeLampTexture());
  const lampMat = track(mats, new THREE.MeshBasicMaterial({ map: lampTex, toneMapped: false }));
  const glowTex = track(texs, makeGlowTexture());
  const glowMat = track(mats, new THREE.SpriteMaterial({ map: glowTex, color: 0xdfeeff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const mx = sx * 58.6, mz = sz * 37.9;
      const mast = new THREE.Mesh(unitCyl, steelMat);
      mast.position.set(mx, 15.5, mz);
      mast.scale.set(0.28, 31, 0.28);
      group.add(mast);
      const head = new THREE.Group();
      head.position.set(mx, 30.8, mz);
      const yaw = Math.atan2(-mx, -mz);
      head.rotation.y = yaw;
      head.rotation.x = 0.34;
      const housing = new THREE.Mesh(unitBox, std('#171c24', 0.6, 0.5));
      housing.scale.set(6.4, 3.7, 0.5);
      head.add(housing);
      const lamps = new THREE.Mesh(track(geos, new THREE.PlaneGeometry(6.0, 3.3)), lampMat);
      lamps.position.z = 0.27;
      head.add(lamps);
      group.add(head);
      const glow = new THREE.Sprite(glowMat);
      glow.position.set(mx * 0.93, 31.2, mz * 0.93);
      glow.scale.set(17, 9.5, 1);
      group.add(glow);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Big screen                                                          */
  /* ------------------------------------------------------------------ */

  const screen = makeScreenTexture(aniso);
  texs.push(screen.texture);
  const scrGroup = new THREE.Group();
  scrGroup.position.set(-30, 14.7, -42.8);
  scrGroup.rotation.x = 0.17;
  const scrFrame = new THREE.Mesh(unitBox, std('#0b0e13', 0.6, 0.4));
  scrFrame.scale.set(12.4, 4.3, 0.5);
  scrFrame.position.z = -0.3;
  scrGroup.add(scrFrame);
  const scrPlane = new THREE.Mesh(
    track(geos, new THREE.PlaneGeometry(11.7, 3.65)),
    track(mats, new THREE.MeshBasicMaterial({ map: screen.texture, toneMapped: false })),
  );
  scrPlane.position.z = 0.02;
  scrGroup.add(scrPlane);
  for (const s of [-1, 1]) {
    const strut = new THREE.Mesh(unitBox, steelMat);
    strut.scale.set(0.16, 2.6, 0.16);
    strut.position.set(s * 4.6, -3.1, -0.5);
    scrGroup.add(strut);
  }
  group.add(scrGroup);

  let screenKey = '';
  function drawScreen(state) {
    if (!state) return;
    const clock = matchClock ? matchClock(state) : 0;
    const secs = Math.max(0, Math.ceil(clock));
    const mm = Math.floor(secs / 60), ss = String(secs % 60).padStart(2, '0');
    const h = state.teams[0], a = state.teams[1];
    const key = `${h.id}|${a.id}|${state.score[0]}-${state.score[1]}|${mm}:${ss}|${state.half}`;
    if (key === screenKey) return;
    screenKey = key;
    const x = screen.ctx, W = 768, H = 256;
    const bg = x.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0c1422');
    bg.addColorStop(1, '#060a12');
    x.fillStyle = bg;
    x.fillRect(0, 0, W, H);
    x.fillStyle = h.primary;
    x.fillRect(0, 0, W * 0.36, 14);
    x.fillStyle = a.primary;
    x.fillRect(W * 0.36, 0, W * 0.64, 14);
    x.fillStyle = 'rgba(255,255,255,0.07)';
    x.fillRect(0, 14, W, 2);
    // Team blocks.
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = '#f4f5f8';
    x.font = '900 88px "Arial Black", Impact, "Segoe UI", sans-serif';
    x.fillText(h.short, 122, 116);
    x.fillText(a.short, W - 122, 116);
    x.fillStyle = 'rgba(244,245,248,0.6)';
    x.font = '600 22px "Segoe UI", system-ui, Arial, sans-serif';
    x.fillText(h.name.toUpperCase(), 122, 178);
    x.fillText(a.name.toUpperCase(), W - 122, 178);
    // Score plate.
    x.fillStyle = 'rgba(255,255,255,0.08)';
    x.fillRect(W / 2 - 132, 36, 264, 120);
    x.fillStyle = '#ffffff';
    x.font = '900 92px "Arial Black", Impact, "Segoe UI", sans-serif';
    x.fillText(`${state.score[0]} – ${state.score[1]}`, W / 2, 100);
    x.fillStyle = '#cfe0f7';
    x.font = '700 32px "Courier New", ui-monospace, monospace';
    x.fillText(`${mm}:${ss}`, W / 2, 188);
    x.fillStyle = 'rgba(244,245,248,0.6)';
    x.font = '600 18px "Segoe UI", system-ui, Arial, sans-serif';
    x.fillText(state.half === 1 ? 'FIRST HALF' : 'SECOND HALF', W / 2, 222);
    // Footer ticker.
    x.fillStyle = '#0f1a2c';
    x.fillRect(0, H - 26, W, 26);
    x.fillStyle = '#9fb4d0';
    x.font = '700 15px "Segoe UI", system-ui, Arial, sans-serif';
    x.fillText(`${ground.name.toUpperCase()}  ·  GOLDEN GOAL  ·  ELEVEN-A-SIDE`, W / 2, H - 12);
    screen.texture.needsUpdate = true;
  }

  /* ------------------------------------------------------------------ */
  /* Goals and nets                                                      */
  /* ------------------------------------------------------------------ */

  const postMat = std('#f2f4f7', 0.32, 0.15);
  const netBase = track(texs, makeNetTexture(aniso));
  const goals = { '-1': null, '1': null };

  function buildGoal(sideSign) {
    const lineX = sideSign * PITCH_HX;
    const backX = lineX + sideSign * GOAL_DEPTH;
    const backH = GOAL_HEIGHT * 0.55;
    const postR = 0.06;
    const barR = 0.055;
    const cyl = (r, len, pos, rot) => {
      const m = new THREE.Mesh(unitCyl, postMat);
      m.scale.set(r, len, r);
      m.position.copy(pos);
      if (rot) m.rotation.copy(rot);
      m.castShadow = true;
      group.add(m);
    };
    // Main frame.
    cyl(postR, GOAL_HEIGHT, new THREE.Vector3(lineX, GOAL_HEIGHT / 2, -GOAL_HALF));
    cyl(postR, GOAL_HEIGHT, new THREE.Vector3(lineX, GOAL_HEIGHT / 2, GOAL_HALF));
    cyl(barR, GOAL_HALF * 2 + 0.12, new THREE.Vector3(lineX, GOAL_HEIGHT, 0), new THREE.Euler(Math.PI / 2, 0, 0));
    // Rear frame.
    cyl(0.035, backH, new THREE.Vector3(backX, backH / 2, -GOAL_HALF));
    cyl(0.035, backH, new THREE.Vector3(backX, backH / 2, GOAL_HALF));
    cyl(0.035, GOAL_HALF * 2, new THREE.Vector3(backX, backH, 0), new THREE.Euler(Math.PI / 2, 0, 0));
    // Ground bars and top stays.
    for (const s of [-1, 1]) {
      cyl(0.03, GOAL_DEPTH, new THREE.Vector3((lineX + backX) / 2, 0.03, s * GOAL_HALF), new THREE.Euler(0, 0, Math.PI / 2));
      const dx = backX - lineX, dy = backH - GOAL_HEIGHT, len = Math.hypot(dx, dy);
      const stay = new THREE.Mesh(unitCyl, postMat);
      stay.scale.set(0.035, len, 0.035);
      stay.position.set((lineX + backX) / 2, (GOAL_HEIGHT + backH) / 2, s * GOAL_HALF);
      stay.rotation.z = Math.atan2(dx, dy) * -1;
      group.add(stay);
    }

    const nets = [];
    const addNet = (fn, nx, ny, ru, rv, dir) => {
      const n = netSurface(fn, nx, ny, netBase, ru, rv, dir);
      group.add(n.mesh);
      nets.push(n);
    };
    // Back net.
    addNet((u, v) => [backX, v * backH, (u * 2 - 1) * GOAL_HALF], 12, 5, 9, 3, [sideSign, 0, 0]);
    // Sloped roof net.
    addNet((u, v) => [lineX + (backX - lineX) * v, GOAL_HEIGHT + (backH - GOAL_HEIGHT) * v, (u * 2 - 1) * GOAL_HALF], 12, 5, 9, 4, [sideSign * 0.55, -0.45, 0]);
    // Side nets.
    for (const s of [-1, 1]) {
      addNet((u, v) => [lineX + (backX - lineX) * u, v * (GOAL_HEIGHT + (backH - GOAL_HEIGHT) * u), s * GOAL_HALF], 6, 4, 5, 4, [sideSign * 0.4, 0, s * 0.8]);
    }
    return { sideSign, nets };
  }
  goals['-1'] = buildGoal(-1);
  goals['1'] = buildGoal(1);

  const ripples = { '-1': { amp: 0 }, '1': { amp: 0 } };
  function rippleGoal(sideSign) {
    ripples[sideSign < 0 ? '-1' : '1'].amp = 1;
  }
  function updateNets(dt, time) {
    for (const key of ['-1', '1']) {
      const rp = ripples[key];
      if (rp.amp < 0.004) continue;
      rp.amp *= Math.exp(-1.9 * dt);
      for (const net of goals[key].nets) {
        const pos = net.geo.attributes.position;
        const { origins, weights, dir } = net;
        const [dx, dy, dz] = dir;
        for (let i = 0; i < net.count; i++) {
          const w = weights[i];
          const d = rp.amp * 0.22 * w * Math.sin(time * 19 + i * 1.7);
          pos.setXYZ(i, origins[i * 3] + dx * d, origins[i * 3 + 1] + dy * d, origins[i * 3 + 2] + dz * d);
        }
        pos.needsUpdate = true;
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Corner flags and dugouts                                            */
  /* ------------------------------------------------------------------ */

  const flags = [];
  const poleMat = std('#e9ebee', 0.5, 0.2);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * PITCH_HX, 0, sz * PITCH_HZ);
      const pole = new THREE.Mesh(unitCyl, poleMat);
      pole.scale.set(0.028, 1.55, 0.028);
      pole.position.y = 0.775;
      pivot.add(pole);
      const flagMat = std(sx > 0 ? (sz > 0 ? home.primary : away.primary) : (sz > 0 ? home.secondary : away.primary), 0.75, 0, { side: THREE.DoubleSide });
      const flag = new THREE.Mesh(track(geos, new THREE.PlaneGeometry(0.5, 0.34)), flagMat);
      flag.position.set(0.25, 1.37, 0);
      pivot.add(flag);
      group.add(pivot);
      flags.push({ pivot, base: Math.atan2(-sz, -sx) + 0.5, phase: rng() * TAU });
    }
  }

  // Dugouts between the near LED board and the near stand.
  const dugMat = std('#161c26', 0.45, 0.3);
  const glassMat = track(mats, new THREE.MeshStandardMaterial({ color: 0x9fc2e8, roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.16 }));
  for (const sx of [-1, 1]) {
    const dg = new THREE.Group();
    dg.position.set(sx * 9.5, 0, 38.65);
    const roofD = new THREE.Mesh(unitBox, dugMat);
    roofD.scale.set(6.2, 0.1, 1.35); roofD.position.y = 2.15;
    const backD = new THREE.Mesh(unitBox, glassMat);
    backD.scale.set(6.0, 2.0, 0.08); backD.position.set(0, 1.1, 0.55);
    dg.add(roofD, backD);
    for (const s of [-1, 1]) {
      const side = new THREE.Mesh(unitBox, glassMat);
      side.scale.set(0.08, 2.0, 1.2); side.position.set(s * 3.0, 1.1, 0);
      dg.add(side);
    }
    const bench = new THREE.Mesh(unitBox, std(sx < 0 ? home.primary : away.primary, 0.7, 0));
    bench.scale.set(5.2, 0.5, 0.45); bench.position.set(0, 0.42, 0.32);
    dg.add(bench);
    group.add(dg);
  }

  /* ------------------------------------------------------------------ */
  /* Animation                                                           */
  /* ------------------------------------------------------------------ */

  let celebrate = 0;
  function update(dt, time, state) {
    for (const b of boards) {
      b.tex.offset.x = (b.tex.offset.x + dt * b.speed) % 1;
    }
    for (const f of flags) {
      f.pivot.rotation.y = f.base + Math.sin(time * 2.7 + f.phase) * 0.32 + Math.sin(time * 5.1 + f.phase) * 0.08;
    }
    updateNets(dt, time);
    celebrate *= Math.exp(-1.6 * dt);
    const bob = Math.abs(Math.sin(time * 15)) * 0.11 * celebrate;
    torsoMesh.position.y = bob;
    headMesh.position.y = bob;
    drawScreen(state);
  }
  function celebrateNow() { celebrate = 1; }
  function setNarrow(narrow) { scrGroup.visible = !narrow; }

  return {
    group, ground, update, rippleGoal, celebrate: celebrateNow, drawScreen, setNarrow,
    dispose() {
      disposeAll();
      for (const key of ['-1', '1']) {
        for (const n of goals[key].nets) { n.geo.dispose(); n.mat.dispose(); n.tex.dispose(); }
      }
    },
  };
}
