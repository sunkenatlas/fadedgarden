import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

const MAX_RIPPLES = 16;

const WATER_REFLECTOR_SHADER = {
  name: 'FadedGardenWaterShader',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    uTime: { value: 0 },
    uDeepColor: { value: new THREE.Color('#080d0c') },
    uFogColor: { value: new THREE.Color('#141c1a') },
    uTintColor: { value: new THREE.Color('#9db1a7') },
    uSunColor: { value: new THREE.Color('#f5caa0') },
    uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4).normalize() },
    uReflectivity: { value: 0.62 },
    uRipples: {
      value: Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, 0, -100, 0)),
    },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec3 vWorldPos;

    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vec4 worldPosition = modelMatrix * vec4(position, 1.0);
      vWorldPos = worldPosition.xyz;
      gl_Position = projectionMatrix * viewMatrix * worldPosition;
    }
  `,
  fragmentShader: /* glsl */ `
    #define MAX_RIPPLES 16

    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform vec3 uDeepColor;
    uniform vec3 uFogColor;
    uniform vec3 uTintColor;
    uniform vec3 uSunColor;
    uniform vec3 uSunDir;
    uniform float uReflectivity;
    uniform vec4 uRipples[MAX_RIPPLES];

    varying vec4 vUv;
    varying vec3 vWorldPos;

    void main() {
      vec2 xz = vWorldPos.xz;
      float radialDist = length(xz);

      // Gentle breathing ambient conservatory ripples (extremely calm, mirror-like)
      vec2 grad = vec2(0.0);
      float ambPhase1 = xz.x * 1.15 + xz.y * 0.85 - uTime * 0.48;
      float ambPhase2 = xz.x * -0.9 + xz.y * 1.35 + uTime * 0.36;
      grad.x += (cos(ambPhase1) * 1.15 - cos(ambPhase2) * 0.9) * 0.0042;
      grad.y += (cos(ambPhase1) * 0.85 + cos(ambPhase2) * 1.35) * 0.0042;

      // Interactive physics concentric ripple rings
      float rippleGlint = 0.0;
      for (int i = 0; i < MAX_RIPPLES; i++) {
        vec4 rp = uRipples[i];
        float age = uTime - rp.z;
        if (age > 0.0 && age < 6.5 && rp.w > 0.001) {
          vec2 delta = xz - rp.xy;
          float d = length(delta) + 0.0001;
          float waveFront = age * 1.55;
          float distFromFront = d - waveFront;
          // Crisp decaying wave packet with trailing secondary rings
          float envelope = exp(-distFromFront * distFromFront * 3.8) * exp(-age * 0.62) * rp.w;
          float trailEnv = exp(-max(0.0, waveFront - d) * 1.25) * smoothstep(waveFront + 0.35, waveFront - 0.1, d) * exp(-age * 0.72) * rp.w * 0.55;
          float totalEnv = envelope + trailEnv;
          float waveDeriv = cos(distFromFront * 12.5) * totalEnv;
          grad += (delta / d) * waveDeriv * 0.085;
          rippleGlint += abs(waveDeriv) * 0.42;
        }
      }

      // Compute perturbed water normal
      vec3 normal = normalize(vec3(-grad.x * 3.2, 1.0, -grad.y * 3.2));
      vec3 viewDir = normalize(cameraPosition - vWorldPos);

      // Perturb planar mirror reflection lookup cleanly
      vec4 distortedUv = vUv;
      distortedUv.x += grad.x * vUv.w * 1.45;
      distortedUv.y += grad.y * vUv.w * 1.45;
      vec3 reflection = texture2DProj(tDiffuse, distortedUv).rgb;

      // Physical Schlick Fresnel: mirror-clear at grazing horizon, dark depths looking straight down
      float ndotv = clamp(dot(normal, viewDir), 0.0, 1.0);
      float fresnel = mix(0.14, 0.94, pow(1.0 - ndotv, 3.2));

      // Subtle underwater luminous depth falloff around the submerged basin center
      float centerGlow = exp(-radialDist * radialDist * 0.11);
      vec3 waterBody = mix(uDeepColor, uDeepColor + uTintColor * 0.09, centerGlow);

      // Combine real planar reflection + tinted water body
      vec3 surfaceColor = mix(waterBody, reflection * mix(vec3(1.0), uTintColor, 0.18), fresnel * uReflectivity + 0.12);

      // Delicate specular kiss of twilight sun / moonlight along ripple crests
      vec3 halfVec = normalize(uSunDir + viewDir);
      float spec = pow(max(dot(normal, halfVec), 0.0), 140.0);
      surfaceColor += uSunColor * spec * (0.28 + rippleGlint * 1.6);

      // Faint luminous sheen on active interactive ripple rings
      surfaceColor += mix(uTintColor, uSunColor, 0.45) * rippleGlint * 0.12;

      // Seamless exponential radial dissolution into conservatory horizon fog (zero hard edges)
      float edgeFade = smoothstep(4.8, 17.5, radialDist);
      vec3 finalColor = mix(surfaceColor, uFogColor, edgeFade);

      gl_FragColor = vec4(finalColor, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

export class WaterPool {
  public readonly reflector: Reflector;
  private rippleIndex = 0;
  private readonly ripples: THREE.Vector4[];

  constructor() {
    const geometry = new THREE.CircleGeometry(24, 96);
    this.reflector = new Reflector(geometry, {
      clipBias: 0.0025,
      textureWidth: Math.min(768, Math.floor(window.innerWidth * Math.min(window.devicePixelRatio, 1.25))),
      textureHeight: Math.min(768, Math.floor(window.innerHeight * Math.min(window.devicePixelRatio, 1.25))),
      color: 0x202a27,
      shader: WATER_REFLECTOR_SHADER,
      multisample: 0,
    });
    this.reflector.rotation.x = -Math.PI / 2;
    this.reflector.position.y = 0;

    const mat = this.reflector.material as THREE.ShaderMaterial;
    this.ripples = mat.uniforms.uRipples.value as THREE.Vector4[];
  }

  public spawnRipple(x: number, z: number, time: number, strength = 1.0): void {
    this.ripples[this.rippleIndex].set(x, z, time, Math.min(1.6, strength));
    this.rippleIndex = (this.rippleIndex + 1) % MAX_RIPPLES;
  }

  public update(params: {
    time: number;
    deepColor: THREE.Color;
    fogColor: THREE.Color;
    tintColor: THREE.Color;
    sunColor: THREE.Color;
    sunPos: THREE.Vector3;
    reflectivity: number;
  }): void {
    const mat = this.reflector.material as THREE.ShaderMaterial;
    mat.uniforms.uTime.value = params.time;
    mat.uniforms.uDeepColor.value.copy(params.deepColor);
    mat.uniforms.uFogColor.value.copy(params.fogColor);
    mat.uniforms.uTintColor.value.copy(params.tintColor);
    mat.uniforms.uSunColor.value.copy(params.sunColor);
    mat.uniforms.uSunDir.value.copy(params.sunPos).normalize();
    mat.uniforms.uReflectivity.value = params.reflectivity;
  }

  public resize(width: number, height: number): void {
    const dpr = Math.min(window.devicePixelRatio, 1.25);
    const rt = this.reflector.getRenderTarget();
    rt.setSize(
      Math.max(256, Math.min(768, Math.floor(width * dpr))),
      Math.max(256, Math.min(768, Math.floor(height * dpr))),
    );
  }

  public dispose(): void {
    this.reflector.geometry.dispose();
    (this.reflector.material as THREE.Material).dispose();
    this.reflector.dispose();
  }
}
