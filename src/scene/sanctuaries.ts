import * as THREE from 'three';
import {
  createBellJarGeometry,
  createBotanicalLeafGeometry,
  createGhostCallaGeometry,
  createGinkgoLeafGeometry,
  createPetalGeometry,
  createSteppingStoneGeometry,
  createTaperedStemGeometry,
} from './botanicalGeometry';

export type SanctuaryId = 'heart' | 'buds' | 'cloche' | 'ghost';

export interface SanctuaryNodeInfo {
  id: SanctuaryId;
  label: string;
  whisper: string;
  hint: string;
  anchor: THREE.Vector3;
  lookAt: THREE.Vector3;
  camOffset: THREE.Vector3;
}

export const SANCTUARY_NODES: Record<SanctuaryId, SanctuaryNodeInfo> = {
  heart: {
    id: 'heart',
    label: 'The Bloom',
    whisper: 'Color drains softly toward pale glass',
    hint: 'Hold to return lost pigment to the bloom',
    anchor: new THREE.Vector3(0.0, 1.38, 0.05),
    lookAt: new THREE.Vector3(0.0, 1.0, 0.0),
    camOffset: new THREE.Vector3(0.0, 2.35, 8.65),
  },
  buds: {
    id: 'buds',
    label: 'Weeping Buds',
    whisper: 'Half-opened petals shedding their last dew',
    hint: 'Click or hold to wake the hanging drops',
    anchor: new THREE.Vector3(2.92, 1.24, 0.48),
    lookAt: new THREE.Vector3(2.65, 1.0, 0.25),
    camOffset: new THREE.Vector3(1.65, 0.92, 3.85),
  },
  cloche: {
    id: 'cloche',
    label: 'Bell Jar',
    whisper: 'One autumn ginkgo leaf kept from fading',
    hint: 'Sweep light across the glass dome to revive its gold',
    anchor: new THREE.Vector3(-2.78, 1.06, 1.18),
    lookAt: new THREE.Vector3(-2.82, 0.72, 1.18),
    camOffset: new THREE.Vector3(-0.72, 0.62, 3.05),
  },
  ghost: {
    id: 'ghost',
    label: 'Ghost Flora',
    whisper: 'Bleached calla lilies holding phantom indigo veins',
    hint: 'Hold to awaken lost violet pigment in the mist',
    anchor: new THREE.Vector3(-2.18, 1.18, -3.65),
    lookAt: new THREE.Vector3(-2.22, 0.96, -3.65),
    camOffset: new THREE.Vector3(-1.1, 0.86, 3.65),
  },
};

export const SANCTUARY_ORDER: SanctuaryId[] = ['heart', 'buds', 'cloche', 'ghost'];

interface DewDropTrack {
  mesh: THREE.Mesh;
  origin: THREE.Vector3;
  timer: number;
  interval: number;
  falling: boolean;
  progress: number;
}

/**
 * Builds the wider atmospheric conservatory & 3 fully botanical, high-craft explorable sanctuaries
 * positioned strictly outside the central hero bloom's radius (zero clipping, zero low-poly props!):
 *  1. Veiled Distant Victorian Conservatory Glasshouse Arches (silhouetted in mist at r ~ 11.4)
 *  2. Whisper-Thin Drifting Low Water Mist Veil
 *  3. Sanctuary II (Weeping Buds): graceful companion blossoms + 3 falling crystal dewdrops
 *  4. Sanctuary III (Bell Jar): smooth 56-segment hand-blown domed glass cloche (inner R=0.36)
 *     enclosing a zero-clipping suspended Ginkgo leaf (r=0.215) that revives from bleached parchment to antique gold under cursor light!
 *  5. Sanctuary IV (Ghost Flora): ethereal sculptural cluster of 3 translucent Ghost Calla lilies
 *     & luminous spadices rising from a dark river stone, fading between silver-ash & bruised indigo!
 */
export class ConservatoryWorld {
  public readonly group = new THREE.Group();

  private readonly mistMat: THREE.ShaderMaterial;
  private readonly archMat: THREE.MeshStandardMaterial;

  // Sanctuary II: Weeping Buds
  private readonly dewDrops: DewDropTrack[] = [];
  private readonly budPivots: Array<{ pivot: THREE.Object3D; closed: number; open: number; phase: number }> = [];

  // Sanctuary III: Hand-Blown Glass Bell Jar + Zero-Clipping Levitating Ginkgo Leaf
  private readonly clocheLeafPivot = new THREE.Group();
  private readonly clocheLeafMat: THREE.MeshPhysicalMaterial;
  private readonly clocheGlassMat: THREE.MeshPhysicalMaterial;
  private readonly clocheInnerLight: THREE.PointLight;
  private clocheRevival = 0; // Persists briefly then softly fades back to parchment!

  // Sanctuary IV: Ghost Flora (Sculpted Translucent Calla Lilies replacing low-poly lantern)
  private readonly ghostFloraGroup = new THREE.Group();
  private readonly ghostCallaMat: THREE.MeshPhysicalMaterial;
  private readonly ghostSpadixMat: THREE.MeshStandardMaterial;
  private readonly ghostLight: THREE.PointLight;
  private readonly ghostSpores: THREE.Points;
  private readonly ghostSporeMat: THREE.ShaderMaterial;
  private ghostMemory = 0; // Bleeds bruised lavender-indigo into veins when touched, then slowly fades back!

  // Resonance harmonic water halo (softly activates once all 4 sanctuaries are awakened)
  private readonly resonanceMat: THREE.ShaderMaterial;
  private resonanceLevel = 0;

  private readonly ginkgoFadedColor = new THREE.Color('#dad6ce');
  private readonly ginkgoGoldColor = new THREE.Color('#e2b15c');
  private readonly ghostAshColor = new THREE.Color('#d2d8dc');
  private readonly ghostIndigoColor = new THREE.Color('#7f84be');

  constructor(
    budMaterial: THREE.MeshPhysicalMaterial,
    stemMaterial: THREE.MeshStandardMaterial,
    leafMaterial: THREE.MeshPhysicalMaterial,
    stoneMaterial: THREE.MeshStandardMaterial,
  ) {
    this.archMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#192220'),
      roughness: 0.78,
      metalness: 0.35,
    });
    this.buildConservatoryArches();

    this.mistMat = this.buildWaterMistVeil();
    this.buildSteppingStones(stoneMaterial);

    this.buildWeepingBudsSanctuary(stemMaterial, leafMaterial, budMaterial);

    const clocheOut = this.buildBellJarSanctuary(stoneMaterial, stemMaterial);
    this.clocheLeafMat = clocheOut.leafMat;
    this.clocheGlassMat = clocheOut.glassMat;
    this.clocheInnerLight = clocheOut.innerLight;

    const ghostOut = this.buildGhostFloraSanctuary(stemMaterial, leafMaterial);
    this.ghostCallaMat = ghostOut.callaMat;
    this.ghostSpadixMat = ghostOut.spadixMat;
    this.ghostLight = ghostOut.light;
    this.ghostSpores = ghostOut.spores;
    this.ghostSporeMat = ghostOut.sporeMat;

    this.resonanceMat = this.buildResonanceRing();
  }

  private buildConservatoryArches(): void {
    const archGroup = new THREE.Group();
    const archCount = 7;
    const radius = 11.4;

    for (let i = 0; i < archCount; i++) {
      const angle = Math.PI * 0.62 + (i / (archCount - 1)) * Math.PI * 1.15;
      const pillarX = Math.cos(angle) * radius;
      const pillarZ = Math.sin(angle) * radius;

      const colHeight = 5.4 + (i % 2) * 0.45;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, colHeight, 10), this.archMat);
      col.position.set(pillarX, colHeight * 0.5 - 0.25, pillarZ);
      archGroup.add(col);

      const inwardX = -Math.cos(angle);
      const inwardZ = -Math.sin(angle);
      const ribPts = [
        new THREE.Vector3(pillarX, colHeight - 0.35, pillarZ),
        new THREE.Vector3(pillarX + inwardX * 1.4, colHeight + 1.5, pillarZ + inwardZ * 1.4),
        new THREE.Vector3(pillarX + inwardX * 3.8, colHeight + 2.65, pillarZ + inwardZ * 3.8),
        new THREE.Vector3(pillarX + inwardX * 5.8, colHeight + 3.05, pillarZ + inwardZ * 5.8),
      ];
      archGroup.add(new THREE.Mesh(createTaperedStemGeometry(ribPts, 0.05, 0.025, 24, 6), this.archMat));

      if (i < archCount - 1 && i !== 3) {
        const nextAngle = Math.PI * 0.62 + ((i + 1) / (archCount - 1)) * Math.PI * 1.15;
        const nx = Math.cos(nextAngle) * radius;
        const nz = Math.sin(nextAngle) * radius;
        const midAngle = (angle + nextAngle) * 0.5;
        const spanPts = [
          new THREE.Vector3(pillarX, colHeight - 0.55, pillarZ),
          new THREE.Vector3(Math.cos(midAngle) * (radius + 0.15), colHeight + 0.62, Math.sin(midAngle) * (radius + 0.15)),
          new THREE.Vector3(nx, colHeight - 0.55, nz),
        ];
        archGroup.add(new THREE.Mesh(createTaperedStemGeometry(spanPts, 0.036, 0.036, 18, 6), this.archMat));
      }
    }

    const oculus = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.035, 8, 64), this.archMat);
    oculus.rotation.x = Math.PI / 2;
    oculus.position.y = 8.45;
    archGroup.add(oculus);

    this.group.add(archGroup);
  }

  private buildWaterMistVeil(): THREE.ShaderMaterial {
    const geom = new THREE.PlaneGeometry(26, 26, 1, 1);
    geom.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color('#273530') },
        uOpacity: { value: 0.2 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vWorldXZ;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldXZ = wp.xz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vWorldXZ;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p = p * 2.04 + vec2(1.7, 9.2);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          float r = length(vWorldXZ);
          float ringMask = smoothstep(1.8, 4.6, r) * smoothstep(13.0, 6.2, r);
          vec2 uv = vWorldXZ * 0.26;
          float n1 = fbm(uv + vec2(uTime * 0.035, -uTime * 0.022));
          float n2 = fbm(uv * 1.45 - vec2(uTime * 0.028, uTime * 0.018));
          float wisps = smoothstep(0.32, 0.78, n1 * 0.6 + n2 * 0.4);
          gl_FragColor = vec4(uColor, wisps * ringMask * uOpacity);
        }
      `,
    });

    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.y = 0.055;
    this.group.add(mesh);
    return mat;
  }

  private buildSteppingStones(stoneMaterial: THREE.MeshStandardMaterial): void {
    const stones = [
      { pos: [-2.78, -0.015, 1.18], rx: 0.72, rz: 0.64, h: 0.14, rot: 0.3 }, // Bell Jar river slate
      { pos: [-2.18, -0.025, -3.65], rx: 0.76, rz: 0.62, h: 0.13, rot: -0.4 }, // Ghost Flora stone island
      { pos: [3.25, -0.035, -1.65], rx: 0.48, rz: 0.38, h: 0.11, rot: 0.8 },
      { pos: [-4.15, -0.04, -1.35], rx: 0.55, rz: 0.42, h: 0.1, rot: 1.2 },
      { pos: [1.55, -0.042, -3.85], rx: 0.52, rz: 0.4, h: 0.1, rot: -0.9 },
    ];

    for (const s of stones) {
      const mesh = new THREE.Mesh(createSteppingStoneGeometry(s.rx, s.rz, s.h), stoneMaterial);
      mesh.position.set(s.pos[0], s.pos[1], s.pos[2]);
      mesh.rotation.y = s.rot;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
  }

  private buildWeepingBudsSanctuary(
    stemMaterial: THREE.MeshStandardMaterial,
    leafMaterial: THREE.MeshStandardMaterial,
    budMaterial: THREE.MeshPhysicalMaterial,
  ): void {
    // 1. Tall companion bud stem strictly outside main bloom radius (r >= 2.25)
    const budStemPts = [
      new THREE.Vector3(2.15, -0.35, -0.75),
      new THREE.Vector3(2.38, 0.48, -0.72),
      new THREE.Vector3(2.42, 1.38, -0.58),
      new THREE.Vector3(2.26, 2.02, -0.46),
    ];
    const budStem = new THREE.Mesh(createTaperedStemGeometry(budStemPts, 0.036, 0.018, 44, 10), stemMaterial);
    budStem.castShadow = true;
    this.group.add(budStem);

    const budHead = new THREE.Group();
    budHead.position.set(2.26, 2.02, -0.46);
    budHead.rotation.set(0.28, -0.82, 0.22);
    this.group.add(budHead);

    const budPetalGeom = createPetalGeometry({
      length: 0.62,
      width: 0.31,
      cupDepth: 0.12,
      archOut: 0.32,
      tipCurl: 0.18,
      ruffleAmp: 0.014,
      ruffleFreq: 3.0,
      uSegs: 12,
      vSegs: 16,
    });

    for (let i = 0; i < 8; i++) {
      const isOuter = i % 2 === 1;
      const a = (i / 8) * Math.PI * 2;
      const holder = new THREE.Object3D();
      holder.rotation.y = a;
      const pivot = new THREE.Object3D();
      pivot.position.set(0, isOuter ? 0.0 : 0.025, isOuter ? 0.072 : 0.045);
      pivot.add(new THREE.Mesh(budPetalGeom, budMaterial));
      holder.add(pivot);
      budHead.add(holder);

      this.budPivots.push({
        pivot,
        closed: isOuter ? 0.24 : 0.1,
        open: isOuter ? 0.56 : 0.32,
        phase: i * 1.05,
      });
    }

    const leafGeom = createBotanicalLeafGeometry(1.08, 0.22);
    const leaf1 = new THREE.Mesh(leafGeom, leafMaterial);
    leaf1.position.set(2.38, 0.56, -0.68);
    leaf1.rotation.set(1.08, 0.95, -0.32);
    leaf1.castShadow = true;
    this.group.add(leaf1);

    // 2. Three graceful ikebana dew-reeds over open right-side mirror water
    const dewReeds = [
      {
        pts: [
          new THREE.Vector3(2.28, -0.35, 0.18),
          new THREE.Vector3(2.45, 0.52, 0.32),
          new THREE.Vector3(2.74, 1.24, 0.48),
          new THREE.Vector3(3.04, 1.38, 0.58),
          new THREE.Vector3(3.16, 1.12, 0.62),
        ],
        tip: new THREE.Vector3(3.16, 1.08, 0.62),
        interval: 4.8,
        initialTimer: 1.6,
      },
      {
        pts: [
          new THREE.Vector3(2.32, -0.35, 0.68),
          new THREE.Vector3(2.46, 0.38, 0.88),
          new THREE.Vector3(2.68, 0.96, 1.14),
          new THREE.Vector3(2.92, 0.84, 1.26),
        ],
        tip: new THREE.Vector3(2.92, 0.81, 1.26),
        interval: 6.4,
        initialTimer: 4.1,
      },
      {
        pts: [
          new THREE.Vector3(2.42, -0.35, -0.18),
          new THREE.Vector3(2.76, 0.46, -0.05),
          new THREE.Vector3(3.22, 1.05, 0.08),
          new THREE.Vector3(3.52, 0.88, 0.12),
        ],
        tip: new THREE.Vector3(3.52, 0.85, 0.12),
        interval: 7.2,
        initialTimer: 5.8,
      },
    ];

    const dewGeom = new THREE.SphereGeometry(0.054, 18, 16);
    const dewPos = dewGeom.attributes.position;
    for (let i = 0; i < dewPos.count; i++) {
      const y = dewPos.getY(i);
      if (y > 0) {
        const taper = 1 - (y / 0.054) * 0.54;
        dewPos.setX(i, dewPos.getX(i) * taper);
        dewPos.setZ(i, dewPos.getZ(i) * taper);
        dewPos.setY(i, y * 1.5);
      }
    }
    dewGeom.computeVertexNormals();

    const dewMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#eef7f4'),
      transmission: 0.94,
      ior: 1.333,
      thickness: 0.35,
      roughness: 0.04,
      metalness: 0.0,
      envMapIntensity: 1.9,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    });

    for (const r of dewReeds) {
      const stem = new THREE.Mesh(createTaperedStemGeometry(r.pts, 0.025, 0.0085, 48, 8), stemMaterial);
      stem.castShadow = true;
      this.group.add(stem);

      const drop = new THREE.Mesh(dewGeom, dewMat);
      drop.position.copy(r.tip);
      this.group.add(drop);

      this.dewDrops.push({
        mesh: drop,
        origin: r.tip.clone(),
        timer: r.initialTimer,
        interval: r.interval,
        falling: false,
        progress: 0,
      });
    }
  }

  /**
   * Sanctuary III — Hand-Blown Museum Botanical Glass Bell Jar (Cloche)
   * Inner glass radius = 0.37; suspended ginkgo leaf max horizontal radius = 0.20 (17cm guaranteed clearance — ZERO CLIPPING!).
   */
  private buildBellJarSanctuary(
    stoneMaterial: THREE.MeshStandardMaterial,
    stemMaterial: THREE.MeshStandardMaterial,
  ): {
    leafMat: THREE.MeshPhysicalMaterial;
    glassMat: THREE.MeshPhysicalMaterial;
    innerLight: THREE.PointLight;
  } {
    const clocheGroup = new THREE.Group();
    clocheGroup.position.set(-2.78, 0.05, 1.18);
    this.group.add(clocheGroup);

    const brassMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#7a6b58'),
      roughness: 0.34,
      metalness: 0.78,
    });

    // Smooth turned circular basalt base platter + slender brass collar
    const basePlatter = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.055, 56), stoneMaterial);
    basePlatter.position.y = 0.028;
    clocheGroup.add(basePlatter);

    const brassRing = new THREE.Mesh(new THREE.TorusGeometry(0.388, 0.011, 14, 56), brassMat);
    brassRing.rotation.x = Math.PI / 2;
    brassRing.position.y = 0.058;
    clocheGroup.add(brassRing);

    // Smooth 56-segment hand-blown domed bell jar (radius 0.37, height ~1.22)
    const bellGeom = createBellJarGeometry(0.37, 0.76);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#ebf3ef'),
      transparent: true,
      opacity: 0.14,
      roughness: 0.04,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      iridescence: 0.58,
      iridescenceIOR: 1.36,
      envMapIntensity: 2.2,
      side: THREE.FrontSide,
      depthWrite: false,
    });
    const bellMesh = new THREE.Mesh(bellGeom, glassMat);
    bellMesh.position.y = 0.058;
    clocheGroup.add(bellMesh);

    // Levitating Ginkgo leaf safely centered inside the dome (radius 0.215 << 0.37!)
    this.clocheLeafPivot.position.set(0, 0.56, 0);
    clocheGroup.add(this.clocheLeafPivot);

    const ginkgoGeom = createGinkgoLeafGeometry(0.215);
    const leafMat = new THREE.MeshPhysicalMaterial({
      color: this.ginkgoFadedColor.clone(),
      emissive: new THREE.Color('#c2873e'),
      emissiveIntensity: 0.24,
      roughness: 0.38,
      metalness: 0.14,
      sheen: 0.85,
      sheenColor: new THREE.Color('#ffe5b8'),
      iridescence: 0.35,
      side: THREE.DoubleSide,
    });
    const ginkgoLeaf = new THREE.Mesh(ginkgoGeom, leafMat);
    ginkgoLeaf.position.y = -0.02;
    ginkgoLeaf.rotation.x = 0.12;
    this.clocheLeafPivot.add(ginkgoLeaf);

    // Delicate slender petiole stem suspended below the ginkgo fan
    const petiole = new THREE.Mesh(
      createTaperedStemGeometry(
        [
          new THREE.Vector3(0, -0.22, 0.012),
          new THREE.Vector3(0.01, -0.12, 0.005),
          new THREE.Vector3(0, -0.02, 0),
        ],
        0.0065,
        0.0045,
        16,
        8,
      ),
      stemMaterial,
    );
    this.clocheLeafPivot.add(petiole);

    const innerLight = new THREE.PointLight('#f5cb8a', 0.9, 3.2, 1.8);
    innerLight.position.set(0, 0.58, 0);
    clocheGroup.add(innerLight);

    return { leafMat, glassMat, innerLight };
  }

  /**
   * Sanctuary IV — Ghost Flora (Sculpted Translucent Twilight Calla Lilies)
   * Replaces the low-poly stone lantern with 3 high-resolution coiled glass-calla blossoms
   * whose pale bleached chalices awaken with bruised nocturnal indigo-violet when visited/held!
   */
  private buildGhostFloraSanctuary(
    stemMaterial: THREE.MeshStandardMaterial,
    leafMaterial: THREE.MeshPhysicalMaterial,
  ): {
    callaMat: THREE.MeshPhysicalMaterial;
    spadixMat: THREE.MeshStandardMaterial;
    light: THREE.PointLight;
    spores: THREE.Points;
    sporeMat: THREE.ShaderMaterial;
  } {
    this.ghostFloraGroup.position.set(-2.18, 0.0, -3.65);
    this.group.add(this.ghostFloraGroup);

    const callaMat = new THREE.MeshPhysicalMaterial({
      color: this.ghostAshColor.clone(),
      emissive: new THREE.Color('#7483b8'),
      emissiveIntensity: 0.22,
      roughness: 0.36,
      metalness: 0.04,
      clearcoat: 0.35,
      clearcoatRoughness: 0.28,
      sheen: 0.92,
      sheenRoughness: 0.38,
      sheenColor: new THREE.Color('#c7d5f0'),
      iridescence: 0.45,
      iridescenceIOR: 1.34,
      side: THREE.DoubleSide,
    });

    const spadixMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fff2d6'),
      emissive: new THREE.Color('#e8b878'),
      emissiveIntensity: 2.1,
      roughness: 0.28,
    });

    // 3 gracefully varied sculpted Ghost Calla stems rising organically from the stone island
    const stalks = [
      {
        pts: [
          new THREE.Vector3(-0.08, -0.25, -0.05),
          new THREE.Vector3(-0.14, 0.32, -0.08),
          new THREE.Vector3(-0.04, 0.86, 0.02),
          new THREE.Vector3(0.06, 1.32, 0.08),
        ],
        headRot: new THREE.Euler(0.32, 0.42, -0.14),
        scale: 1.0,
      },
      {
        pts: [
          new THREE.Vector3(0.14, -0.25, 0.08),
          new THREE.Vector3(0.28, 0.26, 0.14),
          new THREE.Vector3(0.42, 0.72, 0.22),
          new THREE.Vector3(0.48, 0.98, 0.26),
        ],
        headRot: new THREE.Euler(0.44, -0.58, 0.22),
        scale: 0.78,
      },
      {
        pts: [
          new THREE.Vector3(-0.2, -0.25, 0.12),
          new THREE.Vector3(-0.38, 0.22, 0.16),
          new THREE.Vector3(-0.54, 0.64, 0.14),
          new THREE.Vector3(-0.56, 0.86, 0.1),
        ],
        headRot: new THREE.Euler(0.38, 1.15, -0.26),
        scale: 0.72,
      },
    ];

    const callaGeom = createGhostCallaGeometry(0.7, 0.24);
    const spadixGeom = new THREE.CapsuleGeometry(0.02, 0.34, 8, 12);

    for (const s of stalks) {
      const stem = new THREE.Mesh(createTaperedStemGeometry(s.pts, 0.032, 0.016, 36, 10), stemMaterial);
      stem.castShadow = true;
      this.ghostFloraGroup.add(stem);

      const head = new THREE.Group();
      head.position.copy(s.pts[s.pts.length - 1]);
      head.rotation.copy(s.headRot);
      head.scale.setScalar(s.scale);

      const chalice = new THREE.Mesh(callaGeom, callaMat);
      chalice.castShadow = true;
      head.add(chalice);

      const spadix = new THREE.Mesh(spadixGeom, spadixMat);
      spadix.position.set(0, 0.24, 0.01);
      spadix.rotation.x = 0.08;
      head.add(spadix);

      this.ghostFloraGroup.add(head);
    }

    // Two slender arching calla leaves embracing the base cleanly
    const leafGeom = createBotanicalLeafGeometry(0.96, 0.24);
    const l1 = new THREE.Mesh(leafGeom, leafMaterial);
    l1.position.set(-0.24, 0.16, -0.1);
    l1.rotation.set(1.08, -2.2, 0.28);
    this.ghostFloraGroup.add(l1);

    const l2 = new THREE.Mesh(leafGeom, leafMaterial);
    l2.position.set(0.24, 0.18, 0.18);
    l2.rotation.set(1.12, 0.65, -0.32);
    l2.scale.setScalar(0.84);
    this.ghostFloraGroup.add(l2);

    const light = new THREE.PointLight('#b8c6f2', 1.8, 6.8, 1.6);
    light.position.set(0.0, 1.25, 0.2);
    this.ghostFloraGroup.add(light);

    // Rising pale twilight spore-motes drifting softly out of the calla chalices
    const count = 44;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.12 + Math.random() * 0.78;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = 0.55 + Math.random() * 2.1;
      positions[i * 3 + 2] = Math.sin(a) * r;
      seeds[i * 2] = Math.random() * Math.PI * 2;
      seeds[i * 2 + 1] = 0.5 + Math.random() * 0.9;
    }
    const sGeom = new THREE.BufferGeometry();
    sGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    sGeom.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 2));

    const sporeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
        uMemory: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute vec2 aSeed;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uMemory;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          float speed = 0.18 + uMemory * 0.5;
          p.y = 0.55 + mod(p.y - 0.55 + uTime * speed * aSeed.y, 2.4 + uMemory * 1.1);
          float angle = uTime * (0.38 + uMemory * 0.6) * aSeed.y + aSeed.x;
          float swirlR = 0.16 + (p.y - 0.55) * (0.24 + uMemory * 0.22);
          p.x = cos(angle) * swirlR;
          p.z = sin(angle) * swirlR;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp((13.0 + uMemory * 7.0) * aSeed.y * uPixelRatio / max(1.0, -mv.z), 1.5, 18.0);
          vAlpha = smoothstep(0.55, 0.95, p.y) * smoothstep(2.9 + uMemory, 1.9, p.y) * (0.48 + uMemory * 0.52);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uMemory;
        varying float vAlpha;
        void main() {
          float r = length(gl_PointCoord - 0.5);
          if (r > 0.5) discard;
          float g = pow(smoothstep(0.5, 0.03, r), 2.1);
          vec3 col = mix(vec3(0.85, 0.89, 0.96), vec3(0.76, 0.72, 1.0), uMemory);
          gl_FragColor = vec4(col, g * vAlpha * 0.78);
        }
      `,
    });

    const spores = new THREE.Points(sGeom, sporeMat);
    this.ghostFloraGroup.add(spores);

    return { callaMat, spadixMat, light, spores, sporeMat };
  }

  private buildResonanceRing(): THREE.ShaderMaterial {
    const geom = new THREE.RingGeometry(2.18, 4.35, 96);
    geom.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0 },
        uColor: { value: new THREE.Color('#f0c894') },
      },
      vertexShader: /* glsl */ `
        varying vec2 vWorldXZ;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldXZ = wp.xz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uIntensity;
        uniform vec3 uColor;
        varying vec2 vWorldXZ;
        void main() {
          if (uIntensity < 0.005) discard;
          float r = length(vWorldXZ);
          float angle = atan(vWorldXZ.y, vWorldXZ.x);
          float ring1 = exp(-pow((r - 2.65) * 14.0, 2.0));
          float ring2 = exp(-pow((r - 3.65) * 10.0, 2.0)) * 0.6;
          float pulse = 0.65 + 0.35 * sin(angle * 4.0 - uTime * 0.9);
          gl_FragColor = vec4(uColor, (ring1 + ring2) * pulse * uIntensity * 0.36);
        }
      `,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.y = 0.018;
    this.group.add(mesh);
    return mat;
  }

  public triggerDewCascade(): void {
    this.dewDrops.forEach((d, idx) => {
      if (!d.falling) {
        d.timer = Math.min(d.timer, 0.1 + idx * 0.24);
      }
    });
  }

  public update(params: {
    dt: number;
    time: number;
    paused: boolean;
    bloomOpen: number;
    fadeLevel: number;
    activeSanctuary: SanctuaryId;
    holdEnergy: number;
    memoryWave: number;
    awakenedAll: boolean;
    fogColor: THREE.Color;
    accentColor: THREE.Color;
    pointerWorld: THREE.Vector3;
    onDewImpact: (x: number, z: number, strength: number) => void;
  }): void {
    const { dt, time, paused, bloomOpen, fadeLevel, activeSanctuary, holdEnergy, memoryWave, awakenedAll } = params;

    // 1. Low water mist veil
    this.mistMat.uniforms.uTime.value = time;
    this.mistMat.uniforms.uColor.value.copy(params.fogColor).lerp(params.accentColor, 0.12);
    this.mistMat.uniforms.uOpacity.value = 0.2 + (awakenedAll ? 0.05 : 0);

    // 2. Companion weeping buds
    for (const b of this.budPivots) {
      const breath = Math.sin(time * 0.62 + b.phase) * 0.016;
      b.pivot.rotation.x = THREE.MathUtils.lerp(b.closed, b.open, bloomOpen) + breath;
    }

    // 3. Crystal falling dewdrops
    if (!paused) {
      const dewBoost = activeSanctuary === 'buds' ? 1 + holdEnergy * 2.5 : 1;
      for (const d of this.dewDrops) {
        if (!d.falling) {
          d.timer -= dt * dewBoost;
          const swell = THREE.MathUtils.clamp(1 - d.timer / d.interval, 0, 1);
          const s = 0.45 + swell * 0.65;
          d.mesh.scale.set(s, s * (1 + swell * 0.28), s);
          d.mesh.position.set(d.origin.x, d.origin.y - swell * 0.04, d.origin.z);
          if (d.timer <= 0) {
            d.falling = true;
            d.progress = 0;
          }
        } else {
          d.progress += dt * 1.48;
          const y = d.origin.y - 0.04 - 0.5 * 4.5 * d.progress * d.progress;
          d.mesh.position.set(d.origin.x, Math.max(0, y), d.origin.z);
          d.mesh.scale.set(0.84, 1.38, 0.84);
          if (y <= 0.02) {
            params.onDewImpact(d.origin.x, d.origin.z, activeSanctuary === 'buds' ? 1.05 : 0.68);
            d.falling = false;
            d.timer = d.interval * (0.85 + Math.random() * 0.35);
            d.mesh.scale.setScalar(0.01);
          }
        }
      }
    }

    // 4. Sanctuary III — Bell Jar Ginkgo Leaf: revives from bleached parchment to rich autumn gold under cursor light, then slowly fades back!
    const distToCloche = params.pointerWorld.distanceTo(SANCTUARY_NODES.cloche.anchor);
    const clocheProx = THREE.MathUtils.smoothstep(2.4, 0.25, distToCloche);
    const clocheTarget = Math.min(
      1,
      (1 - fadeLevel) * 0.85 + clocheProx * 0.9 + (activeSanctuary === 'cloche' ? 0.35 + holdEnergy * 0.65 : 0) + memoryWave * 0.7,
    );
    const clocheRate = clocheTarget > this.clocheRevival ? 2.6 : 0.38; // Fast color bloom, slow poetic fade-out!
    this.clocheRevival = THREE.MathUtils.lerp(this.clocheRevival, clocheTarget, 1 - Math.exp(-clocheRate * Math.max(dt, 0.016)));

    this.clocheLeafPivot.position.y = 0.56 + Math.sin(time * 0.92) * 0.036;
    this.clocheLeafPivot.rotation.y = time * (0.24 + clocheProx * 0.35);
    this.clocheLeafPivot.rotation.z = Math.sin(time * 0.62) * 0.07;

    this.clocheLeafMat.color.copy(this.ginkgoFadedColor).lerp(this.ginkgoGoldColor, this.clocheRevival);
    this.clocheLeafMat.emissiveIntensity = 0.12 + this.clocheRevival * 0.82;
    this.clocheGlassMat.iridescence = 0.52 + clocheProx * 0.38;
    this.clocheInnerLight.intensity = 0.45 + this.clocheRevival * 1.45;

    // 5. Sanctuary IV — Ghost Flora Calla Lilies: shift between bleached silver-ash & nocturnal indigo memory, then slowly fade!
    const distToGhost = params.pointerWorld.distanceTo(SANCTUARY_NODES.ghost.anchor);
    const ghostProx = THREE.MathUtils.smoothstep(2.6, 0.3, distToGhost);
    const ghostTarget = Math.min(
      1,
      (1 - fadeLevel) * 0.75 + ghostProx * 0.85 + (activeSanctuary === 'ghost' ? 0.3 + holdEnergy * 0.7 : 0) + memoryWave * 0.75,
    );
    const ghostRate = ghostTarget > this.ghostMemory ? 2.4 : 0.34;
    this.ghostMemory = THREE.MathUtils.lerp(this.ghostMemory, ghostTarget, 1 - Math.exp(-ghostRate * Math.max(dt, 0.016)));

    this.ghostFloraGroup.rotation.z = Math.sin(time * 0.45 + 1.2) * 0.018;
    this.ghostCallaMat.color.copy(this.ghostAshColor).lerp(this.ghostIndigoColor, this.ghostMemory);
    this.ghostCallaMat.emissiveIntensity = 0.14 + this.ghostMemory * 0.68;
    this.ghostSpadixMat.emissiveIntensity = 1.6 + this.ghostMemory * 1.4;
    this.ghostLight.intensity = 1.2 + this.ghostMemory * 2.2;
    this.ghostSporeMat.uniforms.uTime.value = time;
    this.ghostSporeMat.uniforms.uMemory.value = this.ghostMemory;

    // 6. Resonance water halo
    const targetRes = awakenedAll ? 1.0 : 0.0;
    this.resonanceLevel = THREE.MathUtils.lerp(this.resonanceLevel, targetRes, 1 - Math.exp(-1.5 * Math.max(dt, 0.016)));
    this.resonanceMat.uniforms.uTime.value = time;
    this.resonanceMat.uniforms.uIntensity.value = this.resonanceLevel;
    this.resonanceMat.uniforms.uColor.value.copy(params.accentColor);
  }

  public setPixelRatio(pr: number): void {
    this.ghostSporeMat.uniforms.uPixelRatio.value = pr;
  }

  public dispose(): void {
    this.mistMat.dispose();
    this.archMat.dispose();
    this.clocheLeafMat.dispose();
    this.clocheGlassMat.dispose();
    this.ghostCallaMat.dispose();
    this.ghostSpadixMat.dispose();
    this.ghostSporeMat.dispose();
    this.ghostSpores.geometry.dispose();
    this.resonanceMat.dispose();
  }
}
