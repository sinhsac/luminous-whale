/**
 * Procedural Web Audio API Deep-Ocean Soundscape
 * Synthesizes an abyssal low-frequency ocean drone & ethereal harmonic whale calls
 * with zero external audio assets.
 */
export class AbyssalAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private callTimer: number | null = null;
  private active = false;

  public toggle(): boolean {
    if (this.active) {
      this.stop();
      return false;
    }
    this.start();
    return true;
  }

  public start(): void {
    if (this.active) return;

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.buildGraph();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(0.32, now + 1.8);
    }

    this.active = true;
    this.scheduleWhaleCall(1400);
  }

  public stop(): void {
    this.active = false;
    if (this.callTimer !== null) {
      window.clearTimeout(this.callTimer);
      this.callTimer = null;
    }
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 1.0);
    }
  }

  private buildGraph(): void {
    if (!this.ctx) return;
    const ctx = this.ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0.0001;
    this.masterGain.connect(ctx.destination);

    // 1. Deep oceanic filtered noise bed
    const bufferSize = ctx.sampleRate * 4;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 3.2;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'lowpass';
    noiseFilter.frequency.value = 160;
    noiseFilter.Q.value = 1.4;

    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.42;

    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    noise.start();

    // 2. Warm abyssal harmonic pad (55 Hz A1 + 82.4 Hz E2)
    const freqs = [55.0, 82.41, 110.0];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;

      const oscGain = ctx.createGain();
      oscGain.gain.value = idx === 0 ? 0.16 : idx === 1 ? 0.09 : 0.04;

      osc.connect(oscGain);
      oscGain.connect(this.masterGain!);
      osc.start();
    });
  }

  private scheduleWhaleCall(delayMs: number): void {
    if (!this.active) return;
    this.callTimer = window.setTimeout(() => {
      this.playWhaleCall();
      this.scheduleWhaleCall(5500 + Math.random() * 6500);
    }, delayMs);
  }

  private playWhaleCall(): void {
    if (!this.ctx || !this.masterGain || !this.active) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const dur = 3.6 + Math.random() * 2.2;

    const osc = ctx.createOscillator();
    const oscHarm = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    const baseFreq = 145 + Math.random() * 90;
    const peakFreq = baseFreq * (1.28 + Math.random() * 0.26);
    const endFreq = baseFreq * (0.72 + Math.random() * 0.14);

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(peakFreq, now + dur * 0.38);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);

    oscHarm.type = 'triangle';
    oscHarm.frequency.setValueAtTime(baseFreq * 2.0, now);
    oscHarm.frequency.exponentialRampToValueAtTime(peakFreq * 2.0, now + dur * 0.38);
    oscHarm.frequency.exponentialRampToValueAtTime(endFreq * 2.0, now + dur);

    filter.type = 'lowpass';
    filter.frequency.value = 540;
    filter.Q.value = 2.4;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + dur * 0.28);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.25;

    osc.connect(filter);
    oscHarm.connect(harmGain);
    harmGain.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    oscHarm.start(now);
    osc.stop(now + dur + 0.1);
    oscHarm.stop(now + dur + 0.1);
  }

  public dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
