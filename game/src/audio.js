// Every sound in Sunset Strikers, synthesized live with WebAudio.
// No audio files exist: whistles, kicks, cheers and clicks are all oscillators
// and filtered noise, built the first time the player interacts.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
  }

  // Browsers only allow audio after a gesture; call from any key or click handler.
  ensure() {
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.5;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      // No audio on this browser: the game stays silent, never crashes.
      this.ctx = null;
    }
  }

  _tone(freq, seconds, type, volume, slideTo) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
      gain.gain.setValueAtTime(volume, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + seconds + 0.02);
    } catch { /* silent */ }
  }

  _noise(seconds, volume, filterFreq, sweepTo) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime;
      const length = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(filterFreq, t0);
      if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t0 + seconds);
      filter.Q.value = 0.8;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      source.start(t0);
      source.stop(t0 + seconds + 0.02);
    } catch { /* silent */ }
  }

  // A pea-whistle blast, wobbling around 2350 Hz. `blasts` blows it twice.
  whistle(blasts = 1) {
    if (!this.ctx || this.muted) return;
    const blast = (delay) => {
      window.setTimeout(() => {
        this._tone(2350, 0.32, 'square', 0.12);
        this._tone(2470, 0.32, 'square', 0.07);
      }, delay);
    };
    blast(0);
    if (blasts > 1) blast(420);
  }

  // Boot on ball: a low thump plus a short noise crack, louder with power.
  kick(power = 0.5) {
    this._tone(150, 0.09, 'sine', 0.25 + 0.3 * power, 60);
    this._noise(0.06, 0.12 + 0.2 * power, 900, 300);
  }

  // The crowd going up: filtered noise swelling, then settling.
  cheer() {
    this._noise(1.6, 0.5, 700, 1400);
    this._noise(1.1, 0.3, 1100, 1800);
    this._tone(523, 0.5, 'triangle', 0.05, 784);
  }

  // A soft thud when a lofted ball lands or a body blocks a shot.
  thud() {
    this._tone(110, 0.1, 'sine', 0.2, 55);
    this._noise(0.05, 0.1, 400, 200);
  }

  // Menu blip.
  click() {
    this._tone(660, 0.07, 'triangle', 0.14, 880);
  }
}
