/* 2027 年会抽奖大屏 · WebGL 特效基础层
 * GlowParticles：可复用加法粒子池（星尘尾迹 / 烟花瀑布 / 冲屏火花）
 * DustField：环境金尘 / 极光星尘
 * 光束着色器、光晕贴图与光环贴图
 */
(function () {
  'use strict';

  const T = window.THREE;
  const FX = {};

  FX.hexToRgb01 = function (hex) {
    let h = String(hex || '#ffffff').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  };

  FX.makeGlowTexture = function () {
    const size = 128;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.18, 'rgba(255,255,255,0.88)');
    g.addColorStop(0.42, 'rgba(255,255,255,0.34)');
    g.addColorStop(0.72, 'rgba(255,255,255,0.08)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  };

  FX.makeRingTexture = function () {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.18, size / 2, size / 2, size * 0.5);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.58, 'rgba(255,255,255,0)');
    g.addColorStop(0.74, 'rgba(255,255,255,0.28)');
    g.addColorStop(0.84, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.9, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  };

  FX.createBeamMaterial = function (colorHex, opacity) {
    return new T.ShaderMaterial({
      uniforms: {
        uColor: { value: new T.Color(colorHex) },
        uOpacity: { value: opacity == null ? 0.35 : opacity }
      },
      vertexShader: [
        'varying vec2 vUv;',
        'varying vec3 vNormalV;',
        'varying vec3 vViewDir;',
        'void main() {',
        '  vUv = uv;',
        '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
        '  vNormalV = normalize(normalMatrix * normal);',
        '  vViewDir = normalize(-mv.xyz);',
        '  gl_Position = projectionMatrix * mv;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uColor;',
        'uniform float uOpacity;',
        'varying vec2 vUv;',
        'varying vec3 vNormalV;',
        'varying vec3 vViewDir;',
        'void main() {',
        '  float edge = pow(abs(dot(normalize(vNormalV), normalize(vViewDir))), 1.45);',
        '  float along = pow(clamp(vUv.y, 0.0, 1.0), 1.5);',
        '  float a = along * (0.16 + 0.84 * edge) * uOpacity;',
        '  gl_FragColor = vec4(uColor * a, 1.0);',
        '}'
      ].join('\n'),
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      toneMapped: false
    });
  };

  /* 锥形光束：尖端在原点，向 -Y 展开，长度 1、底面半径 1，通过 scale 调整 */
  FX.makeBeamGeometry = function (radialSegments) {
    const geo = new T.ConeGeometry(1, 1, radialSegments || 40, 1, true);
    geo.translate(0, -0.5, 0);
    return geo;
  };
  FX.DOWN = new T.Vector3(0, -1, 0);

  /* ============ 加法粒子池 ============ */
  function GlowParticles(scene, max) {
    this.max = max || 3600;
    this.scene = scene;
    this.head = 0;
    this.activeCount = 0;

    this.positions = new Float32Array(this.max * 3);
    this.colors = new Float32Array(this.max * 3);
    this.sizes = new Float32Array(this.max);
    this.alphas = new Float32Array(this.max);

    this.vx = new Float32Array(this.max);
    this.vy = new Float32Array(this.max);
    this.vz = new Float32Array(this.max);
    this.gravity = new Float32Array(this.max);
    this.drag = new Float32Array(this.max);
    this.life = new Float32Array(this.max);
    this.maxLife = new Float32Array(this.max);
    this.baseSize = new Float32Array(this.max);
    this.fadePow = new Float32Array(this.max);

    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(this.positions, 3));
    geo.setAttribute('aColor', new T.BufferAttribute(this.colors, 3));
    geo.setAttribute('aSize', new T.BufferAttribute(this.sizes, 1));
    geo.setAttribute('aAlpha', new T.BufferAttribute(this.alphas, 1));
    geo.boundingSphere = new T.Sphere(new T.Vector3(0, 0, 0), 100);

    const mat = new T.ShaderMaterial({
      uniforms: { uScale: { value: 1000 } },
      vertexShader: [
        'attribute float aSize;',
        'attribute vec3 aColor;',
        'attribute float aAlpha;',
        'uniform float uScale;',
        'varying vec3 vColor;',
        'varying float vAlpha;',
        'void main() {',
        '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
        '  gl_Position = projectionMatrix * mv;',
        '  float dist = max(0.5, -mv.z);',
        '  gl_PointSize = clamp(aSize * uScale / dist, 1.0, 280.0);',
        '  vColor = aColor;',
        '  vAlpha = aAlpha;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'varying vec3 vColor;',
        'varying float vAlpha;',
        'void main() {',
        '  vec2 c = gl_PointCoord - 0.5;',
        '  float d = length(c);',
        '  if (d > 0.5) discard;',
        '  float halo = smoothstep(0.5, 0.04, d);',
        '  float core = smoothstep(0.17, 0.0, d);',
        '  float a = clamp(halo * 0.72 + core * 0.55, 0.0, 1.0) * vAlpha;',
        '  gl_FragColor = vec4(vColor, a);',
        '}'
      ].join('\n'),
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: T.AdditiveBlending,
      toneMapped: false
    });

    this.geometry = geo;
    this.material = mat;
    this.points = new T.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
    scene.add(this.points);
    for (let i = 0; i < this.max; i++) this.alphas[i] = 0;
  }

  GlowParticles.prototype.setScale = function (scale) {
    this.material.uniforms.uScale.value = scale;
  };

  /* 低层发射（避免每帧创建对象） */
  GlowParticles.prototype.emit = function (px, py, pz, vx, vy, vz, life, size, color, gravity, drag, fadePow) {
    const i = this.head;
    this.head = (this.head + 1) % this.max;
    const i3 = i * 3;
    this.positions[i3] = px;
    this.positions[i3 + 1] = py;
    this.positions[i3 + 2] = pz;
    this.colors[i3] = color[0];
    this.colors[i3 + 1] = color[1];
    this.colors[i3 + 2] = color[2];
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.vz[i] = vz;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.baseSize[i] = size;
    this.sizes[i] = size;
    this.gravity[i] = gravity || 0;
    this.drag[i] = drag == null ? 0.6 : drag;
    this.fadePow[i] = fadePow || 1.2;
    this.alphas[i] = 1;
  };

  GlowParticles.prototype.burst = function (px, py, pz, opts) {
    opts = opts || {};
    const count = opts.count || 24;
    const colors = opts.colors || [[1, 1, 1]];
    const speed = opts.speed == null ? 3 : opts.speed;
    const size = opts.size == null ? 0.1 : opts.size;
    const life = opts.life == null ? 1.0 : opts.life;
    const gravity = opts.gravity == null ? -1.5 : opts.gravity;
    const drag = opts.drag == null ? 0.9 : opts.drag;
    const up = opts.up || 0;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const z = Math.random() * 2 - 1;
      const r = Math.sqrt(Math.max(0, 1 - z * z));
      const sp = speed * (0.35 + Math.random() * 0.65);
      const col = colors[Math.floor(Math.random() * colors.length)];
      this.emit(
        px + (Math.random() - 0.5) * 0.2,
        py + (Math.random() - 0.5) * 0.2 + up,
        pz + (Math.random() - 0.5) * 0.2,
        Math.cos(a) * r * sp,
        z * sp + (opts.vyBias || 0),
        Math.sin(a) * r * sp,
        life * (0.55 + Math.random() * 0.65),
        size * (0.6 + Math.random() * 0.8),
        col,
        gravity,
        drag,
        opts.fadePow || 1.1
      );
    }
  };

  GlowParticles.prototype.update = function (dt) {
    let any = false;
    for (let i = 0; i < this.max; i++) {
      if (this.alphas[i] <= 0) continue;
      const life = this.life[i] - dt;
      if (life <= 0) {
        this.alphas[i] = 0;
        this.life[i] = 0;
        any = true;
        continue;
      }
      this.life[i] = life;
      const i3 = i * 3;
      const dragK = Math.pow(this.drag[i], dt * 60);
      this.vx[i] *= dragK;
      this.vy[i] = this.vy[i] * dragK + this.gravity[i] * dt;
      this.vz[i] *= dragK;
      this.positions[i3] += this.vx[i] * dt;
      this.positions[i3 + 1] += this.vy[i] * dt;
      this.positions[i3 + 2] += this.vz[i] * dt;
      const ratio = Math.max(0, life / this.maxLife[i]);
      let alpha = Math.pow(ratio, this.fadePow[i]);
      // 刚出生时快速亮起，避免生硬
      if (ratio > 0.92) alpha *= (1 - ratio) / 0.08;
      this.alphas[i] = alpha;
      this.sizes[i] = this.baseSize[i] * (0.55 + 0.45 * ratio);
      any = true;
    }
    if (any) {
      this.geometry.attributes.position.needsUpdate = true;
      this.geometry.attributes.aColor.needsUpdate = true;
      this.geometry.attributes.aSize.needsUpdate = true;
      this.geometry.attributes.aAlpha.needsUpdate = true;
    }
  };

  GlowParticles.prototype.clear = function () {
    for (let i = 0; i < this.max; i++) {
      this.alphas[i] = 0;
      this.life[i] = 0;
    }
    this.geometry.attributes.aAlpha.needsUpdate = true;
  };

  /* ============ 环境金尘 / 极光星尘 ============ */
  function DustField(scene, count) {
    this.count = count || 220;
    this.scene = scene;
    const n = this.count;
    this.base = new Float32Array(n * 3);
    this.positions = new Float32Array(n * 3);
    this.speeds = new Float32Array(n);
    this.phases = new Float32Array(n);
    this.sizes = new Float32Array(n);
    this.mix = new Float32Array(n);

    const geo = new T.BufferGeometry();
    for (let i = 0; i < n; i++) {
      this.base[i * 3] = (Math.random() * 2 - 1) * 13;
      this.base[i * 3 + 1] = (Math.random() * 2 - 1) * 6.4;
      this.base[i * 3 + 2] = (Math.random() * 2 - 1) * 5.5 - 0.5;
      this.speeds[i] = 0.05 + Math.random() * 0.16;
      this.phases[i] = Math.random() * Math.PI * 2;
      this.sizes[i] = 0.035 + Math.random() * 0.075;
      this.mix[i] = Math.random();
    }
    this.positions.set(this.base);
    geo.setAttribute('position', new T.BufferAttribute(this.positions, 3));
    geo.setAttribute('aSize', new T.BufferAttribute(this.sizes, 1));
    geo.setAttribute('aPhase', new T.BufferAttribute(this.phases, 1));
    geo.setAttribute('aMix', new T.BufferAttribute(this.mix, 1));
    geo.boundingSphere = new T.Sphere(new T.Vector3(0, 0, 0), 100);

    this.material = new T.ShaderMaterial({
      uniforms: {
        uScale: { value: 1000 },
        uTime: { value: 0 },
        uColorA: { value: new T.Vector3(1, 0.8, 0.5) },
        uColorB: { value: new T.Vector3(1, 0.95, 0.82) },
        uOpacity: { value: 1.0 }
      },
      vertexShader: [
        'attribute float aSize;',
        'attribute float aPhase;',
        'attribute float aMix;',
        'uniform float uScale;',
        'uniform float uTime;',
        'uniform vec3 uColorA;',
        'uniform vec3 uColorB;',
        'uniform float uOpacity;',
        'varying vec3 vColor;',
        'varying float vAlpha;',
        'void main() {',
        '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
        '  gl_Position = projectionMatrix * mv;',
        '  float dist = max(0.5, -mv.z);',
        '  gl_PointSize = clamp(aSize * uScale / dist, 1.0, 36.0);',
        '  float tw = 0.45 + 0.55 * (0.5 + 0.5 * sin(uTime * 0.9 + aPhase * 2.0));',
        '  vColor = mix(uColorA, uColorB, aMix);',
        '  vAlpha = tw * uOpacity;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'varying vec3 vColor;',
        'varying float vAlpha;',
        'void main() {',
        '  vec2 c = gl_PointCoord - 0.5;',
        '  float d = length(c);',
        '  if (d > 0.5) discard;',
        '  float halo = smoothstep(0.5, 0.04, d);',
        '  float core = smoothstep(0.2, 0.0, d);',
        '  float a = (halo * 0.55 + core * 0.7) * vAlpha;',
        '  gl_FragColor = vec4(vColor, a);',
        '}'
      ].join('\n'),
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      toneMapped: false
    });

    this.geometry = geo;
    this.points = new T.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 1;
    scene.add(this.points);
  }

  DustField.prototype.setScale = function (scale) {
    this.material.uniforms.uScale.value = scale;
  };

  DustField.prototype.setTheme = function (colorA, colorB) {
    this.material.uniforms.uColorA.value.set(colorA[0], colorA[1], colorA[2]);
    this.material.uniforms.uColorB.value.set(colorB[0], colorB[1], colorB[2]);
  };

  DustField.prototype.setOpacity = function (o) {
    this.material.uniforms.uOpacity.value = o;
  };

  DustField.prototype.update = function (dt, time) {
    this.material.uniforms.uTime.value = time;
    const n = this.count;
    const top = 6.6;
    const bottom = -6.6;
    for (let i = 0; i < n; i++) {
      const i3 = i * 3;
      let y = this.base[i3 + 1] + time * this.speeds[i];
      const span = top - bottom;
      y = ((y - bottom) % span + span) % span + bottom;
      this.positions[i3] = this.base[i3] + Math.sin(time * 0.22 + this.phases[i]) * 0.55;
      this.positions[i3 + 1] = y;
      this.positions[i3 + 2] = this.base[i3 + 2] + Math.cos(time * 0.16 + this.phases[i] * 0.7) * 0.35;
    }
    this.geometry.attributes.position.needsUpdate = true;
  };

  FX.GlowParticles = GlowParticles;
  FX.DustField = DustField;
  window.LotteryFX = FX;
})();
