/* 2027 年会抽奖大屏 · 2D 礼花彩带层（Canvas 2D，屏幕空间）
 * 独立叠加在 WebGL 舞台之上，负责三等奖礼花雨、盲盒开牌彩屑与补抽小礼花。
 */
(function () {
  'use strict';

  const PALETTES = {
    red: ['#ffe7ae', '#f7c96f', '#fff5df', '#e6aa4b', '#d24d58', '#ffd98a', '#c0203f', '#ffeecb', '#b98a3e'],
    aurora: ['#a6fbf1', '#82dcff', '#b9a7ff', '#eefdff', '#5fe4d4', '#819fff', '#d5c8ff', '#ffffff', '#7ff0e6']
  };

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }
  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function Confetti2D(canvas, options) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.theme = (options && options.theme) || 'red';
    this.particles = [];
    this.rainUntil = 0;
    this.rainAcc = 0;
    this.spawnRate = 42;
    this.dpr = 1;
    this.width = 0;
    this.height = 0;
    this.lastTs = 0;
    this.maxParticles = 620;
    this._running = false;
    this._loop = this._loop.bind(this);
    this.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
    this._start();
  }

  Confetti2D.prototype._start = function () {
    if (this._running) return;
    this._running = true;
    this.lastTs = performance.now();
    requestAnimationFrame(this._loop);
  };

  Confetti2D.prototype.resize = function (w, h, dpr) {
    this.width = Math.max(1, w);
    this.height = Math.max(1, h);
    this.dpr = Math.min(dpr || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  };

  Confetti2D.prototype.setTheme = function (theme) {
    this.theme = theme === 'aurora' ? 'aurora' : 'red';
  };

  Confetti2D.prototype._palette = function (theme) {
    return PALETTES[theme === 'aurora' ? 'aurora' : 'red'];
  };

  Confetti2D.prototype._makeParticle = function (x, y, vx, vy, opts) {
    const cols = this._palette((opts && opts.theme) || this.theme);
    const r = Math.random();
    let shape = 'rect';
    if (r < 0.36) shape = 'ribbon';
    else if (r > 0.9) shape = 'circle';
    const base = Math.min(this.width, this.height) / 1080;
    const scale = (opts && opts.scale) || 1;
    const w = rand(10, 22) * base * scale;
    const h = rand(5, 10) * base * scale;
    const life = (opts && opts.life) || rand(5.2, 8.5);
    return {
      x: x,
      y: y,
      vx: vx,
      vy: vy,
      g: (opts && opts.gravity != null) ? opts.gravity : rand(110, 190) * base,
      drag: (opts && opts.drag != null) ? opts.drag : 0.992,
      w: w,
      h: h,
      rot: rand(0, Math.PI * 2),
      vr: rand(-5.5, 5.5),
      color: pick(cols),
      shape: shape,
      life: life,
      age: 0,
      phase: rand(0, Math.PI * 2),
      flutter: rand(5, 11),
      swayAmp: rand(15, 55) * base,
      swaySpeed: rand(1.2, 2.6),
      alpha: 1
    };
  };

  Confetti2D.prototype._spawnRain = function (count, strength) {
    const k = strength || 1;
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.maxParticles) break;
      const x = rand(-0.05, 1.05) * this.width;
      const y = rand(-this.height * 0.18, -10);
      const base = this.height / 1080;
      const p = this._makeParticle(
        x, y,
        rand(-55, 55) * base,
        rand(150, 320) * base * k,
        { life: rand(5.2, 8.3), gravity: rand(80, 150) * base, scale: 1 }
      );
      // 多数下落纸屑让它们略带横向飘动
      if (Math.random() < 0.35) p.shape = 'ribbon';
      this.particles.push(p);
    }
  };

  Confetti2D.prototype.startRain = function (durationSec, theme, opts) {
    if (theme) this.setTheme(theme);
    const now = performance.now();
    const durMs = Math.max(0.5, durationSec || 4.5) * 1000;
    this.rainUntil = Math.max(this.rainUntil, now + durMs);
    this.spawnRate = ((opts && opts.rate) || 42);
    const strength = (opts && opts.strength) || 1;
    this._spawnRain(Math.round(26 * strength), strength);
  };

  Confetti2D.prototype.burstScreen = function (x, y, count, theme, opts) {
    if (theme) this.setTheme(theme);
    const n = count || 26;
    const base = Math.min(this.width, this.height) / 1080;
    const power = (opts && opts.power) || 1;
    for (let i = 0; i < n; i++) {
      if (this.particles.length >= this.maxParticles) break;
      const ang = rand(-Math.PI, 0) + rand(-0.5, 0.5);
      const sp = rand(160, 520) * base * power;
      const p = this._makeParticle(
        x + rand(-14, 14), y + rand(-14, 14),
        Math.cos(ang) * sp,
        Math.sin(ang) * sp,
        { life: rand(1.5, 2.8), gravity: rand(420, 680) * base, drag: 0.982, scale: rand(0.8, 1.1) }
      );
      this.particles.push(p);
    }
  };

  Confetti2D.prototype.stopRain = function () {
    this.rainUntil = 0;
    this.rainAcc = 0;
  };

  Confetti2D.prototype.clear = function () {
    this.particles.length = 0;
    this.rainUntil = 0;
    this.rainAcc = 0;
    if (this.ctx) this.ctx.clearRect(0, 0, this.width, this.height);
  };

  Confetti2D.prototype._update = function (dt, now) {
    // 雨持续期间补充新纸屑
    if (now < this.rainUntil) {
      this.rainAcc += dt * this.spawnRate;
      const n = Math.floor(this.rainAcc);
      if (n > 0) {
        this.rainAcc -= n;
        this._spawnRain(n, 1);
      }
    }
    const parts = this.particles;
    let alive = 0;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      p.age += dt;
      if (p.age >= p.life || p.y > this.height + 90) continue;
      p.vy += p.g * dt;
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy *= Math.pow(p.drag, dt * 60);
      p.x += p.vx * dt + Math.sin(p.age * p.swaySpeed + p.phase) * p.swayAmp * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      const left = p.life - p.age;
      p.alpha = left < 0.6 ? left / 0.6 : 1;
      parts[alive++] = p;
    }
    parts.length = alive;
  };

  Confetti2D.prototype._draw = function () {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    const parts = this.particles;
    if (!parts.length) return;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      const flip = 0.32 + 0.68 * Math.abs(Math.cos(p.age * p.flutter + p.phase));
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === 'ribbon') {
        ctx.strokeStyle = p.color;
        ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(1.5, p.h * 0.85 * flip);
        const len = p.w * 2.5;
        const wave = p.h * 2.2;
        ctx.beginPath();
        ctx.moveTo(-len / 2, 0);
        ctx.bezierCurveTo(-len / 5, -wave, len / 5, wave, len / 2, 0);
        ctx.stroke();
      } else if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.ellipse(0, 0, p.h * 0.95, p.h * 0.95 * flip, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.scale(1, flip);
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        // 一道细亮边模拟纸张反光
        ctx.globalAlpha = p.alpha * 0.35;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, Math.max(1, p.h * 0.22));
      }
      ctx.restore();
    }
  };

  Confetti2D.prototype._loop = function (ts) {
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    if (this.particles.length || ts < this.rainUntil) {
      this._update(dt, ts);
      this._draw();
    }
    requestAnimationFrame(this._loop);
  };

  window.Confetti2D = Confetti2D;
})();
