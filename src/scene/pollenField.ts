import * as THREE from 'three';

/**
 * 680 soft-bokeh suspended pollen and sunlit conservatory dust motes
 * driven cleanly on the GPU with pointer swirl and Hour direction shifts.
 */
export class PollenField {
  public readonly points: THREE.Points;
  private readonly material: THREE.ShaderMaterial;

  constructor() {
    const count = 680;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 3); // x: phase, y: size, z: speed

    for (let i = 0; i < count; i++) {
      const r = 0.25 + Math.pow(Math.random(), 0.7) * 7.8;
      const theta = Math.random() * Math.PI * 2;
      const y = 0.15 + Math.random() * 5.6;

      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(theta) * r;

      seeds[i * 3] = Math.random() * Math.PI * 2;
      seeds[i * 3 + 1] = 0.55 + Math.pow(Math.random(), 2.2) * 1.9;
      seeds[i * 3 + 2] = 0.4 + Math.random() * 0.9;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
        uColor: { value: new THREE.Color('#f6d7b0') },
        uDirection: { value: 0.35 },
        uHoldEnergy: { value: 0 },
        uPointerWorld: { value: new THREE.Vector3(0, 1.4, 0) },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aSeed;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uDirection;
        uniform float uHoldEnergy;
        uniform vec3 uPointerWorld;

        varying float vAlpha;
        varying float vWarmth;

        void main() {
          vec3 p = position;
          float phase = aSeed.x;
          float sizeFactor = aSeed.y;
          float spd = aSeed.z;

          // Continuous slow vertical drift wrapped gracefully between y=0.15..5.75
          float driftY = p.y + uTime * 0.14 * spd * (uDirection + uHoldEnergy * 1.45);
          p.y = 0.15 + mod(driftY - 0.15, 5.6);

          // Organic conservatory air current sway
          p.x += sin(uTime * 0.28 * spd + phase) * 0.32;
          p.z += cos(uTime * 0.24 * spd + phase * 1.4) * 0.32;

          // Gentle upward swirl near center during Hold-to-Bloom
          if (uHoldEnergy > 0.01) {
            float angle = uHoldEnergy * 0.42 * spd;
            float ca = cos(angle);
            float sa = sin(angle);
            p.xz = mat2(ca, -sa, sa, ca) * p.xz;
          }

          // Delicate repulsion/lift around pointer lantern
          vec3 toCursor = p - uPointerWorld;
          float cursorDist = length(toCursor);
          float influence = smoothstep(2.4, 0.0, cursorDist);
          p += normalize(toCursor + vec3(0.0001)) * influence * 0.34;

          vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPos;

          float dist = max(1.0, -mvPos.z);
          gl_PointSize = (17.0 * sizeFactor * uPixelRatio) / dist;
          gl_PointSize = clamp(gl_PointSize, 1.5, 22.0);

          float yEdgeFade = smoothstep(0.18, 0.7, p.y) * smoothstep(5.72, 4.7, p.y);
          float twinkle = 0.55 + 0.45 * sin(uTime * (0.9 + spd) + phase * 3.0);
          vAlpha = yEdgeFade * twinkle * (0.48 + influence * 0.45 + uHoldEnergy * 0.25);
          vWarmth = clamp(influence + uHoldEnergy * 0.5, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying float vAlpha;
        varying float vWarmth;

        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float r = length(c);
          if (r > 0.5) discard;

          // Soft optical bokeh disc (smooth Gaussian-like core + whisper halo)
          float softCore = smoothstep(0.5, 0.04, r);
          float glow = pow(softCore, 2.2);
          vec3 col = mix(uColor, uColor * 1.35 + vec3(0.12, 0.08, 0.02), vWarmth);
          gl_FragColor = vec4(col, glow * vAlpha * 0.65);
        }
      `,
    });

    this.points = new THREE.Points(geom, this.material);
  }

  public update(params: {
    time: number;
    color: THREE.Color;
    direction: number;
    holdEnergy: number;
    pointerWorld: THREE.Vector3;
  }): void {
    this.material.uniforms.uTime.value = params.time;
    this.material.uniforms.uColor.value.copy(params.color);
    this.material.uniforms.uDirection.value = params.direction;
    this.material.uniforms.uHoldEnergy.value = params.holdEnergy;
    this.material.uniforms.uPointerWorld.value.copy(params.pointerWorld);
  }

  public setPixelRatio(pr: number): void {
    this.material.uniforms.uPixelRatio.value = pr;
  }

  public dispose(): void {
    this.points.geometry.dispose();
    this.material.dispose();
  }
}
