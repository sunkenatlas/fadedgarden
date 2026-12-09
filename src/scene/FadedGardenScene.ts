import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  createPetalGeometry,
  createTaperedStemGeometry,
  createWeatheredBasinArc,
} from './botanicalGeometry';
import { createBotanicalTextures, type BotanicalTextureSet } from './textures';
import { WaterPool } from './waterPool';
import { AtmosphericSkyDome, ConservatoryLightShafts } from './lightShafts';
import { FallingPetalsSystem } from './fallingPetals';
import { PollenField } from './pollenField';
import {
  ConservatoryWorld,
  SANCTUARY_NODES,
  SANCTUARY_ORDER,
  type SanctuaryId,
} from './sanctuaries';
import {
  clonePhase,
  dampPhase,
  GARDEN_PHASES,
  type GardenPhase,
  type GardenPhaseId,
} from './themes';

interface LivingPetalEntry {
  pivot: THREE.Object3D;
  ringIndex: number;
  baseAzimuth: number;
  closedTilt: number;
  openTilt: number;
  phaseOffset: number;
  swayScale: number;
}

interface FloatingWaterPetal {
  mesh: THREE.Mesh;
  angle: number;
  radius: number;
  orbitSpeed: number;
  bobPhase: number;
  rotY: number;
}

export interface ProjectedSanctuaryMarker {
  id: SanctuaryId;
  x: number;
  y: number;
  visible: boolean;
  active: boolean;
  discovered: boolean;
}

const CINEMATIC_GRADE_SHADER = {
  name: 'CinematicFilmFinish',
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.25 },
    uGrain: { value: 0.0092 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;

      vec2 centered = (vUv - 0.5) * vec2(1.15, 1.0);
      float dist = length(centered);
      float vig = smoothstep(0.96, 0.24, dist);
      col *= mix(1.0 - uVignette, 1.0, vig);

      float grain = (hash12(vUv * 920.0 + fract(uTime * 1.73)) - 0.5) * uGrain;
      col += grain;

      gl_FragColor = vec4(max(col, 0.0), texel.a);
    }
  `,
};

export interface GardenCallbacks {
  onPhaseChange?: (phase: GardenPhaseId) => void;
  onSanctuaryChange?: (id: SanctuaryId, discoveredCount: number, justAwakenedAll: boolean) => void;
  onMarkersUpdate?: (markers: ProjectedSanctuaryMarker[]) => void;
  onRipple?: (strength: number) => void;
  onHoldStateChange?: (holding: boolean) => void;
}

export class FadedGardenScene {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly filmPass: ShaderPass;
  private readonly envRT: THREE.WebGLRenderTarget;

  private readonly textures: BotanicalTextureSet;
  private readonly skyDome: AtmosphericSkyDome;
  private readonly waterPool: WaterPool;
  private readonly lightShafts: ConservatoryLightShafts;
  private readonly fallingPetals: FallingPetalsSystem;
  private readonly pollenField: PollenField;
  private readonly conservatoryWorld: ConservatoryWorld;

  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly cursorLantern: THREE.PointLight;

  private readonly gardenRoot = new THREE.Group();
  private readonly heroBloomHead = new THREE.Group();
  private readonly livingPetals: LivingPetalEntry[] = [];
  private readonly floatingPetals: FloatingWaterPetal[] = [];
  private readonly petalMaterials: THREE.MeshPhysicalMaterial[] = [];
  private readonly petalShaderUniforms: Array<{
    uPigmentHeart: { value: THREE.Color };
    uPigmentBlade: { value: THREE.Color };
    uFadedTip: { value: THREE.Color };
    uSubsurfaceColor: { value: THREE.Color };
    uLightDir: { value: THREE.Vector3 };
    uLanternPos: { value: THREE.Vector3 };
    uFadeLevel: { value: number };
    uVeinGhostGlow: { value: number };
    uMemoryWave: { value: number };
    uHoldEnergy: { value: number };
  }> = [];
  private stamenTipMat!: THREE.MeshStandardMaterial;

  // Fading stage & spatial exploration state
  private targetPhaseId: GardenPhaseId = 'fading';
  private currentPhase: GardenPhase = clonePhase(GARDEN_PHASES.fading);
  private activeSanctuary: SanctuaryId = 'heart';
  private readonly discoveredSanctuaries = new Set<SanctuaryId>(['heart']);
  private awakenedAll = false;

  // Persistent chromatic memory surge (blooms color rapidly on touch/click/hold, then slowly fades away!)
  private memoryWave = 0;

  private readonly currentLookAt = new THREE.Vector3(0, 1.0, 0);
  private readonly currentCamPos = new THREE.Vector3(0.2, 2.5, 8.6);
  private readonly tmpProjVec = new THREE.Vector3();
  private readonly tmpTargetLookAt = new THREE.Vector3();
  private readonly tmpTargetCamPos = new THREE.Vector3();

  private paused = false;
  private elapsedTime = 0;
  private lastFrameMs = 0;
  private rafId = 0;

  // Interactive camera & gesture physics
  private userAzimuth = 0;
  private userElevation = 0;
  private userDistanceOffset = 0;
  private targetUserAzimuth = 0;
  private targetUserElevation = 0;
  private targetDistanceOffset = 0;

  private isDragging = false;
  private pointerDownPos = new THREE.Vector2();
  private lastDragPos = new THREE.Vector2();
  private dragMovedPx = 0;
  private isHolding = false;
  private holdTimerId: number | null = null;
  private holdEnergy = 0;

  private pointerNdc = new THREE.Vector2(0, 0);
  private smoothedPointerNdc = new THREE.Vector2(0, 0);
  private pointerWorld = new THREE.Vector3(0.4, 1.35, 0.8);
  private prevPointerWorld = new THREE.Vector3(0.4, 1.35, 0.8);
  private pointerVel = new THREE.Vector3();
  private lastTrailRippleTime = -10;

  private readonly raycaster = new THREE.Raycaster();
  private readonly waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly focusPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private readonly rayHit = new THREE.Vector3();
  private readonly callbacks: GardenCallbacks;

  constructor(container: HTMLElement, callbacks: GardenCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = this.currentPhase.exposure;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(this.currentPhase.fogColor.getHex(), this.currentPhase.fogDensity);

    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 80);
    this.camera.position.copy(this.currentCamPos);

    this.envRT = this.buildStudioConservatoryEnv();
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.72;

    this.textures = createBotanicalTextures();

    this.skyDome = new AtmosphericSkyDome();
    this.scene.add(this.skyDome.mesh);

    this.waterPool = new WaterPool();
    this.scene.add(this.waterPool.reflector);

    this.lightShafts = new ConservatoryLightShafts();
    this.scene.add(this.lightShafts.group);

    this.hemiLight = new THREE.HemisphereLight('#9db5ab', '#0f1614', this.currentPhase.fillLightIntensity);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(
      this.currentPhase.keyLightColor,
      this.currentPhase.keyLightIntensity,
    );
    this.keyLight.position.copy(this.currentPhase.keyLightPos);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 22;
    const sc = 5.4;
    this.keyLight.shadow.camera.left = -sc;
    this.keyLight.shadow.camera.right = sc;
    this.keyLight.shadow.camera.top = sc;
    this.keyLight.shadow.camera.bottom = -sc;
    this.keyLight.shadow.bias = -0.0003;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(
      this.currentPhase.rimLightColor,
      this.currentPhase.rimLightIntensity,
    );
    this.rimLight.position.set(-4.8, 3.6, -4.4);
    this.scene.add(this.rimLight);

    this.cursorLantern = new THREE.PointLight('#ffd6aa', 1.0, 11.0, 1.35);
    this.cursorLantern.position.set(0.6, 1.8, 1.4);
    this.scene.add(this.cursorLantern);

    const stoneMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1d2422'),
      roughness: 0.88,
      roughnessMap: this.textures.stoneRoughnessMap,
      normalMap: this.textures.stoneNormalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      metalness: 0.08,
    });

    const stemMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#25312c'),
      roughness: 0.52,
      metalness: 0.24,
      normalMap: this.textures.petalNormalMap,
      normalScale: new THREE.Vector2(0.3, 0.3),
    });

    const leafMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#30433c'),
      roughness: 0.54,
      roughnessMap: this.textures.petalRoughnessMap,
      normalMap: this.textures.petalNormalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      metalness: 0.08,
      sheen: 0.5,
      sheenColor: new THREE.Color('#86a399'),
      side: THREE.DoubleSide,
    });

    this.scene.add(this.gardenRoot);
    this.buildSubmergedStoneBasin(stoneMat);
    this.buildHeroBotanicalSculpture(stemMat, leafMat);
    this.buildFloatingWaterPetals();

    const budMaterial = this.createSculptedPetalMaterial(0.32);
    this.conservatoryWorld = new ConservatoryWorld(budMaterial, stemMat, leafMat, stoneMat);
    this.scene.add(this.conservatoryWorld.group);

    this.fallingPetals = new FallingPetalsSystem(this.textures);
    this.scene.add(this.fallingPetals.mesh);

    this.pollenField = new PollenField();
    this.scene.add(this.pollenField.points);

    const rt = new THREE.WebGLRenderTarget(width * dpr, height * dpr, {
      type: THREE.HalfFloatType,
      samples: 2,
    });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);

    this.composer.addPass(new RenderPass(this.scene, this.camera));

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      this.currentPhase.bloomStrength,
      0.58,
      0.88,
    );
    this.composer.addPass(this.bloomPass);

    this.filmPass = new ShaderPass(CINEMATIC_GRADE_SHADER);
    this.composer.addPass(this.filmPass);

    this.composer.addPass(new OutputPass());

    this.waterPool.spawnRipple(0.15, 0.25, 0.1, 0.85);

    this.bindEvents();
    this.lastFrameMs = performance.now();
    this.animate(this.lastFrameMs);
  }

  private buildStudioConservatoryEnv(): THREE.WebGLRenderTarget {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color('#0c1211');

    const warmPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 12),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffdfc0').multiplyScalar(2.6), side: THREE.DoubleSide }),
    );
    warmPanel.position.set(7, 8, 5);
    warmPanel.lookAt(0, 0, 0);
    envScene.add(warmPanel);

    const coolPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 9),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#a8d0cc').multiplyScalar(1.9), side: THREE.DoubleSide }),
    );
    coolPanel.position.set(-8, 5.5, -6);
    coolPanel.lookAt(0, 0, 0);
    envScene.add(coolPanel);

    const topPanel = new THREE.Mesh(
      new THREE.RingGeometry(2.5, 6.5, 32),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#d8e2dc').multiplyScalar(1.1), side: THREE.DoubleSide }),
    );
    topPanel.position.set(0, 11, 0);
    topPanel.rotation.x = Math.PI / 2;
    envScene.add(topPanel);

    const horizonStrip = new THREE.Mesh(
      new THREE.CylinderGeometry(14, 14, 2.2, 32, 1, true),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#354641').multiplyScalar(0.9), side: THREE.BackSide }),
    );
    horizonStrip.position.y = 0.5;
    envScene.add(horizonStrip);

    const rt = pmrem.fromScene(envScene, 0.045);
    pmrem.dispose();
    warmPanel.geometry.dispose();
    (warmPanel.material as THREE.Material).dispose();
    coolPanel.geometry.dispose();
    (coolPanel.material as THREE.Material).dispose();
    topPanel.geometry.dispose();
    (topPanel.material as THREE.Material).dispose();
    horizonStrip.geometry.dispose();
    (horizonStrip.material as THREE.Material).dispose();
    return rt;
  }

  private buildSubmergedStoneBasin(stoneMat: THREE.MeshStandardMaterial): void {
    const arc1 = new THREE.Mesh(createWeatheredBasinArc(1.88, 2.08, 0.12, Math.PI * 0.62), stoneMat);
    arc1.position.y = -0.052;
    arc1.rotation.y = 0.62;
    arc1.receiveShadow = true;
    arc1.castShadow = true;
    this.gardenRoot.add(arc1);

    const arc2 = new THREE.Mesh(createWeatheredBasinArc(1.9, 2.07, 0.105, Math.PI * 0.42), stoneMat);
    arc2.position.y = -0.05;
    arc2.rotation.y = Math.PI * 1.28;
    arc2.receiveShadow = true;
    arc2.castShadow = true;
    this.gardenRoot.add(arc2);

    const corePlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.44, 0.34, 32), stoneMat);
    corePlinth.position.y = -0.28;
    this.gardenRoot.add(corePlinth);
  }

  /**
   * Core Faded Garden Shader:
   * Real-time vascular watercolor pigment bleaching & cursor-awakened color restoration.
   * - Outer petal margins bleach naturally to ghostly sun-washed alabaster while dying antique pigment clings to heart & veins.
   * - Sweeping cursor light or holding ("Memory Wave") bleeds vivid botanical rose/plum/indigo back along petal veins,
   *   then slowly lets the restored color drain back into pale translucent glass.
   */
  private createSculptedPetalMaterial(iridescenceLevel: number, opacityBoost = 0.0): THREE.MeshPhysicalMaterial {
    const uniforms = {
      uPigmentHeart: { value: this.currentPhase.pigmentHeart.clone() },
      uPigmentBlade: { value: this.currentPhase.pigmentBlade.clone() },
      uFadedTip: { value: this.currentPhase.fadedTip.clone() },
      uSubsurfaceColor: { value: this.currentPhase.petalSubsurface.clone() },
      uLightDir: { value: this.currentPhase.keyLightPos.clone().normalize() },
      uLanternPos: { value: this.cursorLantern.position.clone() },
      uFadeLevel: { value: this.currentPhase.fadeLevel },
      uVeinGhostGlow: { value: this.currentPhase.veinGhostGlow },
      uMemoryWave: { value: 0 },
      uHoldEnergy: { value: 0 },
    };
    this.petalShaderUniforms.push(uniforms);

    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#ffffff'),
      roughness: 1.0,
      roughnessMap: this.textures.petalRoughnessMap,
      normalMap: this.textures.petalNormalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      metalness: 0.02,
      clearcoat: 0.24,
      clearcoatRoughness: 0.36,
      sheen: 0.88,
      sheenRoughness: 0.44,
      sheenColor: this.currentPhase.petalSheen.clone(),
      iridescence: iridescenceLevel,
      iridescenceIOR: 1.33,
      iridescenceThicknessRange: [120, 390],
      vertexColors: true,
      side: THREE.DoubleSide,
      transparent: opacityBoost > 0,
      opacity: opacityBoost > 0 ? 0.94 : 1.0,
    });

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uPigmentHeart = uniforms.uPigmentHeart;
      shader.uniforms.uPigmentBlade = uniforms.uPigmentBlade;
      shader.uniforms.uFadedTip = uniforms.uFadedTip;
      shader.uniforms.uSubsurfaceColor = uniforms.uSubsurfaceColor;
      shader.uniforms.uLightDir = uniforms.uLightDir;
      shader.uniforms.uLanternPos = uniforms.uLanternPos;
      shader.uniforms.uFadeLevel = uniforms.uFadeLevel;
      shader.uniforms.uVeinGhostGlow = uniforms.uVeinGhostGlow;
      shader.uniforms.uMemoryWave = uniforms.uMemoryWave;
      shader.uniforms.uHoldEnergy = uniforms.uHoldEnergy;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          varying vec3 vBotanicalWorldPos;
          varying vec3 vBotanicalWorldNormal;
          varying vec3 vBotanicalAttr;
          `,
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          #include <begin_vertex>
          vBotanicalAttr = color;
          vec4 bWorldPos = modelMatrix * vec4(transformed, 1.0);
          vBotanicalWorldPos = bWorldPos.xyz;
          vBotanicalWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
          `,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          uniform vec3 uPigmentHeart;
          uniform vec3 uPigmentBlade;
          uniform vec3 uFadedTip;
          uniform vec3 uSubsurfaceColor;
          uniform vec3 uLightDir;
          uniform vec3 uLanternPos;
          uniform float uFadeLevel;
          uniform float uVeinGhostGlow;
          uniform float uMemoryWave;
          uniform float uHoldEnergy;
          varying vec3 vBotanicalWorldPos;
          varying vec3 vBotanicalWorldNormal;
          varying vec3 vBotanicalAttr;
          `,
        )
        .replace(
          '#include <color_fragment>',
          /* glsl */ `
          // vBotanicalAttr: R = base->tip (0..1), G = thin margin, B = vascular vein rib mask
          float progress = clamp(vBotanicalAttr.r, 0.0, 1.0);
          float veinMask = clamp(vBotanicalAttr.b, 0.0, 1.0);

          // Vivid remembered watercolor gradient from deep floral heart to luminous blade
          vec3 vividPigment = mix(uPigmentHeart, uPigmentBlade, smoothstep(0.08, 0.72, progress));
          vividPigment = mix(vividPigment, mix(uPigmentBlade, uFadedTip, 0.42), smoothstep(0.72, 1.0, progress));

          // Organic watercolor bleach front: outer tips bleach first while faint stain clings to veins & heart
          float organicBleachWave = progress + 0.14 * sin(vBotanicalWorldPos.x * 5.2 + vBotanicalWorldPos.z * 4.8) - veinMask * 0.28;

          // Real-time cursor touch & Memory Wave temporarily restore lost pigment along the veins!
          float cursorProx = smoothstep(2.45, 0.35, length(uLanternPos - vBotanicalWorldPos));
          float restoration = clamp(cursorProx * 0.85 + uMemoryWave * 0.92 + uHoldEnergy * 0.75, 0.0, 1.0);
          float effectiveFade = clamp(uFadeLevel * (1.0 - restoration * 0.88), 0.04, 0.98);

          // Bleach front sweeps inward from tip (1.0) toward heart (0.0) as effectiveFade increases
          float bleachThreshold = 1.08 - effectiveFade * 1.02;
          float bleachFactor = smoothstep(bleachThreshold - 0.34, bleachThreshold + 0.24, organicBleachWave);

          // Sun-bleached translucent bone-alabaster (slightly cooler/paler along delicate rim)
          vec3 bleachedTone = mix(uFadedTip, mix(uFadedTip, vec3(1.0), 0.24), vBotanicalAttr.g * 0.3);
          vec3 finalPetal = mix(vividPigment, bleachedTone, bleachFactor);

          diffuseColor.rgb *= finalPetal;
          `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          /* glsl */ `
          #include <emissivemap_fragment>
          vec3 sssView = normalize(cameraPosition - vBotanicalWorldPos);
          vec3 sssNorm = normalize(gl_FrontFacing ? vBotanicalWorldNormal : -vBotanicalWorldNormal);

          vec3 backDir = normalize(uLightDir + sssNorm * 0.42);
          float backScatter = pow(clamp(dot(-sssView, backDir), 0.0, 1.0), 2.8);

          vec3 toLantern = uLanternPos - vBotanicalWorldPos;
          float rawDist = length(toLantern);
          float lanternDist = max(rawDist, 1.15);
          float lanternAtten = 1.0 / (1.0 + lanternDist * lanternDist * 0.62);
          vec3 lanternDir = toLantern / max(rawDist, 0.001);
          float lanternTrans = (0.3 + 0.7 * pow(clamp(dot(-sssView, normalize(lanternDir + sssNorm * 0.35)), 0.0, 1.0), 2.0)) * lanternAtten;

          float rimFresnel = pow(1.0 - abs(dot(sssNorm, sssView)), 3.2);
          float thinMask = 0.38 + 0.62 * vBotanicalAttr.g;
          float veinRib = clamp(vBotanicalAttr.b, 0.0, 1.0);
          float heartGlow = (1.0 - smoothstep(0.0, 0.56, vBotanicalAttr.r)) * (0.18 + uHoldEnergy * 0.26 + uMemoryWave * 0.16);

          // Restored warm watercolor translucency + silver ghost-vein skeleton shimmer (especially in Ashes)
          totalEmissiveRadiance += uSubsurfaceColor * (
            backScatter * 0.34 * thinMask +
            lanternTrans * 0.32 * thinMask +
            heartGlow
          );
          totalEmissiveRadiance += uFadedTip * rimFresnel * (0.10 + uHoldEnergy * 0.08);
          totalEmissiveRadiance += mix(uFadedTip, uPigmentBlade, 0.35) * veinRib * uVeinGhostGlow * 0.38;
          `,
        );
    };

    this.petalMaterials.push(mat);
    return mat;
  }

  private buildHeroBotanicalSculpture(
    stemMat: THREE.MeshStandardMaterial,
    leafMat: THREE.MeshPhysicalMaterial,
  ): void {
    const mainStemPts = [
      new THREE.Vector3(-0.06, -0.38, -0.04),
      new THREE.Vector3(-0.1, 0.26, -0.04),
      new THREE.Vector3(-0.02, 0.82, 0.04),
      new THREE.Vector3(0.04, 1.24, 0.08),
    ];
    const mainStem = new THREE.Mesh(createTaperedStemGeometry(mainStemPts, 0.052, 0.032, 40, 12), stemMat);
    mainStem.castShadow = true;
    mainStem.receiveShadow = true;
    this.gardenRoot.add(mainStem);

    this.heroBloomHead.position.set(0.04, 1.24, 0.08);
    this.heroBloomHead.rotation.set(0.22, -0.14, -0.04);
    this.gardenRoot.add(this.heroBloomHead);

    const calyxGeom = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.032, -0.15),
        new THREE.Vector2(0.105, -0.06),
        new THREE.Vector2(0.24, 0.0),
        new THREE.Vector2(0.16, 0.08),
        new THREE.Vector2(0.0, 0.1),
      ],
      32,
    );
    this.heroBloomHead.add(new THREE.Mesh(calyxGeom, stemMat));

    const sepalGeom = createPetalGeometry({
      length: 0.5,
      width: 0.15,
      cupDepth: 0.03,
      archOut: 1.4,
      tipCurl: 0.8,
      ruffleAmp: 0.01,
      ruffleFreq: 2.0,
      uSegs: 10,
      vSegs: 14,
    });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.35;
      const sepalPivot = new THREE.Object3D();
      sepalPivot.rotation.y = a;
      sepalPivot.position.set(0, -0.065, 0);
      const sepal = new THREE.Mesh(sepalGeom, leafMat);
      sepal.position.z = 0.2;
      sepal.rotation.x = 1.76;
      sepalPivot.add(sepal);
      this.heroBloomHead.add(sepalPivot);
    }

    const ringConfigs = [
      {
        count: 6,
        radius: 0.088,
        yOffset: 0.115,
        spec: { length: 0.78, width: 0.37, cupDepth: 0.11, archOut: 0.3, tipCurl: 0.2, ruffleAmp: 0.018, ruffleFreq: 3.0 },
        closedTilt: 0.16,
        openTilt: 0.56,
        iridescence: 0.38,
        angleShift: 0.15,
      },
      {
        count: 8,
        radius: 0.152,
        yOffset: 0.078,
        spec: { length: 1.06, width: 0.47, cupDepth: 0.125, archOut: 0.56, tipCurl: 0.42, ruffleAmp: 0.026, ruffleFreq: 3.5 },
        closedTilt: 0.34,
        openTilt: 0.74,
        iridescence: 0.32,
        angleShift: 0.52,
      },
      {
        count: 10,
        radius: 0.222,
        yOffset: 0.038,
        spec: { length: 1.32, width: 0.56, cupDepth: 0.12, archOut: 0.84, tipCurl: 0.58, ruffleAmp: 0.036, ruffleFreq: 3.8 },
        closedTilt: 0.62,
        openTilt: 1.08,
        iridescence: 0.26,
        angleShift: 0.24,
      },
      {
        count: 12,
        radius: 0.295,
        yOffset: 0.0,
        spec: { length: 1.48, width: 0.62, cupDepth: 0.1, archOut: 1.12, tipCurl: 0.72, ruffleAmp: 0.044, ruffleFreq: 4.0 },
        closedTilt: 0.94,
        openTilt: 1.36,
        iridescence: 0.22,
        angleShift: 0.72,
      },
    ];

    ringConfigs.forEach((ring, ringIdx) => {
      const geom = createPetalGeometry(ring.spec);
      const mat = this.createSculptedPetalMaterial(ring.iridescence);

      for (let i = 0; i < ring.count; i++) {
        const isOdd = i % 2 === 1;
        const azimuth = (i / ring.count) * Math.PI * 2 + ring.angleShift;
        const holder = new THREE.Object3D();
        holder.rotation.y = azimuth;

        const radialStagger = isOdd ? 0.028 : 0.0;
        const yStagger = isOdd ? -0.012 : 0.008;
        const tiltStagger = isOdd ? 0.068 : 0.0;

        const pivot = new THREE.Object3D();
        pivot.position.set(0, ring.yOffset + yStagger, ring.radius + radialStagger);

        const mesh = new THREE.Mesh(geom, mat);
        const sVar = 0.96 + ((i * 37) % 10) * 0.009;
        mesh.scale.set(sVar, 0.97 + ((i * 23) % 10) * 0.008, sVar);
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        pivot.add(mesh);
        holder.add(pivot);
        this.heroBloomHead.add(holder);

        this.livingPetals.push({
          pivot,
          ringIndex: ringIdx,
          baseAzimuth: azimuth,
          closedTilt: ring.closedTilt + tiltStagger,
          openTilt: ring.openTilt + tiltStagger,
          phaseOffset: i * 0.83 + ringIdx * 1.37,
          swayScale: 0.016 + ringIdx * 0.007,
        });
      }
    });

    const filamentMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#c8ae90'),
      roughness: 0.35,
      metalness: 0.15,
    });
    this.stamenTipMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fff1d6'),
      emissive: this.currentPhase.stamenEmissive.clone(),
      emissiveIntensity: this.currentPhase.stamenIntensity,
      roughness: 0.25,
      metalness: 0.1,
    });

    const antherGeom = new THREE.SphereGeometry(0.023, 12, 10);
    antherGeom.scale(0.85, 1.45, 0.85);

    const stamenCount = 32;
    for (let i = 0; i < stamenCount; i++) {
      const goldenAngle = i * 2.3999632;
      const frac = i / stamenCount;
      const r0 = 0.016 + frac * 0.062;
      const rTip = 0.06 + frac * 0.23;
      const h = 0.51 - frac * 0.14 + ((i * 17) % 10) * 0.006;
      const cos = Math.cos(goldenAngle);
      const sin = Math.sin(goldenAngle);

      const pts = [
        new THREE.Vector3(cos * r0, 0.1, sin * r0),
        new THREE.Vector3(cos * (r0 + rTip * 0.35), 0.1 + h * 0.62, sin * (r0 + rTip * 0.35)),
        new THREE.Vector3(cos * rTip, 0.1 + h, sin * rTip),
      ];
      this.heroBloomHead.add(new THREE.Mesh(createTaperedStemGeometry(pts, 0.006, 0.0028, 12, 5), filamentMat));

      const tip = new THREE.Mesh(antherGeom, this.stamenTipMat);
      tip.position.copy(pts[2]);
      tip.rotation.set(sin * 0.48, goldenAngle, -cos * 0.48);
      this.heroBloomHead.add(tip);
    }
  }

  private buildFloatingWaterPetals(): void {
    const geom = createPetalGeometry({
      length: 0.38,
      width: 0.22,
      cupDepth: 0.048,
      archOut: 0.48,
      tipCurl: 0.34,
      ruffleAmp: 0.018,
      ruffleFreq: 3.0,
      uSegs: 10,
      vSegs: 12,
    });
    geom.rotateX(-Math.PI / 2);
    geom.translate(0, 0.022, 0.18);

    const mat = this.createSculptedPetalMaterial(0.24, 0.06);

    const lanes = [
      { count: 6, minR: 1.15, maxR: 1.54 },
      { count: 6, minR: 4.35, maxR: 5.5 },
    ];

    for (const lane of lanes) {
      for (let i = 0; i < lane.count; i++) {
        const angle = (i / lane.count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
        const radius = THREE.MathUtils.lerp(lane.minR, lane.maxR, Math.random());

        const mesh = new THREE.Mesh(geom, mat);
        mesh.scale.setScalar(0.65 + Math.random() * 0.45);
        mesh.position.set(Math.cos(angle) * radius, 0.015, Math.sin(angle) * radius);
        const rotY = Math.random() * Math.PI * 2;
        mesh.rotation.y = rotY;
        this.scene.add(mesh);

        this.floatingPetals.push({
          mesh,
          angle,
          radius,
          orbitSpeed: (0.014 + Math.random() * 0.018) * (i % 2 === 0 ? 1 : -1),
          bobPhase: Math.random() * Math.PI * 2,
          rotY,
        });
      }
    }
  }

  public setPhase(phaseId: GardenPhaseId): void {
    if (this.targetPhaseId === phaseId) return;
    this.targetPhaseId = phaseId;
    this.waterPool.spawnRipple(0, 0, this.elapsedTime, 0.9);
    this.callbacks.onPhaseChange?.(phaseId);
  }

  public getPhase(): GardenPhaseId {
    return this.targetPhaseId;
  }

  public focusSanctuary(id: SanctuaryId): void {
    const alreadyActive = this.activeSanctuary === id;
    this.activeSanctuary = id;

    this.targetUserAzimuth = 0;
    this.targetUserElevation = 0;
    this.targetDistanceOffset = 0;

    const wasNew = !this.discoveredSanctuaries.has(id);
    this.discoveredSanctuaries.add(id);

    let justAwakenedAll = false;
    if (!this.awakenedAll && this.discoveredSanctuaries.size >= SANCTUARY_ORDER.length) {
      this.awakenedAll = true;
      justAwakenedAll = true;
      this.memoryWave = 1.0; // Awakening all 4 sanctuaries sends a full chromatic memory surge across the garden!
      this.waterPool.spawnRipple(0, 0, this.elapsedTime, 1.45);
      this.conservatoryWorld.triggerDewCascade();
    }

    const node = SANCTUARY_NODES[id];
    if (!alreadyActive || wasNew) {
      this.memoryWave = Math.max(this.memoryWave, 0.55);
      this.waterPool.spawnRipple(node.lookAt.x, node.lookAt.z, this.elapsedTime, 0.92);
      if (id === 'buds') {
        this.conservatoryWorld.triggerDewCascade();
      }
    }

    this.callbacks.onSanctuaryChange?.(id, this.discoveredSanctuaries.size, justAwakenedAll);
  }

  public getActiveSanctuary(): SanctuaryId {
    return this.activeSanctuary;
  }

  public cycleSanctuary(step: 1 | -1): void {
    const idx = SANCTUARY_ORDER.indexOf(this.activeSanctuary);
    const next = SANCTUARY_ORDER[(idx + step + SANCTUARY_ORDER.length) % SANCTUARY_ORDER.length];
    this.focusSanctuary(next);
  }

  public togglePause(): boolean {
    this.paused = !this.paused;
    return this.paused;
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public triggerRippleAtCenter(): void {
    const target = SANCTUARY_NODES[this.activeSanctuary].lookAt;
    this.memoryWave = Math.min(1.0, this.memoryWave + 0.72);
    this.waterPool.spawnRipple(target.x, target.z, this.elapsedTime, 1.3);
    this.fallingPetals.pulseBurst(new THREE.Vector3(target.x, 1.25, target.z), 1.0);
    if (this.activeSanctuary === 'buds') {
      this.conservatoryWorld.triggerDewCascade();
    }
    this.callbacks.onRipple?.(1.0);
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('resize', this.onResize);
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.isDragging = true;
    this.dragMovedPx = 0;
    this.pointerDownPos.set(e.clientX, e.clientY);
    this.lastDragPos.set(e.clientX, e.clientY);
    this.updatePointerRay(e.clientX, e.clientY);

    if (this.holdTimerId !== null) window.clearTimeout(this.holdTimerId);
    this.holdTimerId = window.setTimeout(() => {
      if (this.isDragging && this.dragMovedPx < 14) {
        this.isHolding = true;
        this.memoryWave = 1.0;
        if (this.activeSanctuary === 'buds') {
          this.conservatoryWorld.triggerDewCascade();
        }
        this.callbacks.onHoldStateChange?.(true);
      }
    }, 210);
  };

  private onPointerMove = (e: PointerEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    this.pointerNdc.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -(((e.clientY - rect.top) / rect.height) * 2 - 1),
    );
    this.updatePointerRay(e.clientX, e.clientY);

    if (this.isDragging) {
      const dx = e.clientX - this.lastDragPos.x;
      const dy = e.clientY - this.lastDragPos.y;
      this.dragMovedPx += Math.hypot(dx, dy);
      this.lastDragPos.set(e.clientX, e.clientY);

      if (this.dragMovedPx > 14 && this.isHolding) {
        this.isHolding = false;
        this.callbacks.onHoldStateChange?.(false);
      }

      this.targetUserAzimuth -= dx * 0.0052;
      this.targetUserElevation = THREE.MathUtils.clamp(
        this.targetUserElevation + dy * 0.0034,
        -0.16,
        0.48,
      );
    } else if (this.elapsedTime - this.lastTrailRippleTime > 0.28) {
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      if (this.raycaster.ray.intersectPlane(this.waterPlane, this.rayHit)) {
        const dist = Math.hypot(this.rayHit.x, this.rayHit.z);
        if (dist < 8.5 && this.pointerVel.length() > 1.2) {
          this.waterPool.spawnRipple(this.rayHit.x, this.rayHit.z, this.elapsedTime, 0.34);
          this.lastTrailRippleTime = this.elapsedTime;
        }
      }
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (this.holdTimerId !== null) {
      window.clearTimeout(this.holdTimerId);
      this.holdTimerId = null;
    }

    if (this.isHolding) {
      this.isHolding = false;
      this.callbacks.onHoldStateChange?.(false);
    } else if (this.isDragging && this.dragMovedPx < 10) {
      this.updatePointerRay(e.clientX, e.clientY);
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      if (this.raycaster.ray.intersectPlane(this.waterPlane, this.rayHit)) {
        const r = Math.hypot(this.rayHit.x, this.rayHit.z);
        const clampedX = r > 8.5 ? (this.rayHit.x / r) * 8.5 : this.rayHit.x;
        const clampedZ = r > 8.5 ? (this.rayHit.z / r) * 8.5 : this.rayHit.z;
        // Clicking sends a ripple AND briefly breathes lost pigment back into the garden!
        this.memoryWave = Math.min(1.0, this.memoryWave + 0.65);
        this.waterPool.spawnRipple(clampedX, clampedZ, this.elapsedTime, 1.32);
        this.fallingPetals.pulseBurst(new THREE.Vector3(clampedX, 1.15, clampedZ), 1.0);
        if (this.activeSanctuary === 'buds') {
          this.conservatoryWorld.triggerDewCascade();
        }
        this.callbacks.onRipple?.(1.0);
      }
    }

    this.isDragging = false;
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.targetDistanceOffset = THREE.MathUtils.clamp(
      this.targetDistanceOffset + e.deltaY * 0.0022,
      -1.6,
      2.6,
    );
  };

  private updatePointerRay(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
    this.raycaster.setFromCamera(new THREE.Vector2(nx, ny), this.camera);

    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    this.focusPlane.setFromNormalAndCoplanarPoint(camDir.negate(), this.currentLookAt);

    if (this.raycaster.ray.intersectPlane(this.focusPlane, this.rayHit)) {
      this.rayHit.x = THREE.MathUtils.clamp(this.rayHit.x, -5.5, 5.5);
      this.rayHit.y = THREE.MathUtils.clamp(this.rayHit.y, 0.25, 3.8);
      this.rayHit.z = THREE.MathUtils.clamp(this.rayHit.z, -5.5, 5.5);
      this.pointerWorld.copy(this.rayHit);
    }
  }

  private onResize = (): void => {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);
    this.bloomPass.resolution.set(width, height);
    this.waterPool.resize(width, height);
    this.pollenField.setPixelRatio(dpr);
    this.conservatoryWorld.setPixelRatio(dpr);
  };

  private animate = (nowMs: number): void => {
    this.rafId = window.requestAnimationFrame(this.animate);

    const wallDt = Math.min((nowMs - this.lastFrameMs) / 1000, 0.18);
    const rawDt = Math.min(wallDt, 0.05);
    this.lastFrameMs = nowMs;

    const dt = this.paused ? 0 : rawDt;
    this.elapsedTime += dt;
    const t = this.elapsedTime;

    // 1. Morph Fading Stage theme
    const target = GARDEN_PHASES[this.targetPhaseId];
    dampPhase(this.currentPhase, target, 2.2, Math.max(wallDt, 0.008));

    // 2. Hold surge & slow poetic pigment decay (memoryWave fades gently over ~5.5 seconds!)
    const targetHold = this.isHolding ? 1 : 0;
    this.holdEnergy = THREE.MathUtils.lerp(
      this.holdEnergy,
      targetHold,
      1 - Math.exp(-(this.isHolding ? 2.4 : 1.7) * rawDt),
    );
    if (this.isHolding) {
      this.memoryWave = THREE.MathUtils.lerp(this.memoryWave, 1.0, 1 - Math.exp(-3.2 * rawDt));
    } else {
      // Restored pigment slowly, poignantly drains back out into pale glass
      this.memoryWave *= Math.exp(-0.24 * wallDt);
    }

    // 3. Pointer smoothing
    this.smoothedPointerNdc.lerp(this.pointerNdc, 1 - Math.exp(-5.0 * rawDt));
    if (rawDt > 0.0001) {
      this.pointerVel
        .subVectors(this.pointerWorld, this.prevPointerWorld)
        .divideScalar(Math.max(rawDt, 0.016))
        .clampLength(0, 14);
    }
    this.prevPointerWorld.lerp(this.pointerWorld, 1 - Math.exp(-8.0 * rawDt));

    // 4. Spatial Sanctuary Cinema Camera Rig
    this.userAzimuth = THREE.MathUtils.lerp(this.userAzimuth, this.targetUserAzimuth, 1 - Math.exp(-5.2 * rawDt));
    this.userElevation = THREE.MathUtils.lerp(this.userElevation, this.targetUserElevation, 1 - Math.exp(-5.2 * rawDt));
    this.userDistanceOffset = THREE.MathUtils.lerp(
      this.userDistanceOffset,
      this.targetDistanceOffset,
      1 - Math.exp(-4.8 * rawDt),
    );

    const aspect = this.camera.aspect;
    const aspectPullback = aspect < 1.25 ? (1.25 - aspect) * 4.55 : 0;
    const autoSway = Math.sin(t * 0.13) * 0.18;

    if (this.activeSanctuary === 'heart') {
      const azimuth =
        this.currentPhase.cameraAzimuthOffset +
        this.userAzimuth +
        autoSway +
        this.smoothedPointerNdc.x * 0.12;
      const elevation = THREE.MathUtils.clamp(
        this.currentPhase.cameraElevation +
          this.userElevation -
          this.smoothedPointerNdc.y * 0.07 -
          this.holdEnergy * 0.06,
        0.13,
        0.84,
      );
      const radius = THREE.MathUtils.clamp(
        this.currentPhase.cameraDistance + aspectPullback + this.userDistanceOffset - this.holdEnergy * 1.15,
        4.4,
        14.2,
      );

      const wideOffset = THREE.MathUtils.clamp((aspect - 0.95) * 0.72, 0, 0.58);
      const lookY = (aspect < 0.85 ? 1.2 : 1.0) + this.holdEnergy * 0.1;
      const rightX = Math.cos(azimuth);
      const rightZ = -Math.sin(azimuth);

      this.tmpTargetLookAt.set(-rightX * wideOffset, lookY, -rightZ * wideOffset);
      this.tmpTargetCamPos.set(
        Math.sin(azimuth) * Math.cos(elevation) * radius - rightX * wideOffset,
        Math.max(0.55, Math.sin(elevation) * radius + 0.72),
        Math.cos(azimuth) * Math.cos(elevation) * radius - rightZ * wideOffset,
      );
    } else {
      const node = SANCTUARY_NODES[this.activeSanctuary];
      const baseAzimuth = Math.atan2(node.camOffset.x, node.camOffset.z);
      const baseHoriz = Math.hypot(node.camOffset.x, node.camOffset.z);
      const baseElev = Math.atan2(node.camOffset.y, baseHoriz);
      const baseDist = node.camOffset.length();

      const azimuth = baseAzimuth + this.userAzimuth + autoSway * 0.5 + this.smoothedPointerNdc.x * 0.09;
      const elevation = THREE.MathUtils.clamp(
        baseElev + this.userElevation - this.smoothedPointerNdc.y * 0.06,
        0.12,
        0.78,
      );
      const dist = THREE.MathUtils.clamp(
        baseDist + aspectPullback * 0.65 + this.userDistanceOffset - this.holdEnergy * 0.55,
        2.3,
        8.8,
      );

      const relicSideShift = THREE.MathUtils.clamp((aspect - 0.95) * 0.58, 0, 0.44);
      const rightX = Math.cos(azimuth);
      const rightZ = -Math.sin(azimuth);

      this.tmpTargetLookAt.set(
        node.lookAt.x - rightX * relicSideShift,
        node.lookAt.y,
        node.lookAt.z - rightZ * relicSideShift,
      );
      this.tmpTargetCamPos.set(
        this.tmpTargetLookAt.x + Math.sin(azimuth) * Math.cos(elevation) * dist,
        Math.max(0.42, this.tmpTargetLookAt.y + Math.sin(elevation) * dist),
        this.tmpTargetLookAt.z + Math.cos(azimuth) * Math.cos(elevation) * dist,
      );
    }

    const camEase = 1 - Math.exp(-4.4 * wallDt);
    this.currentLookAt.lerp(this.tmpTargetLookAt, camEase);
    this.currentCamPos.lerp(this.tmpTargetCamPos, camEase);
    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentLookAt);

    // 5. Project 3D sanctuary landmark coordinates
    if (this.callbacks.onMarkersUpdate) {
      const width = this.container.clientWidth || window.innerWidth;
      const height = this.container.clientHeight || window.innerHeight;
      const markers: ProjectedSanctuaryMarker[] = SANCTUARY_ORDER.map((id) => {
        this.tmpProjVec.copy(SANCTUARY_NODES[id].anchor).project(this.camera);
        const inFront = this.tmpProjVec.z > -1 && this.tmpProjVec.z < 1;
        const sx = (this.tmpProjVec.x * 0.5 + 0.5) * width;
        const sy = (-this.tmpProjVec.y * 0.5 + 0.5) * height;
        const margin = 48;
        const insideViewport =
          inFront && sx > margin && sx < width - margin && sy > margin && sy < height - margin;
        return {
          id,
          x: sx,
          y: sy,
          visible: insideViewport && id !== this.activeSanctuary,
          active: id === this.activeSanctuary,
          discovered: this.discoveredSanctuaries.has(id),
        };
      });
      this.callbacks.onMarkersUpdate(markers);
    }

    // 6. Update fog, lights, exposure & bloom
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.copy(this.currentPhase.fogColor);
    fog.density = this.currentPhase.fogDensity;

    this.keyLight.color.copy(this.currentPhase.keyLightColor);
    this.keyLight.intensity = this.currentPhase.keyLightIntensity + this.holdEnergy * 0.55;
    this.keyLight.position.copy(this.currentPhase.keyLightPos);

    this.rimLight.color.copy(this.currentPhase.rimLightColor);
    this.rimLight.intensity = this.currentPhase.rimLightIntensity;

    this.hemiLight.color.copy(this.currentPhase.fillLightColor);
    this.hemiLight.groundColor.copy(this.currentPhase.waterDeep);
    this.hemiLight.intensity = this.currentPhase.fillLightIntensity;

    const targetLantern = this.pointerWorld.clone().add(new THREE.Vector3(0, 0.65, 0.95));
    targetLantern.y = Math.max(1.05, targetLantern.y);
    this.cursorLantern.position.lerp(targetLantern, 1 - Math.exp(-5.5 * rawDt));
    this.cursorLantern.color.copy(this.currentPhase.stamenEmissive);
    this.cursorLantern.intensity = 1.0 + this.holdEnergy * 1.3;

    this.renderer.toneMappingExposure = this.currentPhase.exposure + this.holdEnergy * 0.06;
    this.bloomPass.strength = this.currentPhase.bloomStrength + this.holdEnergy * 0.1 + (this.awakenedAll ? 0.04 : 0);
    this.filmPass.uniforms.uTime.value = t;

    const targetVig = this.targetPhaseId === 'bleached' ? 0.12 : 0.25;
    this.filmPass.uniforms.uVignette.value = THREE.MathUtils.lerp(
      this.filmPass.uniforms.uVignette.value,
      targetVig,
      1 - Math.exp(-2.0 * rawDt),
    );

    // 7. Update Living Watercolor Bleaching & Restoration Shader Uniforms
    const bloomHoldBoost = this.activeSanctuary === 'heart' ? this.holdEnergy * 0.3 : 0;
    const effectiveOpen = THREE.MathUtils.clamp(this.currentPhase.bloomOpen + bloomHoldBoost, 0.14, 1.06);
    const keyLightDir = this.currentPhase.keyLightPos.clone().normalize();

    for (let i = 0; i < this.petalMaterials.length; i++) {
      this.petalMaterials[i].sheenColor.copy(this.currentPhase.petalSheen);
      const u = this.petalShaderUniforms[i];
      u.uPigmentHeart.value.copy(this.currentPhase.pigmentHeart);
      u.uPigmentBlade.value.copy(this.currentPhase.pigmentBlade);
      u.uFadedTip.value.copy(this.currentPhase.fadedTip);
      u.uSubsurfaceColor.value.copy(this.currentPhase.petalSubsurface);
      u.uLightDir.value.copy(keyLightDir);
      u.uLanternPos.value.copy(this.cursorLantern.position);
      u.uFadeLevel.value = this.currentPhase.fadeLevel;
      u.uVeinGhostGlow.value = this.currentPhase.veinGhostGlow;
      u.uMemoryWave.value = this.memoryWave;
      u.uHoldEnergy.value = this.activeSanctuary === 'heart' ? this.holdEnergy : 0;
    }

    this.stamenTipMat.emissive.copy(this.currentPhase.stamenEmissive);
    this.stamenTipMat.emissiveIntensity =
      this.currentPhase.stamenIntensity * (0.9 + 0.1 * Math.sin(t * 2.1)) +
      (this.activeSanctuary === 'heart' ? this.holdEnergy * 1.1 : 0) +
      (this.awakenedAll ? 0.35 : 0);

    const breezeX = Math.sin(t * 0.52) * 0.028 + this.smoothedPointerNdc.x * 0.032;
    const breezeZ = Math.cos(t * 0.41) * 0.024 + this.smoothedPointerNdc.y * 0.026;
    this.gardenRoot.rotation.z = -breezeX * 0.58;
    this.gardenRoot.rotation.x = breezeZ * 0.44;

    this.heroBloomHead.rotation.y = -0.14 + Math.sin(t * 0.24) * 0.07;
    for (const p of this.livingPetals) {
      const breath = Math.sin(t * 0.72 + p.phaseOffset) * p.swayScale;
      p.pivot.rotation.x = THREE.MathUtils.lerp(p.closedTilt, p.openTilt, effectiveOpen) + breath;
    }

    // 8. Update ConservatoryWorld (Weeping Buds, Bell Jar Ginkgo, Ghost Flora Calla Lilies)
    this.conservatoryWorld.update({
      dt,
      time: t,
      paused: this.paused,
      bloomOpen: effectiveOpen,
      fadeLevel: this.currentPhase.fadeLevel,
      activeSanctuary: this.activeSanctuary,
      holdEnergy: this.holdEnergy,
      memoryWave: this.memoryWave,
      awakenedAll: this.awakenedAll,
      fogColor: this.currentPhase.fogColor,
      accentColor: this.currentPhase.stamenEmissive,
      pointerWorld: this.pointerWorld,
      onDewImpact: (x, z, strength) => {
        this.waterPool.spawnRipple(x, z, this.elapsedTime, strength);
        this.callbacks.onRipple?.(strength * 0.52);
      },
    });

    // 9. Floating petals
    for (const fp of this.floatingPetals) {
      fp.angle += fp.orbitSpeed * dt * (1 + this.holdEnergy * 1.2);
      const x = Math.cos(fp.angle) * fp.radius;
      const z = Math.sin(fp.angle) * fp.radius;
      fp.mesh.position.set(x, 0.015 + Math.sin(t * 0.9 + fp.bobPhase) * 0.005, z);
      fp.mesh.rotation.y = fp.rotY + fp.angle * 0.5;
      fp.mesh.rotation.z = Math.sin(t * 0.8 + fp.bobPhase) * 0.035;
    }

    // 10. Sky, Light Shafts, Water Pool, Falling Petals & Pollen
    this.skyDome.update(
      t,
      this.currentPhase.skyTop,
      this.currentPhase.skyHorizon,
      this.currentPhase.fogColor,
      this.currentPhase.keyLightColor,
      this.currentPhase.keyLightPos,
    );

    this.lightShafts.update(
      t,
      this.currentPhase.shaftColor,
      this.currentPhase.shaftOpacity + this.holdEnergy * 0.07,
      this.currentPhase.keyLightPos,
    );

    this.waterPool.update({
      time: t,
      deepColor: this.currentPhase.waterDeep,
      fogColor: this.currentPhase.fogColor,
      tintColor: this.currentPhase.waterTint,
      sunColor: this.currentPhase.keyLightColor,
      sunPos: this.currentPhase.keyLightPos,
      reflectivity: this.currentPhase.waterReflectivity,
    });

    // Falling petals gently pick up blush pigment during memory surges, then bleach back
    const fallingTone = this.currentPhase.fadedTip
      .clone()
      .lerp(this.currentPhase.pigmentBlade, (1 - this.currentPhase.fadeLevel) * 0.55 + this.memoryWave * 0.4);

    this.fallingPetals.update({
      dt,
      time: t,
      fallSpeed: this.currentPhase.petalFallSpeed,
      windWorldPos: this.pointerWorld,
      windVel: this.pointerVel,
      holdEnergy: this.activeSanctuary === 'heart' ? this.holdEnergy : 0,
      petalColor: fallingTone,
      sheenColor: this.currentPhase.petalSheen,
      onWaterTouch: (x, z) => {
        this.waterPool.spawnRipple(x, z, this.elapsedTime, 0.28);
      },
    });

    this.pollenField.update({
      time: t,
      color: this.currentPhase.pollenColor,
      direction: this.currentPhase.pollenDirection,
      holdEnergy: this.holdEnergy + (this.awakenedAll ? 0.2 : 0),
      pointerWorld: this.pointerWorld,
    });

    this.composer.render();
  };

  public dispose(): void {
    window.cancelAnimationFrame(this.rafId);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    dom.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('resize', this.onResize);

    this.skyDome.dispose();
    this.waterPool.dispose();
    this.lightShafts.dispose();
    this.conservatoryWorld.dispose();
    this.fallingPetals.dispose();
    this.pollenField.dispose();
    this.envRT.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    dom.remove();
  }
}
