import * as THREE from 'three';
import { createPetalGeometry } from './botanicalGeometry';
import type { BotanicalTextureSet } from './textures';

interface DriftingPetalState {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  scale: number;
  phase: number;
  swayFreq: number;
  swayAmp: number;
  baseRadius: number;
}

interface ExclusionZone {
  center: THREE.Vector3;
  radius: number;
}

/**
 * 58 aerodynamic fluttering translucent petals drifting through the conservatory,
 * with smooth 3D aerodynamic flow deflection around every botanical sculpture
 * so drifting petals NEVER clip through the central bloom or relic prisms.
 */
export class FallingPetalsSystem {
  public readonly mesh: THREE.InstancedMesh;
  public readonly material: THREE.MeshPhysicalMaterial;
  private readonly count = 58;
  private readonly states: DriftingPetalState[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly tmpVec = new THREE.Vector3();

  // Bounding exclusion envelopes around hero bloom + satellite sanctuaries (zero petal pass-through)
  private readonly exclusions: ExclusionZone[] = [
    { center: new THREE.Vector3(0.0, 1.32, 0.05), radius: 1.92 }, // Hero faded bloom
    { center: new THREE.Vector3(2.55, 1.45, -0.35), radius: 0.95 }, // Weeping Buds & dew arches
    { center: new THREE.Vector3(-2.78, 0.84, 1.18), radius: 0.92 }, // Glass Bell Jar
    { center: new THREE.Vector3(-2.18, 0.95, -3.65), radius: 1.05 }, // Ghost Flora calla lilies
  ];

  constructor(textures: BotanicalTextureSet) {
    const geom = createPetalGeometry({
      length: 0.34,
      width: 0.2,
      cupDepth: 0.045,
      archOut: 0.68,
      tipCurl: 0.48,
      ruffleAmp: 0.016,
      ruffleFreq: 3.5,
      uSegs: 8,
      vSegs: 10,
    });
    geom.translate(0, -0.16, 0);

    this.material = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#e3ddd5'),
      roughness: 0.72,
      roughnessMap: textures.petalRoughnessMap,
      normalMap: textures.petalNormalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      metalness: 0.02,
      sheen: 0.85,
      sheenRoughness: 0.5,
      sheenColor: new THREE.Color('#f4d8be'),
      iridescence: 0.25,
      iridescenceIOR: 1.32,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.InstancedMesh(geom, this.material, this.count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < this.count; i++) {
      this.states.push(this.createPetalState(true));
    }
    this.syncMatrices();
  }

  private createPetalState(initialSpread: boolean): DriftingPetalState {
    const angle = Math.random() * Math.PI * 2;
    // Spawn primarily in an atmospheric outer ring beyond the hero bloom's radius
    const radius = 1.95 + Math.pow(Math.random(), 0.75) * 4.9;
    const y = initialSpread ? 0.35 + Math.random() * 5.2 : 4.8 + Math.random() * 2.0;
    const x = Math.cos(angle) * radius;
    const z = Math.min(3.1, Math.sin(angle) * radius);
    const pos = new THREE.Vector3(x, y, z);
    this.deflectOutOfExclusions(pos);

    return {
      pos,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.12, -(0.11 + Math.random() * 0.15), (Math.random() - 0.5) * 0.12),
      rot: new THREE.Euler(Math.random() * Math.PI, Math.random() * Math.PI * 2, Math.random() * Math.PI),
      rotVel: new THREE.Vector3(
        (Math.random() - 0.5) * 0.58,
        (Math.random() - 0.5) * 0.45,
        (Math.random() - 0.5) * 0.62,
      ),
      scale: 0.42 + Math.random() * 0.44,
      phase: Math.random() * Math.PI * 2,
      swayFreq: 0.55 + Math.random() * 0.7,
      swayAmp: 0.24 + Math.random() * 0.34,
      baseRadius: radius,
    };
  }

  private deflectOutOfExclusions(pos: THREE.Vector3, vel?: THREE.Vector3): void {
    for (let j = 0; j < this.exclusions.length; j++) {
      const ex = this.exclusions[j];
      const dx = pos.x - ex.center.x;
      const dy = pos.y - ex.center.y;
      const dz = pos.z - ex.center.z;
      const distSq = dx * dx + dy * dy + dz * dz;
      const minR = ex.radius;
      if (distSq < minR * minR) {
        const dist = Math.sqrt(distSq) || 0.001;
        const nx = dx / dist;
        const ny = dy / dist;
        const nz = dz / dist;
        pos.set(
          ex.center.x + nx * minR,
          Math.max(0.18, ex.center.y + ny * minR),
          ex.center.z + nz * minR,
        );
        if (vel) {
          // Smooth aerodynamic tangential slide around the bloom instead of hard bounce
          const inward = vel.x * nx + vel.y * ny + vel.z * nz;
          if (inward < 0) {
            vel.x -= nx * inward * 1.15;
            vel.y -= ny * inward * 1.15;
            vel.z -= nz * inward * 1.15;
          }
        }
      }
    }
  }

  public pulseBurst(origin: THREE.Vector3, strength = 1.0): void {
    let released = 0;
    for (let i = 0; i < this.states.length; i++) {
      const s = this.states[i];
      const dist = s.pos.distanceTo(origin);
      if (dist < 3.6) {
        this.tmpVec.subVectors(s.pos, origin).normalize();
        const impulse = (1 - dist / 3.6) * 1.35 * strength;
        s.vel.x += this.tmpVec.x * impulse + (Math.random() - 0.5) * 0.26;
        s.vel.y += 0.5 * impulse + 0.22;
        s.vel.z += this.tmpVec.z * impulse + (Math.random() - 0.5) * 0.26;
      } else if (released < 6 && s.pos.y > 4.2) {
        const a = Math.random() * Math.PI * 2;
        s.pos.set(origin.x + Math.cos(a) * 1.95, Math.max(0.8, origin.y + 0.45), origin.z + Math.sin(a) * 1.95);
        this.deflectOutOfExclusions(s.pos);
        s.vel.set(Math.cos(a) * (0.45 + Math.random() * 0.4), 0.65 + Math.random() * 0.4, Math.sin(a) * (0.45 + Math.random() * 0.4));
        released++;
      }
    }
  }

  public update(params: {
    dt: number;
    time: number;
    fallSpeed: number;
    windWorldPos: THREE.Vector3;
    windVel: THREE.Vector3;
    holdEnergy: number;
    petalColor: THREE.Color;
    sheenColor: THREE.Color;
    onWaterTouch?: (x: number, z: number) => void;
  }): void {
    const { dt, time, fallSpeed, windWorldPos, windVel, holdEnergy } = params;

    this.material.color.copy(params.petalColor);
    this.material.sheenColor.copy(params.sheenColor);

    const windSpeed = windVel.length();

    for (let i = 0; i < this.states.length; i++) {
      const s = this.states[i];

      const flutterX = Math.sin(time * s.swayFreq + s.phase) * s.swayAmp;
      const flutterZ = Math.cos(time * s.swayFreq * 0.82 + s.phase * 1.3) * s.swayAmp;

      const targetVy = holdEnergy > 0.05
        ? THREE.MathUtils.lerp(-0.18 * fallSpeed, 0.72, holdEnergy)
        : -(0.13 + 0.12 * Math.sin(s.phase)) * fallSpeed;

      s.vel.x = THREE.MathUtils.lerp(s.vel.x, flutterX * 0.42, dt * 1.1);
      s.vel.z = THREE.MathUtils.lerp(s.vel.z, flutterZ * 0.42, dt * 1.1);
      s.vel.y = THREE.MathUtils.lerp(s.vel.y, targetVy, dt * 1.6);

      if (holdEnergy > 0.02) {
        const radialLen = Math.hypot(s.pos.x, s.pos.z) + 0.01;
        s.vel.x += (-s.pos.z / radialLen) * holdEnergy * 0.85 * dt;
        s.vel.z += (s.pos.x / radialLen) * holdEnergy * 0.85 * dt;
      }

      if (windSpeed > 0.002) {
        const dx = s.pos.x - windWorldPos.x;
        const dy = s.pos.y - windWorldPos.y;
        const dz = s.pos.z - windWorldPos.z;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < 5.2) {
          const factor = (1 - distSq / 5.2) * Math.min(2.0, windSpeed * 0.24);
          s.vel.x += (windVel.x * 0.32 + dx * 0.16) * factor * dt * 7.5;
          s.vel.y += (windVel.y * 0.2 + 0.22) * factor * dt * 5.5;
          s.vel.z += (windVel.z * 0.32 + dz * 0.16) * factor * dt * 7.5;
        }
      }

      s.pos.addScaledVector(s.vel, dt);
      // Enforce smooth aerodynamic exclusion around all sculptures (zero clipping!)
      this.deflectOutOfExclusions(s.pos, s.vel);

      s.rot.x += (s.rotVel.x + Math.sin(time * s.swayFreq + s.phase) * 0.38) * dt;
      s.rot.y += (s.rotVel.y + holdEnergy * 0.85) * dt;
      s.rot.z += (s.rotVel.z + Math.cos(time * s.swayFreq + s.phase) * 0.42) * dt;

      if (s.pos.y <= 0.06) {
        if (params.onWaterTouch && Math.random() < 0.25 && Math.hypot(s.pos.x, s.pos.z) < 5.5) {
          params.onWaterTouch(s.pos.x, s.pos.z);
        }
        const reset = this.createPetalState(false);
        s.pos.copy(reset.pos);
        s.vel.copy(reset.vel);
        s.rot.copy(reset.rot);
      } else if (s.pos.y > 7.2 || Math.hypot(s.pos.x, s.pos.z) > 9.5) {
        const reset = this.createPetalState(false);
        s.pos.copy(reset.pos);
        s.vel.copy(reset.vel);
      }
    }

    this.syncMatrices();
  }

  private syncMatrices(): void {
    for (let i = 0; i < this.states.length; i++) {
      const s = this.states[i];
      const yFade =
        THREE.MathUtils.smoothstep(s.pos.y, 0.05, 0.45) *
        (1 - THREE.MathUtils.smoothstep(s.pos.y, 5.4, 6.8));
      const finalScale = Math.max(0.001, s.scale * yFade);

      this.dummy.position.copy(s.pos);
      this.dummy.rotation.copy(s.rot);
      this.dummy.scale.setScalar(finalScale);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
