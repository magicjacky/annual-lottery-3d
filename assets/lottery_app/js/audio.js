/* 2027 年会抽奖大屏 · 本地 Web Audio 合成音效层
 * 不使用任何音频文件；启动、星云旋转、翻牌、冲屏、烟花、号角均由振荡器与噪声合成。
 */
(function () {
  'use strict';

  function LotteryAudio(options) {
    options = options || {};
    this.ctx = null;
    this.master = null;
    this.compressor = null;
    this.noiseBuffer = null;
    this.muted = !!options.muted;
    this.unlocked = false;
    this.spinNodes = null;
  }

  LotteryAudio.prototype.unlock = function () {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        try { this.ctx.resume(); } catch (e) {}
      }
      return this.ctx;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      const ctx = new AC();
      this.ctx = ctx;
      this.compressor = ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 22;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.22;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.78;
      this.master.connect(this.compressor);
      this.compressor.connect(ctx.destination);
      // 2 秒白噪声缓冲
      const len = Math.floor(ctx.sampleRate * 2);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;
      this.unlocked = true;
      if (ctx.state === 'suspended') {
        try { ctx.resume(); } catch (e) {}
      }
    } catch (e) {
      this.ctx = null;
      this.unlocked = false;
    }
    return this.ctx;
  };

  LotteryAudio.prototype.setMuted = function (muted) {
    this.muted = !!muted;
    if (this.master && this.ctx) {
      const t = this.ctx.currentTime;
      try {
        this.master.gain.cancelScheduledValues(t);
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.78, t, 0.025);
      } catch (e) {
        this.master.gain.value = this.muted ? 0 : 0.78;
      }
    }
    return this.muted;
  };

  LotteryAudio.prototype._ready = function () {
    if (!this.ctx) return false;
    if (this.ctx.state === 'suspended') {
      try { this.ctx.resume(); } catch (e) {}
    }
    return this.ctx.state !== 'closed';
  };

  LotteryAudio.prototype._t = function (when) {
    return this.ctx.currentTime + 0.012 + (when || 0);
  };

  /* 单音：振荡器 + 包络 + 可选滤波 */
  LotteryAudio.prototype.tone = function (o) {
    if (!this._ready()) return;
    try {
      const ctx = this.ctx;
      const t0 = this._t(o.when);
      const dur = Math.max(0.04, o.dur || 0.3);
      const osc = ctx.createOscillator();
      osc.type = o.type || 'sine';
      const f0 = Math.max(20, o.freq || 440);
      const f1 = o.freqEnd ? Math.max(20, o.freqEnd) : f0;
      osc.frequency.setValueAtTime(f0, t0);
      if (f1 !== f0) {
        if (o.freqCurve === 'lin') osc.frequency.linearRampToValueAtTime(f1, t0 + dur);
        else osc.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
      }
      if (o.detune) osc.detune.value = o.detune;
      const peak = Math.max(0.0002, o.gain || 0.08);
      const attack = Math.min(o.attack == null ? 0.008 : o.attack, dur * 0.5);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(peak, t0 + attack);
      if (o.sustain) {
        gain.gain.setValueAtTime(peak, t0 + Math.min(dur * 0.6, attack + o.sustain));
      }
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      let node = osc;
      if (o.filterFreq) {
        const flt = ctx.createBiquadFilter();
        flt.type = o.filterType || 'lowpass';
        flt.frequency.setValueAtTime(o.filterFreq, t0);
        if (o.filterFreqEnd) flt.frequency.exponentialRampToValueAtTime(Math.max(40, o.filterFreqEnd), t0 + dur);
        flt.Q.value = o.q || 0.7;
        node.connect(flt);
        node = flt;
      }
      node.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    } catch (e) {}
  };

  /* 噪声：风声、礼花、冲击 */
  LotteryAudio.prototype.noise = function (o) {
    if (!this._ready() || !this.noiseBuffer) return;
    try {
      const ctx = this.ctx;
      const t0 = this._t(o.when);
      const dur = Math.max(0.03, o.dur || 0.3);
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = dur > 1.8;
      const flt = ctx.createBiquadFilter();
      flt.type = o.type || 'bandpass';
      const f0 = o.freq || 1000;
      const f1 = o.freqEnd || f0;
      flt.frequency.setValueAtTime(f0, t0);
      if (f1 !== f0) flt.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
      flt.Q.value = o.q == null ? 0.8 : o.q;
      const peak = Math.max(0.0002, o.gain || 0.08);
      const attack = Math.min(o.attack == null ? 0.006 : o.attack, dur * 0.5);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(peak, t0 + attack);
      if (o.hold) gain.gain.setValueAtTime(peak, t0 + Math.min(dur * 0.8, attack + o.hold));
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(flt);
      flt.connect(gain);
      gain.connect(this.master);
      src.start(t0, Math.random() * 1.2);
      src.stop(t0 + dur + 0.05);
    } catch (e) {}
  };

  LotteryAudio.prototype.drum = function (when, gain) {
    const g = gain == null ? 0.36 : gain;
    this.tone({ freq: 155, freqEnd: 43, type: 'sine', dur: 0.3, gain: g, when: when, attack: 0.004 });
    this.tone({ freq: 95, freqEnd: 38, type: 'triangle', dur: 0.2, gain: g * 0.35, when: when, attack: 0.003 });
    this.noise({ dur: 0.1, gain: g * 0.22, when: when, type: 'lowpass', freq: 520, freqEnd: 140, q: 0.6 });
  };

  LotteryAudio.prototype.chime = function (freq, when, gain, dur, type) {
    const g = gain == null ? 0.07 : gain;
    const d = dur || 0.7;
    this.tone({ freq: freq, type: type || 'triangle', dur: d, gain: g, when: when, attack: 0.006 });
    this.tone({ freq: freq * 2.01, type: 'sine', dur: d * 0.55, gain: g * 0.32, when: when, attack: 0.004 });
    this.tone({ freq: freq * 3.02, type: 'sine', dur: d * 0.32, gain: g * 0.12, when: when, attack: 0.004 });
  };

  LotteryAudio.prototype._padChord = function (freqs, when, dur, gain) {
    const g = (gain == null ? 0.035 : gain) / Math.max(1, freqs.length);
    freqs.forEach(function (f, i) {
      // 正弦 + 轻微锯齿，经低通后温暖不刺耳
      this.tone({ freq: f, type: 'triangle', dur: dur, gain: g, when: when + i * 0.008, attack: 0.08, sustain: dur * 0.35, filterFreq: 2200, filterFreqEnd: 1200 });
      this.tone({ freq: f, type: 'sawtooth', dur: dur, gain: g * 0.22, when: when + i * 0.008, attack: 0.12, filterFreq: 1000, filterFreqEnd: 600, detune: 4 });
    }, this);
  };

  /* ===== 星云旋转持续音 ===== */
  LotteryAudio.prototype.startSpin = function () {
    if (!this._ready()) return;
    this.stopSpin(0.05);
    try {
      const ctx = this.ctx;
      const t = ctx.currentTime;
      const out = ctx.createGain();
      out.gain.setValueAtTime(0.0001, t);
      out.gain.linearRampToValueAtTime(1, t + 0.35);
      out.connect(this.master);

      const oscA = ctx.createOscillator();
      oscA.type = 'sawtooth';
      oscA.frequency.value = 53;
      const fltA = ctx.createBiquadFilter();
      fltA.type = 'lowpass';
      fltA.frequency.value = 230;
      fltA.Q.value = 0.8;
      const gA = ctx.createGain();
      gA.gain.value = 0.055;
      oscA.connect(fltA);
      fltA.connect(gA);
      gA.connect(out);

      const oscB = ctx.createOscillator();
      oscB.type = 'triangle';
      oscB.frequency.value = 106.5;
      const gB = ctx.createGain();
      gB.gain.value = 0.03;
      oscB.connect(gB);
      gB.connect(out);

      // 脉冲 LFO 让低频有紧张感
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 5.2;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.022;
      lfo.connect(lfoGain);
      lfoGain.connect(gA.gain);

      let air = null;
      if (this.noiseBuffer) {
        air = ctx.createBufferSource();
        air.buffer = this.noiseBuffer;
        air.loop = true;
        const fltAir = ctx.createBiquadFilter();
        fltAir.type = 'bandpass';
        fltAir.frequency.value = 720;
        fltAir.Q.value = 0.9;
        const gAir = ctx.createGain();
        gAir.gain.value = 0.035;
        air.connect(fltAir);
        fltAir.connect(gAir);
        gAir.connect(out);
      }

      oscA.start(t);
      oscB.start(t);
      lfo.start(t);
      if (air) air.start(t);

      this.spinNodes = { out: out, nodes: [oscA, oscB, lfo].concat(air ? [air] : []) };
    } catch (e) {
      this.spinNodes = null;
    }
  };

  LotteryAudio.prototype.stopSpin = function (fade) {
    if (!this.spinNodes || !this.ctx) {
      this.spinNodes = null;
      return;
    }
    const ctx = this.ctx;
    const sn = this.spinNodes;
    this.spinNodes = null;
    try {
      const t = ctx.currentTime;
      const f = fade == null ? 0.16 : fade;
      sn.out.gain.cancelScheduledValues(t);
      sn.out.gain.setValueAtTime(Math.max(0.0001, sn.out.gain.value), t);
      sn.out.gain.exponentialRampToValueAtTime(0.0001, t + f);
      sn.nodes.forEach(function (n) {
        try { n.stop(t + f + 0.05); } catch (e) {}
      });
    } catch (e) {}
  };

  /* ===== 剧情音效 ===== */
  LotteryAudio.prototype.playCue = function (name, data) {
    data = data || {};
    if (!this._ready()) return;
    try {
      switch (name) {
        case 'stop':
          this.noise({ dur: 0.32, gain: 0.14, type: 'bandpass', freq: 1900, freqEnd: 280, q: 0.8 });
          this.tone({ freq: 130, freqEnd: 55, type: 'sine', dur: 0.22, gain: 0.16, attack: 0.004 });
          break;

        case 'matrixChord': {
          const notes = [523.25, 659.25, 783.99, 1046.5];
          notes.forEach(function (f, i) {
            this.chime(f, i * 0.075, 0.07, 0.85);
          }, this);
          this._padChord([261.63, 392.0, 523.25], 0.02, 1.2, 0.075);
          break;
        }
        case 'confetti':
          this.noise({ dur: 0.8, gain: 0.065, type: 'bandpass', freq: 3200, freqEnd: 1400, q: 0.5, attack: 0.05 });
          this.chime(1568, 0.05, 0.03, 0.5);
          this.chime(2093, 0.16, 0.024, 0.5);
          this.chime(1760, 0.28, 0.02, 0.45);
          break;

        case 'land': {
          const idx = data.index || 0;
          this.noise({ dur: 0.06, gain: 0.045, type: 'bandpass', freq: 850 + idx * 55, q: 1.2 });
          this.chime(880 + idx * 45, 0.005, 0.028, 0.36);
          break;
        }
        case 'refillReveal':
          this.noise({ dur: 0.7, gain: 0.1, type: 'bandpass', freq: 350, freqEnd: 2600, q: 0.7 });
          this.chime(659.25, 0.0, 0.07, 0.9);
          this.chime(783.99, 0.1, 0.06, 0.9);
          this.chime(1046.5, 0.22, 0.075, 1.1);
          break;

        case 'blindboxOpen':
          this.noise({ dur: 1.0, gain: 0.12, type: 'bandpass', freq: 280, freqEnd: 1800, q: 0.7, attack: 0.15 });
          this._padChord([220, 329.63, 440], 0.05, 1.1, 0.05);
          break;
        case 'blindboxFlip': {
          const idx = data.index || 0;
          this.drum(0, 0.23);
          this.noise({ dur: 0.26, gain: 0.075, type: 'bandpass', freq: 1300 - idx * 120, freqEnd: 360, q: 0.9 });
          this.tone({ freq: 210 + idx * 25, freqEnd: 330 + idx * 35, type: 'triangle', dur: 0.26, gain: 0.035, when: 0.02 });
          break;
        }
        case 'blindboxReveal': {
          const idx = data.index || 0;
          const base = [523.25, 659.25, 783.99, 987.77, 1174.66][idx % 5];
          this.chime(base, 0, 0.09, 1.0);
          this.chime(base * 1.5, 0.05, 0.04, 0.7);
          this.noise({ dur: 0.45, gain: 0.065, type: 'highpass', freq: 2600, freqEnd: 4200, q: 0.5, attack: 0.02 });
          break;
        }

        case 'darkRiser': {
          // 暗场低频铺底
          this.tone({ freq: 46, type: 'sawtooth', dur: 3.2, gain: 0.085, attack: 0.18, sustain: 1.6, filterFreq: 170, filterFreqEnd: 320, filterType: 'lowpass', q: 1.4 });
          this.tone({ freq: 92.6, type: 'triangle', dur: 2.4, gain: 0.035, attack: 0.2, filterFreq: 300 });
          // 由慢到快的鼓点滚奏
          const times = [0.05, 0.32, 0.56, 0.77, 0.95, 1.10, 1.23, 1.34, 1.43, 1.51, 1.58, 1.64, 1.69, 1.735, 1.775, 1.81, 1.84];
          for (let i = 0; i < times.length; i++) {
            const g = 0.055 + (i / times.length) * 0.08;
            this.tone({ freq: 120, freqEnd: 52, type: 'sine', dur: 0.13, gain: g, when: times[i], attack: 0.003 });
            this.noise({ dur: 0.045, gain: g * 0.4, when: times[i], type: 'bandpass', freq: 650, q: 0.8 });
          }
          break;
        }
        case 'heroFlip':
          this.noise({ dur: 0.9, gain: 0.11, type: 'bandpass', freq: 420, freqEnd: 2300, q: 0.8, attack: 0.2 });
          this.tone({ freq: 196, freqEnd: 392, type: 'triangle', dur: 0.95, gain: 0.04, attack: 0.15 });
          break;
        case 'heroReveal': {
          const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
          chord.forEach(function (f, i) {
            this.chime(f, i * 0.055, 0.085, 1.25);
          }, this);
          this._padChord([261.63, 329.63, 392.0, 523.25], 0, 1.8, 0.09);
          this.drum(0, 0.34);
          this.noise({ dur: 0.7, gain: 0.07, type: 'highpass', freq: 3000, freqEnd: 5200, q: 0.5, attack: 0.02 });
          break;
        }
        case 'crownRise':
          this.noise({ dur: 0.68, gain: 0.13, type: 'bandpass', freq: 320, freqEnd: 2800, q: 0.8, attack: 0.1 });
          this.tone({ freq: 174, freqEnd: 523, type: 'sawtooth', dur: 0.66, gain: 0.035, filterFreq: 1500, filterFreqEnd: 3000, attack: 0.08 });
          break;
        case 'crownSlam':
          this.drum(0, 0.62);
          this.tone({ freq: 92, freqEnd: 32, type: 'sine', dur: 0.75, gain: 0.36, attack: 0.004 });
          this.noise({ dur: 0.95, gain: 0.26, type: 'lowpass', freq: 950, freqEnd: 160, q: 0.7, attack: 0.003 });
          this.noise({ dur: 0.5, gain: 0.1, type: 'highpass', freq: 2600, q: 0.5, attack: 0.003 });
          this.chime(1046.5, 0.02, 0.075, 1.4);
          this.chime(1568, 0.06, 0.045, 1.1);
          break;
        case 'fanfare': {
          const grand = !!data.grand;
          const lead = [
            { w: 0.0, f: 523.25, d: 0.2 },
            { w: 0.17, f: 659.25, d: 0.2 },
            { w: 0.34, f: 783.99, d: 0.22 },
            { w: 0.54, f: 1046.5, d: 0.55 }
          ];
          lead.forEach(function (n) {
            this.tone({ freq: n.f, type: 'sawtooth', dur: n.d, gain: 0.075, when: n.w, attack: 0.025, filterFreq: 1700, filterFreqEnd: 2600, filterType: 'lowpass', q: 0.8 });
            this.tone({ freq: n.f, type: 'triangle', dur: n.d, gain: 0.055, when: n.w, attack: 0.02 });
            if (grand) this.tone({ freq: n.f * 0.5, type: 'triangle', dur: n.d, gain: 0.04, when: n.w, attack: 0.03 });
          }, this);
          const chordAt = grand ? 0.62 : 0.58;
          const chord = grand ? [261.63, 329.63, 392.0, 523.25, 659.25, 783.99] : [261.63, 329.63, 392.0, 523.25];
          this._padChord(chord, chordAt, grand ? 2.4 : 1.8, grand ? 0.12 : 0.095);
          if (grand) this.chime(1568, chordAt + 0.05, 0.045, 1.6);
          break;
        }
        case 'fireworks': {
          const pitch = 1500 + Math.random() * 900;
          this.noise({ dur: 0.52, gain: 0.075, type: 'highpass', freq: pitch, q: 0.6, attack: 0.01 });
          this.noise({ dur: 0.28, gain: 0.055, type: 'bandpass', freq: 520, freqEnd: 180, q: 0.7 });
          const pops = 3 + Math.floor(Math.random() * 3);
          for (let i = 0; i < pops; i++) {
            this.noise({ dur: 0.05, gain: 0.03 + Math.random() * 0.02, type: 'bandpass', freq: 2200 + Math.random() * 2000, q: 1.4, when: 0.09 + i * 0.11 + Math.random() * 0.04 });
          }
          break;
        }
        default:
          break;
      }
    } catch (e) {}
  };

  LotteryAudio.prototype.stopAll = function () {
    this.stopSpin(0.1);
  };

  window.LotteryAudio = LotteryAudio;
})();
