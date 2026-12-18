/* 2027 年会抽奖大屏 · 导出门面：中奖名单 CSV + 1600×2400 竖版电子喜报 PNG
 * 全部由本地 Canvas 2D 绘制，无外部图片/字体/网络依赖。
 */
(function () {
  'use strict';

  const U = window.LotteryUtils;
  const E = {};

  const SERIF = '"STZhongsong","华文中宋","SimSun","Songti SC",serif';
  const SANS = '"Microsoft YaHei","PingFang SC","Noto Sans SC","Heiti SC",sans-serif';

  const THEMES = {
    red: {
      bgTop: '#120309',
      bgMid: '#420d20',
      bgBottom: '#16040b',
      accent: '#f3cf88',
      accentStrong: '#ffeab4',
      accentDeep: '#b07a36',
      text: '#fff5df',
      dim: 'rgba(255,236,204,0.7)',
      glowCenter: 'rgba(255,184,88,0.46)',
      panelFill: 'rgba(40,8,16,0.42)',
      panelBorder: 'rgba(247,214,150,0.36)',
      line: 'rgba(247,214,150,0.78)',
      lineSoft: 'rgba(247,214,150,0.28)',
      titleGrad: ['#fff7dd', '#f4d189', '#c18c3e'],
      nameGrad: ['#fffef8', '#fce8bc', '#dfad5f', '#b47a32'],
      crownGrad: ['#fff3c9', '#f1c873', '#b97b2e', '#7a4516'],
      crownStroke: 'rgba(255,250,225,0.7)',
      gem: '#ff4158',
      gemHi: '#ffd4d8',
      gemGlow: 'rgba(255,70,95,0.85)',
      particles: ['#ffe3a1', '#f6c56b', '#fff4d9', '#e6aa4b', '#d24d58', '#ffd98a'],
      fireworkA: '#ffd37a',
      fireworkB: '#ff9a6b',
      ribbonA: 'rgba(255,198,108,0.5)',
      ribbonB: 'rgba(232,102,110,0.35)',
      ribbonC: 'rgba(255,232,180,0.32)',
      auraA: 'rgba(255,180,96,0.16)',
      auraB: 'rgba(170,28,60,0.26)',
      medallion: '#f3cf88',
      slogan1: '愿新岁乘势而上 · 共赴下一程荣光',
      slogan2: '星光映照奋斗路，荣耀属于追光人',
      ribbonBlur: 18
    },
    aurora: {
      bgTop: '#020612',
      bgMid: '#081a40',
      bgBottom: '#020711',
      accent: '#8be9f4',
      accentStrong: '#e9fdff',
      accentDeep: '#5a8fd0',
      text: '#f0fbff',
      dim: 'rgba(214,240,255,0.7)',
      glowCenter: 'rgba(72,206,255,0.3)',
      panelFill: 'rgba(8,24,56,0.46)',
      panelBorder: 'rgba(146,230,255,0.34)',
      line: 'rgba(146,230,255,0.76)',
      lineSoft: 'rgba(146,230,255,0.26)',
      titleGrad: ['#ffffff', '#a6f5f0', '#9d8cff'],
      nameGrad: ['#ffffff', '#defbff', '#9fe9f3', '#7c9ef0'],
      crownGrad: ['#f6fdff', '#bfeef7', '#7ba9dd', '#4b61b6'],
      crownStroke: 'rgba(240,253,255,0.8)',
      gem: '#b79dff',
      gemHi: '#efe8ff',
      gemGlow: 'rgba(160,130,255,0.85)',
      particles: ['#a6fbf1', '#82dcff', '#b9a7ff', '#eefdff', '#5fe4d4'],
      fireworkA: '#8ff5ec',
      fireworkB: '#b09cff',
      ribbonA: 'rgba(58,238,220,0.55)',
      ribbonB: 'rgba(120,104,255,0.55)',
      ribbonC: 'rgba(76,158,255,0.45)',
      auraA: 'rgba(56,235,218,0.16)',
      auraB: 'rgba(100,88,255,0.22)',
      medallion: '#9ceef5',
      slogan1: '愿星光照亮前路 · 与卓越者同行',
      slogan2: '心向旷野，步履不停；荣光加冕，未来可期',
      ribbonBlur: 36
    }
  };

  function hexToRgba(hex, alpha) {
    let h = String(hex || '#ffffff').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function verticalGradient(ctx, y0, y1, stops) {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    for (let i = 0; i < stops.length; i++) g.addColorStop(i / (stops.length - 1), stops[i]);
    return g;
  }

  function fitSize(ctx, text, maxW, startSize, minSize, weight, family) {
    let size = startSize;
    while (size > minSize) {
      ctx.font = (weight || 700) + ' ' + size + 'px ' + (family || SERIF);
      if (ctx.measureText(text).width <= maxW) break;
      size -= 2;
    }
    ctx.font = (weight || 700) + ' ' + size + 'px ' + (family || SERIF);
    return size;
  }

  function drawText(ctx, text, x, y, o) {
    o = o || {};
    ctx.save();
    ctx.font = (o.weight || 600) + ' ' + (o.size || 40) + 'px ' + (o.family || SANS);
    ctx.textAlign = o.align || 'center';
    ctx.textBaseline = o.baseline || 'middle';
    if (o.letterSpacing && 'letterSpacing' in ctx) ctx.letterSpacing = o.letterSpacing + 'px';
    if (o.alpha != null) ctx.globalAlpha *= o.alpha;
    if (o.shadowColor) {
      ctx.shadowColor = o.shadowColor;
      ctx.shadowBlur = o.shadowBlur || 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = o.shadowOffsetY || 0;
    }
    ctx.fillStyle = o.fill || '#fff';
    ctx.fillText(text, x, y);
    if (o.shadowColor) {
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.fillText(text, x, y);
    }
    ctx.restore();
  }

  function diamond(ctx, x, y, r, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawAuroraBackdrop(ctx, cfg, rng) {
    const W = 1600, H = 2400;
    // 大面积柔光
    let g = ctx.createRadialGradient(W * 0.5, 760, 40, W * 0.5, 760, 980);
    g.addColorStop(0, cfg.auraA);
    g.addColorStop(0.55, cfg.auraB);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // 流动极光幕
    const ribbons = [
      { y: 420, amp: 150, phase: 0.3, colors: [cfg.ribbonA, cfg.ribbonB, cfg.ribbonC], width: 250, freq: 0.0042, tail: 0.5 },
      { y: 850, amp: 120, phase: 2.1, colors: [cfg.ribbonC, cfg.ribbonA, cfg.ribbonB], width: 180, freq: 0.0036, tail: 1.1 },
      { y: 1790, amp: 110, phase: 1.2, colors: [cfg.ribbonB, cfg.ribbonC, cfg.ribbonA], width: 210, freq: 0.0038, tail: 0.8 }
    ];
    ribbons.forEach(function (rb) {
      ctx.save();
      ctx.filter = 'blur(' + cfg.ribbonBlur + 'px)';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const grad = ctx.createLinearGradient(0, 0, W, 0);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.18, rb.colors[0]);
      grad.addColorStop(0.52, rb.colors[1]);
      grad.addColorStop(0.82, rb.colors[2]);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = rb.width;
      ctx.beginPath();
      for (let x = -80; x <= W + 80; x += 34) {
        const y = rb.y + Math.sin(x * rb.freq + rb.phase) * rb.amp +
          Math.sin(x * rb.freq * 2.25 + rb.phase * 1.7 + rb.tail) * rb.amp * 0.34;
        if (x === -80) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      // 内层更细更亮
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = rb.width * 0.3;
      ctx.strokeStyle = grad;
      ctx.stroke();
      ctx.restore();
    });

    // 极光细丝
    ctx.save();
    ctx.globalAlpha = 0.26;
    for (let k = 0; k < 5; k++) {
      const baseY = 500 + k * 62;
      ctx.strokeStyle = k % 2 ? cfg.ribbonA : cfg.ribbonB;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let x = 80; x <= 1520; x += 28) {
        const y = baseY + Math.sin(x * 0.006 + k * 0.9 + rng() * 0.004) * 52 + Math.sin(x * 0.013 + k) * 16;
        if (x === 80) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSilkBackdrop(ctx, cfg) {
    const W = 1600, H = 2400;
    // 金色与绛红丝绸光带
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.filter = 'blur(' + cfg.ribbonBlur + 'px)';
    const bands = [
      { y: 360, amp: 130, w: 240, phase: 0.4, color: cfg.ribbonA, alpha: 0.34 },
      { y: 560, amp: 90, w: 130, phase: 2.2, color: cfg.ribbonB, alpha: 0.3 },
      { y: 1840, amp: 120, w: 230, phase: 1.3, color: cfg.ribbonB, alpha: 0.28 },
      { y: 2010, amp: 80, w: 140, phase: 3.1, color: cfg.ribbonC, alpha: 0.32 }
    ];
    bands.forEach(function (b) {
      ctx.save();
      ctx.globalAlpha = b.alpha;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = b.w;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let x = -80; x <= W + 80; x += 36) {
        const y = b.y + Math.sin(x * 0.0038 + b.phase) * b.amp + Math.sin(x * 0.0094 + b.phase * 1.6) * b.amp * 0.3;
        if (x === -80) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    });
    ctx.restore();

    // 两侧绛红绒幕暗影
    const lg = ctx.createLinearGradient(0, 0, 380, 0);
    lg.addColorStop(0, 'rgba(5,1,3,0.72)');
    lg.addColorStop(0.55, 'rgba(20,3,9,0.28)');
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, 380, H);
    const rg = ctx.createLinearGradient(W, 0, W - 380, 0);
    rg.addColorStop(0, 'rgba(5,1,3,0.72)');
    rg.addColorStop(0.55, 'rgba(20,3,9,0.28)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(W - 380, 0, 380, H);

    // 丝绒褶皱竖纹
    ctx.save();
    ctx.globalAlpha = 0.12;
    for (let x = 12; x < 300; x += 34) {
      const fold = ctx.createLinearGradient(x, 0, x + 28, 0);
      fold.addColorStop(0, 'rgba(0,0,0,0)');
      fold.addColorStop(0.5, 'rgba(0,0,0,0.85)');
      fold.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fold;
      ctx.fillRect(x, 0, 28, H);
      ctx.fillRect(W - x - 28, 0, 28, H);
    }
    ctx.restore();
  }

  function drawFireworkBurst(ctx, cx, cy, radius, colors, alpha, rays, rng) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < rays; i++) {
      const ang = (i / rays) * Math.PI * 2 + (rng() - 0.5) * 0.13;
      const dist = radius * (0.62 + rng() * 0.38);
      const col = colors[i % colors.length];
      const x1 = cx + Math.cos(ang) * radius * 0.14;
      const y1 = cy + Math.sin(ang) * radius * 0.14;
      const x2 = cx + Math.cos(ang) * dist;
      const y2 = cy + Math.sin(ang) * dist + radius * 0.12 * (dist / radius);
      ctx.strokeStyle = hexToRgba(col, alpha * (0.55 + rng() * 0.45));
      ctx.lineWidth = 2 + rng() * 2.6;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(cx + Math.cos(ang) * dist * 0.62, cy + Math.sin(ang) * dist * 0.62, x2, y2);
      ctx.stroke();
      ctx.fillStyle = hexToRgba(col, alpha * 0.95);
      ctx.beginPath();
      ctx.arc(x2, y2, 2.6 + rng() * 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 0.5);
    core.addColorStop(0, hexToRgba(colors[0], alpha * 0.55));
    core.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawCrown(ctx, cx, cy, s, cfg) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);

    // 背后光晕
    let glow = ctx.createRadialGradient(0, -72, 10, 0, -72, 200);
    glow.addColorStop(0, hexToRgba(cfg.crownGrad[0], 0.42));
    glow.addColorStop(0.45, hexToRgba(cfg.crownGrad[1], 0.18));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -72, 200, 0, Math.PI * 2);
    ctx.fill();

    // 皇冠主体
    ctx.beginPath();
    ctx.moveTo(-108, -24);
    ctx.quadraticCurveTo(-118, -68, -112, -114);
    ctx.quadraticCurveTo(-94, -74, -68, -58);
    ctx.quadraticCurveTo(-74, -108, -52, -144);
    ctx.quadraticCurveTo(-40, -86, -16, -64);
    ctx.quadraticCurveTo(-18, -126, 0, -174);
    ctx.quadraticCurveTo(18, -126, 16, -64);
    ctx.quadraticCurveTo(40, -86, 52, -144);
    ctx.quadraticCurveTo(74, -108, 68, -58);
    ctx.quadraticCurveTo(94, -74, 112, -114);
    ctx.quadraticCurveTo(118, -68, 108, -24);
    ctx.closePath();
    const cg = ctx.createLinearGradient(-100, -170, 110, 10);
    cg.addColorStop(0, cfg.crownGrad[0]);
    cg.addColorStop(0.34, cfg.crownGrad[1]);
    cg.addColorStop(0.72, cfg.crownGrad[2]);
    cg.addColorStop(1, cfg.crownGrad[3]);
    ctx.fillStyle = cg;
    ctx.shadowColor = hexToRgba(cfg.crownGrad[1], 0.55);
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 8;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = cfg.crownStroke;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // 主体内高光
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = hexToRgba(cfg.crownGrad[0], 0.85);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-92, -42);
    ctx.quadraticCurveTo(-98, -70, -98, -92);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-56, -60);
    ctx.quadraticCurveTo(-58, -94, -48, -118);
    ctx.stroke();
    ctx.restore();

    // 底座环带
    roundRectPath(ctx, -108, -30, 216, 48, 14);
    const bg = ctx.createLinearGradient(0, -30, 0, 18);
    bg.addColorStop(0, cfg.crownGrad[0]);
    bg.addColorStop(0.45, cfg.crownGrad[1]);
    bg.addColorStop(1, cfg.crownGrad[3]);
    ctx.fillStyle = bg;
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 6;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = cfg.crownStroke;
    ctx.lineWidth = 2;
    ctx.stroke();
    roundRectPath(ctx, -96, -23, 192, 34, 9);
    ctx.strokeStyle = hexToRgba(cfg.crownGrad[3], 0.55);
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 环带宝石
    const gemPos = [-72, -36, 0, 36, 72];
    gemPos.forEach(function (gx, i) {
      const isCenter = i === 2;
      const r = isCenter ? 12 : 7;
      ctx.save();
      ctx.shadowColor = cfg.gemGlow;
      ctx.shadowBlur = isCenter ? 18 : 10;
      ctx.fillStyle = cfg.gem;
      ctx.beginPath();
      ctx.ellipse(gx, -6, r, r, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = cfg.gemHi;
      ctx.beginPath();
      ctx.arc(gx - r * 0.28, -6 - r * 0.28, r * 0.3, 0, Math.PI * 2);
      ctx.fill();
    });

    // 尖顶珍珠
    const pearls = [
      [-112, -117, 10],
      [-52, -147, 10],
      [0, -179, 14],
      [52, -147, 10],
      [112, -117, 10]
    ];
    pearls.forEach(function (p) {
      ctx.save();
      const pg = ctx.createRadialGradient(p[0] - p[2] * 0.3, p[1] - p[2] * 0.35, 1, p[0], p[1], p[2]);
      pg.addColorStop(0, '#ffffff');
      pg.addColorStop(0.4, cfg.crownGrad[0]);
      pg.addColorStop(1, cfg.crownGrad[2]);
      ctx.fillStyle = pg;
      ctx.shadowColor = hexToRgba(cfg.crownGrad[0], 0.8);
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(p[0], p[1], p[2], 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // 中心主宝石
    ctx.save();
    const gy = -86;
    ctx.shadowColor = cfg.gemGlow;
    ctx.shadowBlur = 24;
    ctx.fillStyle = cfg.gem;
    ctx.beginPath();
    ctx.moveTo(0, gy - 20);
    ctx.quadraticCurveTo(13, gy - 4, 0, gy + 20);
    ctx.quadraticCurveTo(-13, gy - 4, 0, gy - 20);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = hexToRgba('#ffffff', 0.65);
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = cfg.gemHi;
    ctx.beginPath();
    ctx.ellipse(-3.5, gy - 6, 2.6, 4.2, -0.3, 0, Math.PI * 2);
    ctx.fill();

    // 底部投影
    const shadow = ctx.createRadialGradient(0, 26, 4, 0, 26, 118);
    shadow.addColorStop(0, 'rgba(0,0,0,0.4)');
    shadow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.ellipse(0, 26, 120, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawBorderAndOrnaments(ctx, cfg) {
    const W = 1600, H = 2400;
    const m = 64;
    ctx.save();
    roundRectPath(ctx, m, m, W - m * 2, H - m * 2, 44);
    ctx.strokeStyle = cfg.line;
    ctx.lineWidth = 4;
    ctx.stroke();
    roundRectPath(ctx, m + 18, m + 18, W - (m + 18) * 2, H - (m + 18) * 2, 32);
    ctx.strokeStyle = cfg.lineSoft;
    ctx.lineWidth = 2;
    ctx.stroke();

    // 四角纹饰
    const corners = [
      { x: m + 34, y: m + 34, sx: 1, sy: 1 },
      { x: W - m - 34, y: m + 34, sx: -1, sy: 1 },
      { x: m + 34, y: H - m - 34, sx: 1, sy: -1 },
      { x: W - m - 34, y: H - m - 34, sx: -1, sy: -1 }
    ];
    corners.forEach(function (c) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(c.sx, c.sy);
      ctx.strokeStyle = cfg.line;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 66);
      ctx.lineTo(0, 20);
      ctx.quadraticCurveTo(0, 0, 20, 0);
      ctx.lineTo(66, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(14, 46);
      ctx.lineTo(14, 26);
      ctx.quadraticCurveTo(14, 14, 26, 14);
      ctx.lineTo(46, 14);
      ctx.strokeStyle = cfg.lineSoft;
      ctx.lineWidth = 2;
      ctx.stroke();
      diamond(ctx, 76, 0, 5, cfg.line);
      diamond(ctx, 0, 76, 5, cfg.line);
      ctx.restore();
    });
    ctx.restore();
  }

  function drawParticles(ctx, cfg, rng) {
    const W = 1600, H = 2400;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 150; i++) {
      const x = 80 + rng() * (W - 160);
      const y = 80 + rng() * (H - 160);
      const r = 0.8 + rng() * 3.6;
      const col = cfg.particles[Math.floor(rng() * cfg.particles.length)];
      ctx.fillStyle = hexToRgba(col, 0.12 + rng() * 0.48);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // 少量十字星芒
    for (let i = 0; i < 14; i++) {
      const x = 110 + rng() * (W - 220);
      const y = 130 + rng() * (H - 260);
      const r = 8 + rng() * 14;
      ctx.strokeStyle = hexToRgba(cfg.particles[Math.floor(rng() * cfg.particles.length)], 0.28 + rng() * 0.35);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x - r, y);
      ctx.lineTo(x + r, y);
      ctx.moveTo(x, y - r);
      ctx.lineTo(x, y + r);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawDivider(ctx, y, width, cfg, centeredDiamond) {
    const W = 1600;
    ctx.save();
    const g = ctx.createLinearGradient(W / 2 - width / 2, 0, W / 2 + width / 2, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.2, cfg.line);
    g.addColorStop(0.8, cfg.line);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W / 2 - width / 2, y);
    ctx.lineTo(W / 2 + width / 2, y);
    ctx.stroke();
    if (centeredDiamond !== false) {
      ctx.fillStyle = cfg.bgMid;
      ctx.fillRect(W / 2 - 20, y - 10, 40, 20);
      diamond(ctx, W / 2, y, 9, cfg.accentStrong);
      diamond(ctx, W / 2 - 28, y, 4, cfg.accent);
      diamond(ctx, W / 2 + 28, y, 4, cfg.accent);
    }
    ctx.restore();
  }

  function drawMedallion(ctx, cx, cy, r, cfg, eventYear) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = cfg.line;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = cfg.lineSoft;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, r - 12, 0, Math.PI * 2);
    ctx.stroke();
    // 小星点装饰
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ctx.fillStyle = hexToRgba(cfg.accent, i % 2 ? 0.55 : 0.35);
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (r - 6), Math.sin(a) * (r - 6), i % 6 === 0 ? 4 : 2, 0, Math.PI * 2);
      ctx.fill();
    }
    // 中心四角星
    ctx.fillStyle = cfg.accent;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const rr = i % 2 === 0 ? 20 : 6;
      const x = Math.cos(a) * rr;
      const y = Math.sin(a) * rr - 30;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    const grad = ctx.createLinearGradient(0, -20, 0, 34);
    grad.addColorStop(0, cfg.titleGrad[0]);
    grad.addColorStop(0.55, cfg.titleGrad[1]);
    grad.addColorStop(1, cfg.titleGrad[2]);
    drawText(ctx, String(eventYear || '2027'), 0, 20, {
      size: 46, weight: 700, family: SERIF, fill: grad,
      shadowColor: hexToRgba(cfg.accent, 0.4), shadowBlur: 14
    });
    drawText(ctx, 'ANNUAL', 0, 56, {
      size: 15, weight: 600, family: SANS, fill: cfg.dim, letterSpacing: 6
    });
    ctx.restore();
  }

  /* ============ 电子喜报 ============ */

  E.generatePosterCanvas = function (opts) {
    const record = opts.record;
    const prize = opts.prize || { name: record.prizeName || '荣誉奖项', kind: 'normal' };
    const state = opts.state || {};
    const themeKey = opts.theme === 'aurora' ? 'aurora' : 'red';
    const cfg = THEMES[themeKey];
    const W = 1600, H = 2400;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('当前浏览器不支持 Canvas 2D，无法生成喜报');

    const seed = U.hashString((record.employee.name || '') + '|' + (prize.name || '') + '|' + themeKey + '|2027');
    const rng = U.mulberry32(seed || 2027);

    // 1. 背景
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, cfg.bgTop);
    bg.addColorStop(0.42, cfg.bgMid);
    bg.addColorStop(1, cfg.bgBottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    if (themeKey === 'aurora') drawAuroraBackdrop(ctx, cfg, rng);
    else drawSilkBackdrop(ctx, cfg);

    let glow = ctx.createRadialGradient(W / 2, 640, 20, W / 2, 640, 760);
    glow.addColorStop(0, cfg.glowCenter);
    glow.addColorStop(0.6, hexToRgba(cfg.accent, 0.07));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, 1500);

    // 2. 背景烟花
    const fc = [cfg.fireworkA, cfg.fireworkB, cfg.accent, cfg.text];
    drawFireworkBurst(ctx, 235, 470, 230, fc, themeKey === 'red' ? 0.42 : 0.36, 40, rng);
    drawFireworkBurst(ctx, 1370, 415, 205, fc, themeKey === 'red' ? 0.38 : 0.34, 38, rng);
    drawFireworkBurst(ctx, 178, 1960, 170, fc, 0.3, 32, rng);
    drawFireworkBurst(ctx, 1420, 1910, 180, fc, 0.32, 34, rng);

    // 3. 星尘
    drawParticles(ctx, cfg, rng);

    // 4. 边框
    drawBorderAndOrnaments(ctx, cfg);

    // 5. 顶部标题
    const eventName = String(state.eventTitle || '2027 公司年会').replace(/抽奖$/, '') || '2027 公司年会';
    const yearMatch = /(\d{4})/.exec(eventName);
    const heroFallback = String((window.LOTTERY_CONFIG && window.LOTTERY_CONFIG.heroText) || '2027').trim().slice(0, 4) || '2027';
    const eventYear = yearMatch ? yearMatch[1] : heroFallback;
    const enSub = String(state.eventEnSub || (eventYear + ' · ANNUAL CEREMONY'));
    const cnSub = String(state.eventCnSub || '荣耀之夜 · 幸运加冕');
    const cnSubSpaced = cnSub.indexOf('  ') >= 0 ? cnSub : Array.from(cnSub).join(' ');

    drawText(ctx, enSub, W / 2, 166, {
      size: 28, weight: 600, family: SANS, fill: cfg.accent, letterSpacing: 8, alpha: 0.9
    });
    const evTitleSize = fitSize(ctx, eventName, 1280, 64, 42, 700, SERIF);
    drawText(ctx, eventName, W / 2, 248, {
      size: evTitleSize, weight: 700, family: SERIF, fill: cfg.text, letterSpacing: 6,
      shadowColor: 'rgba(0,0,0,0.45)', shadowBlur: 18, shadowOffsetY: 4
    });
    const subY = 312;
    drawText(ctx, cnSubSpaced, W / 2, subY, {
      size: 27, weight: 500, family: SANS, fill: cfg.dim, letterSpacing: 5
    });
    ctx.save();
    ctx.strokeStyle = cfg.lineSoft;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(430, subY); ctx.lineTo(585, subY);
    ctx.moveTo(1015, subY); ctx.lineTo(1170, subY);
    ctx.stroke();
    diamond(ctx, 610, subY, 5, cfg.accent);
    diamond(ctx, 990, subY, 5, cfg.accent);
    ctx.restore();

    // 6. 王冠
    drawCrown(ctx, W / 2, 652, 1.66, cfg);

    // 7. 奖项
    drawText(ctx, '恭  贺', W / 2, 756, {
      size: 34, weight: 600, family: SERIF, fill: cfg.accent, letterSpacing: 12
    });
    const prizeName = prize.name || record.prizeName || '荣誉奖项';
    const prizeSize = fitSize(ctx, prizeName, 880, 126, 78, 800, SERIF);
    const prizeGrad = verticalGradient(ctx, 874 - prizeSize * 0.55, 874 + prizeSize * 0.55, cfg.titleGrad);
    drawText(ctx, prizeName, W / 2, 874, {
      size: prizeSize, weight: 800, family: SERIF, fill: prizeGrad,
      shadowColor: hexToRgba(cfg.accent, 0.5), shadowBlur: 30, shadowOffsetY: 6
    });
    // 奖项两侧饰线
    ctx.save();
    ctx.strokeStyle = cfg.line;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(170, 884); ctx.lineTo(470, 884);
    ctx.moveTo(1130, 884); ctx.lineTo(1430, 884);
    ctx.stroke();
    diamond(ctx, 495, 884, 7, cfg.accentStrong);
    diamond(ctx, 1105, 884, 7, cfg.accentStrong);
    diamond(ctx, 520, 884, 4, cfg.accent);
    diamond(ctx, 1080, 884, 4, cfg.accent);
    ctx.restore();

    // 8. 姓名牌面板
    const px = 150, py = 990, pw = 1300, ph = 500;
    ctx.save();
    roundRectPath(ctx, px, py, pw, ph, 30);
    const pg = ctx.createLinearGradient(px, py, px, py + ph);
    pg.addColorStop(0, 'rgba(255,255,255,0.075)');
    pg.addColorStop(0.5, cfg.panelFill);
    pg.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = pg;
    ctx.fill();
    ctx.strokeStyle = cfg.panelBorder;
    ctx.lineWidth = 2;
    ctx.stroke();
    roundRectPath(ctx, px + 16, py + 16, pw - 32, ph - 32, 22);
    ctx.strokeStyle = cfg.lineSoft;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    // 姓名
    const name = record.employee.name || '获奖者';
    const nameSize = fitSize(ctx, name, 1150, 206, 92, 800, SERIF);
    const nameY = 1166;
    ctx.save();
    // 姓名背后柔光
    const ng = ctx.createRadialGradient(W / 2, nameY, 20, W / 2, nameY, 520);
    ng.addColorStop(0, hexToRgba(cfg.accent, 0.2));
    ng.addColorStop(0.6, hexToRgba(cfg.accent, 0.05));
    ng.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ng;
    ctx.fillRect(200, nameY - 190, 1200, 380);
    ctx.restore();
    const nameGrad = verticalGradient(ctx, nameY - nameSize * 0.48, nameY + nameSize * 0.55, cfg.nameGrad);
    drawText(ctx, name, W / 2, nameY, {
      size: nameSize, weight: 800, family: SERIF, fill: nameGrad,
      shadowColor: 'rgba(0,0,0,0.55)', shadowBlur: 20, shadowOffsetY: 7
    });
    drawText(ctx, name, W / 2, nameY, {
      size: nameSize, weight: 800, family: SERIF, fill: nameGrad,
      alpha: 0.72, shadowColor: hexToRgba(cfg.accent, 0.45), shadowBlur: 34
    });

    // 分隔线
    drawDivider(ctx, 1282, 700, cfg, true);

    // 部门与工号
    const deptText = '· ' + (record.employee.dept || '未填部门') + ' ·';
    const deptSize = fitSize(ctx, deptText, 1040, 58, 34, 600, SANS);
    drawText(ctx, deptText, W / 2, 1352, {
      size: deptSize, weight: 600, family: SANS, fill: cfg.accentStrong, letterSpacing: 4,
      shadowColor: 'rgba(0,0,0,0.4)', shadowBlur: 10, shadowOffsetY: 3
    });
    if (record.employee.id) {
      drawText(ctx, '工号  ' + record.employee.id, W / 2, 1422, {
        size: 29, weight: 500, family: SANS, fill: cfg.dim, letterSpacing: 3
      });
    }

    // 9. 贺词
    drawText(ctx, '谨此恭贺 · 共享荣耀时刻', W / 2, 1606, {
      size: 38, weight: 600, family: SERIF, fill: cfg.accent, letterSpacing: 5
    });
    drawText(ctx, cfg.slogan1, W / 2, 1678, {
      size: 30, weight: 500, family: SANS, fill: cfg.dim, letterSpacing: 3
    });
    drawText(ctx, cfg.slogan2, W / 2, 1730, {
      size: 27, weight: 500, family: SANS, fill: cfg.dim, letterSpacing: 2, alpha: 0.82
    });

    // 10. 徽章、日期与页脚
    drawMedallion(ctx, W / 2, 1962, 86, cfg, eventYear);
    const footText = eventName + '  ·  ' + U.formatDateCN(record.timestamp);
    const footSize = fitSize(ctx, footText, 1260, 34, 24, 600, SERIF);
    drawText(ctx, footText, W / 2, 2138, {
      size: footSize, weight: 600, family: SERIF, fill: cfg.accent, letterSpacing: 4
    });
    drawText(ctx, '荣 耀 加 冕   ·   感 恩 同 行', W / 2, 2206, {
      size: 26, weight: 500, family: SANS, fill: cfg.dim, letterSpacing: 6, alpha: 0.85
    });

    // 11. 暗角收束
    const vg = ctx.createRadialGradient(W / 2, H / 2, 560, W / 2, H / 2, 1420);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(0.75, 'rgba(0,0,0,0.12)');
    vg.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    // 12. 前景金尘/星点
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 34; i++) {
      const x = 80 + rng() * (W - 160);
      const y = 120 + rng() * (H - 240);
      const r = 1.4 + rng() * 3.2;
      ctx.fillStyle = hexToRgba(cfg.particles[Math.floor(rng() * cfg.particles.length)], 0.2 + rng() * 0.5);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    return canvas;
  };

  E.canvasToBlob = function (canvas) {
    return new Promise(function (resolve, reject) {
      if (canvas.toBlob) {
        canvas.toBlob(function (blob) {
          if (blob) resolve(blob);
          else reject(new Error('喜报图片生成失败'));
        }, 'image/png');
      } else {
        try {
          const dataUrl = canvas.toDataURL('image/png');
          const bin = atob(dataUrl.split(',')[1]);
          const arr = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          resolve(new Blob([arr], { type: 'image/png' }));
        } catch (e) {
          reject(e);
        }
      }
    });
  };

  function safeFilename(s) {
    return String(s || '').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 28) || '获奖者';
  }

  E.getPosterFilename = function (record, prize, state) {
    const pName = prize ? prize.name : (record.prizeName || '奖项');
    const rawEv = (state && state.eventTitle) || (window.LOTTERY_CONFIG && window.LOTTERY_CONFIG.eventTitle) || '2027年会';
    const evPrefix = safeFilename(String(rawEv).replace(/抽奖$/, '')) || '2027年会';
    return evPrefix + '喜报_' + safeFilename(record.employee.name) + '_' + safeFilename(pName) + '.png';
  };

  E.exportPoster = async function (opts) {
    const canvas = E.generatePosterCanvas(opts);
    const blob = await E.canvasToBlob(canvas);
    const filename = E.getPosterFilename(opts.record, opts.prize, opts.state);
    U.downloadBlob(blob, filename);
    return { blob: blob, filename: filename, canvas: canvas };
  };

  /* ============ 中奖名单 CSV ============ */

  function csvCell(value) {
    const s = value == null ? '' : String(value);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  E.buildCSV = function (state) {
    const prizeMap = {};
    const prizeIndex = {};
    (state.prizes || []).forEach(function (p, i) {
      prizeMap[p.id] = p;
      prizeIndex[p.id] = i;
    });
    const valid = (state.winners || []).filter(function (w) { return w.status === 'valid'; });
    valid.sort(function (a, b) {
      const pa = prizeMap[a.prizeId];
      const pb = prizeMap[b.prizeId];
      const oa = pa ? pa.order : 999;
      const ob = pb ? pb.order : 999;
      if (oa !== ob) return oa - ob;
      return (a.seq || 0) - (b.seq || 0);
    });
    const lines = [['序号', '奖项', '工号', '姓名', '部门', '司龄', '状态', '抽取时间', '备注'].map(csvCell).join(',')];
    valid.forEach(function (w, idx) {
      const prize = prizeMap[w.prizeId];
      let note = '';
      if (w.refill) {
        note = '顶替 ' + (w.replacesName || '原中奖人');
        if (prize && prize.kind === 'temp') note += '（临时加奖）';
      } else if (prize && prize.kind === 'temp') {
        note = '临时加奖';
      }
      const row = [
        idx + 1,
        w.prizeName || (prize ? prize.name : ''),
        w.employee.id || '',
        w.employee.name || '',
        w.employee.dept || '',
        w.employee.tenure || '',
        w.refill ? '补抽' : '正常',
        U.formatTime(w.timestamp),
        note
      ];
      lines.push(row.map(csvCell).join(','));
    });
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  };

  E.exportCSV = function (state) {
    const valid = (state.winners || []).filter(function (w) { return w.status === 'valid'; });
    if (!valid.length) return null;
    const csv = E.buildCSV(state);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const rawEv = (state && state.eventTitle) || (window.LOTTERY_CONFIG && window.LOTTERY_CONFIG.eventTitle) || '2027年会';
    const evPrefix = safeFilename(String(rawEv).replace(/抽奖$/, '')) || '2027年会';
    const filename = evPrefix + '中奖名单_' + U.formatFileStamp(new Date()) + '.csv';
    U.downloadBlob(blob, filename);
    return { csv: csv, filename: filename, blob: blob, count: valid.length };
  };

  window.LotteryExporter = E;
})();
