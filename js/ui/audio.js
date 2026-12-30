// Original sounds synthesized in the browser (no audio files). Music and effects have separate volumes.
// Audio starts only after a player gesture and recovers after interruptions (calls, tab switches).

const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];

export class Sound {
  constructor() { this.ctx = null; this.music = 0; this.effects = 0; this._timer = null; this._step = 0; }

  setVolumes(music, effects) {
    this.music = music / 100;
    this.effects = effects / 100;
    if (this.music > 0) this._startMusic(); else this._stopMusic();
  }

  // Call from a user gesture; also on visibility return to recover from interruptions.
  wake() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    try {
      if (!this.ctx) this.ctx = new AC();
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    } catch { this.ctx = null; }
    if (this.music > 0) this._startMusic();
  }

  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); }

  _tone(freq, dur, vol, type = 'sine', when = 0) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || vol <= 0) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.18 * vol), t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.05);
  }

  _noise(dur, vol) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || vol <= 0) return;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; f.type = 'lowpass'; f.frequency.value = 1200; g.gain.value = 0.12 * vol;
    src.connect(f).connect(g).connect(ctx.destination);
    src.start();
  }

  play(name) {
    const v = this.effects;
    if (name === 'water') this._noise(0.35, v);
    else if (name === 'plant') this._tone(392, 0.15, v, 'triangle');
    else if (name === 'harvest') [523.25, 659.25, 783.99].forEach((f, i) => this._tone(f, 0.25, v, 'triangle', i * 0.09));
    else if (name === 'discover') [659.25, 987.77].forEach((f, i) => this._tone(f, 0.6, v, 'sine', i * 0.15));
    else if (name === 'morning') this._tone(440, 0.4, v * 0.7, 'sine');
    else if (name === 'error') this._tone(146.83, 0.2, v * 0.8, 'square');
    else this._tone(587.33, 0.08, v * 0.6, 'triangle');
  }

  _startMusic() {
    if (this._timer || !this.ctx) return;
    this._timer = setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || this.music <= 0) return;
      const n = PENTATONIC[(this._step * 3 + (this._step >> 2)) % PENTATONIC.length];
      this._tone(n / 2, 1.4, this.music * 0.5, 'sine');
      if (this._step % 4 === 0) this._tone(n / 4, 2.2, this.music * 0.35, 'sine');
      this._step++;
    }, 900);
  }

  _stopMusic() { if (this._timer) { clearInterval(this._timer); this._timer = null; } }
}

// Read-aloud with pause, stop and replay. Separate from screen readers, which use the live region.
export class Reader {
  constructor() { this.last = ''; this.enabled = false; }
  get available() { return typeof globalThis.speechSynthesis !== 'undefined' && typeof globalThis.SpeechSynthesisUtterance !== 'undefined'; }
  // `asked` is for a button that reads this once, whatever the Read aloud setting says.
  say(text, asked = false) {
    this.last = text;
    if (!(this.enabled || asked) || !this.available || !text) return;
    speechSynthesis.cancel();
    speechSynthesis.resume(); // cancel() leaves a pause in place, and new speech would wait silently behind it
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.95;
    speechSynthesis.speak(u);
  }
  pause() { if (this.available) { if (speechSynthesis.paused) speechSynthesis.resume(); else if (speechSynthesis.speaking) speechSynthesis.pause(); } }
  stop() { if (this.available) { speechSynthesis.cancel(); speechSynthesis.resume(); } }
  replay() { const t = this.last; this.last = ''; this.say(t); }
}
