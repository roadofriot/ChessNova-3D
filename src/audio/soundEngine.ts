import { DEFAULT_AUDIO_SETTINGS, type AudioSettings } from '../types/chess';

// Procedural Web Audio API sound synthesizer with granular category toggles.
// Zero external audio files — works 100% offline with zero 404 risk.

export type SoundCategory = 'uiClicks' | 'moveSounds' | 'gameEndFanfare';

class ChessSoundEngine {
  private ctx: AudioContext | null = null;
  private settings: AudioSettings = { ...DEFAULT_AUDIO_SETTINGS };

  public setSettings(next: AudioSettings): void {
    this.settings = { ...next };
    if (next.masterMuted && this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  public setMuted(muted: boolean): void {
    this.settings = { ...this.settings, masterMuted: muted };
    if (muted && this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  public isMuted(): boolean {
    return this.settings.masterMuted;
  }

  private getMasterGain(): number {
    const v = this.settings.masterVolume;
    return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
  }

  private getSoundEffectsGain(): number {
    const v = this.settings.soundEffectsVolume;
    return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.85;
  }

  private canPlay(category: SoundCategory): boolean {
    if (this.settings.masterMuted) return false;
    if (this.getMasterGain() <= 0.001) return false;
    return this.settings[category];
  }

  private ensureContext(category: SoundCategory): AudioContext | null {
    if (!this.canPlay(category) || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private woodThock(
    category: SoundCategory,
    timeOffset = 0,
    pitch = 190,
    gainLevel = 0.28
  ): void {
    const scaledGain = gainLevel * this.getMasterGain();
    if (scaledGain <= 0.0005) return;
    const ctx = this.ensureContext(category);
    if (!ctx) return;
    const now = ctx.currentTime + timeOffset;

    // Resonant wood body
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch * 1.45, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.55, now + 0.055);
    oscGain.gain.setValueAtTime(scaledGain, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);

    // Filtered wooden transient tap
    const bufferSize = Math.floor(ctx.sampleRate * 0.035);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const decay = Math.exp(-i / (bufferSize * 0.18));
      data[i] = (Math.random() * 2 - 1) * decay;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(pitch * 5.2, now);
    filter.Q.setValueAtTime(1.8, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(scaledGain * 0.9, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
  }

  // Category: UI Clicks
  public playUiClick(): void {
    const master = this.getMasterGain();
    const ctx = this.ensureContext('uiClicks');
    if (!ctx || master <= 0.001) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.03);
    gain.gain.setValueAtTime(0.065 * master, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  public playSelect(): void {
    this.woodThock('uiClicks', 0, 320, 0.09);
  }

  public playHint(): void {
    const master = this.getMasterGain();
    const ctx = this.ensureContext('uiClicks');
    if (!ctx || master <= 0.001) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(659.25, now);
    osc.frequency.setValueAtTime(783.99, now + 0.07);
    gain.gain.setValueAtTime(0.08 * master, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playIllegal(): void {
    const master = this.getMasterGain();
    const ctx = this.ensureContext('uiClicks');
    if (!ctx || master <= 0.001) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(130, now);
    osc.frequency.linearRampToValueAtTime(95, now + 0.12);
    gain.gain.setValueAtTime(0.08 * master, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  // Category: Move & Capture Sounds (controlled by Sound Effects slider + per-effect volumes)
  public playMove(): void {
    const sfx = this.getSoundEffectsGain();
    const vol = Math.max(0, Math.min(1, this.settings.moveVolume)) * sfx;
    if (vol <= 0.001) return;
    this.woodThock('moveSounds', 0, 185, 0.32 * vol);
  }

  public playCapture(): void {
    const sfx = this.getSoundEffectsGain();
    const vol = Math.max(0, Math.min(1, this.settings.captureVolume)) * sfx;
    if (vol <= 0.001) return;
    this.woodThock('moveSounds', 0, 240, 0.28 * vol);
    this.woodThock('moveSounds', 0.045, 145, 0.38 * vol);
  }

  public playSoundEffectsTest(): void {
    const sfx = this.getSoundEffectsGain();
    if (sfx <= 0.001) return;
    const moveVol = Math.max(0.25, Math.min(1, this.settings.moveVolume)) * sfx;
    const captureVol = Math.max(0.25, Math.min(1, this.settings.captureVolume)) * sfx;
    this.woodThock('moveSounds', 0, 185, 0.32 * moveVol);
    this.woodThock('moveSounds', 0.19, 240, 0.28 * captureVol);
    this.woodThock('moveSounds', 0.235, 145, 0.38 * captureVol);
  }

  public playCastle(): void {
    const sfx = this.getSoundEffectsGain();
    const vol = Math.max(0, Math.min(1, this.settings.moveVolume)) * sfx;
    if (vol <= 0.001) return;
    this.woodThock('moveSounds', 0, 180, 0.3 * vol);
    this.woodThock('moveSounds', 0.11, 210, 0.28 * vol);
  }

  public playCheck(): void {
    const master = this.getMasterGain();
    const vol = Math.max(0, Math.min(1, this.settings.checkVolume));
    if (vol <= 0.001 || master <= 0.001) return;
    this.woodThock('moveSounds', 0, 195, 0.28 * vol);
    const ctx = this.ensureContext('moveSounds');
    if (!ctx) return;
    const now = ctx.currentTime + 0.02;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, now);
    osc.frequency.exponentialRampToValueAtTime(523.25, now + 0.24);
    gain.gain.setValueAtTime(0.18 * vol * master, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  // Category: Game-End Fanfare & Promotion
  public playPromotion(): void {
    const master = this.getMasterGain();
    const ctx = this.ensureContext('gameEndFanfare');
    if (!ctx || master <= 0.001) return;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, idx) => {
      const now = ctx.currentTime + idx * 0.06;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.12 * master, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.34);
    });
  }

  public playGameOver(victory: boolean): void {
    const master = this.getMasterGain();
    const ctx = this.ensureContext('gameEndFanfare');
    if (!ctx || master <= 0.001) return;
    const chord = victory ? [261.63, 329.63, 392.0, 523.25] : [261.63, 311.13, 392.0];
    chord.forEach((freq, i) => {
      const now = ctx.currentTime + i * 0.08;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.12 * master, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.78);
    });
  }
}

export const soundEngine = new ChessSoundEngine();
