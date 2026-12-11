// Synthetic trading desk alert chime using Web Audio API (zero external asset dependencies)
class SoundFx {
  constructor() {
    this.audioCtx = null;
    this.soundEnabled = this._readPrefEnabled();
  }

  _readPrefEnabled() {
    try {
      const prefKey = Object.keys(localStorage).find((k) => k.startsWith('trader_workstation_prefs_'));
      if (prefKey) {
        const parsed = JSON.parse(localStorage.getItem(prefKey) || '{}');
        if (parsed.soundFx !== undefined) return Boolean(parsed.soundFx);
      }
    } catch (e) {}
    return true;
  }

  getAudioContext() {
    if (!this.audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        this.audioCtx = new AudioContextClass();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
    return this.audioCtx;
  }

  toggleSound() {
    this.soundEnabled = !this.soundEnabled;
    return this.soundEnabled;
  }

  playAlertChime() {
    if (!this.soundEnabled || !this._readPrefEnabled()) return;
    try {
      const ctx = this.getAudioContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      // High harmonic chime tone 1 (880 Hz - A5)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(880, now);
      gain1.gain.setValueAtTime(0.15, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.35);

      // Chime tone 2 (1318.5 Hz - E6)
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1318.5, now + 0.12);
      gain2.gain.setValueAtTime(0.18, now + 0.12);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.12);
      osc2.stop(now + 0.55);
    } catch (e) {
      // Audio playback failed or blocked by autoplay policy
    }
  }
}

export const soundFx = new SoundFx();
