import type { GardenPhaseId } from '../scene/themes';

// Elegiac Japanese Hirajoshi / Lydian intervals in Hz across phases
const PHASE_SCALES: Record<GardenPhaseId, number[]> = {
  fading: [220.0, 246.94, 293.66, 329.63, 440.0, 493.88, 587.33, 659.25],
  remembered: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25],
  bleached: [196.0, 220.0, 261.63, 293.66, 392.0, 440.0, 523.25],
  ashes: [174.61, 220.0, 261.63, 329.63, 349.23, 440.0, 523.25],
};

/**
 * Pure Web Audio API real-time generative conservatory soundscape.
 * Zero external audio assets: warm filtered breeze + glassy harmonic drone + water-chime tones.
 */
export class ConservatorySoundscape {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private droneOscs: OscillatorNode[] = [];
  private breezeFilter: BiquadFilterNode | null = null;
  private enabled = false;
  private phase: GardenPhaseId = 'fading';
  private lastNoteTime = 0;

  public toggle(): boolean {
    if (!this.enabled) {
      this.enable();
    } else {
      this.disable();
    }
    return this.enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private enable(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.buildGraph(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.enabled = true;
    const now = this.ctx.currentTime;
    this.masterGain?.gain.cancelScheduledValues(now);
    this.masterGain?.gain.setTargetAtTime(0.32, now, 0.9);
    this.playWaterChime(0.65);
  }

  private disable(): void {
    this.enabled = false;
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0.0001, now, 0.45);
  }

  private buildGraph(ctx: AudioContext): void {
    const master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(ctx.destination);
    this.masterGain = master;

    // Gentle filtered conservatory breeze (looped soft pink-tinted noise)
    const bufferSize = ctx.sampleRate * 4;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2) * 0.35;
    }

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuffer;
    noiseSrc.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 1.4;
    this.breezeFilter = filter;

    const breezeGain = ctx.createGain();
    breezeGain.gain.value = 0.14;

    noiseSrc.connect(filter);
    filter.connect(breezeGain);
    breezeGain.connect(master);
    noiseSrc.start();

    // Warm glass-harmonica fifth drone (subtle, breathy)
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.065;
    droneGain.connect(master);
    this.droneGain = droneGain;

    const freqs = [110, 164.81, 246.94];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;

      const oscGain = ctx.createGain();
      oscGain.gain.value = idx === 0 ? 0.5 : 0.25;
      osc.connect(oscGain);
      oscGain.connect(droneGain);
      osc.start();
      this.droneOscs.push(osc);
    });
  }

  public setPhase(phase: GardenPhaseId): void {
    this.phase = phase;
    if (!this.ctx || !this.enabled) return;

    const now = this.ctx.currentTime;
    const roots: Record<GardenPhaseId, [number, number, number]> = {
      fading: [110.0, 164.81, 246.94],
      remembered: [130.81, 196.0, 293.66],
      bleached: [98.0, 146.83, 220.0],
      ashes: [87.31, 130.81, 220.0],
    };
    const target = roots[phase];
    this.droneOscs.forEach((osc, i) => {
      osc.frequency.setTargetAtTime(target[i], now, 1.4);
    });

    if (this.breezeFilter) {
      const freq = phase === 'bleached' ? 500 : phase === 'remembered' ? 410 : 300;
      this.breezeFilter.frequency.setTargetAtTime(freq, now, 1.2);
    }

    this.playWaterChime(0.55);
  }

  public setHoldBloom(holding: boolean): void {
    if (!this.ctx || !this.enabled || !this.droneGain) return;
    const now = this.ctx.currentTime;
    this.droneGain.gain.setTargetAtTime(holding ? 0.14 : 0.065, now, 0.5);
    if (this.breezeFilter) {
      this.breezeFilter.frequency.setTargetAtTime(holding ? 620 : 340, now, 0.6);
    }
  }

  public playWaterChime(strength = 0.8): void {
    if (!this.ctx || !this.enabled || !this.masterGain) return;
    const now = this.ctx.currentTime;
    if (now - this.lastNoteTime < 0.16) return;
    this.lastNoteTime = now;

    const scale = PHASE_SCALES[this.phase];
    const freq = scale[Math.floor(Math.random() * scale.length)];

    // Pure glass bell harmonic pair
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    osc.type = 'sine';
    overtone.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    overtone.frequency.setValueAtTime(freq * 2.004, now);

    const env = this.ctx.createGain();
    const peak = Math.min(0.24, 0.14 * strength);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(peak, now + 0.035);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 3.4);

    const overGain = this.ctx.createGain();
    overGain.gain.value = 0.18;

    osc.connect(env);
    overtone.connect(overGain);
    overGain.connect(env);
    env.connect(this.masterGain);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 3.6);
    overtone.stop(now + 3.6);
  }

  /**
   * Soft rising glass-harp triad played when arriving at a sanctuary or awakening all 4 nodes.
   */
  public playResonanceChord(fullAwakening = false): void {
    if (!this.ctx || !this.enabled || !this.masterGain) return;
    const scale = PHASE_SCALES[this.phase];
    const indices = fullAwakening ? [0, 2, 4, 6] : [1, 4];
    const now = this.ctx.currentTime;

    indices.forEach((idx, step) => {
      const freq = scale[idx % scale.length];
      const start = now + step * 0.14;
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      const env = this.ctx!.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.exponentialRampToValueAtTime(fullAwakening ? 0.12 : 0.08, start + 0.08);
      env.gain.exponentialRampToValueAtTime(0.0001, start + (fullAwakening ? 4.8 : 2.8));

      osc.connect(env);
      env.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 5.0);
    });
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
