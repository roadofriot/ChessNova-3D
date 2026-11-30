import { DEFAULT_AUDIO_SETTINGS, type AudioSettings } from '../types/chess';
import { getAndroidNativeBridge } from '../platform/entitlements';

// Procedural Web Audio API sound synthesizer + Voice Announcer (Android TTS & Web Speech).
// Zero external audio files — works 100% offline with zero 404 risk.

export type SoundCategory = 'uiClicks' | 'moveSounds' | 'gameEndFanfare' | 'voiceEnabled';

const PIECE_SPEECH_NAMES: Record<string, string> = {
  K: 'King',
  Q: 'Queen',
  R: 'Rook',
  B: 'Bishop',
  N: 'Knight',
  P: 'Pawn',
};

export function formatChessMoveSpeech(
  san: string,
  color: 'w' | 'b',
  options?: { isCheck?: boolean; isCheckmate?: boolean }
): string {
  const side = color === 'w' ? 'White' : 'Black';
  const clean = san.replace(/[+#!?]+$/g, '');
  const isMate = Boolean(options?.isCheckmate || san.includes('#'));
  const isCheck = !isMate && Boolean(options?.isCheck || san.includes('+'));
  const suffix = isMate ? ', checkmate!' : isCheck ? ', check!' : '';

  if (clean === 'O-O') return `${side} castles kingside${suffix}`;
  if (clean === 'O-O-O') return `${side} castles queenside${suffix}`;

  let work = clean;
  let promoPhrase = '';
  const promoMatch = work.match(/=([QRBN])$/);
  if (promoMatch) {
    promoPhrase = `, promotes to ${PIECE_SPEECH_NAMES[promoMatch[1]] ?? promoMatch[1]}`;
    work = work.slice(0, -2);
  }

  work = work.replace('x', ' takes ');

  const first = work[0];
  let body: string;
  if (first && first >= 'A' && first <= 'Z' && PIECE_SPEECH_NAMES[first]) {
    body = `${PIECE_SPEECH_NAMES[first]} ${work.slice(1).trim()}`;
  } else {
    body = `Pawn ${work.trim()}`;
  }

  return `${side}, ${body}${promoPhrase}${suffix}`;
}

interface WoodClackProfile {
  name: string;
  pitch: number;
  startPitchMult: number;
  endPitchMult: number;
  bodyDecay: number;
  filterFreq: number;
  filterQ: number;
  transientDuration: number;
  transientDecay: number;
  transientGain: number;
  overtoneMult?: number;
  overtoneGain?: number;
}

// Three distinct acoustic wood-clack variations for natural tactile piece placement
const WOOD_CLACK_VARIATIONS: readonly WoodClackProfile[] = [
  {
    name: 'walnut-deep',
    pitch: 172,
    startPitchMult: 1.42,
    endPitchMult: 0.52,
    bodyDecay: 0.088,
    filterFreq: 890,
    filterQ: 1.85,
    transientDuration: 0.036,
    transientDecay: 0.19,
    transientGain: 0.88,
  },
  {
    name: 'maple-crisp',
    pitch: 208,
    startPitchMult: 1.54,
    endPitchMult: 0.58,
    bodyDecay: 0.074,
    filterFreq: 1240,
    filterQ: 2.35,
    transientDuration: 0.031,
    transientDecay: 0.15,
    transientGain: 0.98,
    overtoneMult: 2.68,
    overtoneGain: 0.22,
  },
  {
    name: 'ebony-knock',
    pitch: 156,
    startPitchMult: 1.35,
    endPitchMult: 0.48,
    bodyDecay: 0.068,
    filterFreq: 1480,
    filterQ: 2.75,
    transientDuration: 0.026,
    transientDecay: 0.13,
    transientGain: 1.06,
    overtoneMult: 3.12,
    overtoneGain: 0.18,
  },
];

class ChessSoundEngine {
  private ctx: AudioContext | null = null;
  private settings: AudioSettings = { ...DEFAULT_AUDIO_SETTINGS };
  private lastMoveClackIndex = -1;

  public setSettings(next: AudioSettings): void {
    this.settings = { ...next };
    if (next.masterMuted || !next.voiceEnabled) {
      this.stopSpeech();
    }
    if (next.masterMuted && this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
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

  private getVoiceGain(): number {
    const v = this.settings.voiceVolume;
    return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.92;
  }

  public speak(
    text: string,
    opts?: { priority?: 'interrupt' | 'polite'; rate?: number }
  ): void {
    const clean = text.trim();
    if (!clean || !this.canPlay('voiceEnabled')) return;
    const volume = Math.max(0, Math.min(1, this.getVoiceGain() * this.getMasterGain()));
    if (volume <= 0.01) return;
    const rate = opts?.rate ?? 1.04;

    const nativeBridge = getAndroidNativeBridge();
    if (nativeBridge?.speakText) {
      try {
        nativeBridge.speakText(clean, volume, rate);
        return;
      } catch {
        // fallback to Web Speech API if native bridge rejects
      }
    }

    if (typeof window === 'undefined') return;
    const synth = (window as unknown as { speechSynthesis?: SpeechSynthesis }).speechSynthesis;
    const Utterance = (
      window as unknown as { SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance }
    ).SpeechSynthesisUtterance;
    if (!synth || !Utterance) return;

    try {
      if (opts?.priority !== 'polite') {
        synth.cancel();
      }
      const utter = new Utterance(clean);
      utter.volume = volume;
      utter.rate = rate;
      utter.pitch = 1.0;
      synth.speak(utter);
    } catch {
      // ignore speech synthesis restrictions
    }
  }

  public stopSpeech(): void {
    const nativeBridge = getAndroidNativeBridge();
    if (nativeBridge?.stopSpeech) {
      try {
        nativeBridge.stopSpeech();
      } catch {
        // ignore
      }
    }
    if (typeof window === 'undefined') return;
    const synth = (window as unknown as { speechSynthesis?: SpeechSynthesis }).speechSynthesis;
    try {
      synth?.cancel();
    } catch {
      // ignore
    }
  }

  public playVoiceTest(): void {
    this.speak('ChessNova 3D voice audio ready. White plays pawn e4.');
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

  private pickRandomWoodClack(): WoodClackProfile {
    const count = WOOD_CLACK_VARIATIONS.length;
    let idx = Math.floor(Math.random() * count);
    if (idx === this.lastMoveClackIndex && count > 1) {
      idx = (idx + 1 + Math.floor(Math.random() * (count - 1))) % count;
    }
    this.lastMoveClackIndex = idx;
    return WOOD_CLACK_VARIATIONS[idx];
  }

  private woodClackProfile(
    category: SoundCategory,
    profile: WoodClackProfile,
    timeOffset = 0,
    gainLevel = 0.3
  ): void {
    const scaledGain = gainLevel * this.getMasterGain();
    if (scaledGain <= 0.0005) return;
    const ctx = this.ensureContext(category);
    if (!ctx) return;
    const now = ctx.currentTime + timeOffset;

    // Resonant hardwood body
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(profile.pitch * profile.startPitchMult, now);
    osc.frequency.exponentialRampToValueAtTime(profile.pitch * profile.endPitchMult, now + 0.052);
    oscGain.gain.setValueAtTime(scaledGain, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + profile.bodyDecay);
    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + profile.bodyDecay + 0.01);

    // Optional upper wooden knock harmonic
    if (profile.overtoneMult && profile.overtoneGain) {
      const overtone = ctx.createOscillator();
      const overtoneGain = ctx.createGain();
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(profile.pitch * profile.overtoneMult, now);
      overtone.frequency.exponentialRampToValueAtTime(
        profile.pitch * profile.overtoneMult * 0.72,
        now + 0.032
      );
      overtoneGain.gain.setValueAtTime(scaledGain * profile.overtoneGain, now);
      overtoneGain.gain.exponentialRampToValueAtTime(0.001, now + 0.042);
      overtone.connect(overtoneGain);
      overtoneGain.connect(ctx.destination);
      overtone.start(now);
      overtone.stop(now + 0.048);
    }

    // Filtered wooden surface impact transient
    const bufferSize = Math.floor(ctx.sampleRate * profile.transientDuration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const decay = Math.exp(-i / (bufferSize * profile.transientDecay));
      data[i] = (Math.random() * 2 - 1) * decay;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(profile.filterFreq, now);
    filter.Q.setValueAtTime(profile.filterQ, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(scaledGain * profile.transientGain, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + profile.transientDuration);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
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

  // Mechanical tournament chess-clock punch click
  public playClockPunch(): void {
    const master = this.getMasterGain();
    const ctx = this.ensureContext('uiClicks');
    if (!ctx || master <= 0.001) return;
    const now = ctx.currentTime;

    // Crisp plunger switch snap
    const snap = ctx.createOscillator();
    const snapGain = ctx.createGain();
    snap.type = 'square';
    snap.frequency.setValueAtTime(980, now);
    snap.frequency.exponentialRampToValueAtTime(340, now + 0.022);
    snapGain.gain.setValueAtTime(0.07 * master, now);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
    snap.connect(snapGain);
    snapGain.connect(ctx.destination);
    snap.start(now);
    snap.stop(now + 0.032);

    // Damped lever bottom-out thud
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(210, now + 0.014);
    thud.frequency.exponentialRampToValueAtTime(95, now + 0.055);
    thudGain.gain.setValueAtTime(0.11 * master, now + 0.014);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    thud.connect(thudGain);
    thudGain.connect(ctx.destination);
    thud.start(now + 0.014);
    thud.stop(now + 0.07);
  }

  // Distinct alternating mechanical tick-tock for the final 10 seconds of a player's clock
  public playClockTickTock(isTick: boolean, secondsLeft = 10): void {
    const master = this.getMasterGain();
    if (this.settings.masterMuted || master <= 0.001) return;
    const ctx = this.ensureContext('uiClicks');
    if (!ctx) return;
    const now = ctx.currentTime;

    // Gradually increase urgency slightly as clock drops from 10s down to 1s
    const clampedSec = Math.max(1, Math.min(10, secondsLeft));
    const urgency = 1 + ((10 - clampedSec) / 10) * 0.45;
    const baseGain = 0.11 * master * urgency;

    // Crisp mechanical escapement click (higher pitch for "tick", deeper for "tock")
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'triangle';
    const startFreq = isTick ? 1780 : 1260;
    const endFreq = isTick ? 920 : 640;
    clickOsc.frequency.setValueAtTime(startFreq, now);
    clickOsc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.018);
    clickGain.gain.setValueAtTime(baseGain, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.026);
    clickOsc.connect(clickGain);
    clickGain.connect(ctx.destination);
    clickOsc.start(now);
    clickOsc.stop(now + 0.03);

    // Filtered metallic escapement snap
    const bufLen = Math.floor(ctx.sampleRate * 0.014);
    const buffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.22));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(isTick ? 2800 : 1950, now);
    filter.Q.setValueAtTime(3.2, now);
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(baseGain * 0.85, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.015);
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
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

  // Category: Move & Capture Sounds (randomly picks from 3 wood-clack variations)
  public playMove(): void {
    const sfx = this.getSoundEffectsGain();
    const vol = Math.max(0, Math.min(1, this.settings.moveVolume)) * sfx;
    if (vol <= 0.001) return;
    const profile = this.pickRandomWoodClack();
    this.woodClackProfile('moveSounds', profile, 0, 0.32 * vol);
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
    const profile = this.pickRandomWoodClack();
    this.woodClackProfile('moveSounds', profile, 0, 0.32 * moveVol);
    this.woodThock('moveSounds', 0.19, 240, 0.28 * captureVol);
    this.woodThock('moveSounds', 0.235, 145, 0.38 * captureVol);
  }

  public playCastle(): void {
    const sfx = this.getSoundEffectsGain();
    const vol = Math.max(0, Math.min(1, this.settings.moveVolume)) * sfx;
    if (vol <= 0.001) return;
    const first = this.pickRandomWoodClack();
    const second = this.pickRandomWoodClack();
    this.woodClackProfile('moveSounds', first, 0, 0.3 * vol);
    this.woodClackProfile('moveSounds', second, 0.11, 0.28 * vol);
  }

  public playCheck(): void {
    const master = this.getMasterGain();
    const sfx = this.getSoundEffectsGain();
    const vol = Math.max(0, Math.min(1, this.settings.checkVolume)) * sfx;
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
