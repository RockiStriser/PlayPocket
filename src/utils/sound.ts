class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(freq: number, duration: number, type: OscillatorType = 'sine', gainVal = 0.14, delay = 0) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playJoin() {
    this.tone(523.25, 0.12, 'triangle', 0.14, 0);
    this.tone(659.25, 0.16, 'triangle', 0.14, 0.07);
  }

  playClick() {
    this.tone(440, 0.07, 'sine', 0.09);
  }

  playTick() {
    this.tone(740, 0.08, 'triangle', 0.1);
  }

  playStart() {
    this.tone(523.25, 0.12, 'triangle', 0.15, 0);
    this.tone(659.25, 0.12, 'triangle', 0.15, 0.09);
    this.tone(783.99, 0.22, 'triangle', 0.18, 0.18);
  }

  playBowlRelease() {
    this.tone(180, 0.22, 'sine', 0.14);
  }

  playPinHit(count = 1) {
    const pitch = 280 + Math.min(count, 10) * 35;
    this.tone(pitch, 0.14, 'square', 0.11, 0);
    this.tone(pitch * 1.4, 0.12, 'triangle', 0.1, 0.03);
  }

  playStrike() {
    this.tone(523.25, 0.14, 'triangle', 0.18, 0);
    this.tone(659.25, 0.14, 'triangle', 0.18, 0.08);
    this.tone(783.99, 0.16, 'triangle', 0.18, 0.16);
    this.tone(1046.5, 0.35, 'triangle', 0.2, 0.24);
  }

  playRacketHit(isSmash = false) {
    this.tone(isSmash ? 620 : 420, isSmash ? 0.16 : 0.09, 'triangle', isSmash ? 0.2 : 0.13);
  }

  playSplash() {
    this.tone(320, 0.18, 'sine', 0.14, 0);
    this.tone(210, 0.22, 'sine', 0.12, 0.06);
  }

  playBiteAlert() {
    this.tone(880, 0.1, 'square', 0.12, 0);
    this.tone(1174, 0.14, 'square', 0.14, 0.11);
  }

  playCorrect() {
    this.tone(587.33, 0.12, 'triangle', 0.16, 0);
    this.tone(880, 0.24, 'triangle', 0.18, 0.09);
  }

  playWrong() {
    this.tone(240, 0.18, 'sawtooth', 0.1, 0);
    this.tone(185, 0.24, 'sawtooth', 0.1, 0.12);
  }

  playFanfare() {
    this.tone(523.25, 0.14, 'triangle', 0.16, 0);
    this.tone(659.25, 0.14, 'triangle', 0.16, 0.12);
    this.tone(783.99, 0.14, 'triangle', 0.16, 0.24);
    this.tone(1046.5, 0.45, 'triangle', 0.2, 0.36);
  }

  playGolfPutt() {
    this.tone(240, 0.08, 'sine', 0.14, 0);
  }

  playGolfCup() {
    this.tone(680, 0.09, 'triangle', 0.15, 0);
    this.tone(920, 0.12, 'triangle', 0.16, 0.07);
    this.tone(1240, 0.22, 'triangle', 0.16, 0.15);
  }

  playSoccerKick() {
    this.tone(130, 0.12, 'triangle', 0.22, 0);
    this.tone(90, 0.14, 'sine', 0.18, 0.03);
  }

  playBasketballSwish() {
    this.tone(540, 0.08, 'sine', 0.12, 0);
    this.tone(810, 0.14, 'triangle', 0.16, 0.06);
  }
}

export const soundEngine = new SoundEngine();
