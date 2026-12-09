import * as THREE from 'three';

/**
 * Seamless atmospheric conservatory sky dome that locks its exact horizon band (dir.y <= 0.03)
 * to uFogColor so the infinite reflecting pool dissolves seamlessly with zero horizon seam.
 */
export class AtmosphericSkyDome {
  public readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;

  constructor() {
    const geom = new THREE.SphereGeometry(48, 48, 32);
    this.material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color('#090d0c') },
        uHorizonColor: { value: new THREE.Color('#1a2320') },
        uFogColor: { value: new THREE.Color('#141c1a') },
        uSunColor: { value: new THREE.Color('#f5caa0') },
        uSunDir: { value: new THREE.Vector3(0.5, 0.55, 0.4).normalize() },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uFogColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform float uTime;
        varying vec3 vWorldDir;

        void main() {
          vec3 dir = normalize(vWorldDir);
          float elev = dir.y;

          // Upper sky rises smoothly from horizon haze into deep zenith
          vec3 upperSky = mix(uHorizonColor, uTopColor, smoothstep(0.06, 0.62, elev));

          // Soft veiled conservatory sunlight glow well above horizon
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float softHalo = pow(sunDot, 4.5) * 0.22 + pow(sunDot, 24.0) * 0.12;
          upperSky += uSunColor * softHalo * smoothstep(0.02, 0.36, elev);

          // Gentle drifting atmospheric mist ribbons
          float mist = sin(dir.x * 3.2 + uTime * 0.06) * cos(dir.z * 2.8 - uTime * 0.05);
          upperSky += (uHorizonColor - uTopColor) * mist * 0.06 * smoothstep(0.04, 0.35, elev);

          // Lock exact horizon band smoothly to uFogColor so water-to-sky seam vanishes completely
          float fogBlend = smoothstep(-0.02, 0.24, elev);
          vec3 col = mix(uFogColor, upperSky, fogBlend);

          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

    this.mesh = new THREE.Mesh(geom, this.material);
  }

  public update(
    time: number,
    topColor: THREE.Color,
    horizonColor: THREE.Color,
    fogColor: THREE.Color,
    sunColor: THREE.Color,
    sunPos: THREE.Vector3,
  ): void {
    this.material.uniforms.uTime.value = time;
    this.material.uniforms.uTopColor.value.copy(topColor);
    this.material.uniforms.uHorizonColor.value.copy(horizonColor);
    this.material.uniforms.uFogColor.value.copy(fogColor);
    this.material.uniforms.uSunColor.value.copy(sunColor);
    this.material.uniforms.uSunDir.value.copy(sunPos).normalize();
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

/**
 * Ultra-soft volumetric slanted glasshouse light shafts with wide feathered Fresnel attenuation
 * so daylight/moonlight filters organically through conservatory mist without hard bands.
 */
export class ConservatoryLightShafts {
  public readonly group = new THREE.Group();
  private readonly materials: THREE.ShaderMaterial[] = [];

  constructor() {
    const configs = [
      { pos: [1.8, 5.2, -1.6], rot: [0.14, 0.0, 0.36], topR: 1.15, botR: 3.6, h: 13.5, phase: 0.0, scale: 0.85 },
      { pos: [3.9, 5.0, -3.1], rot: [0.16, 0.18, 0.4], topR: 0.9, botR: 2.8, h: 12.5, phase: 2.1, scale: 0.56 },
      { pos: [-0.4, 5.4, -2.8], rot: [0.1, -0.14, 0.32], topR: 0.95, botR: 3.0, h: 13.0, phase: 4.0, scale: 0.45 },
    ];

    for (const cfg of configs) {
      const geom = new THREE.CylinderGeometry(cfg.topR, cfg.botR, cfg.h, 36, 1, true);
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uColor: { value: new THREE.Color('#f2cfb0') },
          uOpacity: { value: 0.09 },
          uTime: { value: 0 },
          uPhase: { value: cfg.phase },
          uWeight: { value: cfg.scale },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          varying vec3 vNormalWorld;
          varying vec3 vWorldPos;
          void main() {
            vUv = uv;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            vNormalWorld = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          uniform float uOpacity;
          uniform float uTime;
          uniform float uPhase;
          uniform float uWeight;

          varying vec2 vUv;
          varying vec3 vNormalWorld;
          varying vec3 vWorldPos;

          void main() {
            vec3 viewDir = normalize(cameraPosition - vWorldPos);
            // Deep feathered grazing falloff prevents any sharp shaft silhouette edge
            float edge = pow(abs(dot(normalize(vNormalWorld), viewDir)), 3.4);
            float vertical = smoothstep(0.02, 0.35, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
            float shimmer = 0.8 + 0.2 * sin(vUv.x * 12.566 + uTime * 0.28 + uPhase) * cos(vUv.y * 4.2 - uTime * 0.18);
            float alpha = edge * vertical * shimmer * uOpacity * uWeight;
            gl_FragColor = vec4(uColor, alpha);
          }
        `,
      });

      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      mesh.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);
      this.group.add(mesh);
      this.materials.push(mat);
    }
  }

  public update(time: number, color: THREE.Color, opacity: number, lightPos: THREE.Vector3): void {
    const targetTiltZ = THREE.MathUtils.clamp(-lightPos.x * 0.048, -0.32, 0.32);
    this.group.rotation.z = THREE.MathUtils.lerp(this.group.rotation.z, targetTiltZ, 0.04);

    for (const mat of this.materials) {
      mat.uniforms.uTime.value = time;
      mat.uniforms.uColor.value.copy(color);
      mat.uniforms.uOpacity.value = opacity;
    }
  }

  public dispose(): void {
    for (const child of this.group.children) {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
      }
    }
    for (const mat of this.materials) {
      mat.dispose();
    }
  }
}
