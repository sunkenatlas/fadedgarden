import * as THREE from 'three';

export interface PetalSpec {
  length: number;
  width: number;
  cupDepth: number;
  archOut: number;
  tipCurl: number;
  ruffleAmp: number;
  ruffleFreq: number;
  uSegs?: number;
  vSegs?: number;
}

/**
 * Parametrically sculpts a delicate organic magnolia-lotus glass petal with:
 * - Lush rounded-obovate silhouette (soft velvety tip instead of sharp spike)
 * - Clean non-intersecting concave cupping + subtle sculpted midrib
 * - Graceful S-curve longitudinal arch & organic edge undulation
 * - Baked vertex color attributes for base-to-tip pigment fade & vascular vein edge translucency
 */
export function createPetalGeometry(spec: PetalSpec): THREE.BufferGeometry {
  const uSegs = spec.uSegs ?? 22;
  const vSegs = spec.vSegs ?? 28;
  const vertexCount = (uSegs + 1) * (vSegs + 1);

  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const colors = new Float32Array(vertexCount * 3);
  const indices: number[] = [];

  let ptr = 0;
  let uvPtr = 0;
  let colPtr = 0;

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs;

    const baseTaper = Math.pow(Math.min(1, v / 0.68), 0.78);
    const tipRound = v > 0.68 ? Math.sqrt(Math.max(0, 1 - Math.pow((v - 0.68) / 0.32, 2.05))) : 1.0;
    const baseClaw = 0.08 * Math.exp(-v * 6.0);
    const halfWidth = spec.width * 0.5 * (baseClaw + baseTaper * tipRound * 0.96);

    const yBase = spec.length * (v - 0.14 * Math.pow(v, 2.75) * spec.archOut);
    const zArch =
      spec.archOut * Math.pow(v, 1.95) * spec.length * 0.32 +
      spec.tipCurl * Math.pow(Math.max(0, v - 0.6) / 0.4, 2.2) * spec.length * 0.11;

    for (let iu = 0; iu <= uSegs; iu++) {
      const uNorm = iu / uSegs;
      const u = uNorm * 2 - 1;
      const absU = Math.abs(u);

      const cupMask = Math.sin(Math.pow(v, 0.82) * Math.PI);
      const cup = -Math.pow(absU, 2.0) * spec.cupDepth * cupMask;
      const midrib = Math.exp(-absU * absU * 22.0) * 0.015 * (1 - v * 0.8);

      const marginMask = Math.pow(absU, 2.1) * Math.pow(Math.max(0, v - 0.25) / 0.75, 1.35);
      const ruffle =
        Math.sin(v * Math.PI * spec.ruffleFreq + u * 2.3) * spec.ruffleAmp * marginMask;

      const x = u * halfWidth;
      const y = yBase - Math.pow(absU, 2.0) * 0.036 * spec.length * Math.sin(v * Math.PI);
      const z = zArch + cup + midrib + ruffle;

      positions[ptr++] = x;
      positions[ptr++] = y;
      positions[ptr++] = z;

      uvs[uvPtr++] = uNorm;
      uvs[uvPtr++] = 1 - v;

      // R = longitudinal base->tip (0..1), G = edge thinness, B = vascular vein rib mask
      const veinStriation = 0.5 + 0.5 * Math.cos(u * Math.PI * 10.0 * (0.4 + 0.6 * v));
      const midribMask = Math.exp(-absU * absU * 18.0) * (1 - v * 0.5);
      const veinCore = Math.min(1, midribMask + veinStriation * 0.35 * (1 - v * 0.45));
      const edgeThinness = Math.min(1, Math.pow(absU, 1.35) * 0.62 + Math.pow(v, 1.15) * 0.58);
      colors[colPtr++] = v;
      colors[colPtr++] = edgeThinness;
      colors[colPtr++] = veinCore;
    }
  }

  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * (uSegs + 1) + iu;
      const b = a + 1;
      const c = a + (uSegs + 1);
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Parametrically sculpts a delicate fan-shaped Ginkgo biloba leaf sized strictly
 * to float with wide crystalline clearance inside the rounded glass bell jar (zero clipping!).
 * Smooth radial fluting & clean radial UVs eliminate horizontal texture stripe artifacts.
 */
export function createGinkgoLeafGeometry(radius = 0.215): THREE.BufferGeometry {
  const uSegs = 36;
  const vSegs = 24;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs;
    for (let iu = 0; iu <= uSegs; iu++) {
      const uNorm = iu / uSegs;
      const u = uNorm * 2 - 1;
      const fanAngle = u * 1.12; // ~128° elegant ginkgo spread

      const cleft = 1.0 - 0.22 * Math.exp(-u * u * 30.0) * Math.pow(v, 1.45);
      const marginWave = 1.0 + Math.sin(u * Math.PI * 5.0) * 0.022 * Math.pow(v, 2.0);
      const r = radius * Math.pow(v, 0.9) * cleft * marginWave;

      const x = Math.sin(fanAngle) * r;
      const y = Math.cos(fanAngle) * r * 0.94;
      // Soft radial pleating like genuine dichotomous ginkgo venation
      const flute = Math.sin(u * Math.PI * 8.0) * 0.0055 * Math.sin(v * Math.PI);
      const cup = -Math.pow(Math.abs(u), 1.8) * 0.032 * v + Math.pow(v, 2.0) * 0.024;
      const z = cup + flute;

      positions.push(x, y, z);
      // Clean radial fan UV aligned with dichotomous ginkgo veins
      uvs.push(uNorm, 1 - v);

      const radialVein = 0.5 + 0.5 * Math.cos(u * Math.PI * 16.0);
      colors.push(v, Math.pow(v, 1.2) * 0.6 + Math.abs(u) * 0.35, radialVein * (1 - v * 0.25));
    }
  }

  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * (uSegs + 1) + iu;
      const b = a + 1;
      const c = a + (uSegs + 1);
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Hand-blown museum botanical glass bell jar (cloche) with smooth 56-segment circular profile,
 * gentle domed crown, and delicately flared foot — zero sharp polygon corners.
 */
export function createBellJarGeometry(radius = 0.37, cylinderHeight = 0.78): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  // Subtle flared bottom rim sitting cleanly on the brass ring
  pts.push(new THREE.Vector2(radius + 0.018, 0.0));
  pts.push(new THREE.Vector2(radius + 0.006, 0.03));
  pts.push(new THREE.Vector2(radius, 0.08));

  // Smooth straight-to-subtly-tapered glass cylinder body
  const wallSteps = 10;
  for (let i = 1; i <= wallSteps; i++) {
    const t = i / wallSteps;
    const r = THREE.MathUtils.lerp(radius, radius * 0.96, t);
    pts.push(new THREE.Vector2(r, 0.08 + t * cylinderHeight));
  }

  // Smooth hemispherical hand-blown glass dome crown
  const domeBaseY = 0.08 + cylinderHeight;
  const domeR = radius * 0.96;
  const domeSteps = 20;
  for (let i = 1; i <= domeSteps; i++) {
    const theta = (i / domeSteps) * (Math.PI * 0.5);
    const r = Math.max(0.002, Math.cos(theta) * domeR);
    const y = domeBaseY + Math.sin(theta) * domeR * 0.94;
    pts.push(new THREE.Vector2(r, y));
  }
  // Tiny delicate glass finial bead at crown apex
  pts.push(new THREE.Vector2(0.022, domeBaseY + domeR * 0.97));
  pts.push(new THREE.Vector2(0.028, domeBaseY + domeR * 1.02));
  pts.push(new THREE.Vector2(0.0, domeBaseY + domeR * 1.06));

  const geom = new THREE.LatheGeometry(pts, 56);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Sculpted translucent Ghost-Calla / Twilight Spathe blossom (high-resolution coiled trumpet chalice)
 * used in the Ghost Flora sanctuary — shares the exact organic craft fidelity of the central hero bloom.
 */
export function createGhostCallaGeometry(height = 0.72, mouthRadius = 0.25): THREE.BufferGeometry {
  const uSegs = 36;
  const vSegs = 28;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs; // 0 = stem base, 1 = flared curled lip
    for (let iu = 0; iu <= uSegs; iu++) {
      const uNorm = iu / uSegs;
      // Spiral wrap slightly more than 1 full revolution (1.12 turns) like a real calla spathe
      const theta = (uNorm - 0.5) * Math.PI * 2.08;
      // Slight radial spiral offset so inner & outer wrap layers NEVER self-intersect!
      const spiralStep = uNorm * 0.024 * Math.sin(v * Math.PI);

      // Graceful trumpet flare: slender funnel below, voluptuous recurved asymmetric mouth above
      const backLift = Math.pow(Math.cos(theta * 0.5), 2.0); // Tall graceful pointed back crest
      const frontDip = 0.48 + 0.52 * backLift;
      const baseR = 0.024 + Math.pow(v, 1.45) * mouthRadius * (0.72 + 0.45 * backLift);
      const lipCurl = Math.pow(Math.max(0, v - 0.65) / 0.35, 2.2) * 0.095;
      const r = baseR + lipCurl + spiralStep;

      const x = Math.sin(theta) * r;
      const z = Math.cos(theta) * r;
      const y = height * v * frontDip - lipCurl * 0.45;

      positions.push(x, y, z);
      uvs.push(uNorm, 1 - v);

      const veinRib = 0.5 + 0.5 * Math.cos(uNorm * Math.PI * 18.0);
      const edgeThinness = Math.min(1, Math.pow(v, 1.1) * 0.8 + Math.abs(uNorm - 0.5) * 0.4);
      colors.push(v, edgeThinness, veinRib * (1 - v * 0.3));
    }
  }

  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * (uSegs + 1) + iu;
      const b = a + 1;
      const c = a + (uSegs + 1);
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Creates a tapered, gracefully arching botanical stem along a smooth 3D Catmull-Rom curve.
 */
export function createTaperedStemGeometry(
  points: THREE.Vector3[],
  baseRadius: number,
  tipRadius: number,
  tubularSegments = 52,
  radialSegments = 10,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.5);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const center = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const radius = THREE.MathUtils.lerp(baseRadius, tipRadius, Math.pow(t, 0.82));

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);

      const vx = center.x + radius * (cos * N.x + sin * B.x);
      const vy = center.y + radius * (cos * N.y + sin * B.y);
      const vz = center.z + radius * (cos * N.z + sin * B.z);

      positions.push(vx, vy, vz);
      uvs.push(j / radialSegments, t);
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * (radialSegments + 1) + j;
      const b = (i + 1) * (radialSegments + 1) + j;
      const c = (i + 1) * (radialSegments + 1) + (j + 1);
      const d = i * (radialSegments + 1) + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Weathered sunken basalt/limestone reflection basin arc with isotropic planar UVs
 * and smoothly submerged tapered ends (zero blunt cut edge).
 */
export function createWeatheredBasinArc(
  innerRadius: number,
  outerRadius: number,
  height: number,
  arcAngle: number,
  segments = 72,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const bevel = 0.032;
  const r0 = innerRadius;
  const r1 = outerRadius;
  const h = height;

  shape.moveTo(r0, 0);
  shape.lineTo(r1, 0);
  shape.lineTo(r1, h - bevel);
  shape.quadraticCurveTo(r1, h, r1 - bevel, h);
  shape.lineTo(r0 + bevel, h * 0.92);
  shape.quadraticCurveTo(r0, h * 0.92, r0, h * 0.92 - bevel);
  shape.closePath();

  const points = shape.getPoints(16);
  const geom = new THREE.LatheGeometry(points, segments, 0, arcAngle);

  const pos = geom.attributes.position;
  const uv = geom.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const rawPhi = Math.atan2(x, z);
    const phi = rawPhi < 0 ? rawPhi + Math.PI * 2 : rawPhi;
    const normalizedAngle = Math.min(1, Math.max(0, phi / arcAngle));
    const endFade = Math.sin(normalizedAngle * Math.PI);
    const smoothSubmerge = Math.pow(endFade, 0.95);
    const erosion =
      (Math.sin(phi * 9.0) * 0.004 + Math.cos(phi * 19.0) * 0.002) *
      (y / Math.max(0.01, h));

    const taperedY = y * smoothSubmerge + erosion * smoothSubmerge;
    pos.setY(i, taperedY);
    uv.setXY(i, x * 0.55 + y * 0.3, z * 0.55 + y * 0.3);
  }

  geom.computeVertexNormals();
  return geom;
}

/**
 * Slender tapered botanical leaf for companion stems.
 */
export function createBotanicalLeafGeometry(length: number, width: number): THREE.BufferGeometry {
  return createPetalGeometry({
    length,
    width,
    cupDepth: 0.055,
    archOut: 1.4,
    tipCurl: 0.8,
    ruffleAmp: 0.018,
    ruffleFreq: 2.6,
    uSegs: 12,
    vSegs: 20,
  });
}

/**
 * Organic dark river-slate stepping stone barely breaking the mirror pool.
 */
export function createSteppingStoneGeometry(radiusX: number, radiusZ: number, height: number): THREE.BufferGeometry {
  const geom = new THREE.CylinderGeometry(1.0, 1.14, height, 48, 4);
  const pos = geom.attributes.position;
  const uv = geom.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const angle = Math.atan2(z, x);
    const r = Math.hypot(x, z);
    const organic = 1.0 + Math.sin(angle * 3.0 + 0.8) * 0.07 + Math.cos(angle * 5.0 - 0.4) * 0.035;
    const sx = x * radiusX * organic;
    const sz = z * radiusZ * organic;
    const edgeRound = y > 0 ? -Math.pow(Math.max(0, r - 0.65) / 0.5, 2.0) * height * 0.28 : 0;
    pos.setXYZ(i, sx, y + edgeRound, sz);
    uv.setXY(i, sx * 0.8, sz * 0.8);
  }
  geom.computeVertexNormals();
  return geom;
}
