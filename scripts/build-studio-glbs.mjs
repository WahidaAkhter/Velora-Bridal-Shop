import fs from 'fs';
import path from 'path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

// Polyfill FileReader for GLTFExporter binary export in Node.js
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend?.({ target: this });
  }
  async readAsDataURL(blob) {
    const buf = Buffer.from(await blob.arrayBuffer());
    this.result = `data:${blob.type || 'application/octet-stream'};base64,${buf.toString('base64')}`;
    this.onloadend?.({ target: this });
  }
};

const ROOT = path.resolve(import.meta.dirname, '..');
const MODELS_DIR = path.join(ROOT, 'public/models');
const GOWNS_DIR = path.join(MODELS_DIR, 'gowns');
const ACCESSORIES_DIR = path.join(MODELS_DIR, 'accessories');
fs.mkdirSync(GOWNS_DIR, { recursive: true });
fs.mkdirSync(ACCESSORIES_DIR, { recursive: true });

const ORIGIN_OFFSET = new THREE.Vector3(0, -0.001, -0.100);

const exportGLB = (object3d, outPath) => new Promise((resolve, reject) => {
  const exporter = new GLTFExporter();
  exporter.parse(
    object3d,
    (arrayBuffer) => {
      fs.writeFileSync(outPath, Buffer.from(arrayBuffer));
      resolve(arrayBuffer.byteLength);
    },
    reject,
    { binary: true }
  );
});

const loadBaseMannequinData = () => new Promise((resolve, reject) => {
  const buf = fs.readFileSync(path.join(MODELS_DIR, 'female-fashion-base.glb'));
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  new GLTFLoader().parse(ab, '', (gltf) => {
    gltf.scene.updateMatrixWorld(true);
    const baseMesh = gltf.scene.getObjectByName('base');
    const pos = baseMesh.geometry.attributes.position;
    const uv = baseMesh.geometry.attributes.uv;
    const index = baseMesh.geometry.index;
    const v = new THREE.Vector3();
    const t = new THREE.Vector3();
    const deformedPositions = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      if (baseMesh.isSkinnedMesh) {
        baseMesh.applyBoneTransform(i, t.copy(v));
        t.applyMatrix4(baseMesh.matrixWorld);
      } else {
        t.copy(v).applyMatrix4(baseMesh.matrixWorld);
      }
      t.add(ORIGIN_OFFSET);
      deformedPositions[i * 3] = t.x;
      deformedPositions[i * 3 + 1] = t.y;
      deformedPositions[i * 3 + 2] = t.z;
    }

    const boneWorld = (name) => {
      const b = gltf.scene.getObjectByName(name);
      if (!b) return null;
      return b.getWorldPosition(new THREE.Vector3()).add(ORIGIN_OFFSET);
    };

    const bones = {
      head: boneWorld('head'),
      neck01: boneWorld('neck01'),
      neck02: boneWorld('neck02'),
      neck03: boneWorld('neck03'),
      clavicleL: boneWorld('clavicleL'),
      clavicleR: boneWorld('clavicleR'),
      shoulder01L: boneWorld('shoulder01L'),
      shoulder01R: boneWorld('shoulder01R'),
      upperarm01L: boneWorld('upperarm01L'),
      upperarm02L: boneWorld('upperarm02L'),
      lowerarm01L: boneWorld('lowerarm01L'),
      lowerarm02L: boneWorld('lowerarm02L'),
      wristL: boneWorld('wristL'),
      upperarm01R: boneWorld('upperarm01R'),
      upperarm02R: boneWorld('upperarm02R'),
      lowerarm01R: boneWorld('lowerarm01R'),
      lowerarm02R: boneWorld('lowerarm02R'),
      wristR: boneWorld('wristR'),
      spine01: boneWorld('spine01'),
      spine02: boneWorld('spine02'),
      spine03: boneWorld('spine03'),
      spine04: boneWorld('spine04'),
      spine05: boneWorld('spine05')
    };

    resolve({ deformedPositions, uv, index, vertCount: pos.count, bones });
  }, reject);
});

/**
 * Create a completely smooth, blank, featureless head sculpt on the real anatomical
 * female base mesh, removing all eyes/nose/mouth/ears/nipple/nail submeshes.
 */
const buildFacelessMannequin = (data) => {
  const positions = new Float32Array(data.deformedPositions);
  const count = data.vertCount;

  // Centerline of head along Z as a function of Y
  const headCz = (y) => {
    const t = THREE.MathUtils.clamp((y - 1.38) / (1.592 - 1.38), 0, 1);
    return THREE.MathUtils.lerp(-0.042, -0.056, t);
  };
  const headRx = (y) => {
    const t = THREE.MathUtils.clamp((y - 1.385) / (1.592 - 1.385), 0, 1);
    // Natural oval cranium narrowing cleanly at jaw and crown
    if (t < 0.25) return THREE.MathUtils.lerp(0.047, 0.068, t / 0.25);
    if (t < 0.62) return THREE.MathUtils.lerp(0.068, 0.072, (t - 0.25) / 0.37);
    return 0.072 * Math.sqrt(Math.max(0.01, 1 - Math.pow((t - 0.62) / 0.38, 2)));
  };
  const headRzFront = (y) => {
    const t = THREE.MathUtils.clamp((y - 1.385) / (1.592 - 1.385), 0, 1);
    if (t < 0.14) return THREE.MathUtils.lerp(0.058, 0.077, t / 0.14); // chin contour
    if (t < 0.65) return THREE.MathUtils.lerp(0.077, 0.088, Math.sin(((t - 0.14) / 0.51) * Math.PI * 0.5));
    return 0.088 * Math.sqrt(Math.max(0.01, 1 - Math.pow((t - 0.65) / 0.35, 2)));
  };

  // Sculpt-project upper neck/head front & ear zones smoothly onto a blank egg/jaw profile
  for (let i = 0; i < count; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];

    if (y >= 1.382) {
      const cz = headCz(y);
      const dz = z - cz;
      const rx = headRx(y);
      const rz = headRzFront(y);
      const ang = Math.atan2(x, dz); // 0 = front (+Z)
      const absAng = Math.abs(ang);

      // Front face zone (absAng < 1.85 rad): completely smooth featureless plane
      // Ears zone (absAng 1.25..2.05, y 1.40..1.52): tuck ears flush to smooth cranium
      const targetR = (rx * rz) / Math.hypot(rz * Math.sin(ang), rx * Math.cos(ang));
      const curR = Math.hypot(x, dz);

      const heightBlend = THREE.MathUtils.smoothstep(y, 1.382, 1.412);
      // Smoothly blend front face (0..1.95 rad) and ear region, keeping natural back skull
      const frontBlend = absAng < 1.95 ? THREE.MathUtils.smoothstep(1.95 - absAng, 0, 0.65) : 0;
      const blend = heightBlend * frontBlend;

      if (blend > 0 && curR > 1e-4) {
        const finalR = THREE.MathUtils.lerp(curR, targetR, blend);
        const scale = finalR / curR;
        positions[i * 3] = x * scale;
        positions[i * 3 + 2] = cz + dz * scale;
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  if (data.uv) geom.setAttribute('uv', data.uv.clone());
  if (data.index) geom.setIndex(data.index.clone());
  geom.computeVertexNormals();

  // Matte warm alabaster ivory dressmaking mannequin material (no wood, no metal, no shine)
  const mat = new THREE.MeshPhysicalMaterial({
    name: 'MannequinMattePorcelain',
    color: new THREE.Color('#eee6da'),
    roughness: 0.76,
    metalness: 0.0,
    sheen: 0.18,
    sheenColor: new THREE.Color('#f8f2e9'),
    sheenRoughness: 0.85,
    clearcoat: 0.0
  });

  const mesh = new THREE.Mesh(geom, mat);
  mesh.name = 'velora-faceless-mannequin-body';
  const group = new THREE.Group();
  group.name = 'velora-mannequin-faceless';
  group.add(mesh);

  return { group, positions };
};

/**
 * Spatial surface sampler built directly from the baked mannequin body vertices.
 * Returns the maximum radial distance from (0, y, cz(y)) in each angular sector
 * so garments are guaranteed to wrap cleanly around the real torso/hips without clipping.
 */
const createBodySurfaceSampler = (positions, vertCount) => {
  const pts = [];
  for (let i = 0; i < vertCount; i++) {
    pts.push([positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]]);
  }

  const torsoCz = (y) => {
    if (y < 0.75) return -0.068;
    if (y < 0.90) return THREE.MathUtils.lerp(-0.075, -0.052, (y - 0.75) / 0.15);
    if (y < 1.05) return THREE.MathUtils.lerp(-0.052, -0.043, (y - 0.90) / 0.15);
    if (y < 1.20) return THREE.MathUtils.lerp(-0.043, -0.052, (y - 1.05) / 0.15);
    if (y < 1.33) return THREE.MathUtils.lerp(-0.052, -0.078, (y - 1.20) / 0.13);
    return -0.072;
  };

  // Precompute smoothed radial envelope for y in [0.02, 1.38] at 72 angles
  const N_ANG = 72;
  const sampleRing = (yTarget, excludeArms = true) => {
    const cz = torsoCz(yTarget);
    const band = pts.filter(([x, y, z]) => {
      if (Math.abs(y - yTarget) > 0.016) return false;
      if (excludeArms && yTarget >= 0.85 && yTarget <= 1.29) {
        // Arms detach outward past |x| > 0.172 at y<1.20, |x| > 0.185 at y=1.24
        const maxTorsoX = yTarget < 1.06 ? 0.155 : yTarget < 1.20 ? 0.165 : 0.178;
        if (Math.abs(x) > maxTorsoX) return false;
      }
      if (yTarget < 0.85 && Math.abs(x) > 0.24) return false;
      return z > -0.25 && z < 0.15;
    });

    const raw = new Float32Array(N_ANG);
    for (let k = 0; k < N_ANG; k++) {
      const ang = (k / N_ANG) * Math.PI * 2; // 0 = front (+Z), PI/2 = +X
      const sx = Math.sin(ang);
      const sz = Math.cos(ang);
      let maxR = 0.05;
      for (const [x, , z] of band) {
        const dz = z - cz;
        const pAng = Math.atan2(x, dz);
        let diff = Math.abs(pAng - ang);
        if (diff > Math.PI) diff = 2 * Math.PI - diff;
        if (diff < 0.24) {
          const r = Math.hypot(x, dz);
          if (r > maxR) maxR = r;
        }
      }
      raw[k] = maxR;
    }

    // Symmetrize & smooth left/right for tailoring symmetry
    const sym = new Float32Array(N_ANG);
    for (let k = 0; k < N_ANG; k++) {
      const mirror = (N_ANG - k) % N_ANG;
      sym[k] = Math.max(raw[k], raw[mirror]);
    }
    const smooth = new Float32Array(N_ANG);
    for (let k = 0; k < N_ANG; k++) {
      const prev = sym[(k - 1 + N_ANG) % N_ANG];
      const cur = sym[k];
      const next = sym[(k + 1) % N_ANG];
      smooth[k] = prev * 0.22 + cur * 0.56 + next * 0.22;
    }
    return { cz, radii: smooth };
  };

  // Sample neck/arm cross-section radius near a spline point
  const sampleArmRadius = (p, tangent) => {
    let maxR = 0.028;
    for (const [vx, vy, vz] of pts) {
      const dx = vx - p.x, dy = vy - p.y, dz = vz - p.z;
      const along = dx * tangent.x + dy * tangent.y + dz * tangent.z;
      if (Math.abs(along) > 0.025) continue;
      const dSq = dx * dx + dy * dy + dz * dz - along * along;
      if (dSq > 0 && dSq < 0.008) {
        const r = Math.sqrt(dSq);
        if (r > maxR) maxR = r;
      }
    }
    return Math.min(maxR, 0.068);
  };

  return { torsoCz, sampleRing, sampleArmRadius, pts, N_ANG };
};

/**
 * Loft a closed ring sequence into a clean UV-mapped, double-walled or clean-normal BufferGeometry
 * relative to a given local anchor point (so item.position = anchor).
 */
const buildLoftedGarmentGeometry = (rings, anchor, { radialSegments = 96, solidify = 0, uvTileU = 2, uvTileV = 2 } = {}) => {
  const numRings = rings.length;
  const cols = radialSegments + 1;
  const positions = [];
  const uvs = [];
  const indices = [];

  const pushSurface = (offset = 0, flip = false) => {
    const baseVertexOffset = positions.length / 3;
    for (let r = 0; r < numRings; r++) {
      const ring = rings[r];
      const vCoord = (r / (numRings - 1)) * uvTileV;
      for (let s = 0; s <= radialSegments; s++) {
        const uNorm = s / radialSegments;
        const ang = uNorm * Math.PI * 2;
        const rad = ring.getRadius(ang) + offset;
        const y = ring.getY(ang);
        const x = Math.sin(ang) * rad - anchor[0];
        const z = ring.cz + Math.cos(ang) * rad - anchor[2];
        positions.push(x, y - anchor[1], z);
        uvs.push(uNorm * uvTileU, vCoord);
      }
    }
    for (let r = 0; r < numRings - 1; r++) {
      for (let s = 0; s < radialSegments; s++) {
        const a = baseVertexOffset + r * cols + s;
        const b = a + cols;
        if (!flip) {
          indices.push(a, a + 1, b, b, a + 1, b + 1);
        } else {
          indices.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
    }
    return baseVertexOffset;
  };

  const outerStart = pushSurface(0, false);
  if (solidify > 0) {
    const innerStart = pushSurface(-solidify, true);
    // Stitch top rim & bottom hem
    for (let s = 0; s < radialSegments; s++) {
      // Bottom rim (r = 0)
      const ob = outerStart + s;
      const ib = innerStart + s;
      indices.push(ob, ib, ob + 1, ib, ib + 1, ob + 1);
      // Top rim (r = numRings - 1)
      const ot = outerStart + (numRings - 1) * cols + s;
      const it = innerStart + (numRings - 1) * cols + s;
      indices.push(ot, ot + 1, it, it, ot + 1, it + 1);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
};

/**
 * Build an open-arc lofted garment (e.g., open-front overskirt, Watteau cape, veil, capelet).
 */
const buildOpenArcSurface = (rows, colsCount, getPoint, anchor, { thickness = 0 } = {}) => {
  const positions = [];
  const uvs = [];
  const indices = [];

  const pushGrid = (normalSign, offset) => {
    const base = positions.length / 3;
    const grid = [];
    for (let r = 0; r < rows; r++) {
      const v = r / (rows - 1);
      const rowPts = [];
      for (let c = 0; c < colsCount; c++) {
        const u = c / (colsCount - 1);
        const p = getPoint(u, v);
        rowPts.push(p);
      }
      grid.push(rowPts);
    }

    for (let r = 0; r < rows; r++) {
      const v = r / (rows - 1);
      for (let c = 0; c < colsCount; c++) {
        const u = c / (colsCount - 1);
        const p = grid[r][c];
        const pr = grid[Math.min(rows - 1, r + 1)][c];
        const pl = grid[Math.max(0, r - 1)][c];
        const pc1 = grid[r][Math.min(colsCount - 1, c + 1)];
        const pc0 = grid[r][Math.max(0, c - 1)];
        const du = new THREE.Vector3().subVectors(pc1, pc0);
        const dv = new THREE.Vector3().subVectors(pr, pl);
        const n = new THREE.Vector3().crossVectors(du, dv).normalize();
        if (n.lengthSq() < 0.01) n.set(0, 0, -1);
        positions.push(
          p.x + n.x * offset * normalSign - anchor[0],
          p.y + n.y * offset * normalSign - anchor[1],
          p.z + n.z * offset * normalSign - anchor[2]
        );
        uvs.push(u * 2, v * 2);
      }
    }

    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < colsCount - 1; c++) {
        const a = base + r * colsCount + c;
        const b = a + colsCount;
        if (normalSign > 0) indices.push(a, a + 1, b, b, a + 1, b + 1);
        else indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    return base;
  };

  pushGrid(1, 0);
  if (thickness > 0) pushGrid(-1, thickness);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
};

/**
 * Sample smoothed radius from sampler ring at arbitrary angle theta.
 */
const interpRadius = (ringData, ang) => {
  const N = ringData.radii.length;
  let norm = ((ang % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const fIdx = (norm / (Math.PI * 2)) * N;
  const i0 = Math.floor(fIdx) % N;
  const i1 = (i0 + 1) % N;
  const frac = fIdx - Math.floor(fIdx);
  return THREE.MathUtils.lerp(ringData.radii[i0], ringData.radii[i1], frac);
};

// PBR Bridal Material library (supports dynamic colour re-tinting at runtime)
const makeFabricMat = (name, hex, opts = {}) => new THREE.MeshPhysicalMaterial({
  name,
  color: new THREE.Color(hex),
  roughness: opts.roughness ?? 0.44,
  metalness: opts.metalness ?? 0.01,
  sheen: opts.sheen ?? 0.45,
  sheenColor: new THREE.Color('#fffaf4'),
  sheenRoughness: 0.55,
  clearcoat: opts.clearcoat ?? 0.06,
  clearcoatRoughness: 0.45,
  side: THREE.DoubleSide,
  transparent: Boolean(opts.transparent),
  opacity: opts.opacity ?? 1,
  depthWrite: opts.depthWrite ?? !opts.transparent
});

const ANCHORS = {
  waist: [0, 1.02, -0.043],
  head: [0, 1.545, -0.075],
  shoulders: [0, 1.298, -0.080],
  neck: [0, 1.358, -0.072],
  chest: [0, 1.15, -0.048],
  hip: [0, 1.02, -0.043],
  arms: [0, 1.262, -0.079]
};

/**
 * Check garment vertices against mannequin vertices in world space for zero body penetration.
 */
const auditClearance = (name, group, anchor, mannequinPts) => {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3();
  let vertTotal = 0;
  let minY = Infinity, maxY = -Infinity;
  let minClearance = Infinity;
  let penetratingVerts = 0;

  group.traverse((child) => {
    if (!child.isMesh) return;
    const pos = child.geometry.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(child.matrixWorld);
      v.x += anchor[0];
      v.y += anchor[1];
      v.z += anchor[2];
      box.expandByPoint(v);
      minY = Math.min(minY, v.y);
      maxY = Math.max(maxY, v.y);
      vertTotal++;
    }
  });

  const isSleeve = /sleeve|glove/.test(name);
  // Check minimum 3D Euclidean distance from garment vertices to mannequin body vertices
  const bodySample = mannequinPts.filter(([, my]) => my >= 0.03 && my <= 1.58);
  group.traverse((child) => {
    if (!child.isMesh) return;
    const pos = child.geometry.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i += 3) {
      v.fromBufferAttribute(pos, i).applyMatrix4(child.matrixWorld);
      const wx = v.x + anchor[0], wy = v.y + anchor[1], wz = v.z + anchor[2];
      if (isSleeve || wy < 0.74 || wy > 1.32 || Math.abs(wx) > 0.165) continue;
      const cz = wy < 0.90 ? THREE.MathUtils.lerp(-0.075, -0.052, (wy - 0.75) / 0.15)
        : wy < 1.05 ? THREE.MathUtils.lerp(-0.052, -0.043, (wy - 0.90) / 0.15)
        : wy < 1.20 ? THREE.MathUtils.lerp(-0.043, -0.052, (wy - 1.05) / 0.15)
        : -0.068;
      const gR = Math.hypot(wx, wz - cz);
      const gAng = Math.atan2(wx, wz - cz);
      let localMaxR = 0;
      for (const [mx, my, mz] of bodySample) {
        if (my < 0.74 || my > 1.32 || Math.abs(mx) > 0.165 || mz < -0.25 || mz > 0.12) continue;
        if (Math.abs(my - wy) > 0.02) continue;
        const mAng = Math.atan2(mx, mz - cz);
        let dAng = Math.abs(mAng - gAng);
        if (dAng > Math.PI) dAng = 2 * Math.PI - dAng;
        if (dAng < 0.18) {
          const mR = Math.hypot(mx, mz - cz);
          if (mR > localMaxR) localMaxR = mR;
        }
      }
      if (localMaxR > 0.04) {
        const clearance = gR - localMaxR;
        if (clearance < minClearance) minClearance = clearance;
        if (clearance < -0.001) penetratingVerts++;
      }
    }
  });

  const size = box.getSize(new THREE.Vector3());
  return {
    name,
    verts: vertTotal,
    size: size.toArray().map((n) => +n.toFixed(3)),
    yRange: [+(minY.toFixed(3)), +(maxY.toFixed(3))],
    minTorsoClearance: Number.isFinite(minClearance) ? +minClearance.toFixed(4) : null,
    penetratingVerts
  };
};

const run = async () => {
  console.log('Loading base female mannequin...');
  const baseData = await loadBaseMannequinData();

  console.log('Sculpting completely faceless dressmaking mannequin...');
  const { group: mannequinGroup, positions: cleanPositions } = buildFacelessMannequin(baseData);
  const mannequinBytes = await exportGLB(mannequinGroup, path.join(MODELS_DIR, 'velora-mannequin-faceless.glb'));
  console.log(`Exported velora-mannequin-faceless.glb (${(mannequinBytes / 1024).toFixed(1)} KB)`);

  const sampler = createBodySurfaceSampler(cleanPositions, baseData.vertCount);

  // Sample exact torso rings from pelvis/thighs to upper bust/underarm
  const torsoHeights = [0.74, 0.80, 0.86, 0.92, 0.98, 1.02, 1.06, 1.11, 1.15, 1.19, 1.23, 1.26];
  const bodyRings = torsoHeights.map((y) => ({ y, ...sampler.sampleRing(y, true) }));

  const sampleBodyRadiusAt = (y, ang) => {
    if (y <= bodyRings[0].y) return interpRadius(bodyRings[0], ang);
    if (y >= bodyRings[bodyRings.length - 1].y) return interpRadius(bodyRings[bodyRings.length - 1], ang);
    for (let i = 0; i < bodyRings.length - 1; i++) {
      if (y >= bodyRings[i].y && y <= bodyRings[i + 1].y) {
        const t = (y - bodyRings[i].y) / (bodyRings[i + 1].y - bodyRings[i].y);
        return THREE.MathUtils.lerp(interpRadius(bodyRings[i], ang), interpRadius(bodyRings[i + 1], ang), t);
      }
    }
    return 0.14;
  };

  // Build contoured bodice fitted directly around the mannequin's exact bust/waist silhouette
  const buildBodiceGroup = (style, satinMat, laceMat, trimMat) => {
    const group = new THREE.Group();
    const bodiceYs = [1.01, 1.04, 1.08, 1.12, 1.155, 1.19, 1.225, 1.252];
    const rings = bodiceYs.map((y, idx) => {
      const cz = sampler.torsoCz(y);
      const tTop = idx / (bodiceYs.length - 1);
      return {
        cz,
        getRadius: (ang) => {
          const baseR = sampleBodyRadiusAt(y, ang);
          const front = Math.max(0, Math.cos(ang));
          // Structured corset ease (+9..11mm) guaranteeing 0 inner-wall body penetration
          let ease = 0.0095 + tTop * 0.0025;
          // At bust sternum cleavage (front near ang=0, y near 1.15), bridge smoothly for structured couture cup
          if (y >= 1.10 && y <= 1.22 && front > 0.72) {
            ease += 0.008 * Math.pow((front - 0.72) / 0.28, 1.5);
          }
          // Subtle princess seam pleats on Ward
          if (style === 'sculpted' && Math.abs(Math.sin(ang * 2)) < 0.3 && front > 0.3) {
            ease += 0.002;
          }
          return baseR + ease;
        },
        getY: (ang) => {
          const front = Math.max(0, Math.cos(ang));
          const side = Math.abs(Math.sin(ang));
          // Bottom waist edge: Basque V-dip on Aurelia
          if (idx === 0) {
            if (style === 'basque') return y - 0.068 * Math.pow(front, 1.65);
            return y - 0.012 * front;
          }
          // Top neckline shaping
          if (idx >= bodiceYs.length - 2) {
            const topWeight = idx === bodiceYs.length - 1 ? 1 : 0.45;
            if (style === 'sweetheart' || style === 'lace') {
              // Sweetheart dip at center front (ang=0), higher bust mounds at +-0.45 rad, lower underarm at side
              const cupLift = 0.016 * Math.exp(-Math.pow((Math.abs(ang) - 0.42) / 0.24, 2));
              const centerDip = -0.026 * Math.pow(front, 6);
              const backDip = -0.036 * Math.pow(Math.max(0, -Math.cos(ang)), 2);
              return y + (cupLift + centerDip + backDip - 0.008 * side) * topWeight;
            }
            if (style === 'square') {
              const centerDip = -0.014 * Math.pow(front, 2.2);
              const backDip = -0.04 * Math.pow(Math.max(0, -Math.cos(ang)), 1.8);
              return y + (centerDip + backDip) * topWeight;
            }
            // Sculpted slight sweetheart / architectural cuff
            const backDip = -0.034 * Math.pow(Math.max(0, -Math.cos(ang)), 2);
            const centerDip = -0.016 * Math.pow(front, 4);
            return y + (centerDip + backDip) * topWeight;
          }
          return y;
        }
      };
    });

    const bodiceMesh = new THREE.Mesh(
      buildLoftedGarmentGeometry(rings, ANCHORS.waist, { radialSegments: 96, solidify: 0.004, uvTileU: 3, uvTileV: 2 }),
      satinMat
    );
    bodiceMesh.name = 'bodice-primary';
    group.add(bodiceMesh);

    if (style === 'lace' || style === 'sweetheart') {
      // Delicate outer lace corset overlay (+2.5mm)
      const laceRings = rings.map((ring) => ({
        cz: ring.cz,
        getRadius: (ang) => ring.getRadius(ang) + 0.0025,
        getY: ring.getY
      }));
      const laceMesh = new THREE.Mesh(
        buildLoftedGarmentGeometry(laceRings, ANCHORS.waist, { radialSegments: 96, solidify: 0, uvTileU: 6, uvTileV: 4 }),
        laceMat
      );
      laceMesh.name = 'bodice-lace-overlay';
      group.add(laceMesh);
    }

    if (style === 'square') {
      // Delicate silk straps over the mannequin's exact collarbone/shoulders
      [-1, 1].forEach((side) => {
        const pts = [
          new THREE.Vector3(side * 0.098, 1.246, 0.030).sub(new THREE.Vector3(...ANCHORS.waist)),
          new THREE.Vector3(side * 0.114, 1.335, -0.028).sub(new THREE.Vector3(...ANCHORS.waist)),
          new THREE.Vector3(side * 0.108, 1.342, -0.092).sub(new THREE.Vector3(...ANCHORS.waist)),
          new THREE.Vector3(side * 0.095, 1.225, -0.168).sub(new THREE.Vector3(...ANCHORS.waist))
        ];
        const curve = new THREE.CatmullRomCurve3(pts);
        const strap = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.006, 10, false), satinMat);
        strap.name = `shoulder-strap-${side < 0 ? 'R' : 'L'}`;
        group.add(strap);
      });
    }

    // Subtle princess-seam boning trim lines on front bodice
    if (trimMat) {
      [-1, 1].forEach((side) => {
        const pts = [0.22, 0.45, 0.7, 0.92].map((t) => {
          const y = THREE.MathUtils.lerp(1.02, 1.23, t);
          const ang = side * 0.42;
          const r = sampleBodyRadiusAt(y, ang) + 0.0085;
          const cz = sampler.torsoCz(y);
          return new THREE.Vector3(Math.sin(ang) * r - ANCHORS.waist[0], y - ANCHORS.waist[1], cz + Math.cos(ang) * r - ANCHORS.waist[2]);
        });
        const boneLine = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.0022, 8, false), trimMat);
        group.add(boneLine);
      });
    }

    return group;
  };

  /**
   * Build contoured bridal skirt seamlessly meeting the bodice waist ring at y=1.02m,
   * guaranteeing clearance over the hips/legs/heels and flowing realistically with pleat waves.
   */
  const buildSkirtMesh = (silhouette, mat, { radiusScale = 1, extraY = 0, pleatCount = 14, pleatDepth = 0.018 } = {}) => {
    const waistBottom = silhouette === 'basque' ? 1.01 : 1.015;
    const steps = 16;
    const rings = [];

    for (let i = 0; i <= steps; i++) {
      const t = i / steps; // 0 = hem, 1 = waist
      const y = THREE.MathUtils.lerp(silhouette === 'tea' ? 0.34 : 0.012 + extraY, waistBottom, t);
      const cz = THREE.MathUtils.lerp(-0.072, sampler.torsoCz(1.02), Math.pow(t, 0.8));

      rings.push({
        cz,
        getRadius: (ang) => {
          const front = Math.max(0, Math.cos(ang));
          const topY = silhouette === 'basque' ? 1.01 - 0.068 * Math.pow(front, 1.65) : 1.015;
          const waistR = sampleBodyRadiusAt(topY, ang) + 0.0105;
          const hipR = sampleBodyRadiusAt(0.80, ang) + 0.018;
          const backFactor = Math.max(0, -Math.cos(ang));
          const sideFactor = Math.abs(Math.sin(ang));
          const skirtSpread = 1 - t; // 0 at waist, 1 at hem

          let r;
          if (silhouette === 'ball') {
            // Voluminous dome bell expanding immediately below waist
            const dome = Math.pow(skirtSpread, 0.68);
            const targetHem = 0.46 + 0.08 * sideFactor + 0.14 * backFactor;
            r = THREE.MathUtils.lerp(waistR, targetHem * radiusScale, dome);
            r = Math.max(r, (t > 0.6 ? THREE.MathUtils.lerp(hipR, waistR, (t - 0.6) / 0.4) : hipR) + 0.014);
          } else if (silhouette === 'aline' || silhouette === 'basque') {
            // Classic graceful A-line flare clearing hips cleanly
            const flare = Math.pow(skirtSpread, 0.85);
            const targetHem = 0.36 + 0.05 * sideFactor + 0.12 * backFactor;
            r = THREE.MathUtils.lerp(waistR, targetHem * radiusScale, flare);
            if (y >= 0.74) {
              const hipEnvelope = sampleBodyRadiusAt(Math.min(1.01, y), ang) + 0.012;
              r = Math.max(r, hipEnvelope);
            }
          } else if (silhouette === 'mermaid') {
            // Hugs waist -> curved hips -> tapers at knees (t ~ 0.34) -> dramatic trumpet flare
            if (t >= 0.36) {
              const bodyY = THREE.MathUtils.lerp(0.45, 1.02, (t - 0.36) / 0.64);
              const curveR = bodyY >= 0.74 ? sampleBodyRadiusAt(bodyY, ang) + 0.018 : THREE.MathUtils.lerp(0.165, sampleBodyRadiusAt(0.74, ang) + 0.018, (bodyY - 0.45) / 0.29);
              r = curveR;
            } else {
              const kneeR = 0.165;
              const flare = Math.pow(1 - t / 0.36, 1.2);
              const targetHem = 0.34 + 0.05 * sideFactor + 0.16 * backFactor;
              r = THREE.MathUtils.lerp(kneeR, targetHem * radiusScale, flare);
            }
          } else if (silhouette === 'sheath') {
            // Sleek body-skimming column
            if (t >= 0.74) {
              r = sampleBodyRadiusAt(y, ang) + 0.016;
            } else {
              const hipBase = sampleBodyRadiusAt(0.78, ang) + 0.018;
              const hemR = 0.21 + 0.03 * sideFactor + 0.06 * backFactor;
              r = THREE.MathUtils.lerp(hemR, hipBase, t / 0.74);
            }
          } else {
            // Tea-length pleated A-line
            const flare = Math.pow(skirtSpread, 0.82);
            const targetHem = 0.31 + 0.04 * sideFactor + 0.04 * backFactor;
            r = THREE.MathUtils.lerp(waistR, targetHem * radiusScale, flare);
          }

          // Realistic vertical drape pleats increasing gracefully toward the hem
          const foldAmp = pleatDepth * Math.pow(skirtSpread, 1.15);
          const wave = Math.sin(ang * pleatCount) * foldAmp + Math.cos(ang * (pleatCount * 0.5)) * (foldAmp * 0.35);
          const minEnvelope = y >= 0.74 && y <= 1.02 ? sampleBodyRadiusAt(y, ang) + 0.011 : 0.08;
          return Math.max(minEnvelope, r + wave);
        },
        getY: (ang) => {
          if (i === steps && silhouette === 'basque') {
            const front = Math.max(0, Math.cos(ang));
            return y - 0.066 * Math.pow(front, 1.65);
          }
          return y;
        }
      });
    }

    return new THREE.Mesh(
      buildLoftedGarmentGeometry(rings, ANCHORS.waist, { radialSegments: 108, solidify: 0.0025, uvTileU: 4, uvTileV: 4 }),
      mat
    );
  };

  // Build contoured off-shoulder armband or full fitted lace sleeve anchored relative to ANCHORS.waist
  const buildGownArmPieceGroup = ({ fullLength = true, offShoulderCuff = true, cuffDrop = 0.035, clearance = 0.0085 }, sleeveMat, cuffMat) => {
    const group = new THREE.Group();
    const anchorVec = new THREE.Vector3(...ANCHORS.waist);
    ['L', 'R'].forEach((side) => {
      const upper1 = baseData.bones[`upperarm01${side}`].clone();
      upper1.y -= cuffDrop; // off-the-shoulder sweetheart placement
      const pts = fullLength
        ? [upper1, baseData.bones[`upperarm02${side}`], baseData.bones[`lowerarm01${side}`], baseData.bones[`lowerarm02${side}`], baseData.bones[`wrist${side}`]]
        : [upper1, upper1.clone().lerp(baseData.bones[`upperarm02${side}`], 0.55)];
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => p.clone().sub(anchorVec)));
      const steps = fullLength ? 20 : 8;
      const segs = 26;
      const positions = [];
      const uvs = [];
      const indices = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const localP = curve.getPoint(t);
        const worldP = localP.clone().add(anchorVec);
        const tan = curve.getTangent(t).normalize();
        const n1 = new THREE.Vector3(0, 0, 1).cross(tan).normalize();
        const n2 = new THREE.Vector3().crossVectors(tan, n1).normalize();
        const drapeFlare = !fullLength ? Math.sin(t * Math.PI) * 0.009 : 0;
        const armR = sampler.sampleArmRadius(worldP, tan) + clearance + drapeFlare;
        for (let s = 0; s <= segs; s++) {
          const ang = (s / segs) * Math.PI * 2;
          const pt = localP.clone().add(n1.clone().multiplyScalar(Math.cos(ang) * armR)).add(n2.clone().multiplyScalar(Math.sin(ang) * armR));
          positions.push(pt.x, pt.y, pt.z);
          uvs.push(s / segs, t);
        }
      }
      for (let i = 0; i < steps; i++) {
        for (let s = 0; s < segs; s++) {
          const a = i * (segs + 1) + s;
          const b = a + segs + 1;
          indices.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geom.setIndex(indices);
      geom.computeVertexNormals();
      const mesh = new THREE.Mesh(geom, sleeveMat);
      mesh.name = `gown-sleeve-${side}`;
      group.add(mesh);

      if (offShoulderCuff && cuffMat) {
        const cuffCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side === 'L' ? 0.122 : -0.122, 1.215, 0.034).sub(anchorVec),
          upper1.clone().add(new THREE.Vector3(side === 'L' ? 0.018 : -0.018, -0.008, 0.018)).sub(anchorVec),
          new THREE.Vector3(side === 'L' ? 0.124 : -0.124, 1.195, -0.158).sub(anchorVec)
        ]);
        const strapMesh = new THREE.Mesh(new THREE.TubeGeometry(cuffCurve, 18, 0.014, 12, false), cuffMat);
        strapMesh.scale.set(1, 0.72, 1.15);
        strapMesh.name = `off-shoulder-drape-${side}`;
        group.add(strapMesh);
      }
    });
    return group;
  };

  // =========================================================================
  // EXPORT ALL CURATED FITTED BASE GOWNS (.glb)
  // =========================================================================
  const gownSpecs = [
    {
      id: 'gown-ward',
      build: () => {
        const g = new THREE.Group();
        const crepe = makeFabricMat('WardCrepe', '#f6f1ea', { roughness: 0.44 });
        const lace = makeFabricMat('WardChantillyLace', '#fffdf8', { roughness: 0.64, transparent: true, opacity: 0.88, depthWrite: false });
        const trim = makeFabricMat('WardCording', '#eee4d6', { roughness: 0.38 });
        g.add(buildBodiceGroup('sweetheart', crepe, lace, trim));
        g.add(buildGownArmPieceGroup({ fullLength: true, offShoulderCuff: true, cuffDrop: 0.042, clearance: 0.008 }, lace, lace));
        g.add(buildSkirtMesh('aline', crepe, { radiusScale: 0.84, pleatCount: 10, pleatDepth: 0.012 }));
        g.add(buildSkirtMesh('aline', lace, { radiusScale: 0.86, pleatCount: 16, pleatDepth: 0.014 }));
        return g;
      }
    },
    {
      id: 'gown-odelle',
      build: () => {
        const g = new THREE.Group();
        const crepe = makeFabricMat('OdelleCrepeSatin', '#f6f0e7', { roughness: 0.40, sheen: 0.55 });
        const lace = makeFabricMat('OdelleSheerLace', '#fffdf8', { roughness: 0.65, transparent: true, opacity: 0.86, depthWrite: false });
        const ruching = makeFabricMat('OdelleRuchedTrim', '#ede3d5', { roughness: 0.36 });
        g.add(buildBodiceGroup('sculpted', crepe, lace, ruching));
        g.add(buildGownArmPieceGroup({ fullLength: true, offShoulderCuff: true, cuffDrop: 0.036, clearance: 0.008 }, lace, crepe));
        g.add(buildSkirtMesh('sheath', crepe, { pleatCount: 11, pleatDepth: 0.013 }));
        // Subtle front-left lace slit panel peeking cleanly along the lower column
        g.add(buildSkirtMesh('sheath', lace, { radiusScale: 1.015, extraY: 0.01, pleatCount: 14, pleatDepth: 0.01 }));
        return g;
      }
    },
    {
      id: 'gown-opera',
      build: () => {
        const g = new THREE.Group();
        const taffeta = makeFabricMat('OperaTaffeta', '#f5eee4', { roughness: 0.36, clearcoat: 0.12 });
        const ruffleOrganza = makeFabricMat('OperaHipRuffle', '#fbf7f0', { roughness: 0.68, transparent: true, opacity: 0.78, depthWrite: false });
        const laceTrim = makeFabricMat('OperaBustierLace', '#fffdf8', { roughness: 0.62, transparent: true, opacity: 0.85, depthWrite: false });
        g.add(buildBodiceGroup('sweetheart', taffeta, laceTrim, null));
        g.add(buildGownArmPieceGroup({ fullLength: false, offShoulderCuff: true, cuffDrop: 0.055, clearance: 0.011 }, taffeta, taffeta));
        g.add(buildSkirtMesh('sheath', taffeta, { radiusScale: 1.05, pleatCount: 12, pleatDepth: 0.018 }));
        // Sculpted cascading hip ruffle overlay
        g.add(buildSkirtMesh('aline', ruffleOrganza, { radiusScale: 0.92, extraY: 0.12, pleatCount: 18, pleatDepth: 0.022 }));
        return g;
      }
    },
    {
      id: 'gown-nivaya',
      build: () => {
        const g = new THREE.Group();
        const tulle = makeFabricMat('NivayaUnderlay', '#f5efe6', { roughness: 0.48 });
        const alencon = makeFabricMat('NivayaAlenconLace', '#fffcf6', { roughness: 0.62, transparent: true, opacity: 0.9, depthWrite: false });
        const boning = makeFabricMat('NivayaFrenchBoning', '#e9dfd1', { roughness: 0.35 });
        g.add(buildBodiceGroup('sweetheart', tulle, alencon, boning));
        g.add(buildSkirtMesh('aline', tulle, { radiusScale: 0.92, pleatCount: 12, pleatDepth: 0.014 }));
        g.add(buildSkirtMesh('aline', alencon, { radiusScale: 0.95, pleatCount: 20, pleatDepth: 0.018 }));
        return g;
      }
    },
    {
      id: 'gown-wendall',
      build: () => {
        const g = new THREE.Group();
        const corsetSatin = makeFabricMat('WendallBasqueSatin', '#f5efe6', { roughness: 0.38, clearcoat: 0.1 });
        const organza = makeFabricMat('WendallOrganza', '#fbf7f0', { roughness: 0.72, transparent: true, opacity: 0.72, depthWrite: false, sheen: 0.6 });
        const boneTrim = makeFabricMat('WendallBoning', '#e7dccd', { roughness: 0.35 });
        g.add(buildBodiceGroup('basque', corsetSatin, corsetSatin, boneTrim));
        g.add(buildSkirtMesh('ball', corsetSatin, { radiusScale: 0.96, pleatCount: 12, pleatDepth: 0.016 }));
        g.add(buildSkirtMesh('ball', organza, { radiusScale: 1.04, pleatCount: 22, pleatDepth: 0.026 }));
        return g;
      }
    },
    {
      id: 'gown-sienna',
      build: () => {
        const g = new THREE.Group();
        const mikado = makeFabricMat('SiennaMikado', '#f4ede3', { roughness: 0.34, clearcoat: 0.14 });
        const trim = makeFabricMat('SiennaCuffSeam', '#ede3d5', { roughness: 0.36 });
        g.add(buildBodiceGroup('sculpted', mikado, mikado, trim));
        g.add(buildSkirtMesh('aline', mikado, { pleatCount: 10, pleatDepth: 0.024 }));
        return g;
      }
    },
    {
      id: 'gown-seraphina',
      build: () => {
        const g = new THREE.Group();
        const satin = makeFabricMat('SeraphinaSatin', '#f5efe6', { roughness: 0.42 });
        const lace = makeFabricMat('SeraphinaLace', '#fffcf7', { roughness: 0.68, transparent: true, opacity: 0.86, depthWrite: false });
        const trim = makeFabricMat('SeraphinaBoning', '#e9dfd1', { roughness: 0.38 });
        g.add(buildBodiceGroup('lace', satin, lace, trim));
        g.add(buildSkirtMesh('aline', satin, { pleatCount: 16, pleatDepth: 0.016 }));
        g.add(buildSkirtMesh('aline', makeFabricMat('SeraphinaTulle', '#fcf9f4', { roughness: 0.78, transparent: true, opacity: 0.48, depthWrite: false }), { radiusScale: 1.025, pleatCount: 22, pleatDepth: 0.02 }));
        return g;
      }
    },
    {
      id: 'gown-elora',
      build: () => {
        const g = new THREE.Group();
        const crepe = makeFabricMat('EloraCrepe', '#f4ede4', { roughness: 0.48 });
        const lace = makeFabricMat('EloraChantillyLace', '#fffcf6', { roughness: 0.65, transparent: true, opacity: 0.9, depthWrite: false });
        g.add(buildBodiceGroup('sweetheart', crepe, lace, null));
        g.add(buildSkirtMesh('mermaid', crepe, { pleatCount: 14, pleatDepth: 0.012 }));
        g.add(buildSkirtMesh('mermaid', lace, { radiusScale: 1.018, pleatCount: 18, pleatDepth: 0.015 }));
        return g;
      }
    },
    {
      id: 'gown-callista',
      build: () => {
        const g = new THREE.Group();
        const silkCrepe = makeFabricMat('CallistaSilkCrepe', '#f6f0e7', { roughness: 0.46, sheen: 0.5 });
        g.add(buildBodiceGroup('square', silkCrepe, silkCrepe, null));
        g.add(buildSkirtMesh('sheath', silkCrepe, { pleatCount: 8, pleatDepth: 0.008 }));
        return g;
      }
    },
    {
      id: 'gown-lissy',
      build: () => {
        const g = new THREE.Group();
        const satin = makeFabricMat('LissySatin', '#f5efe6', { roughness: 0.42 });
        const lace = makeFabricMat('LissyLace', '#fffcf7', { roughness: 0.68, transparent: true, opacity: 0.86, depthWrite: false });
        const trim = makeFabricMat('LissyBoning', '#e9dfd1', { roughness: 0.38 });
        g.add(buildBodiceGroup('lace', satin, lace, trim));
        const skirt = buildSkirtMesh('aline', satin, { pleatCount: 16, pleatDepth: 0.016 });
        const skirtTulle = buildSkirtMesh('aline', makeFabricMat('LissyTulleOverlay', '#fcf9f4', { roughness: 0.78, transparent: true, opacity: 0.48, depthWrite: false }), { radiusScale: 1.025, pleatCount: 22, pleatDepth: 0.02 });
        g.add(skirt, skirtTulle);
        return g;
      }
    },
    {
      id: 'gown-osha',
      build: () => {
        const g = new THREE.Group();
        const satin = makeFabricMat('OshaCorsetSatin', '#f3ece2', { roughness: 0.44 });
        const lace = makeFabricMat('OshaFloralLace', '#fffcf7', { roughness: 0.66, transparent: true, opacity: 0.88, depthWrite: false });
        const tulle1 = makeFabricMat('OshaTulleOuter', '#faf6ef', { roughness: 0.82, transparent: true, opacity: 0.62, depthWrite: false });
        const tulle2 = makeFabricMat('OshaTulleMid', '#f7f1e7', { roughness: 0.78, transparent: true, opacity: 0.75, depthWrite: false });
        g.add(buildBodiceGroup('lace', satin, lace, null));
        g.add(buildSkirtMesh('ball', satin, { radiusScale: 0.94, pleatCount: 14, pleatDepth: 0.012 }));
        g.add(buildSkirtMesh('ball', tulle2, { radiusScale: 1.01, pleatCount: 24, pleatDepth: 0.022 }));
        g.add(buildSkirtMesh('ball', tulle1, { radiusScale: 1.06, pleatCount: 30, pleatDepth: 0.028 }));
        return g;
      }
    },
    {
      id: 'gown-aurelia',
      build: () => {
        const g = new THREE.Group();
        const corsetSatin = makeFabricMat('AureliaCorset', '#f5efe6', { roughness: 0.40 });
        const organza = makeFabricMat('AureliaOrganza', '#fbf7f0', { roughness: 0.74, transparent: true, opacity: 0.72, depthWrite: false, sheen: 0.6 });
        const boneTrim = makeFabricMat('AureliaBoning', '#e7dccd', { roughness: 0.35 });
        g.add(buildBodiceGroup('basque', corsetSatin, corsetSatin, boneTrim));
        g.add(buildSkirtMesh('basque', corsetSatin, { radiusScale: 0.95, pleatCount: 12, pleatDepth: 0.014 }));
        g.add(buildSkirtMesh('basque', organza, { radiusScale: 1.04, pleatCount: 20, pleatDepth: 0.026 }));
        return g;
      }
    },
    {
      id: 'gown-camille',
      build: () => {
        const g = new THREE.Group();
        const silkCrepe = makeFabricMat('CamilleSilkCrepe', '#f6f0e7', { roughness: 0.46, sheen: 0.5 });
        g.add(buildBodiceGroup('square', silkCrepe, silkCrepe, null));
        g.add(buildSkirtMesh('sheath', silkCrepe, { pleatCount: 8, pleatDepth: 0.008 }));
        return g;
      }
    }
  ];

  const auditReports = [];
  for (const spec of gownSpecs) {
    const group = spec.build();
    group.name = spec.id;
    const outPath = path.join(GOWNS_DIR, `${spec.id}.glb`);
    const bytes = await exportGLB(group, outPath);
    const report = auditClearance(spec.id, group, ANCHORS.waist, cleanPositions ? sampler.pts : []);
    auditReports.push({ ...report, kb: +(bytes / 1024).toFixed(1) });
  }

  // =========================================================================
  // EXPORT ALL FITTED ACCESSORY GLBs (anchored to exact anatomical landmarks!)
  // =========================================================================

  // Helper: contoured waist sash wrapping exact waist silhouette + garment clearance
  const buildWaistBandMesh = (yCenter, height, clearance, mat) => {
    const ys = [yCenter - height / 2, yCenter, yCenter + height / 2];
    const rings = ys.map((y) => ({
      cz: sampler.torsoCz(y),
      getRadius: (ang) => sampleBodyRadiusAt(y, ang) + clearance,
      getY: () => y
    }));
    return new THREE.Mesh(
      buildLoftedGarmentGeometry(rings, ANCHORS.waist, { radialSegments: 96, solidify: 0.003 }),
      mat
    );
  };

  const accessorySpecs = [
    // 1. BELTS
    {
      id: 'crystal-belt',
      anchor: ANCHORS.waist,
      build: () => {
        const g = new THREE.Group();
        const ribbon = makeFabricMat('CrystalSashSilk', '#efe6d8', { roughness: 0.35 });
        const crystal = new THREE.MeshPhysicalMaterial({ name: 'CrystalGem', color: '#ffffff', roughness: 0.06, metalness: 0.15, clearcoat: 1.0, reflectivity: 1.0 });
        const pearl = new THREE.MeshPhysicalMaterial({ name: 'PearlBead', color: '#fff8ec', roughness: 0.18, metalness: 0.08, clearcoat: 0.7 });
        g.add(buildWaistBandMesh(1.022, 0.022, 0.012, ribbon));

        // 13 crystal/pearl gems seated directly onto the front sash contour
        for (let i = -6; i <= 6; i++) {
          const ang = i * 0.16;
          const r = sampleBodyRadiusAt(1.022, ang) + 0.0145;
          const x = Math.sin(ang) * r;
          const z = sampler.torsoCz(1.022) + Math.cos(ang) * r - ANCHORS.waist[2];
          const gem = new THREE.Mesh(new THREE.OctahedronGeometry(i % 2 === 0 ? 0.0065 : 0.0045, 1), i % 2 === 0 ? crystal : pearl);
          gem.position.set(x, 0.002, z);
          gem.scale.set(1.1, 1.35, 0.65);
          gem.rotation.y = ang;
          g.add(gem);
        }
        return g;
      }
    },
    {
      id: 'mikado-bow',
      anchor: ANCHORS.waist,
      build: () => {
        const g = new THREE.Group();
        const mikado = makeFabricMat('MikadoBowSilk', '#f3ebdf', { roughness: 0.32, clearcoat: 0.15 });
        g.add(buildWaistBandMesh(1.022, 0.036, 0.0125, mikado));

        const frontR = sampleBodyRadiusAt(1.022, 0) + 0.016;
        const frontZ = sampler.torsoCz(1.022) + frontR - ANCHORS.waist[2];
        // Sculpted left & right bow loops
        [-1, 1].forEach((side) => {
          const loopPts = [
            new THREE.Vector3(0, 0.002, frontZ),
            new THREE.Vector3(side * 0.042, 0.026, frontZ + 0.016),
            new THREE.Vector3(side * 0.068, 0.004, frontZ + 0.008),
            new THREE.Vector3(side * 0.044, -0.020, frontZ + 0.014),
            new THREE.Vector3(0, -0.002, frontZ)
          ];
          const curve = new THREE.CatmullRomCurve3(loopPts, true);
          const loop = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.014, 12, true), mikado);
          loop.scale.set(1, 1, 0.55);
          g.add(loop);

          // Flowing ribbon tail hugging front skirt surface
          const tail = new THREE.Mesh(
            buildOpenArcSurface(12, 4, (u, v) => {
              const ty = 1.015 - v * 0.24;
              const ang = side * (0.04 + v * 0.18) + (u - 0.5) * 0.14;
              const tr = sampleBodyRadiusAt(Math.max(0.78, ty), ang) + 0.032 + v * 0.055;
              return new THREE.Vector3(Math.sin(ang) * tr, ty, sampler.torsoCz(Math.max(0.78, ty)) + Math.cos(ang) * tr);
            }, ANCHORS.waist, { thickness: 0.002 }),
            mikado
          );
          g.add(tail);
        });
        // Center bow knot
        const knot = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.028, 16), mikado);
        knot.position.set(0, 0.002, frontZ + 0.007);
        knot.scale.set(1.1, 1, 0.65);
        g.add(knot);
        return g;
      }
    },
    {
      id: 'floral-vine-belt',
      anchor: ANCHORS.waist,
      build: () => {
        const g = new THREE.Group();
        const silver = new THREE.MeshPhysicalMaterial({ name: 'VineSilver', color: '#dcd5cc', roughness: 0.28, metalness: 0.55 });
        const pearl = new THREE.MeshPhysicalMaterial({ name: 'VinePearl', color: '#fffbf4', roughness: 0.20, clearcoat: 0.7 });
        g.add(buildWaistBandMesh(1.022, 0.012, 0.0115, makeFabricMat('VineRibbon', '#f0e9df', { roughness: 0.42 })));

        const vinePts = [];
        for (let k = -12; k <= 12; k++) {
          const ang = (k / 12) * Math.PI * 0.7;
          const r = sampleBodyRadiusAt(1.022, ang) + 0.013;
          vinePts.push(new THREE.Vector3(Math.sin(ang) * r, 0.002 + Math.sin(k * 1.1) * 0.004, sampler.torsoCz(1.022) + Math.cos(ang) * r - ANCHORS.waist[2]));
        }
        g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(vinePts), 48, 0.0018, 8, false), silver));

        for (let k = -4; k <= 4; k++) {
          const ang = k * 0.24;
          const r = sampleBodyRadiusAt(1.022, ang) + 0.0155;
          const bx = Math.sin(ang) * r;
          const bz = sampler.torsoCz(1.022) + Math.cos(ang) * r - ANCHORS.waist[2];
          const blossom = new THREE.Group();
          blossom.position.set(bx, 0.003, bz);
          blossom.rotation.y = ang;
          for (let p = 0; p < 5; p++) {
            const pa = (p / 5) * Math.PI * 2;
            const petal = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 10, 8), pearl);
            petal.position.set(Math.cos(pa) * 0.0055, Math.sin(pa) * 0.0055, 0);
            petal.scale.set(1, 1, 0.45);
            blossom.add(petal);
          }
          const center = new THREE.Mesh(new THREE.SphereGeometry(0.003, 10, 8), silver);
          center.position.z = 0.002;
          blossom.add(center);
          g.add(blossom);
        }
        return g;
      }
    },

    // 2. VEILS (anchored cleanly to crown comb at [0, 1.545, -0.075])
    {
      id: 'pearl-veil',
      anchor: ANCHORS.head,
      build: () => {
        const g = new THREE.Group();
        const tulle = makeFabricMat('PearlVeilTulle', '#fcfaf5', { roughness: 0.86, transparent: true, opacity: 0.44, depthWrite: false, sheen: 0.6 });
        const pearl = new THREE.MeshPhysicalMaterial({ name: 'VeilPearl', color: '#fffaf0', roughness: 0.18, clearcoat: 0.8 });

        const veilMesh = new THREE.Mesh(
          buildOpenArcSurface(24, 24, (u, v) => {
            // u=0..1 across width (-1..1), v=0 at crown comb -> v=1 at fingertip hem (y=0.66m)
            const s = (u - 0.5) * 2;
            const y = THREE.MathUtils.lerp(1.548, 0.66, v);
            // Fan smoothly from comb width (0.045m) out over shoulders (0.28m) and back
            const halfW = THREE.MathUtils.lerp(0.036, 0.44, Math.pow(v, 0.65));
            const x = s * halfW;
            // Clear back of skull (z=-0.165) -> shoulder blades (z=-0.195) -> flowing drapery behind skirt
            const backClearZ = v < 0.18
              ? THREE.MathUtils.lerp(-0.085, -0.175, v / 0.18)
              : v < 0.45
                ? THREE.MathUtils.lerp(-0.175, -0.215, (v - 0.18) / 0.27)
                : THREE.MathUtils.lerp(-0.215, -0.36, (v - 0.45) / 0.55);
            const curveWrap = Math.pow(s, 2) * (v < 0.3 ? 0.018 : 0.036);
            const pleat = Math.sin(s * Math.PI * 5) * 0.012 * Math.pow(v, 0.9);
            return new THREE.Vector3(x, y, backClearZ + curveWrap + pleat);
          }, ANCHORS.head),
          tulle
        );
        g.add(veilMesh);

        // Pearl hair comb at crown
        for (let i = -3; i <= 3; i++) {
          const bead = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 10, 8), pearl);
          bead.position.set(i * 0.011, 0.003, -0.004 - Math.abs(i) * 0.002);
          g.add(bead);
        }
        // Scattered pearls across the cascading veil surface
        for (let r = 1; r <= 5; r++) {
          const v = r * 0.16;
          for (let c = -2; c <= 2; c++) {
            const s = (c + (r % 2) * 0.35) * 0.35;
            if (Math.abs(s) > 0.9) continue;
            const y = THREE.MathUtils.lerp(1.548, 0.66, v) - ANCHORS.head[1];
            const halfW = THREE.MathUtils.lerp(0.036, 0.42, Math.pow(v, 0.65));
            const backClearZ = (v < 0.18 ? THREE.MathUtils.lerp(-0.080, -0.155, v / 0.18) : v < 0.45 ? THREE.MathUtils.lerp(-0.155, -0.185, (v - 0.18) / 0.27) : THREE.MathUtils.lerp(-0.185, -0.34, (v - 0.45) / 0.55)) - ANCHORS.head[2];
            const pMesh = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 10, 8), pearl);
            pMesh.position.set(s * halfW, y, backClearZ + Math.pow(s, 2) * (v < 0.3 ? 0.025 : 0.085) - 0.003);
            g.add(pMesh);
          }
        }
        return g;
      }
    },
    {
      id: 'cathedral-veil',
      anchor: ANCHORS.head,
      build: () => {
        const g = new THREE.Group();
        const tulle = makeFabricMat('CathedralVeilTulle', '#fcfaf5', { roughness: 0.88, transparent: true, opacity: 0.42, depthWrite: false, sheen: 0.6 });
        const laceEdge = makeFabricMat('CathedralLaceBorder', '#fffdf9', { roughness: 0.65, transparent: true, opacity: 0.85, depthWrite: false });

        const veilMesh = new THREE.Mesh(
          buildOpenArcSurface(30, 28, (u, v) => {
            const s = (u - 0.5) * 2;
            const y = v < 0.85 ? THREE.MathUtils.lerp(1.548, 0.015, v / 0.85) : 0.015;
            const halfW = THREE.MathUtils.lerp(0.04, 0.66, Math.pow(v, 0.62));
            const zBase = v < 0.14
              ? THREE.MathUtils.lerp(-0.085, -0.185, v / 0.14)
              : v < 0.85
                ? THREE.MathUtils.lerp(-0.185, -0.54, (v - 0.14) / 0.71)
                : THREE.MathUtils.lerp(-0.54, -0.84, (v - 0.85) / 0.15);
            const wrap = Math.pow(s, 2) * (v < 0.25 ? 0.018 : 0.045);
            const pleat = Math.sin(s * Math.PI * 6) * 0.016 * Math.pow(v, 0.8);
            return new THREE.Vector3(s * halfW, y, zBase + wrap + pleat);
          }, ANCHORS.head),
          tulle
        );
        g.add(veilMesh);

        // Lace hem trim band along the trailing sweep
        const trimMesh = new THREE.Mesh(
          buildOpenArcSurface(4, 28, (u, rowT) => {
            const v = 0.88 + rowT * 0.12;
            const s = (u - 0.5) * 2;
            const halfW = THREE.MathUtils.lerp(0.04, 0.66, Math.pow(v, 0.62));
            const zBase = THREE.MathUtils.lerp(-0.52, -0.82, (v - 0.85) / 0.15);
            const wrap = Math.pow(s, 2) * 0.12;
            return new THREE.Vector3(s * halfW, 0.018, zBase + wrap);
          }, ANCHORS.head),
          laceEdge
        );
        g.add(trimMesh);
        return g;
      }
    },
    {
      id: 'blusher-veil',
      anchor: ANCHORS.head,
      build: () => {
        const g = new THREE.Group();
        const tulle = makeFabricMat('BlusherSilkTulle', '#fcfaf5', { roughness: 0.78, transparent: true, opacity: 0.48, depthWrite: false });
        const pearl = new THREE.MeshPhysicalMaterial({ name: 'BlusherPinPearl', color: '#fffaf0', roughness: 0.18, clearcoat: 0.8 });

        // Arcing forward cleanly in front of the smooth featureless head (+3cm clearance)
        const blusher = new THREE.Mesh(
          buildOpenArcSurface(14, 18, (u, v) => {
            const ang = (u - 0.5) * Math.PI * 0.88; // front arc around brow & cheeks
            const y = THREE.MathUtils.lerp(1.56, 1.435, v);
            const rx = THREE.MathUtils.lerp(0.072, 0.092, Math.sin(v * Math.PI * 0.8));
            const rz = THREE.MathUtils.lerp(0.088, 0.114, Math.sin(v * Math.PI * 0.75));
            const cz = -0.045;
            return new THREE.Vector3(Math.sin(ang) * rx, y, cz + Math.cos(ang) * rz);
          }, ANCHORS.head),
          tulle
        );
        g.add(blusher);
        [-1, 1].forEach((side) => {
          const pin = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 10, 8), pearl);
          pin.position.set(side * 0.056, -0.015, 0.032);
          g.add(pin);
        });
        return g;
      }
    },

    // 3. CAPES & SCARVES (anchored cleanly to shoulders [0, 1.298, -0.080])
    {
      id: 'watteau-cape',
      anchor: ANCHORS.shoulders,
      build: () => {
        const g = new THREE.Group();
        const tulle = makeFabricMat('WatteauTulle', '#fbf8f2', { roughness: 0.82, transparent: true, opacity: 0.52, depthWrite: false, sheen: 0.55 });
        const pearl = new THREE.MeshPhysicalMaterial({ name: 'CapeClasp', color: '#f4ebde', roughness: 0.22, clearcoat: 0.65 });

        [-1, 1].forEach((side) => {
          // Pearl shoulder brooch pinned directly onto collarbone/shoulder ridge
          const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 14, 10), pearl);
          clasp.position.set(side * 0.122, 0.010, 0.025);
          clasp.scale.set(1.1, 1.1, 0.55);
          g.add(clasp);

          // Flowing Watteau wing arching over the shoulder top then clearing back & skirt
          const wing = new THREE.Mesh(
            buildOpenArcSurface(24, 10, (u, v) => {
              const s = u - 0.5;
              const y = v < 0.08
                ? THREE.MathUtils.lerp(1.308, 1.334, v / 0.08)
                : THREE.MathUtils.lerp(1.334, 0.03, (v - 0.08) / 0.92);
              const xCenter = side * THREE.MathUtils.lerp(0.122, 0.34, Math.pow(v, 0.7));
              const wingW = THREE.MathUtils.lerp(0.035, 0.28, Math.pow(v, 0.72));
              const x = xCenter + s * wingW;
              const zBase = v < 0.10
                ? THREE.MathUtils.lerp(-0.055, -0.185, v / 0.10)
                : THREE.MathUtils.lerp(-0.185, -0.46, (v - 0.10) / 0.90);
              const fold = Math.sin(u * Math.PI * 3) * 0.012 * v;
              return new THREE.Vector3(x, y, zBase + fold);
            }, ANCHORS.shoulders),
            tulle
          );
          g.add(wing);
        });
        return g;
      }
    },
    {
      id: 'pearl-capelet',
      anchor: ANCHORS.shoulders,
      build: () => {
        const g = new THREE.Group();
        const organza = makeFabricMat('CapeletOrganza', '#fbf8f2', { roughness: 0.72, transparent: true, opacity: 0.68, depthWrite: false, sheen: 0.6 });
        const pearl = new THREE.MeshPhysicalMaterial({ name: 'CapeletPearl', color: '#fffbf3', roughness: 0.18, clearcoat: 0.7 });

        // Draped wrap around neck base and upper shoulders clearing the bust & upper back
        const capMesh = new THREE.Mesh(
          buildOpenArcSurface(14, 32, (u, v) => {
            const ang = THREE.MathUtils.lerp(0.28, Math.PI * 2 - 0.28, u);
            const y = THREE.MathUtils.lerp(1.345, 1.155, v);
            const cz = sampler.torsoCz(Math.min(1.26, y));
            const targetRx = THREE.MathUtils.lerp(0.072, 0.265, Math.pow(v, 0.42));
            const targetRz = THREE.MathUtils.lerp(0.068, 0.158, Math.pow(v, 0.48));
            const ellR = (targetRx * targetRz) / Math.hypot(targetRz * Math.sin(ang), targetRx * Math.cos(ang));
            const bodyClear = y <= 1.26 ? sampleBodyRadiusAt(y, ang) + 0.022 : 0.085;
            const r = Math.max(ellR, bodyClear) + Math.sin(u * Math.PI * 10) * 0.005 * v;
            return new THREE.Vector3(Math.sin(ang) * r, y, cz + Math.cos(ang) * r);
          }, ANCHORS.shoulders, { thickness: 0.0015 }),
          organza
        );
        g.add(capMesh);

        // Pearl trim around bottom hem of capelet
        for (let i = 0; i <= 18; i++) {
          const u = i / 18;
          const ang = THREE.MathUtils.lerp(0.28, Math.PI * 2 - 0.28, u);
          const cz = sampler.torsoCz(1.155);
          const ellR = (0.255 * 0.152) / Math.hypot(0.152 * Math.sin(ang), 0.255 * Math.cos(ang));
          const r = Math.max(ellR, sampleBodyRadiusAt(1.155, ang) + 0.018);
          const bx = Math.sin(ang) * r;
          const bz = cz + Math.cos(ang) * r - ANCHORS.shoulders[2];
          const p = new THREE.Mesh(new THREE.SphereGeometry(0.0038, 10, 8), pearl);
          p.position.set(bx, 1.155 - ANCHORS.shoulders[1], bz);
          g.add(p);
        }
        return g;
      }
    },
    {
      id: 'silk-scarf',
      anchor: ANCHORS.neck,
      build: () => {
        const g = new THREE.Group();
        const silk = makeFabricMat('SilkNeckScarf', '#f2eae0', { roughness: 0.36, sheen: 0.65, clearcoat: 0.08 });
        // Neck collar wrap hugging exact neck base [0, 1.358, -0.072]
        const collarPts = [];
        for (let i = 0; i <= 24; i++) {
          const ang = (i / 24) * Math.PI * 2;
          collarPts.push(new THREE.Vector3(Math.sin(ang) * 0.062, -Math.cos(ang) * 0.006, Math.cos(ang) * 0.056));
        }
        g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(collarPts, true), 48, 0.011, 12, true), silk));

        // Asymmetrical flowing streamer draping cleanly outside the left shoulder blade & back
        const streamer = new THREE.Mesh(
          buildOpenArcSurface(18, 6, (u, v) => {
            const s = (u - 0.5) * 0.055 * (1 + v * 0.5);
            const y = v < 0.10 ? THREE.MathUtils.lerp(1.345, 1.338, v / 0.10) : THREE.MathUtils.lerp(1.338, 0.62, (v - 0.10) / 0.90);
            const x = THREE.MathUtils.lerp(0.068, 0.165, Math.sin(v * Math.PI * 0.5)) + s;
            const z = v < 0.14
              ? THREE.MathUtils.lerp(-0.080, -0.188, v / 0.14)
              : THREE.MathUtils.lerp(-0.188, -0.26, (v - 0.14) / 0.86);
            return new THREE.Vector3(x, y, z);
          }, ANCHORS.neck, { thickness: 0.002 }),
          silk
        );
        g.add(streamer);
        return g;
      }
    },

    // 4. SLEEVES & GLOVES (swept directly along exact left & right arm bone splines!)
    {
      id: 'lace-sleeves',
      anchor: ANCHORS.arms,
      build: () => {
        const g = new THREE.Group();
        const lace = makeFabricMat('DetachableLaceSleeve', '#fbf8f2', { roughness: 0.64, transparent: true, opacity: 0.84, depthWrite: false });
        ['L', 'R'].forEach((side) => {
          const pts = [
            baseData.bones[`upperarm01${side}`],
            baseData.bones[`upperarm02${side}`],
            baseData.bones[`lowerarm01${side}`]
          ];
          const curve = new THREE.CatmullRomCurve3(pts.map((p) => p.clone().sub(new THREE.Vector3(...ANCHORS.arms))));
          // Build contoured sleeve tube matching actual arm radius + 7mm lace clearance
          const steps = 16, segs = 28;
          const positions = [], uvs = [], indices = [];
          for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const localP = curve.getPoint(t);
            const worldP = localP.clone().add(new THREE.Vector3(...ANCHORS.arms));
            const tan = curve.getTangent(t).normalize();
            const n1 = new THREE.Vector3(0, 0, 1).cross(tan).normalize();
            const n2 = new THREE.Vector3().crossVectors(tan, n1).normalize();
            const armR = sampler.sampleArmRadius(worldP, tan) + 0.0075 + Math.sin(t * Math.PI) * 0.004;
            for (let s = 0; s <= segs; s++) {
              const ang = (s / segs) * Math.PI * 2;
              const offset = n1.clone().multiplyScalar(Math.cos(ang) * armR).add(n2.clone().multiplyScalar(Math.sin(ang) * armR));
              const pt = localP.clone().add(offset);
              positions.push(pt.x, pt.y, pt.z);
              uvs.push(s / segs, t);
            }
          }
          for (let i = 0; i < steps; i++) {
            for (let s = 0; s < segs; s++) {
              const a = i * (segs + 1) + s, b = a + segs + 1;
              indices.push(a, a + 1, b, b, a + 1, b + 1);
            }
          }
          const geom = new THREE.BufferGeometry();
          geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
          geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
          geom.setIndex(indices);
          geom.computeVertexNormals();
          g.add(new THREE.Mesh(geom, lace));
        });
        return g;
      }
    },
    {
      id: 'bishop-sleeves',
      anchor: ANCHORS.arms,
      build: () => {
        const g = new THREE.Group();
        const organza = makeFabricMat('BishopOrganza', '#fbf8f2', { roughness: 0.72, transparent: true, opacity: 0.68, depthWrite: false, sheen: 0.65 });
        const cuffMat = makeFabricMat('BishopCuff', '#f4ede2', { roughness: 0.36 });
        ['L', 'R'].forEach((side) => {
          const pts = [
            baseData.bones[`upperarm01${side}`],
            baseData.bones[`upperarm02${side}`],
            baseData.bones[`lowerarm01${side}`],
            baseData.bones[`lowerarm02${side}`],
            baseData.bones[`wrist${side}`]
          ];
          const curve = new THREE.CatmullRomCurve3(pts.map((p) => p.clone().sub(new THREE.Vector3(...ANCHORS.arms))));
          const steps = 24, segs = 32;
          const positions = [], uvs = [], indices = [];
          for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const localP = curve.getPoint(t);
            const worldP = localP.clone().add(new THREE.Vector3(...ANCHORS.arms));
            const tan = curve.getTangent(t).normalize();
            const n1 = new THREE.Vector3(0, 0, 1).cross(tan).normalize();
            const n2 = new THREE.Vector3().crossVectors(tan, n1).normalize();
            // Graceful bishop puff expanding to 2.2x near elbow/forearm, then gathering tightly at wrist cuff
            const puff = t < 0.88 ? Math.sin((t / 0.88) * Math.PI) * 0.044 : 0.004;
            const armR = sampler.sampleArmRadius(worldP, tan) + 0.007 + puff;
            for (let s = 0; s <= segs; s++) {
              const ang = (s / segs) * Math.PI * 2;
              const pt = localP.clone().add(n1.clone().multiplyScalar(Math.cos(ang) * armR)).add(n2.clone().multiplyScalar(Math.sin(ang) * armR));
              positions.push(pt.x, pt.y, pt.z);
              uvs.push(s / segs, t);
            }
          }
          for (let i = 0; i < steps; i++) {
            for (let s = 0; s < segs; s++) {
              const a = i * (segs + 1) + s, b = a + segs + 1;
              indices.push(a, a + 1, b, b, a + 1, b + 1);
            }
          }
          const geom = new THREE.BufferGeometry();
          geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
          geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
          geom.setIndex(indices);
          geom.computeVertexNormals();
          g.add(new THREE.Mesh(geom, organza));

          // Fitted wrist cuff
          const cuffPos = baseData.bones[`wrist${side}`].clone().sub(new THREE.Vector3(...ANCHORS.arms));
          const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.022, 20), cuffMat);
          cuff.position.copy(cuffPos);
          cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), curve.getTangent(1).normalize());
          g.add(cuff);
        });
        return g;
      }
    },
    {
      id: 'opera-gloves',
      anchor: ANCHORS.arms,
      build: () => {
        const g = new THREE.Group();
        const tulle = makeFabricMat('OperaGloveTulle', '#f6efe6', { roughness: 0.56, transparent: true, opacity: 0.78, depthWrite: false });
        ['L', 'R'].forEach((side) => {
          const midUpper = baseData.bones[`upperarm02${side}`].clone().lerp(baseData.bones[`lowerarm01${side}`], 0.55);
          const handExtend = baseData.bones[`wrist${side}`].clone().lerp(baseData.bones[`lowerarm02${side}`], -0.42);
          const pts = [midUpper, baseData.bones[`lowerarm01${side}`], baseData.bones[`lowerarm02${side}`], baseData.bones[`wrist${side}`], handExtend];
          const curve = new THREE.CatmullRomCurve3(pts.map((p) => p.clone().sub(new THREE.Vector3(...ANCHORS.arms))));
          const steps = 18, segs = 24;
          const positions = [], uvs = [], indices = [];
          for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const localP = curve.getPoint(t);
            const worldP = localP.clone().add(new THREE.Vector3(...ANCHORS.arms));
            const tan = curve.getTangent(t).normalize();
            const n1 = new THREE.Vector3(0, 0, 1).cross(tan).normalize();
            const n2 = new THREE.Vector3().crossVectors(tan, n1).normalize();
            const armR = sampler.sampleArmRadius(worldP, tan) + 0.0055;
            for (let s = 0; s <= segs; s++) {
              const ang = (s / segs) * Math.PI * 2;
              const pt = localP.clone().add(n1.clone().multiplyScalar(Math.cos(ang) * armR)).add(n2.clone().multiplyScalar(Math.sin(ang) * armR));
              positions.push(pt.x, pt.y, pt.z);
              uvs.push(s / segs, t);
            }
          }
          for (let i = 0; i < steps; i++) {
            for (let s = 0; s < segs; s++) {
              const a = i * (segs + 1) + s, b = a + segs + 1;
              indices.push(a, a + 1, b, b, a + 1, b + 1);
            }
          }
          const geom = new THREE.BufferGeometry();
          geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
          geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
          geom.setIndex(indices);
          geom.computeVertexNormals();
          g.add(new THREE.Mesh(geom, tulle));
        });
        return g;
      }
    },

    // 5. OVERSKIRTS (open-front wrap contoured cleanly over waist & underlying skirt!)
    {
      id: 'tulle-overskirt',
      anchor: ANCHORS.hip,
      build: () => {
        const g = new THREE.Group();
        const tulle = makeFabricMat('TulleOverskirt', '#fcf9f4', { roughness: 0.84, transparent: true, opacity: 0.56, depthWrite: false, sheen: 0.6 });
        const band = makeFabricMat('OverskirtBand', '#f2ebe0', { roughness: 0.38 });
        g.add(buildWaistBandMesh(1.022, 0.022, 0.013, band));
        const wrapMesh = new THREE.Mesh(
          buildOpenArcSurface(24, 48, (u, v) => {
            // Open front gap of +/-0.42 rad at waist widening to +/-0.75 rad at floor
            const gap = THREE.MathUtils.lerp(0.36, 0.72, Math.pow(v, 0.7));
            const ang = THREE.MathUtils.lerp(gap, Math.PI * 2 - gap, u);
            const y = THREE.MathUtils.lerp(1.015, 0.015, v);
            const cz = THREE.MathUtils.lerp(sampler.torsoCz(1.02), -0.075, v);
            const waistR = sampleBodyRadiusAt(1.02, ang) + 0.016;
            const backF = Math.max(0, -Math.cos(ang));
            const hemR = 0.44 + 0.08 * Math.abs(Math.sin(ang)) + 0.24 * backF;
            const r = THREE.MathUtils.lerp(waistR, hemR, Math.pow(v, 0.72)) + Math.sin(u * Math.PI * 16) * 0.02 * v;
            return new THREE.Vector3(Math.sin(ang) * r, y, cz + Math.cos(ang) * r);
          }, ANCHORS.hip),
          tulle
        );
        g.add(wrapMesh);
        return g;
      }
    },
    {
      id: 'soft-overskirt',
      anchor: ANCHORS.hip,
      build: () => {
        const g = new THREE.Group();
        const satin = makeFabricMat('SatinOverskirt', '#f4ede2', { roughness: 0.36, clearcoat: 0.12 });
        g.add(buildWaistBandMesh(1.022, 0.026, 0.0135, satin));
        const wrapMesh = new THREE.Mesh(
          buildOpenArcSurface(24, 44, (u, v) => {
            const gap = THREE.MathUtils.lerp(0.32, 0.62, Math.pow(v, 0.75));
            const ang = THREE.MathUtils.lerp(gap, Math.PI * 2 - gap, u);
            const y = THREE.MathUtils.lerp(1.015, 0.015, v);
            const cz = THREE.MathUtils.lerp(sampler.torsoCz(1.02), -0.075, v);
            const waistR = sampleBodyRadiusAt(1.02, ang) + 0.017;
            const backF = Math.max(0, -Math.cos(ang));
            const hemR = 0.42 + 0.07 * Math.abs(Math.sin(ang)) + 0.22 * backF;
            const r = THREE.MathUtils.lerp(waistR, hemR, Math.pow(v, 0.8)) + Math.sin(u * Math.PI * 10) * 0.024 * v;
            return new THREE.Vector3(Math.sin(ang) * r, y, cz + Math.cos(ang) * r);
          }, ANCHORS.hip, { thickness: 0.0025 }),
          satin
        );
        g.add(wrapMesh);
        return g;
      }
    },

    // 6. NECK, JEWELRY & BODICE
    {
      id: 'pearl-collar',
      anchor: ANCHORS.neck,
      build: () => {
        const g = new THREE.Group();
        const pearl = new THREE.MeshPhysicalMaterial({ name: 'CollarPearl', color: '#fff9ef', roughness: 0.16, clearcoat: 0.85 });
        const count = 28;
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2;
          const front = Math.max(0, Math.cos(ang));
          const r = 0.0046 + front * 0.0014;
          const x = Math.sin(ang) * 0.058;
          const z = Math.cos(ang) * 0.052;
          const y = -front * 0.012;
          const p = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), pearl);
          p.position.set(x, y, z);
          g.add(p);
        }
        return g;
      }
    },
    {
      id: 'crystal-drop-earrings',
      anchor: [0, 1.454, -0.052],
      build: () => {
        const g = new THREE.Group();
        const gold = new THREE.MeshPhysicalMaterial({ name: 'EarringGold', color: '#d7be8f', roughness: 0.22, metalness: 0.85 });
        const crystal = new THREE.MeshPhysicalMaterial({ name: 'EarringCrystal', color: '#ffffff', roughness: 0.06, clearcoat: 1.0 });
        [-1, 1].forEach((side) => {
          const earGroup = new THREE.Group();
          earGroup.position.set(side * 0.074, 0, -0.002);
          const stud = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 12, 10), gold);
          const link = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.018, 8), gold);
          link.position.y = -0.011;
          const drop = new THREE.Mesh(new THREE.OctahedronGeometry(0.0065, 1), crystal);
          drop.position.y = -0.025;
          drop.scale.set(0.8, 1.45, 0.7);
          earGroup.add(stud, link, drop);
          g.add(earGroup);
        });
        return g;
      }
    },
    {
      id: 'bridal-corset',
      anchor: ANCHORS.chest,
      build: () => {
        const g = new THREE.Group();
        const crystalMat = new THREE.MeshPhysicalMaterial({ name: 'BodiceCrystal', color: '#efe6d8', roughness: 0.16, metalness: 0.45, clearcoat: 0.9 });
        [-1, 1].forEach((side) => {
          const pts = [0.02, 0.28, 0.58, 0.88].map((t) => {
            const y = THREE.MathUtils.lerp(1.03, 1.24, t);
            const ang = side * THREE.MathUtils.lerp(0.32, 0.48, t);
            const r = sampleBodyRadiusAt(y, ang) + 0.0115;
            const cz = sampler.torsoCz(y);
            return new THREE.Vector3(Math.sin(ang) * r, y - ANCHORS.chest[1], cz + Math.cos(ang) * r - ANCHORS.chest[2]);
          });
          g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.003, 8, false), crystalMat));
        });
        return g;
      }
    },
    {
      id: 'sash-s156',
      anchor: ANCHORS.waist,
      build: () => {
        const g = new THREE.Group();
        const pearl = new THREE.MeshPhysicalMaterial({ name: 'DoublePearlBelt', color: '#fff9ef', roughness: 0.16, clearcoat: 0.85 });
        [-0.006, 0.008].forEach((dy, row) => {
          for (let i = 0; i < 36; i++) {
            const ang = (i / 36) * Math.PI * 2;
            const front = Math.max(0, Math.cos(ang));
            const r = sampleBodyRadiusAt(1.022, ang) + 0.014;
            const p = new THREE.Mesh(new THREE.SphereGeometry(row === 1 ? 0.0048 : 0.004, 12, 8), pearl);
            p.position.set(Math.sin(ang) * r, dy - front * (row === 1 ? 0.008 : 0.002), sampler.torsoCz(1.022) + Math.cos(ang) * r - ANCHORS.waist[2]);
            g.add(p);
          }
        });
        return g;
      }
    },
    {
      id: 'sash-s154',
      anchor: ANCHORS.waist,
      build: () => {
        const g = new THREE.Group();
        const ribbon = makeFabricMat('S154Ribbon', '#f6efe6', { roughness: 0.36 });
        const crystal = new THREE.MeshPhysicalMaterial({ name: 'S154Crystal', color: '#ffffff', roughness: 0.06, clearcoat: 1.0 });
        g.add(buildWaistBandMesh(1.022, 0.018, 0.012, ribbon));
        for (let i = -8; i <= 8; i++) {
          const ang = i * 0.12;
          const r = sampleBodyRadiusAt(1.022, ang) + 0.0145;
          const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.0042, 0), crystal);
          gem.position.set(Math.sin(ang) * r, 0, sampler.torsoCz(1.022) + Math.cos(ang) * r - ANCHORS.waist[2]);
          g.add(gem);
        }
        return g;
      }
    },
    {
      id: 'sash-s33',
      anchor: ANCHORS.waist,
      build: () => {
        const g = new THREE.Group();
        const ribbon = makeFabricMat('S33Ribbon', '#f5eee3', { roughness: 0.35 });
        const crystal = new THREE.MeshPhysicalMaterial({ name: 'S33Marquise', color: '#ffffff', roughness: 0.05, metalness: 0.2, clearcoat: 1.0 });
        g.add(buildWaistBandMesh(1.022, 0.026, 0.0125, ribbon));
        for (let i = -5; i <= 5; i++) {
          const ang = i * 0.16;
          const r = sampleBodyRadiusAt(1.022, ang) + 0.0155;
          const gem = new THREE.Mesh(new THREE.OctahedronGeometry(i === 0 ? 0.0085 : 0.006, 1), crystal);
          gem.position.set(Math.sin(ang) * r, 0, sampler.torsoCz(1.022) + Math.cos(ang) * r - ANCHORS.waist[2]);
          gem.scale.set(1.3, 0.85, 0.55);
          gem.rotation.y = ang;
          g.add(gem);
        }
        return g;
      }
    },
    {
      id: 'sash-s153',
      anchor: ANCHORS.waist,
      build: () => {
        const g = new THREE.Group();
        const ribbon = makeFabricMat('S153Champagne', '#e6d6be', { roughness: 0.38 });
        const pearl = new THREE.MeshPhysicalMaterial({ name: 'S153Bead', color: '#fbf4e6', roughness: 0.22, clearcoat: 0.7 });
        g.add(buildWaistBandMesh(1.022, 0.015, 0.012, ribbon));
        for (let i = -7; i <= 7; i++) {
          const ang = i * 0.13;
          const r = sampleBodyRadiusAt(1.022, ang) + 0.0145;
          const bead = new THREE.Mesh(new THREE.SphereGeometry(0.0036, 10, 8), pearl);
          bead.position.set(Math.sin(ang) * r, (i % 2 === 0 ? 0.0025 : -0.0025), sampler.torsoCz(1.022) + Math.cos(ang) * r - ANCHORS.waist[2]);
          g.add(bead);
        }
        return g;
      }
    },
    {
      id: 'sash-s151',
      anchor: ANCHORS.waist,
      build: () => {
        const g = new THREE.Group();
        const silver = new THREE.MeshPhysicalMaterial({ name: 'S151SilverCord', color: '#dcd9d4', roughness: 0.24, metalness: 0.75 });
        g.add(buildWaistBandMesh(1.022, 0.018, 0.0125, makeFabricMat('S151Ribbon', '#f2efe9', { roughness: 0.38 })));
        for (let i = -6; i <= 6; i++) {
          const ang = i * 0.15;
          const r = sampleBodyRadiusAt(1.022, ang) + 0.015;
          const node = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 10, 8), silver);
          node.position.set(Math.sin(ang) * r, 0, sampler.torsoCz(1.022) + Math.cos(ang) * r - ANCHORS.waist[2]);
          g.add(node);
        }
        return g;
      }
    },
    {
      id: 'acc-jacket-a1408j',
      anchor: ANCHORS.arms,
      build: () => {
        const g = new THREE.Group();
        const lace = makeFabricMat('A1408JLace', '#fbf8f2', { roughness: 0.64, transparent: true, opacity: 0.85, depthWrite: false });
        const collarPts = [];
        for (let i = 0; i <= 24; i++) {
          const ang = (i / 24) * Math.PI * 2;
          collarPts.push(new THREE.Vector3(Math.sin(ang) * 0.056, 1.365 - ANCHORS.arms[1], -0.072 + Math.cos(ang) * 0.052 - ANCHORS.arms[2]));
        }
        g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(collarPts, true), 48, 0.014, 10, true), lace));
        ['L', 'R'].forEach((side) => {
          const pts = [
            baseData.bones[`upperarm01${side}`],
            baseData.bones[`upperarm02${side}`],
            baseData.bones[`lowerarm01${side}`],
            baseData.bones[`lowerarm02${side}`],
            baseData.bones[`wrist${side}`]
          ];
          const curve = new THREE.CatmullRomCurve3(pts.map((p) => p.clone().sub(new THREE.Vector3(...ANCHORS.arms))));
          const steps = 20, segs = 24;
          const positions = [], uvs = [], indices = [];
          for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const localP = curve.getPoint(t);
            const worldP = localP.clone().add(new THREE.Vector3(...ANCHORS.arms));
            const tan = curve.getTangent(t).normalize();
            const n1 = new THREE.Vector3(0, 0, 1).cross(tan).normalize();
            const n2 = new THREE.Vector3().crossVectors(tan, n1).normalize();
            const armR = sampler.sampleArmRadius(worldP, tan) + 0.0065;
            for (let s = 0; s <= segs; s++) {
              const ang = (s / segs) * Math.PI * 2;
              const pt = localP.clone().add(n1.clone().multiplyScalar(Math.cos(ang) * armR)).add(n2.clone().multiplyScalar(Math.sin(ang) * armR));
              positions.push(pt.x, pt.y, pt.z);
              uvs.push(s / segs, t);
            }
          }
          for (let i = 0; i < steps; i++) {
            for (let s = 0; s < segs; s++) {
              const a = i * (segs + 1) + s, b = a + segs + 1;
              indices.push(a, a + 1, b, b, a + 1, b + 1);
            }
          }
          const geom = new THREE.BufferGeometry();
          geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
          geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
          geom.setIndex(indices);
          geom.computeVertexNormals();
          g.add(new THREE.Mesh(geom, lace));
        });
        return g;
      }
    },
    {
      id: 'acc-sleeves-pearl',
      anchor: ANCHORS.arms,
      build: () => {
        const g = new THREE.Group();
        const tulle = makeFabricMat('CelesteTulle', '#fcfaf5', { roughness: 0.72, transparent: true, opacity: 0.65, depthWrite: false });
        const pearl = new THREE.MeshPhysicalMaterial({ name: 'SleevePearl', color: '#fffbf2', roughness: 0.18, clearcoat: 0.8 });
        ['L', 'R'].forEach((side) => {
          const pts = [
            baseData.bones[`upperarm01${side}`],
            baseData.bones[`upperarm02${side}`],
            baseData.bones[`lowerarm01${side}`],
            baseData.bones[`lowerarm02${side}`],
            baseData.bones[`wrist${side}`]
          ];
          const curve = new THREE.CatmullRomCurve3(pts.map((p) => p.clone().sub(new THREE.Vector3(...ANCHORS.arms))));
          const steps = 18, segs = 24;
          const positions = [], uvs = [], indices = [];
          for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const localP = curve.getPoint(t);
            const worldP = localP.clone().add(new THREE.Vector3(...ANCHORS.arms));
            const tan = curve.getTangent(t).normalize();
            const n1 = new THREE.Vector3(0, 0, 1).cross(tan).normalize();
            const n2 = new THREE.Vector3().crossVectors(tan, n1).normalize();
            const armR = sampler.sampleArmRadius(worldP, tan) + 0.0065;
            if (i % 3 === 1) {
              const p = localP.clone().add(n2.clone().multiplyScalar(armR + 0.002));
              const pearlMesh = new THREE.Mesh(new THREE.SphereGeometry(0.0038, 10, 8), pearl);
              pearlMesh.position.copy(p);
              g.add(pearlMesh);
            }
            for (let s = 0; s <= segs; s++) {
              const ang = (s / segs) * Math.PI * 2;
              const pt = localP.clone().add(n1.clone().multiplyScalar(Math.cos(ang) * armR)).add(n2.clone().multiplyScalar(Math.sin(ang) * armR));
              positions.push(pt.x, pt.y, pt.z);
              uvs.push(s / segs, t);
            }
          }
          for (let i = 0; i < steps; i++) {
            for (let s = 0; s < segs; s++) {
              const a = i * (segs + 1) + s, b = a + segs + 1;
              indices.push(a, a + 1, b, b, a + 1, b + 1);
            }
          }
          const geom = new THREE.BufferGeometry();
          geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
          geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
          geom.setIndex(indices);
          geom.computeVertexNormals();
          g.add(new THREE.Mesh(geom, tulle));
        });
        return g;
      }
    },
    {
      id: 'acc-train-a1478t',
      anchor: ANCHORS.hip,
      build: () => {
        const g = new THREE.Group();
        const mikado = makeFabricMat('A1478TRoyalMikado', '#f5efe6', { roughness: 0.34, clearcoat: 0.14 });
        g.add(buildWaistBandMesh(1.022, 0.028, 0.014, mikado));
        const trainMesh = new THREE.Mesh(
          buildOpenArcSurface(24, 40, (u, v) => {
            const gap = THREE.MathUtils.lerp(0.55, 0.92, Math.pow(v, 0.72));
            const ang = THREE.MathUtils.lerp(gap, Math.PI * 2 - gap, u);
            const y = THREE.MathUtils.lerp(1.015, 0.015, v);
            const cz = THREE.MathUtils.lerp(sampler.torsoCz(1.02), -0.09, v);
            const waistR = sampleBodyRadiusAt(1.02, ang) + 0.017;
            const backF = Math.max(0, -Math.cos(ang));
            const hemR = 0.45 + 0.09 * Math.abs(Math.sin(ang)) + 0.36 * backF;
            const r = THREE.MathUtils.lerp(waistR, hemR, Math.pow(v, 0.78)) + Math.sin(u * Math.PI * 8) * 0.028 * v;
            return new THREE.Vector3(Math.sin(ang) * r, y, cz + Math.cos(ang) * r);
          }, ANCHORS.hip, { thickness: 0.0025 }),
          mikado
        );
        g.add(trainMesh);
        return g;
      }
    }
  ];

  for (const spec of accessorySpecs) {
    const group = spec.build();
    group.name = spec.id;
    const outPath = path.join(ACCESSORIES_DIR, `${spec.id}.glb`);
    const bytes = await exportGLB(group, outPath);
    const report = auditClearance(spec.id, group, spec.anchor, sampler.pts);
    auditReports.push({ ...report, kb: +(bytes / 1024).toFixed(1) });
  }

  console.log('\n=== STUDIO GLB BUILD & CLEARANCE AUDIT ===');
  console.table(auditReports);
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
