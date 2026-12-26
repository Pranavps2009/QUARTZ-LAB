// QUARTZ LAB — Web Audio Engine for Active & Passive Buzzers

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.voices = new Map(); // compId -> { osc, gain }
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted) {
    this.muted = muted;
    if (muted) this.stopAll();
  }

  updateBuzzer(id, active, freq = 2400, volume = 0.08) {
    if (this.muted || !active || freq <= 20) {
      this.stopVoice(id);
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;

    let voice = this.voices.get(id);
    if (!voice) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(Math.min(8000, Math.max(80, freq)), ctx.currentTime);
      gain.gain.setValueAtTime(0, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      voice = { osc, gain };
      this.voices.set(id, voice);
    } else {
      voice.osc.frequency.setTargetAtTime(Math.min(8000, Math.max(80, freq)), ctx.currentTime, 0.015);
    }
    voice.gain.gain.setTargetAtTime(Math.min(0.14, volume), ctx.currentTime, 0.015);
  }

  stopVoice(id) {
    const voice = this.voices.get(id);
    if (!voice) return;
    try {
      const now = this.ctx?.currentTime ?? 0;
      voice.gain.gain.setTargetAtTime(0, now, 0.01);
      setTimeout(() => {
        try {
          voice.osc.stop();
          voice.osc.disconnect();
          voice.gain.disconnect();
        } catch {}
      }, 60);
    } catch {}
    this.voices.delete(id);
  }

  stopAll() {
    for (const id of [...this.voices.keys()]) {
      this.stopVoice(id);
    }
  }
}

export const audioEngine = new AudioEngine();
