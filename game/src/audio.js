// Sunset Strikers — sound: everything synthesized with WebAudio, no files.
// A kick thump, a referee whistle and a crowd swell on goals. The context
// is created lazily on the first user gesture (browsers block audio before
// one), and every effect is a no-op while muted or before unlock.
export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  // One oscillator note with a pitch slide and a fading gain envelope.
  _blip(freq, dur, type, gain, slideTo) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur);
  }

  // Filtered noise that fades out: the crowd, a kick's thud body.
  _hiss(dur, gain, filterFreq) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = filterFreq; f.Q.value = 0.7;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(f).connect(g).connect(this.ctx.destination);
    src.start(t0);
  }

  thump(power = 0.5) { this._blip(140 + power * 60, 0.09, 'sine', 0.25 + power * 0.3, 60); }
  tap() { this._blip(300, 0.06, 'triangle', 0.12, 180); }
  thud() { this._blip(90, 0.05, 'sine', 0.1, 50); }

  // `times` short peeps in a row: one for kick-off and goals, three for full time.
  peep(times = 1) {
    for (let i = 0; i < times; i++) {
      setTimeout(() => this._blip(2350, 0.22, 'square', 0.06), i * 260);
    }
  }

  roar() {
    this._hiss(1.4, 0.35, 900);
    this._blip(523, 0.5, 'triangle', 0.12, 784);
    setTimeout(() => this._blip(659, 0.5, 'triangle', 0.12, 880), 120);
  }
}
