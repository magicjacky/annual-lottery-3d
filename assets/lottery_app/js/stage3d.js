/* 2027 年会抽奖大屏 · Three.js r170 3D 舞台（经典脚本，无模块依赖）
 * - 盛世红金 / 深空极光双主题
 * - 4 种阵型变形（2027 立体字阵 / 双螺旋塔 / 荣誉环 / 星云球）
 * - 200 张双面 3D 铭牌（正面姓名部门，背面纹章）
 * - 揭晓：三等奖阶梯矩阵、二等奖盲盒翻转、一/特等奖暗场聚光 + 王冠冲屏 + 烟花瀑布、补抽聚光
 */
(function () {
  'use strict';

  const T = window.THREE;
  const U = window.LotteryUtils;
  const FX = window.LotteryFX;

  if (!T) throw new Error('Three.js 未加载（lib/three.min.js）');

  const FONT = '"Microsoft YaHei","PingFang SC","Noto Sans SC","Heiti SC",sans-serif';
  const SERIF = '"STZhongsong","华文中宋","SimSun","Songti SC",serif';

  const CARD_W = 1.0;
  const CARD_H = 0.5;
  const CARD_T = 0.07;
  const GOLDEN = Math.PI * (3 - Math.sqrt(5));
  const AXIS_X = new T.Vector3(1, 0, 0);
  const AXIS_Y = new T.Vector3(0, 1, 0);
  const AXIS_Z = new T.Vector3(0, 0, 1);

  const THEMES = {
    red: {
      key: 'red',
      rim: 0xd3a04c,
      rimEmissive: 0x3a210a,
      rimSpec: 0xffe7b8,
      cardBgTop: '#541120',
      cardBgMid: '#360a15',
      cardBgBottom: '#1b040a',
      cardSheen: 'rgba(255,208,142,0.18)',
      cardStreakA: 'rgba(255,220,160,0.045)',
      cardStreakB: 'rgba(0,0,0,0.05)',
      cardGlowSoft: 'rgba(255,178,92,0.20)',
      cardBorder: '#ecc685',
      cardBorderSoft: 'rgba(236,198,133,0.42)',
      name: '#fff4e0',
      nameGlow: 'rgba(255,186,92,0.45)',
      dept: '#f2cc92',
      cardOrnament: 'rgba(240,200,138,0.62)',
      backBgTop: '#3f0c17',
      backBgBottom: '#170309',
      backBorder: '#ddb26a',
      backBorderSoft: 'rgba(221,178,106,0.4)',
      backEmblem: '#f5d596',
      backEmblemSoft: 'rgba(245,213,150,0.32)',
      backLine: 'rgba(245,213,150,0.16)',
      hemiSky: 0xffd7ad,
      hemiGround: 0x24050a,
      hemiInt: 1.25,
      ambient: 0xffb680,
      ambientInt: 0.55,
      dir: 0xffe4bc,
      dirInt: 1.7,
      pointA: 0xffb45e,
      pointB: 0xff6d6d,
      pointInt: 32,
      dustA: [1.0, 0.8, 0.48],
      dustB: [1.0, 0.93, 0.78],
      trailCols: [[1, 0.84, 0.5], [1, 0.7, 0.32], [1, 0.94, 0.78], [0.95, 0.42, 0.44]],
      fireCols: [[1, 0.85, 0.52], [1, 0.72, 0.38], [1, 0.96, 0.8], [1, 0.56, 0.52], [0.93, 0.28, 0.36]],
      ribbons: [
        [1.0, 0.78, 0.42, 0.17],
        [0.9, 0.24, 0.28, 0.13],
        [1.0, 0.92, 0.7, 0.11]
      ],
      glowMain: 0xffb768,
      glowMainOp: 0.46,
      glowSide: 0xff786c,
      glowSideOp: 0.26,
      beam: 0xffd9a0,
      ring: 0xffd58c,
      core: 0xffc26a,
      crownMain: 0xf4c770,
      crownDark: 0xb8782c,
      crownSpec: 0xfff4d2,
      crownEmissive: 0x4a2a08,
      gem: 0xff3b55,
      gemEmissive: 0xa31027,
      darkDim: 0.78
    },
    aurora: {
      key: 'aurora',
      rim: 0xaecbe8,
      rimEmissive: 0x152a42,
      rimSpec: 0xeaf7ff,
      cardBgTop: '#1b3a66',
      cardBgMid: '#12284a',
      cardBgBottom: '#081326',
      cardSheen: 'rgba(160,236,255,0.20)',
      cardStreakA: 'rgba(190,240,255,0.05)',
      cardStreakB: 'rgba(0,0,0,0.06)',
      cardGlowSoft: 'rgba(96,220,255,0.20)',
      cardBorder: '#9ce8f7',
      cardBorderSoft: 'rgba(156,232,247,0.40)',
      name: '#f4fcff',
      nameGlow: 'rgba(110,224,255,0.45)',
      dept: '#a6e0f2',
      cardOrnament: 'rgba(160,232,247,0.62)',
      backBgTop: '#14305a',
      backBgBottom: '#071224',
      backBorder: '#93dff2',
      backBorderSoft: 'rgba(147,223,242,0.38)',
      backEmblem: '#d2f5ff',
      backEmblemSoft: 'rgba(210,245,255,0.32)',
      backLine: 'rgba(190,244,255,0.15)',
      hemiSky: 0xa9ecff,
      hemiGround: 0x050a1c,
      hemiInt: 1.2,
      ambient: 0x6f90c8,
      ambientInt: 0.6,
      dir: 0xc4f1ff,
      dirInt: 1.55,
      pointA: 0x6fe8e0,
      pointB: 0xa78bff,
      pointInt: 32,
      dustA: [0.55, 0.95, 1.0],
      dustB: [0.72, 0.62, 1.0],
      trailCols: [[0.55, 0.95, 0.94], [0.5, 0.82, 1.0], [0.7, 0.62, 1.0], [0.9, 0.97, 1.0]],
      fireCols: [[0.55, 0.95, 0.94], [0.75, 0.66, 1.0], [0.85, 0.97, 1.0], [0.45, 0.85, 1.0], [0.96, 0.96, 1.0]],
      ribbons: [
        [0.42, 0.96, 0.9, 0.3],
        [0.48, 0.62, 1.0, 0.26],
        [0.68, 0.46, 1.0, 0.24]
      ],
      glowMain: 0x68d8ff,
      glowMainOp: 0.4,
      glowSide: 0x9b7dff,
      glowSideOp: 0.28,
      beam: 0xc4f0ff,
      ring: 0x9fefff,
      core: 0x8fe6ff,
      crownMain: 0xe9f4ff,
      crownDark: 0x8ea9cf,
      crownSpec: 0xffffff,
      crownEmissive: 0x1e324e,
      gem: 0xb79dff,
      gemEmissive: 0x6a4cf0,
      darkDim: 0.8
    }
  };

  /* ================= 画布绘制 ================= */

  function roundRect(ctx, x, y, w, h, r) {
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

  function diamondPath(ctx, cx, cy, r) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
  }

  function fitNameLines(ctx, name, maxW) {
    const text = String(name || '员工');
    let size = 132;
    ctx.font = '800 ' + size + 'px ' + FONT;
    if (ctx.measureText(text).width <= maxW) return { lines: [text], size: size };
    while (size > 76) {
      size -= 4;
      ctx.font = '800 ' + size + 'px ' + FONT;
      if (ctx.measureText(text).width <= maxW) return { lines: [text], size: size };
    }
    // 单行缩到最小仍放不下 → 两行，不截断
    const chars = Array.from(text);
    const mid = Math.ceil(chars.length / 2);
    const l1 = chars.slice(0, mid).join('');
    const l2 = chars.slice(mid).join('');
    let s2 = Math.min(size, 88);
    while (s2 > 38) {
      ctx.font = '800 ' + s2 + 'px ' + FONT;
      if (Math.max(ctx.measureText(l1).width, ctx.measureText(l2).width) <= maxW) break;
      s2 -= 4;
    }
    return { lines: [l1, l2], size: s2 };
  }

  function drawCardFront(canvas, emp, th) {
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(w / 512, 0, 0, h / 256, 0, 0);
    ctx.clearRect(0, 0, 512, 256);

    // 牌面底
    roundRect(ctx, 5, 5, 502, 246, 26);
    ctx.save();
    ctx.clip();
    const bg = ctx.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0, th.cardBgTop);
    bg.addColorStop(0.55, th.cardBgMid);
    bg.addColorStop(1, th.cardBgBottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 256);

    const sheen = ctx.createLinearGradient(0, 0, 512, 256);
    sheen.addColorStop(0, th.cardSheen);
    sheen.addColorStop(0.36, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.68, 'rgba(255,255,255,0.04)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, 512, 256);

    // 金属拉丝
    for (let i = 0; i < 28; i++) {
      ctx.fillStyle = i % 2 ? th.cardStreakA : th.cardStreakB;
      ctx.fillRect(0, 6 + i * 9, 512, 1.1);
    }

    // 底部柔光
    const glow = ctx.createRadialGradient(256, 224, 8, 256, 224, 280);
    glow.addColorStop(0, th.cardGlowSoft);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 100, 512, 156);

    // 两侧细光带
    const sideL = ctx.createLinearGradient(0, 0, 60, 0);
    sideL.addColorStop(0, th.cardSheen);
    sideL.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sideL;
    ctx.fillRect(0, 20, 60, 216);
    const sideR = ctx.createLinearGradient(512, 0, 452, 0);
    sideR.addColorStop(0, th.cardSheen);
    sideR.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sideR;
    ctx.fillRect(452, 20, 60, 216);
    ctx.restore();

    // 双层描边
    roundRect(ctx, 5, 5, 502, 246, 26);
    ctx.strokeStyle = th.cardBorder;
    ctx.lineWidth = 3.2;
    ctx.stroke();
    roundRect(ctx, 15, 15, 482, 226, 18);
    ctx.strokeStyle = th.cardBorderSoft;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 四角小饰
    ctx.fillStyle = th.cardOrnament;
    diamondPath(ctx, 32, 32, 4.5);
    ctx.fill();
    diamondPath(ctx, 480, 32, 4.5);
    ctx.fill();
    diamondPath(ctx, 32, 224, 4.5);
    ctx.fill();
    diamondPath(ctx, 480, 224, 4.5);
    ctx.fill();

    // 姓名（1-2 行自适应）
    const layout = fitNameLines(ctx, emp.name, 420);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 ' + layout.size + 'px ' + FONT;
    let nameYs;
    if (layout.lines.length === 1) {
      nameYs = [106];
    } else {
      const gap = layout.size * 1.06;
      nameYs = [108 - gap * 0.48, 108 + gap * 0.52];
    }
    for (let li = 0; li < layout.lines.length; li++) {
      const txt = layout.lines[li];
      ctx.save();
      ctx.shadowColor = th.nameGlow;
      ctx.shadowBlur = 18;
      ctx.fillStyle = th.name;
      ctx.fillText(txt, 256, nameYs[li]);
      ctx.restore();
      ctx.fillStyle = th.name;
      ctx.fillText(txt, 256, nameYs[li]);
    }

    // 分隔线
    const divY = layout.lines.length === 1 ? 162 : 174;
    const lineGrad = ctx.createLinearGradient(186, 0, 326, 0);
    lineGrad.addColorStop(0, 'rgba(0,0,0,0)');
    lineGrad.addColorStop(0.5, th.cardOrnament);
    lineGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(186, divY);
    ctx.lineTo(326, divY);
    ctx.stroke();
    ctx.fillStyle = th.cardOrnament;
    diamondPath(ctx, 256, divY, 4.2);
    ctx.fill();

    // 部门
    let dept = String(emp.dept || '未填部门');
    if (dept.length > 14) dept = dept.slice(0, 13) + '…';
    let ds = 40;
    ctx.font = '600 ' + ds + 'px ' + FONT;
    while (ds > 26 && ctx.measureText(dept).width > 380) {
      ds -= 2;
      ctx.font = '600 ' + ds + 'px ' + FONT;
    }
    ctx.fillStyle = th.dept;
    ctx.globalAlpha = 0.96;
    ctx.fillText(dept, 256, layout.lines.length === 1 ? 200 : 208);
    ctx.globalAlpha = 1;

    canvas._drawnKey = th.key + '|' + emp.name + '|' + emp.dept;
  }

  function drawCardBack(canvas, th) {
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(w / 512, 0, 0, h / 256, 0, 0);
    ctx.clearRect(0, 0, 512, 256);

    roundRect(ctx, 5, 5, 502, 246, 26);
    ctx.save();
    ctx.clip();
    const bg = ctx.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0, th.backBgTop);
    bg.addColorStop(0.55, th.cardBgMid);
    bg.addColorStop(1, th.backBgBottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 256);

    // 压纹斜线
    ctx.strokeStyle = th.backLine;
    ctx.lineWidth = 1.4;
    for (let x = -260; x < 560; x += 26) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 180, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 180, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    const sheen = ctx.createLinearGradient(0, 0, 512, 256);
    sheen.addColorStop(0, th.cardSheen);
    sheen.addColorStop(0.4, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.72, 'rgba(255,255,255,0.05)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, 512, 256);
    ctx.restore();

    roundRect(ctx, 5, 5, 502, 246, 26);
    ctx.strokeStyle = th.backBorder;
    ctx.lineWidth = 3.2;
    ctx.stroke();
    roundRect(ctx, 15, 15, 482, 226, 18);
    ctx.strokeStyle = th.backBorderSoft;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 中央徽章
    const cx = 256;
    const cy = 124;
    let rad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 92);
    rad.addColorStop(0, th.cardGlowSoft);
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rad;
    ctx.beginPath();
    ctx.arc(cx, cy, 92, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = th.backBorder;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = th.backBorderSoft;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, 66, 0, Math.PI * 2);
    ctx.stroke();

    // 环上小点
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ctx.fillStyle = i % 3 === 0 ? th.backEmblem : th.backEmblemSoft;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 72, cy + Math.sin(a) * 72, i % 6 === 3 ? 3.2 : 1.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // 星芒
    ctx.fillStyle = th.backEmblem;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const rr = i % 2 === 0 ? 17 : 5.5;
      const px = cx + Math.cos(a) * rr;
      const py = cy - 22 + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    const backHero = String((window.LOTTERY_CONFIG && window.LOTTERY_CONFIG.heroText) || '2027').trim().slice(0, 6) || '2027';
    const backFontSize = backHero.length <= 4 ? 40 : (backHero.length === 5 ? 32 : 27);
    ctx.fillStyle = th.backEmblem;
    ctx.font = '700 ' + backFontSize + 'px ' + SERIF;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(backHero, cx, cy + 26);

    // 两侧饰线
    ctx.strokeStyle = th.backBorderSoft;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(48, cy);
    ctx.lineTo(148, cy);
    ctx.moveTo(364, cy);
    ctx.lineTo(464, cy);
    ctx.stroke();
    ctx.fillStyle = th.backBorder;
    diamondPath(ctx, 160, cy, 5);
    ctx.fill();
    diamondPath(ctx, 352, cy, 5);
    ctx.fill();
    diamondPath(ctx, 70, cy, 4);
    ctx.fill();
    diamondPath(ctx, 442, cy, 4);
    ctx.fill();

    // 四角小饰
    ctx.fillStyle = th.backBorderSoft;
    diamondPath(ctx, 30, 30, 4);
    ctx.fill();
    diamondPath(ctx, 482, 30, 4);
    ctx.fill();
    diamondPath(ctx, 30, 226, 4);
    ctx.fill();
    diamondPath(ctx, 482, 226, 4);
    ctx.fill();

    canvas._drawnKey = 'back|' + th.key;
  }

  function build2027LayoutHtml(count, rng) {
    // 逐字拉宽字距并保留清晰镂空通道，支持 2–6 字自定义立体字阵（默认 2027 保持像素一致）
    const heroRaw = String((window.LOTTERY_CONFIG && window.LOTTERY_CONFIG.heroText) || '2027').trim() || '2027';
    const chars = Array.from(heroRaw).slice(0, 6);
    const cw = 1120;
    const ch = 360;
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (heroRaw === '2027') {
      ctx.font = '800 286px "Microsoft YaHei","PingFang SC","Arial",sans-serif';
      const digits = ['2', '0', '2', '7'];
      const xs = [165, 425, 685, 945];
      for (let di = 0; di < digits.length; di++) {
        ctx.fillText(digits[di], xs[di], ch / 2 + 10);
      }
    } else {
      const hasCJK = /[\u4e00-\u9fff]/.test(heroRaw);
      const n = Math.max(1, chars.length);
      let fontSize = 280;
      if (hasCJK) {
        fontSize = n <= 2 ? 260 : (n === 3 ? 220 : (n === 4 ? 190 : 156));
      } else {
        fontSize = n <= 2 ? 300 : (n === 3 ? 290 : (n === 4 ? 276 : (n === 5 ? 228 : 192)));
      }
      ctx.font = '800 ' + fontSize + 'px "Microsoft YaHei","PingFang SC","Arial",sans-serif';
      const pad = n === 2 ? 355 : (n === 3 ? 235 : (n === 4 ? 165 : 120));
      const span = cw - pad * 2;
      for (let ci = 0; ci < n; ci++) {
        const xPos = n === 1 ? cw / 2 : (pad + (span * ci) / (n - 1));
        ctx.fillText(chars[ci], xPos, ch / 2 + 8);
      }
    }
    const data = ctx.getImageData(0, 0, cw, ch).data;
    const cell = 20;
    const buckets = {};
    const keys = [];
    let minX = cw, maxX = 0, minY = ch, maxY = 0;
    for (let y = 0; y < ch; y += 4) {
      for (let x = 0; x < cw; x += 4) {
        if (data[(y * cw + x) * 4 + 3] < 140) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        const k = Math.floor(x / cell) + ',' + Math.floor(y / cell);
        if (!buckets[k]) {
          buckets[k] = [];
          keys.push(k);
        }
        buckets[k].push([x, y]);
      }
    }
    for (let i = keys.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = keys[i];
      keys[i] = keys[j];
      keys[j] = t;
    }
    keys.forEach(function (k) {
      const arr = buckets[k];
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const t = arr[i];
        arr[i] = arr[j];
        arr[j] = t;
      }
    });
    const picked = [];
    let round = 0;
    while (picked.length < count) {
      let progressed = false;
      for (let ki = 0; ki < keys.length && picked.length < count; ki++) {
        const arr = buckets[keys[ki]];
        if (arr.length > round) {
          picked.push(arr[round]);
          progressed = true;
        }
      }
      round++;
      if (!progressed) {
        while (picked.length < count) {
          const p = picked[picked.length % Math.max(1, picked.length)] || [cw / 2, ch / 2];
          picked.push([p[0] + (rng() - 0.5) * 6, p[1] + (rng() - 0.5) * 6]);
        }
        break;
      }
    }
    const wRange = Math.max(1, maxX - minX);
    const hRange = Math.max(1, maxY - minY);
    const factor = Math.min(13.8 / wRange, 4.55 / hRange);
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;
    const pts = picked.map(function (p) {
      return {
        x: (p[0] - midX) * factor,
        y: (midY - p[1]) * factor + 0.14,
        px: p[0],
        py: p[1]
      };
    });
    pts.sort(function (a, b) { return a.x - b.x + (a.py - b.py) * 0.01; });
    return pts;
  }

  function makeRibbonMaterial() {
    return new T.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPhase: { value: 0 },
        uAmp: { value: 0.7 },
        uFreq: { value: 0.42 },
        uSpeed: { value: 0.55 },
        uColor: { value: new T.Color(0xffffff) },
        uOpacity: { value: 0.2 }
      },
      vertexShader: [
        'uniform float uTime;',
        'uniform float uPhase;',
        'uniform float uAmp;',
        'uniform float uFreq;',
        'uniform float uSpeed;',
        'varying vec2 vUv;',
        'void main() {',
        '  vUv = uv;',
        '  vec3 p = position;',
        '  float w1 = sin(p.x * uFreq + uTime * uSpeed + uPhase);',
        '  float w2 = sin(p.x * uFreq * 2.2 - uTime * uSpeed * 0.7 + uPhase * 1.7);',
        '  p.y += w1 * uAmp + w2 * uAmp * 0.32;',
        '  p.z += sin(p.x * uFreq * 0.6 + uTime * 0.4 + uPhase) * 0.7;',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uColor;',
        'uniform float uOpacity;',
        'uniform float uTime;',
        'varying vec2 vUv;',
        'void main() {',
        '  float ey = smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.7, vUv.y);',
        '  float ex = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);',
        '  float flow = 0.62 + 0.38 * sin(vUv.x * 20.0 - uTime * 0.85 + vUv.y * 4.0);',
        '  float a = ey * ex * flow * uOpacity;',
        '  gl_FragColor = vec4(uColor * a, a);',
        '}'
      ].join('\n'),
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      toneMapped: false
    });
  }

  /* ================= 舞台类 ================= */

  function LotteryStage3D(options) {
    options = options || {};
    this.canvas = options.canvas;
    this.onEvent = options.onEvent || function () {};

    this.themeKey = 'red';
    this.theme = THEMES.red;
    this.formation = '2027';
    this.mode = 'idle';
    this.time = 0;
    this.frame = 0;
    this.dim = 0;
    this.dimTarget = 0;
    this.lowPerf = false;
    this._perfAcc = 0;
    this._perfFrames = 0;
    this._slowStreak = 0;

    this.cards = {};
    this.cardList = [];
    this.activeKeys = {};
    this.activeOrder = [];
    this.layout = [];
    this.layoutKey = '';
    this.morphClock = 0;
    this.morphCards = [];
    this.spinClock = 0;
    this.cloudBaseScale = 0.72;
    this.reveal = null;
    this.resultFx = null;
    this.shakeT = 0;
    this.shakeDur = 0.6;
    this.shakeAmp = 0;

    this.camState = { w: 13.0, h: 6.4, lx: 0, ly: 0.08 };
    this.camGoal = { w: 13.0, h: 6.4, lx: 0, ly: 0.08 };

    this._initRenderer();
    this._initScene();
    this._initCrown();
    this._initBackdrop();
    this._bindResize();
    this._last = performance.now();
    this._tick = this._tick.bind(this);
    requestAnimationFrame(this._tick);
  }

  LotteryStage3D.prototype._emit = function (type, data) {
    try {
      this.onEvent(type, data || {});
    } catch (e) {}
  };

  LotteryStage3D.prototype._initRenderer = function () {
    const renderer = new T.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    this.renderer = renderer;
    this.maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4);

    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(40, 16 / 9, 0.1, 120);
    this.camera.position.set(0, 0.1, 11);
    this.camera.lookAt(0, 0.05, 0);
    this._dummy = new T.Object3D();
    this._eu = new T.Euler();
    this._tq = new T.Quaternion();
    this._tp = new T.Vector3();

    this.scene.add(new T.AmbientLight(0xffffff, 0.5));
    this.ambientLight = this.scene.children[this.scene.children.length - 1];
    this.hemiLight = new T.HemisphereLight(0xffffff, 0x111111, 1.1);
    this.scene.add(this.hemiLight);
    this.dirLight = new T.DirectionalLight(0xffffff, 1.5);
    this.dirLight.position.set(5, 7, 9);
    this.scene.add(this.dirLight);
    this.pointA = new T.PointLight(0xffffff, 30, 40, 1.5);
    this.pointA.position.set(-6, 3, 5);
    this.scene.add(this.pointA);
    this.pointB = new T.PointLight(0xffffff, 30, 40, 1.5);
    this.pointB.position.set(6, -2, 4.5);
    this.scene.add(this.pointB);

    // 共享几何
    const shape = new T.Shape();
    const hw = CARD_W / 2;
    const hh = CARD_H / 2;
    const rr = 0.085;
    shape.moveTo(-hw + rr, -hh);
    shape.lineTo(hw - rr, -hh);
    shape.quadraticCurveTo(hw, -hh, hw, -hh + rr);
    shape.lineTo(hw, hh - rr);
    shape.quadraticCurveTo(hw, hh, hw - rr, hh);
    shape.lineTo(-hw + rr, hh);
    shape.quadraticCurveTo(-hw, hh, -hw, hh - rr);
    shape.lineTo(-hw, -hh + rr);
    shape.quadraticCurveTo(-hw, -hh, -hw + rr, -hh);
    this.bodyGeo = new T.ExtrudeGeometry(shape, {
      depth: CARD_T,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.018,
      bevelThickness: 0.018,
      curveSegments: 8
    });
    this.bodyGeo.translate(0, 0, -CARD_T / 2);
    this.frontGeo = new T.PlaneGeometry(CARD_W - 0.075, CARD_H - 0.07);
    this.backGeo = new T.PlaneGeometry(CARD_W - 0.075, CARD_H - 0.07);

    this.bodyMat = new T.MeshPhongMaterial({
      color: 0xd3a04c,
      specular: 0xffe7b8,
      shininess: 70,
      emissive: 0x3a210a,
      emissiveIntensity: 0.55
    });
    this.backCanvas = document.createElement('canvas');
    this.backCanvas.width = 1024;
    this.backCanvas.height = 512;
    drawCardBack(this.backCanvas, this.theme);
    this.backTex = new T.CanvasTexture(this.backCanvas);
    this.backTex.colorSpace = T.SRGBColorSpace;
    this.backTex.anisotropy = this.maxAniso;
    this.backMat = new T.MeshBasicMaterial({ map: this.backTex, toneMapped: false });

    this.cardRoot = new T.Group();
    this.scene.add(this.cardRoot);

    this._beamGeo = FX.makeBeamGeometry(40);
    this._glowTex = FX.makeGlowTexture();
  };

  LotteryStage3D.prototype._initScene = function () {
    this._applyLights();
  };

  LotteryStage3D.prototype._applyLights = function () {
    const th = this.theme;
    this.hemiLight.color.setHex(th.hemiSky);
    this.hemiLight.groundColor.setHex(th.hemiGround);
    this.hemiLight.intensity = th.hemiInt;
    this.ambientLight.color.setHex(th.ambient);
    this.dirLight.color.setHex(th.dir);
    this.dirLight.intensity = th.dirInt;
    this.pointA.color.setHex(th.pointA);
    this.pointB.color.setHex(th.pointB);
    this.pointA.intensity = th.pointInt;
    this.pointB.intensity = th.pointInt;
    if (this.bodyMat) {
      this.bodyMat.color.setHex(th.rim);
      this.bodyMat.emissive.setHex(th.rimEmissive);
      this.bodyMat.specular.setHex(th.rimSpec);
    }
    if (this.backMat) this.backMat.color.setHex(0xffffff);
  };

  LotteryStage3D.prototype._initBackdrop = function () {
    const th = this.theme;
    this.backdrop = new T.Group();
    this.scene.add(this.backdrop);

    // 大光晕
    function makeSpriteGlow(tex, color, opacity) {
      const m = new T.SpriteMaterial({
        map: tex,
        color: color,
        transparent: true,
        opacity: opacity,
        blending: T.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
        toneMapped: false
      });
      const s = new T.Sprite(m);
      s.renderOrder = -6;
      return s;
    }
    this.glowMain = makeSpriteGlow(this._glowTex, th.glowMain, th.glowMainOp);
    this.glowMain.position.set(0, 0.35, -5.2);
    this.glowMain.scale.set(19, 12, 1);
    this.backdrop.add(this.glowMain);
    this.glowLeft = makeSpriteGlow(this._glowTex, th.glowSide, th.glowSideOp);
    this.glowLeft.position.set(-8.5, 0.8, -5.8);
    this.glowLeft.scale.set(11, 11, 1);
    this.backdrop.add(this.glowLeft);
    this.glowRight = makeSpriteGlow(this._glowTex, th.glowSide, th.glowSideOp);
    this.glowRight.position.set(8.5, -0.4, -5.8);
    this.glowRight.scale.set(11, 11, 1);
    this.backdrop.add(this.glowRight);

    // 极光 / 鎏金光带
    this.ribbons = [];
    const ribbonGeo = new T.PlaneGeometry(28, 5.4, 90, 1);
    const rSpecs = [
      { y: 1.3, z: -4.4, rot: 0.1, amp: 0.72, freq: 0.42, speed: 0.5, phase: 0.4 },
      { y: -0.7, z: -5.0, rot: -0.14, amp: 0.6, freq: 0.34, speed: 0.4, phase: 2.2 },
      { y: 2.8, z: -5.4, rot: 0.04, amp: 0.5, freq: 0.5, speed: 0.62, phase: 4.1 }
    ];
    const self = this;
    rSpecs.forEach(function (sp, i) {
      const mat = makeRibbonMaterial();
      mat.uniforms.uAmp.value = sp.amp;
      mat.uniforms.uFreq.value = sp.freq;
      mat.uniforms.uSpeed.value = sp.speed;
      mat.uniforms.uPhase.value = sp.phase;
      const mesh = new T.Mesh(ribbonGeo, mat);
      mesh.position.set(0, sp.y, sp.z);
      mesh.rotation.z = sp.rot;
      mesh.renderOrder = -4;
      self.backdrop.add(mesh);
      self.ribbons.push(mesh);
    });

    // 环境尘
    this.dust = new FX.DustField(this.scene, 220);
    this.dust.points.renderOrder = 2;

    // 粒子池
    this.trailPool = new FX.GlowParticles(this.scene, 1700);
    this.trailPool.points.renderOrder = 7;
    this.fwPool = new FX.GlowParticles(this.scene, 3000);
    this.fwPool.points.renderOrder = 8;

    // 球心光核
    this.coreGlow = new T.Sprite(new T.SpriteMaterial({
      map: this._glowTex,
      color: th.core,
      transparent: true,
      opacity: 0.0,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    }));
    this.coreGlow.scale.set(5, 5, 1);
    this.coreGlow.visible = false;
    this.coreGlow.renderOrder = 3;
    this.scene.add(this.coreGlow);

    // 中央聚光光柱 + 光晕（一/特等奖、补抽）
    this.heroGlow = new T.Sprite(new T.SpriteMaterial({
      map: this._glowTex,
      color: th.glowMain,
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    }));
    this.heroGlow.scale.set(6.4, 5.4, 1);
    this.heroGlow.visible = false;
    this.scene.add(this.heroGlow);

    this.beams = [];
    const self2 = this;
    [-1, 1].forEach(function (side) {
      const mat = FX.createBeamMaterial(th.beam, 0.0);
      const beam = new T.Mesh(self2._beamGeo, mat);
      beam.position.set(side * 2.5, 7.0, -0.2);
      beam.scale.set(2.0, 13.5, 2.0);
      beam.rotation.z = side * -0.33;
      beam.rotation.x = -0.04;
      beam.visible = false;
      beam.renderOrder = 5;
      self2.scene.add(beam);
      self2.beams.push(beam);
    });
    // 补抽单光柱
    this.refillBeam = new T.Mesh(this._beamGeo, FX.createBeamMaterial(th.beam, 0.0));
    this.refillBeam.material.uniforms.uColor.value.setHex(th.beam);
    this.refillBeam.position.set(0, 7.4, 0.2);
    this.refillBeam.scale.set(1.8, 12.5, 1.8);
    this.refillBeam.visible = false;
    this.refillBeam.renderOrder = 5;
    this.scene.add(this.refillBeam);

    this.ringMesh = [];
    for (let i = 0; i < 2; i++) {
      const mat = new T.MeshBasicMaterial({
        color: th.ring,
        transparent: true,
        opacity: 0,
        blending: T.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      });
      const ring = new T.Mesh(new T.TorusGeometry(1, 0.028, 8, 80), mat);
      ring.position.set(0, 0.05, 1.2);
      ring.visible = false;
      ring.renderOrder = 6;
      this.scene.add(ring);
      this.ringMesh.push(ring);
    }

    this._applyBackdropTheme();
  };

  LotteryStage3D.prototype._applyBackdropTheme = function () {
    const th = this.theme;
    if (this.glowMain) {
      this.glowMain.material.color.setHex(th.glowMain);
      this.glowMain.material.opacity = th.glowMainOp;
      this.glowLeft.material.color.setHex(th.glowSide);
      this.glowLeft.material.opacity = th.glowSideOp;
      this.glowRight.material.color.setHex(th.glowSide);
      this.glowRight.material.opacity = th.glowSideOp;
    }
    if (this.ribbons) {
      for (let i = 0; i < this.ribbons.length; i++) {
        const rc = th.ribbons[i % th.ribbons.length];
        const mat = this.ribbons[i].material;
        mat.uniforms.uColor.value.setRGB(rc[0], rc[1], rc[2]);
        mat.uniforms.uOpacity.value = rc[3];
      }
    }
    if (this.dust) this.dust.setTheme(th.dustA, th.dustB);
    if (this.coreGlow) this.coreGlow.material.color.setHex(th.core);
    if (this.heroGlow) this.heroGlow.material.color.setHex(th.glowMain);
    if (this.beams) this.beams.forEach(function (b) { b.material.uniforms.uColor.value.setHex(th.beam); });
    if (this.refillBeam) this.refillBeam.material.uniforms.uColor.value.setHex(th.beam);
    if (this.ringMesh) this.ringMesh.forEach(function (r) { r.material.color.setHex(th.ring); });
    if (this.backTex) {
      drawCardBack(this.backCanvas, th);
      this.backTex.needsUpdate = true;
    }
  };

  LotteryStage3D.prototype._initCrown = function () {
    const g = new T.Group();
    const self = this;
    const mainMat = new T.MeshPhongMaterial({
      color: 0xf4c770,
      specular: 0xfff4d2,
      shininess: 90,
      emissive: 0x4a2a08,
      emissiveIntensity: 0.55,
      side: T.DoubleSide
    });
    const darkMat = new T.MeshPhongMaterial({
      color: 0xb8782c,
      specular: 0xffe4b0,
      shininess: 70,
      emissive: 0x30200a,
      emissiveIntensity: 0.45,
      side: T.DoubleSide
    });
    const gemMat = new T.MeshPhongMaterial({
      color: 0xff3b55,
      specular: 0xffffff,
      shininess: 130,
      emissive: 0xa31027,
      emissiveIntensity: 1.2
    });
    this.crownMats = { main: mainMat, dark: darkMat, gem: gemMat };

    // 王冠底座环带
    const band = new T.Mesh(new T.CylinderGeometry(0.6, 0.54, 0.34, 48, 1, true), mainMat);
    band.position.y = 0.02;
    g.add(band);
    const rimGeoT = new T.TorusGeometry(0.6, 0.045, 10, 56);
    const rimB = new T.Mesh(rimGeoT, darkMat);
    rimB.rotation.x = Math.PI / 2;
    rimB.position.y = -0.155;
    rimB.scale.set(1.0, 1.0, 1.0);
    g.add(rimB);
    const rimT = new T.Mesh(rimGeoT, mainMat);
    rimT.rotation.x = Math.PI / 2;
    rimT.position.y = 0.195;
    rimT.scale.set(1.03, 1.0, 1.03);
    g.add(rimT);

    // 尖峰
    const spikeGeo = new T.ConeGeometry(0.155, 1, 4);
    spikeGeo.translate(0, 0.5, 0);
    const tipGeo = new T.SphereGeometry(0.075, 14, 10);
    const N = 8;
    const up = new T.Vector3(0, 1, 0);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + Math.PI / 2; // i=0 朝 +Z
      const front = Math.abs(Math.sin(a));
      let h = 0.46 + front * 0.22;
      let br = 0.14;
      if (i === 0) {
        h = 0.82;
        br = 0.18;
      }
      const base = new T.Vector3(Math.cos(a) * 0.58, 0.17, Math.sin(a) * 0.58);
      const axis = new T.Vector3(Math.sin(a), 0, -Math.cos(a)).normalize();
      const tilt = 0.28;
      const dir = up.clone().applyAxisAngle(axis, tilt);
      const spike = new T.Mesh(spikeGeo, i % 2 === 0 ? mainMat : darkMat);
      spike.position.copy(base).addScaledVector(dir, h * 0.46);
      spike.quaternion.setFromAxisAngle(axis, tilt);
      spike.scale.set(br / 0.155, h, br / 0.155);
      g.add(spike);
      const tip = new T.Mesh(tipGeo, mainMat);
      tip.position.copy(base).addScaledVector(dir, h * 0.98);
      g.add(tip);
    }

    // 宝石
    const gemGeo = new T.OctahedronGeometry(0.075, 0);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const front = (Math.sin(a) + 1) / 2;
      const gem = new T.Mesh(gemGeo, gemMat);
      const gs = 0.7 + front * 0.55;
      gem.position.set(Math.cos(a) * 0.61, 0.03, Math.sin(a) * 0.61);
      gem.scale.set(gs * 0.85, gs * 1.15, gs * 0.85);
      g.add(gem);
    }
    const mainGem = new T.Mesh(gemGeo, gemMat);
    mainGem.position.set(0, 0.06, 0.63);
    mainGem.scale.set(1.15, 1.6, 0.9);
    g.add(mainGem);

    // 冠顶柔光
    const halo = new T.Sprite(new T.SpriteMaterial({
      map: this._glowTex,
      color: 0xf4c770,
      transparent: true,
      opacity: 0.5,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    }));
    halo.position.set(0, 0.25, -0.05);
    halo.scale.set(2.5, 2.5, 1);
    g.add(halo);
    this.crownHalo = halo;

    g.visible = false;
    g.rotation.y = -0.12;
    this.crown = g;
    this.crown.position.set(0, 1.85, 0.3);
    this.crown.scale.set(1.5, 1.5, 1.5);
    this.scene.add(g);
  };

  LotteryStage3D.prototype._applyCrownTheme = function () {
    const th = this.theme;
    const m = this.crownMats;
    if (!m) return;
    m.main.color.setHex(th.crownMain);
    m.main.specular.setHex(th.crownSpec);
    m.main.emissive.setHex(th.crownEmissive);
    m.dark.color.setHex(th.crownDark);
    m.dark.emissive.setHex(th.crownEmissive);
    m.gem.color.setHex(th.gem);
    m.gem.emissive.setHex(th.gemEmissive);
    if (this.crownHalo) this.crownHalo.material.color.setHex(th.crownMain);
  };

  LotteryStage3D.prototype._bindResize = function () {
    const self = this;
    this._onResize = function () { self.resize(); };
    window.addEventListener('resize', this._onResize);
    this.resize();
  };

  LotteryStage3D.prototype.resize = function () {
    const canvas = this.canvas;
    const parent = canvas.parentElement || document.body;
    const w = Math.max(1, parent.clientWidth || window.innerWidth);
    const h = Math.max(1, parent.clientHeight || window.innerHeight);
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.viewW = w;
    this.viewH = h;
    this.dpr = dpr;
    const pScale = h * dpr * 0.82;
    this.trailPool.setScale(pScale);
    this.fwPool.setScale(pScale);
    this.dust.setScale(pScale);
  };

  /* ================= 卡片 ================= */

  LotteryStage3D.prototype._createCard = function (emp) {
    const th = this.theme;
    const group = new T.Group();
    group.visible = false;

    const body = new T.Mesh(this.bodyGeo, this.bodyMat);
    body.renderOrder = 0;
    group.add(body);

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    drawCardFront(canvas, emp, th);
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = this.maxAniso;
    tex.minFilter = T.LinearMipmapLinearFilter;
    tex.magFilter = T.LinearFilter;
    const frontMat = new T.MeshBasicMaterial({ map: tex, toneMapped: false });
    const front = new T.Mesh(this.frontGeo, frontMat);
    front.position.z = CARD_T / 2 + 0.024;
    front.renderOrder = 1;
    group.add(front);

    const back = new T.Mesh(this.backGeo, this.backMat);
    back.position.z = -(CARD_T / 2 + 0.024);
    back.rotation.y = Math.PI;
    back.renderOrder = 1;
    group.add(back);

    this.cardRoot.add(group);

    const card = {
      key: emp.key,
      emp: emp,
      group: group,
      frontMat: frontMat,
      tex: tex,
      canvas: canvas,
      hires: false,
      visible: false,
      curPos: new T.Vector3(),
      curQuat: new T.Quaternion(),
      curScale: 1,
      prevPos: new T.Vector3(),
      phase: (U.hashString(String(emp.key || emp.name)) % 1000) / 1000,
      activeIdx: -1,
      cloud: null,
      fromPos: new T.Vector3(),
      fromQuat: new T.Quaternion(),
      fromScale: 1,
      morphDelay: 0
    };
    this.cards[emp.key] = card;
    this.cardList.push(card);
    return card;
  };

  LotteryStage3D.prototype._renderCardFace = function (card) {
    drawCardFront(card.canvas, card.emp, this.theme);
    card.tex.needsUpdate = true;
  };

  LotteryStage3D.prototype._ensureHires = function (card) {
    if (!card.hires) {
      card.hires = true;
      card.canvas.width = 1024;
      card.canvas.height = 512;
      this._renderCardFace(card);
    }
  };

  LotteryStage3D.prototype.setRoster = function (employees, formation) {
    // 清理旧卡片
    for (let i = 0; i < this.cardList.length; i++) {
      const c = this.cardList[i];
      if (c.group.parent) c.group.parent.remove(c.group);
      try {
        c.frontMat.map.dispose();
        c.frontMat.dispose();
      } catch (e) {}
    }
    this.cards = {};
    this.cardList = [];
    this.activeKeys = {};
    this.activeOrder = [];
    this.reveal = null;
    this.resultFx = null;
    this.mode = 'idle';
    this._cleanupFx();
    this._setDim(0);

    const list = employees || [];
    for (let i = 0; i < list.length; i++) {
      const emp = list[i];
      if (!emp || !emp.key) continue;
      const card = this._createCard(emp);
      this.activeKeys[emp.key] = true;
      card.activeIdx = this.activeOrder.length;
      this.activeOrder.push(emp.key);
    }
    if (formation && ['2027', 'sphere', 'helix', 'ring'].indexOf(formation) >= 0) {
      this.formation = formation;
    }
    this._setFormationCamera();
    this.ensureLayout(true);
    // 初始化卡片到阵型（直接呈现）
    for (let i = 0; i < this.activeOrder.length; i++) {
      const card = this.cards[this.activeOrder[i]];
      if (!card) continue;
      const pos = this._tp;
      const quat = this._tq;
      const sc = this._formationPose(i, this.activeOrder.length, this.time, pos, quat);
      card.group.position.copy(pos);
      card.group.quaternion.copy(quat);
      card.group.scale.setScalar(sc);
      card.curPos.copy(pos);
      card.curQuat.copy(quat);
      card.curScale = sc;
      card.group.visible = true;
      card.visible = true;
    }
    this._emit('sceneNormal');
  };

  LotteryStage3D.prototype.setTheme = function (key) {
    const k = key === 'aurora' ? 'aurora' : 'red';
    if (this.themeKey === k) return;
    this.themeKey = k;
    this.theme = THEMES[k];
    this._applyLights();
    this._applyBackdropTheme();
    this._applyCrownTheme();
    for (let i = 0; i < this.cardList.length; i++) {
      const c = this.cardList[i];
      if (c.canvas.width === 512) drawCardFront(c.canvas, c.emp, this.theme);
      else {
        // 高清牌重新绘制
        const ctx = c.canvas.getContext('2d');
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        drawCardFront(c.canvas, c.emp, this.theme);
      }
      c.tex.needsUpdate = true;
    }
  };

  /* ================= 阵型 ================= */

  LotteryStage3D.prototype.ensureLayout = function (force) {
    const n = this.activeOrder.length;
    const key = this.formation + '|' + n;
    if (!force && key === this.layoutKey && this.layout.length === n) return;
    this.layoutKey = key;
    const rng = U.mulberry32(20270000 + n * 13 + this.formation.length * 7);
    const layout = [];
    if (this.formation === '2027') {
      const pts = build2027LayoutHtml(Math.max(1, n), rng);
      const baseScale = U.clamp(Math.sqrt(200 / Math.max(24, n)) * 0.44, 0.34, 0.78);
      for (let i = 0; i < n; i++) {
        const p = pts[i % pts.length];
        const layer = i % 3;
        const jx = (rng() - 0.5) * 0.04;
        const jy = (rng() - 0.5) * 0.04;
        const jz = (rng() - 0.5) * 0.14;
        const pos = new T.Vector3(p.x + jx, p.y + jy, (layer - 1) * 0.44 + jz);
        const euler = new T.Euler(
          -0.03 + (rng() - 0.5) * 0.04,
          pos.x * 0.042 + (rng() - 0.5) * 0.035,
          (rng() - 0.5) * 0.025
        );
        const quat = new T.Quaternion().setFromEuler(euler);
        layout.push({
          pos: pos,
          quat: quat,
          scale: baseScale * (layer === 1 ? 1.04 : 0.96),
          bob: 0.026 + rng() * 0.016,
          bobSpeed: 0.7 + rng() * 0.45
        });
      }
    } else if (this.formation === 'sphere') {
      const baseScale = U.clamp(Math.sqrt(200 / Math.max(24, n)) * 0.66, 0.46, 0.92);
      const golden = Math.PI * (3 - Math.sqrt(5));
      for (let i = 0; i < n; i++) {
        const t = n <= 1 ? 0 : 1 - (i / (n - 1)) * 2;
        const radAtY = Math.sqrt(Math.max(0, 1 - t * t));
        const theta = golden * i;
        const R = 3.95 + (i % 3 - 1) * 0.36;
        const x = Math.cos(theta) * radAtY * R;
        const y = t * R * 0.92 + 0.12;
        const z = Math.sin(theta) * radAtY * R;
        const pos = new T.Vector3(x, y, z);
        const dummy = new T.Object3D();
        dummy.position.copy(pos);
        dummy.lookAt(pos.x * 2, pos.y * 2, pos.z * 2);
        layout.push({
          pos: pos,
          quat: dummy.quaternion.clone(),
          scale: baseScale,
          bob: 0.022 + rng() * 0.015,
          bobSpeed: 0.65 + rng() * 0.4
        });
      }
    } else if (this.formation === 'helix') {
      const baseScale = U.clamp(0.86 - n * 0.0009, 0.56, 0.86);
      const loops = 9.5;
      for (let i = 0; i < n; i++) {
        const t = n <= 1 ? 0.5 : i / (n - 1);
        const strand = i % 2;
        const a = t * loops * Math.PI * 2 + strand * Math.PI + (rng() - 0.5) * 0.14;
        const r = U.lerp(3.25, 1.35, t) + (rng() - 0.5) * 0.14;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        const y = U.lerp(-2.9, 3.0, t) + (rng() - 0.5) * 0.08;
        const ry = Math.atan2(x, z);
        const quat = new T.Quaternion().setFromEuler(new T.Euler(0, ry, 0));
        layout.push({
          pos: new T.Vector3(x, y, z),
          quat: quat,
          scale: baseScale * (0.84 + t * 0.05),
          bob: 0.025 + rng() * 0.015,
          bobSpeed: 0.6 + rng() * 0.4
        });
      }
    } else {
      // 荣誉环：外环约 70%，内环约 30%，整体倾斜约 18°
      const outerCount = Math.max(1, Math.round(n * 0.7));
      const innerCount = Math.max(0, n - outerCount);
      const outerR = 4.65;
      const innerR = 2.85;
      const tilt = 0.32;
      const tiltQ = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), tilt);
      const outerScale = U.clamp(0.52 * Math.sqrt(200 / Math.max(1, n)), 0.4, 0.9);
      const innerScale = U.clamp(0.58 * Math.sqrt(200 / Math.max(1, n)), 0.44, 1.0);
      const totalBase = outerCount;
      for (let i = 0; i < n; i++) {
        const inner = i >= outerCount;
        const idx = inner ? i - outerCount : i;
        const cnt = inner ? innerCount : outerCount;
        const R = inner ? innerR : outerR;
        const a = (idx / Math.max(1, cnt)) * Math.PI * 2 + (inner ? 0.24 : 0) + (rng() - 0.5) * 0.05;
        const rr = R + (rng() - 0.5) * 0.34;
        const pos = new T.Vector3(Math.cos(a) * rr, 0.05 + (rng() - 0.5) * 0.22, Math.sin(a) * rr);
        pos.applyQuaternion(tiltQ);
        layout.push({
          ring: true,
          pos: pos,
          quat: new T.Quaternion(),
          scale: inner ? innerScale : outerScale,
          bob: 0.035 + rng() * 0.02,
          bobSpeed: 0.7 + rng() * 0.5
        });
      }
    }
    this.layout = layout;
    this._maxRingRadius = this.formation === 'ring' ? 5.2 : 0;
  };

  LotteryStage3D.prototype._formationPose = function (idx, n, t, outPos, outQuat) {
    const item = this.layout[idx % Math.max(1, this.layout.length)];
    const phase = item.bobSpeed * 0.37 + idx * 0.61;
    const pos = outPos.copy(item.pos);
    const quat = outQuat.copy(item.quat);
    const bobY = Math.sin(t * item.bobSpeed + phase * 2.1) * item.bob;
    if (this.formation === '2027') {
      pos.y += bobY;
      pos.x += Math.sin(t * 0.5 + phase) * 0.014;
      this._tq.setFromAxisAngle(AXIS_Y, Math.sin(t * 0.55 + phase) * 0.032);
      quat.premultiply(this._tq);
    } else if (this.formation === 'sphere') {
      const spin = t * 0.22;
      pos.applyAxisAngle(AXIS_Y, spin);
      pos.y += bobY;
      this._tq.setFromAxisAngle(AXIS_Y, spin);
      quat.premultiply(this._tq);
    } else if (this.formation === 'helix') {
      const spin = t * 0.16;
      pos.applyAxisAngle(AXIS_Y, spin);
      pos.y += bobY;
      this._tq.setFromAxisAngle(AXIS_Y, spin);
      quat.premultiply(this._tq);
    } else {
      // ring
      pos.applyAxisAngle(AXIS_Y, t * 0.11);
      pos.y += bobY;
      this._dummy.position.copy(pos);
      this._dummy.lookAt(this.camera.position);
      quat.copy(this._dummy.quaternion);
      this._tq.setFromAxisAngle(AXIS_Z, Math.sin(t * 0.6 + phase) * 0.025);
      quat.multiply(this._tq);
    }
    return item.scale;
  };

  LotteryStage3D.prototype._setFormationCamera = function () {
    if (this.formation === '2027') {
      this._setCamGoal(15.2, 7.6, 0, 0.06);
    } else if (this.formation === 'sphere') {
      this._setCamGoal(10.8, 9.2, 0, 0.08);
    } else if (this.formation === 'helix') {
      this._setCamGoal(9.6, 8.3, 0, 0.05);
    } else {
      this._setCamGoal(12.0, 6.9, 0, 0.08);
    }
  };

  LotteryStage3D.prototype._setCamGoal = function (w, h, lx, ly) {
    this.camGoal.w = w;
    this.camGoal.h = h;
    this.camGoal.lx = lx || 0;
    this.camGoal.ly = ly || 0;
  };

  LotteryStage3D.prototype._orderedActive = function () {
    const out = [];
    for (let i = 0; i < this.cardList.length; i++) {
      const c = this.cardList[i];
      if (this.activeKeys[c.key]) out.push(c.key);
    }
    return out;
  };

  LotteryStage3D.prototype.setFormation = function (name) {
    if (['2027', 'sphere', 'helix', 'ring'].indexOf(name) < 0) name = '2027';
    if (this.mode !== 'idle') {
      this.formation = name;
      return;
    }
    if (this.formation === name && this.mode === 'idle') return;
    this.formation = name;
    this._setFormationCamera();
    this.ensureLayout(true);
    this.morphClock = 0;
    this.mode = 'morph';
    this.morphCards = [];
    for (let i = 0; i < this.activeOrder.length; i++) {
      const card = this.cards[this.activeOrder[i]];
      if (!card) continue;
      card.fromPos.copy(card.curPos);
      card.fromQuat.copy(card.curQuat);
      card.fromScale = card.curScale;
      card.morphDelay = (card.phase * 0.1) + Math.min(0.12, i * 0.0006);
      card.morphArc = card.phase > 0.5 ? 1 : -1;
      card.group.visible = true;
      card.visible = true;
      this.morphCards.push(card);
    }
  };

  LotteryStage3D.prototype._updateMorph = function (dt) {
    this.morphClock += dt;
    const n = this.activeOrder.length;
    const dur = 0.95;
    let allDone = true;
    const tPos = new T.Vector3();
    const tQuat = new T.Quaternion();
    for (let i = 0; i < this.activeOrder.length; i++) {
      const card = this.cards[this.activeOrder[i]];
      if (!card) continue;
      const idx = i;
      const sc = this._formationPose(idx, n, this.time, tPos, tQuat);
      const raw = this.morphClock - (card.morphDelay || 0);
      const cardDur = dur + (card.morphDelay || 0);
      let p = U.clamp(raw / dur, 0, 1);
      if (p < 1) allDone = false;
      // 轻微回弹的缓动
      const e = p >= 1 ? 1 : U.easeOutCubic(p);
      const pos = card.curPos.copy(card.fromPos).lerp(tPos, e);
      // 弧线抬升
      const arc = Math.sin(p * Math.PI);
      pos.y += arc * 0.55 * ((card.morphArc || 1));
      pos.z += arc * 0.35;
      card.curQuat.copy(card.fromQuat).slerp(tQuat, e);
      const overshoot = p < 1 ? Math.sin(p * Math.PI) * 0.06 : 0;
      card.curScale = U.lerp(card.fromScale, sc, e) * (1 + overshoot);
      card.group.position.copy(pos);
      card.group.quaternion.copy(card.curQuat);
      card.group.scale.setScalar(card.curScale);
      card.prevPos.copy(pos);
      if (cardDur > 2) break;
    }
    if (allDone) {
      this.mode = 'idle';
    }
  };

  /* ================= 星云球（SPIN） ================= */

  LotteryStage3D.prototype.startSpin = function () {
    if (this.mode === 'spin') return;
    // 若来自定格：隐藏上一轮获奖牌与特效
    this._cleanupFx();
    this._setDim(0);
    this._emit('sceneNormal');
    this.reveal = null;
    this.resultFx = null;

    this.activeOrder = this._orderedActive();
    const n = this.activeOrder.length;
    for (let i = 0; i < this.cardList.length; i++) {
      const c = this.cardList[i];
      const active = !!this.activeKeys[c.key];
      if (!active) {
        c.group.visible = false;
        c.visible = false;
        continue;
      }
      c.group.visible = true;
      c.visible = true;
    }

    // 云球布局：三层 Fibonacci 球壳
    const layers = [
      { frac: 0.28, r: 3.55 },
      { frac: 0.34, r: 4.45 },
      { frac: 0.38, r: 5.25 }
    ];
    let cursor = 0;
    const counts = layers.map(function (l, i) {
      return i === layers.length - 1 ? n - cursor : Math.round(n * l.frac);
    });
    this.cloudBaseScale = U.clamp(0.74 * Math.sqrt(200 / Math.max(1, n)), 0.46, 0.92);
    const rng = U.mulberry32(2027 + n * 31);
    for (let li = 0; li < layers.length; li++) {
      const cnt = counts[li];
      const r = layers[li].r;
      for (let j = 0; j < cnt && cursor < n; j++, cursor++) {
        const card = this.cards[this.activeOrder[cursor]];
        if (!card) continue;
        if (this.mode !== 'morph' && this.mode !== 'idle') {
          // 来自定格：从散射星尘位置出现
          card.fromPos.set((rng() - 0.5) * 9, (rng() - 0.5) * 4.5, -1.5 + rng() * 3);
          card.fromQuat.setFromEuler(new T.Euler(rng() * 3, rng() * 6, rng() * 3));
          card.fromScale = 0.12 + rng() * 0.2;
        } else {
          card.fromPos.copy(card.curPos);
          card.fromQuat.copy(card.curQuat);
          card.fromScale = Math.max(0.02, card.curScale);
        }
        const y = 1 - 2 * (j + 0.5) / Math.max(1, cnt);
        const rad = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = j * GOLDEN + li * 2.1 + 0.35;
        const unit = new T.Vector3(Math.cos(theta) * rad, y, Math.sin(theta) * rad);
        card.cloud = {
          unit: unit,
          r: r * (0.94 + rng() * 0.12),
          phase: rng() * Math.PI * 2,
          spinDir: rng() > 0.5 ? 1 : -1,
          ax: rng() * Math.PI * 2,
          az: rng() * Math.PI * 2,
          layerScale: li === 0 ? 0.92 : li === 1 ? 0.98 : 1.04
        };
        card.prevPos.copy(card.fromPos);
      }
    }

    this.spinClock = 0;
    this.mode = 'spin';
    this.trailPool.clear();
    this.fwPool.clear();
    this.coreGlow.visible = true;
    this.coreGlow.material.opacity = 0.0;
    this._setCamGoal(14.2, 9.6, 0, 0);
    this._lastSpinAt = performance.now();
  };

  LotteryStage3D.prototype._cloudPose = function (card, s, outPos, outQuat) {
    const c = card.cloud;
    const orbit = s * 1.5;
    outPos.copy(c.unit).multiplyScalar(c.r * (1 + 0.025 * Math.sin(s * 2.1 + c.phase)));
    outPos.applyAxisAngle(AXIS_Y, orbit + Math.sin(s * 1.1 + c.phase) * 0.09);
    outPos.applyAxisAngle(AXIS_X, 0.3 * Math.sin(s * 0.62));
    outPos.applyAxisAngle(AXIS_Z, 0.1 * Math.sin(s * 0.5 + 1.2));
    const radial = 1 + 0.04 * Math.sin(s * 1.7 + c.phase * 2);
    outPos.multiplyScalar(radial);
    this._eu.set(
      s * c.spinDir * 1.65 + c.ax,
      s * c.spinDir * 1.15 + c.phase + orbit * 0.3,
      s * c.spinDir * 0.85 + c.az
    );
    outQuat.setFromEuler(this._eu);
    return this.cloudBaseScale * c.layerScale;
  };

  LotteryStage3D.prototype._updateSpin = function (dt) {
    this.spinClock += dt;
    const s = this.spinClock;
    const p = U.clamp(s / 0.9, 0, 1);
    const e = U.easeOutCubic(p);
    const n = this.activeOrder.length;
    const tPos = new T.Vector3();
    const tQuat = new T.Quaternion();
    const trailEvery = this.lowPerf ? 7 : 4;
    const cols = this.theme.trailCols;
    for (let i = 0; i < n; i++) {
      const card = this.cards[this.activeOrder[i]];
      if (!card || !card.cloud) continue;
      const cs = this._cloudPose(card, s, tPos, tQuat);
      const pos = card.curPos.copy(card.fromPos).lerp(tPos, e);
      const arc = Math.sin(p * Math.PI);
      if (arc > 0.001) {
        // 从外向内收束的弧线
        pos.x += pos.x * arc * 0.18;
        pos.y += pos.y * arc * 0.18 + arc * 0.4;
      }
      card.curQuat.copy(card.fromQuat).slerp(tQuat, e);
      card.curScale = U.lerp(card.fromScale, cs, e);
      card.group.position.copy(pos);
      card.group.quaternion.copy(card.curQuat);
      card.group.scale.setScalar(card.curScale);

      // 光尾
      if (s > 0.15 && (this.frame + i) % trailEvery === 0) {
        const dx = pos.x - card.prevPos.x;
        const dy = pos.y - card.prevPos.y;
        const dz = pos.z - card.prevPos.z;
        const col = cols[(i + this.frame) % cols.length];
        const jitter = 0.06;
        this.trailPool.emit(
          pos.x + (Math.random() - 0.5) * jitter,
          pos.y + (Math.random() - 0.5) * jitter,
          pos.z + (Math.random() - 0.5) * jitter,
          -dx * 0.55 + (Math.random() - 0.5) * 0.25,
          -dy * 0.55 + (Math.random() - 0.5) * 0.25,
          -dz * 0.55 + (Math.random() - 0.5) * 0.25,
          0.45 + Math.random() * 0.25,
          0.075 + Math.random() * 0.06,
          col,
          0.1,
          0.93,
          1.5
        );
      }
      card.prevPos.copy(pos);
    }

    // 球心光核
    const pulse = 0.5 + 0.5 * Math.sin(s * 5.2);
    this.coreGlow.material.opacity = (0.34 + pulse * 0.2) * U.clamp(s / 0.6, 0, 1);
    const cs2 = 4.6 + pulse * 0.9 + Math.sin(s * 2.2) * 0.4;
    this.coreGlow.scale.set(cs2, cs2, 1);
    if (this.coreGlow.material.color) {
      // 颜色保持主题
    }
  };

  /* ================= 揭晓 ================= */

  LotteryStage3D.prototype.stopSpin = function (prize, winners) {
    if (this.mode !== 'spin') return false;
    const types = ['matrix', 'blindbox', 'spotlight', 'grand'];
    let type = prize && prize.reveal ? prize.reveal : 'matrix';
    if (types.indexOf(type) < 0) type = 'matrix';
    if (type === 'spotlight' || type === 'grand') {
      // 聚光规格固定 1 人
    }
    const list = (winners || []).slice();
    const now = performance.now();
    this._revealStartedAt = now;

    // 快照并标记中奖者
    const winnerKeys = {};
    const winnerCards = [];
    for (let i = 0; i < list.length; i++) {
      const w = list[i];
      const key = w.employeeKey || (w.employee && w.employee.key) || w.key || '';
      const card = this.cards[key];
      const emp = (w.employee && w.employee.key ? w.employee : (card ? card.emp : (w.employee || {})));
      let c = card;
      if (!c && emp && emp.key) {
        c = this._createCard(emp);
        this.activeKeys[emp.key] = true;
      }
      if (!c) continue;
      winnerKeys[c.key] = true;
      c.visible = true;
      c.group.visible = true;
      c.fromPos.copy(c.curPos);
      c.fromQuat.copy(c.curQuat);
      c.fromScale = c.curScale;
      c.revealLanded = false;
      this._ensureHires(c);
      winnerCards.push(c);
    }

    // 其余活跃牌沉入背景
    const losers = [];
    for (let i = 0; i < this.cardList.length; i++) {
      const c = this.cardList[i];
      if (!c.visible) continue;
      if (winnerKeys[c.key]) continue;
      if (!this.activeKeys[c.key]) continue;
      losers.push({
        card: c,
        fromPos: c.curPos.clone(),
        fromQuat: c.curQuat.clone(),
        fromScale: c.curScale,
        delay: (c.phase || 0) * 0.1,
        drift: new T.Vector3((Math.random() - 0.5) * 1.5, 0.4 + Math.random() * 0.5, -5.5)
      });
    }

    // 从活动池移除中奖者
    for (const k in winnerKeys) {
      delete this.activeKeys[k];
    }
    this.activeOrder = this._orderedActive();

    this.coreGlow.visible = false;
    this.trailPool.clear(); // 清空旋转尾迹，后续释放给揭晓粒子使用
    this.fwPool.clear();

    const reveal = {
      type: type,
      prize: prize,
      winners: list,
      cards: winnerCards,
      losers: losers,
      clock: 0,
      fired: {},
      done: false,
      grand: type === 'grand'
    };

    this._setupReveal(reveal);
    this.reveal = reveal;
    this.mode = 'reveal';

    // 沉入背景的星尘（少量）
    for (let i = 0; i < losers.length; i += 5) {
      const lp = losers[i].fromPos;
      const cols = this.theme.trailCols;
      this.trailPool.burst(lp.x, lp.y, lp.z, {
        count: 4,
        speed: 0.8,
        size: 0.07,
        life: 0.8,
        gravity: 0.1,
        drag: 0.94,
        colors: cols
      });
    }
    return true;
  };

  LotteryStage3D.prototype._setupReveal = function (r) {
    const n = Math.max(1, r.cards.length);
    if (r.type === 'matrix') {
      const cols = Math.min(n, 5);
      const rows = Math.ceil(n / 5);
      const slots = [];
      const spacingX = n <= 3 ? 2.08 : 1.88;
      for (let i = 0; i < n; i++) {
        const rr = Math.floor(i / 5);
        let x, y, z, scale, rx;
        if (rows === 1) {
          x = (i - (n - 1) / 2) * spacingX;
          y = 0.0;
          z = 0.45;
          scale = n === 1 ? 1.72 : n <= 2 ? 1.58 : n <= 3 ? 1.44 : 1.22;
          rx = -0.03;
        } else {
          const frac = rr / (rows - 1);
          const rowItems = rr < rows - 1 ? 5 : n - (rows - 1) * 5;
          const c = i - rr * 5;
          x = (c - (rowItems - 1) / 2) * spacingX;
          y = U.lerp(1.16, -0.96, frac);
          z = U.lerp(-1.28, 0.56, frac);
          scale = U.lerp(1.03, 1.2, frac) * (rows >= 4 ? 0.9 : 1);
          rx = U.lerp(-0.16, -0.04, frac);
        }
        const quat = new T.Quaternion().setFromEuler(new T.Euler(rx, x * 0.012, 0));
        slots.push({ pos: new T.Vector3(x, y, z), quat: quat, scale: scale });
      }
      r.slots = slots;
      r.stagger = Math.min(0.075, 0.55 / n);
      r.flyDur = 0.95;
      r.duration = 5.2;
      this._setCamGoal(
        Math.max(6.0, cols * 1.9 + 1.7),
        rows <= 1 ? 3.0 : rows * 1.05 + 2.15,
        0,
        rows <= 1 ? 0 : 0.06
      );
    } else if (r.type === 'blindbox') {
      const slots = [];
      const spacing = n <= 2 ? 2.75 : n === 3 ? 2.56 : 2.36;
      const scale = n === 1 ? 2.35 : n === 2 ? 2.1 : n <= 3 ? 2.02 : 1.88;
      for (let i = 0; i < n; i++) {
        slots.push({
          pos: new T.Vector3((i - (n - 1) / 2) * spacing, 0.05, 0.65),
          scale: scale
        });
      }
      r.slots = slots;
      r.flyDur = 1.08;
      r.flipStart = 1.22;
      r.flipInterval = 1.56;
      r.flipDur = 0.92;
      r.duration = r.flipStart + n * r.flipInterval + 1.08;
      this._setCamGoal(Math.max(5.6, n * spacing + 2.0), 4.5, 0, 0.02);
    } else {
      // spotlight / grand / refill
      const isRefill = r.type === 'refill';
      const scale = isRefill ? 2.08 : r.grand ? 2.72 : 2.4;
      r.slots = [{
        pos: new T.Vector3(0, 0.06, 0.72),
        scale: scale
      }];
      r.flyDur = isRefill ? 0.95 : 1.22;
      r.flipEnd = isRefill ? 1.62 : 2.02;
      r.duration = isRefill ? 4.8 : r.grand ? 10.6 : 9.0;
      r.revealAt = r.flipEnd - 0.12;
      r.crownRiseStart = r.flipEnd - 0.02;
      r.crownRiseEnd = r.crownRiseStart + 0.8;
      r.slamStart = r.crownRiseEnd + 0.02;
      r.slamEnd = r.slamStart + 0.46;
      r.recedeEnd = r.slamEnd + 0.78;
      r.fwStart = r.slamStart;
      r.fwEnd = r.duration - (r.grand ? 1.35 : 1.15);
      r.fwAcc = 0;
      r.burstT = 0;
      r.cueT = 0;
      r.crownFired = false;
      r.slamFired = false;
      r.ringAt = -10;
      r.hoverY = r.grand ? 1.9 : 1.84;
      r.hoverScale = isRefill ? 1.22 : r.grand ? 1.74 : 1.5;
      r.slamScale = r.grand ? 5.0 : 4.35;
      this._setCamGoal(7.0, 6.6, 0, 0.5);
      // 预置角色光柱
      if (isRefill) {
        this.refillBeam.visible = true;
        this.refillBeam.material.uniforms.uOpacity.value = 0;
      } else {
        this.beams.forEach(function (b) {
          b.visible = true;
          b.material.uniforms.uOpacity.value = 0;
        });
      }
      this.heroGlow.visible = true;
      this.heroGlow.material.opacity = 0;
    }
  };

  LotteryStage3D.prototype._once = function (r, key) {
    if (r.fired[key]) return false;
    r.fired[key] = true;
    return true;
  };

  LotteryStage3D.prototype._screenPos = function (vec3) {
    const v = vec3.clone().project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * (this.viewW || window.innerWidth),
      y: (-v.y * 0.5 + 0.5) * (this.viewH || window.innerHeight)
    };
  };

  LotteryStage3D.prototype._updateReveal = function (dt) {
    const r = this.reveal;
    if (!r) return;
    r.clock += dt;
    const t = r.clock;

    // 未中奖牌沉入背景
    for (let i = 0; i < r.losers.length; i++) {
      const lo = r.losers[i];
      const p = U.clamp((t - lo.delay) / 0.55, 0, 1);
      if (p >= 1) {
        lo.card.group.visible = false;
        lo.card.visible = false;
        continue;
      }
      const e = U.easeInCubic(p);
      const c = lo.card;
      c.curPos.set(
        U.lerp(lo.fromPos.x, lo.drift.x, e),
        U.lerp(lo.fromPos.y, lo.drift.y, e),
        U.lerp(lo.fromPos.z, lo.drift.z, e)
      );
      c.curScale = lo.fromScale * (1 - e);
      c.curQuat.copy(lo.fromQuat);
      c.group.position.copy(c.curPos);
      c.group.quaternion.copy(c.curQuat);
      c.group.scale.setScalar(Math.max(0.0001, c.curScale));
    }

    if (r.type === 'matrix') this._updateMatrix(r, t, dt);
    else if (r.type === 'blindbox') this._updateBlindbox(r, t, dt);
    else this._updateHero(r, t, dt);

    if (!r.done && t >= r.duration) {
      r.done = true;
      this._finishReveal(r);
    }
  };

  LotteryStage3D.prototype._updateMatrix = function (r, t, dt) {
    const n = r.cards.length;
    if (t >= 0.02 && this._once(r, 'start')) {
      this._emit('matrixStart');
    }
    if (t >= 0.3 && this._once(r, 'rain')) {
      this._emit('confettiRain', { duration: 4.6, type: 'matrix' });
    }
    const tmp = new T.Vector3();
    for (let i = 0; i < n; i++) {
      const card = r.cards[i];
      const slot = r.slots[i];
      const delay = i * r.stagger;
      const raw = (t - delay) / r.flyDur;
      const p = U.clamp(raw, 0, 1);
      const e = U.easeOutCubic(p);
      const livePos = card.curPos.copy(card.fromPos).lerp(slot.pos, e);
      if (p < 1) {
        const arc = Math.sin(p * Math.PI);
        livePos.y += arc * (0.8 + (i % 2) * 0.15);
        livePos.z += arc * 0.25;
        card.curQuat.copy(card.fromQuat).slerp(slot.quat, e);
        card.curScale = U.lerp(card.fromScale, slot.scale, e) * (1 + arc * 0.1);
        card.group.visible = true;
        card.visible = true;
      } else {
        // 落位定格
        const settle = U.clamp((t - delay - r.flyDur) / 0.36, 0, 1);
        const bob = Math.sin(t * 1.2 + i * 0.9) * 0.016;
        card.curPos.set(slot.pos.x, slot.pos.y + bob, slot.pos.z);
        card.curQuat.copy(slot.quat);
        card.curScale = slot.scale * (1 + 0.065 * Math.sin(settle * Math.PI));
        if (!card.revealLanded) {
          card.revealLanded = true;
          const sp = this._screenPos(slot.pos);
          this._emit('matrixLand', { index: i, x: sp.x, y: sp.y });
          this.trailPool.burst(slot.pos.x, slot.pos.y, slot.pos.z + 0.1, {
            count: 18,
            speed: 2.2,
            size: 0.1,
            life: 0.9,
            gravity: -0.6,
            drag: 0.92,
            colors: this.theme.trailCols
          });
        }
      }
      card.group.position.copy(card.curPos);
      card.group.quaternion.copy(card.curQuat);
      card.group.scale.setScalar(card.curScale);
    }
  };

  LotteryStage3D.prototype._updateBlindbox = function (r, t, dt) {
    const n = r.cards.length;
    if (t >= 0.06 && this._once(r, 'open')) {
      this._emit('blindboxOpen');
    }
    const backQuat = new T.Quaternion().setFromEuler(new T.Euler(0, Math.PI, 0));
    const tmpQ = new T.Quaternion();
    for (let i = 0; i < n; i++) {
      const card = r.cards[i];
      const slot = r.slots[i];
      const flipT0 = r.flipStart + i * r.flipInterval;
      const flipT1 = flipT0 + r.flipDur;

      if (t < r.flyDur) {
        // 飞入，背面朝外
        const p = U.easeOutCubic(U.clamp(t / r.flyDur, 0, 1));
        card.curPos.copy(card.fromPos).lerp(slot.pos, p);
        card.curPos.y += Math.sin(p * Math.PI) * 0.7;
        tmpQ.setFromEuler(new T.Euler(0, Math.PI + Math.sin(t * 2 + i) * 0.05, 0));
        card.curQuat.copy(card.fromQuat).slerp(tmpQ, p);
        card.curScale = U.lerp(card.fromScale, slot.scale, p) * (1 + Math.sin(p * Math.PI) * 0.08);
      } else if (t < flipT0) {
        // 背面待翻
        const bob = Math.sin(t * 1.5 + i * 1.3) * 0.035;
        card.curPos.set(slot.pos.x, slot.pos.y + bob, slot.pos.z);
        card.curQuat.setFromEuler(new T.Euler(0, Math.PI + Math.sin(t * 1.6 + i) * 0.06, Math.sin(t * 1.2 + i) * 0.02));
        card.curScale = slot.scale;
      } else if (t < flipT1) {
        const p = U.clamp((t - flipT0) / r.flipDur, 0, 1);
        const e = U.easeOutBack(p);
        const rotY = Math.PI * (1 - Math.min(1.12, e));
        const lift = Math.sin(p * Math.PI);
        card.curPos.set(slot.pos.x, slot.pos.y + lift * 0.1, slot.pos.z + lift * 0.48);
        card.curQuat.setFromEuler(new T.Euler(-lift * 0.06, rotY, 0));
        card.curScale = slot.scale * (1 + lift * 0.07);
        if (this._once(r, 'flip' + i)) {
          this._emit('blindboxFlip', { index: i });
        }
        if (p >= 0.48 && this._once(r, 'reveal' + i)) {
          const sp = this._screenPos(card.curPos);
          this._emit('blindboxReveal', { index: i, x: sp.x, y: sp.y });
          this._emit('confettiBurst', { x: sp.x, y: sp.y, count: 26, power: 0.9 });
          this.trailPool.burst(card.curPos.x, card.curPos.y, card.curPos.z + 0.2, {
            count: 30,
            speed: 3.4,
            size: 0.12,
            life: 1.0,
            gravity: -0.9,
            drag: 0.92,
            colors: this.theme.trailCols
          });
        }
      } else {
        // 正面定格
        const settle = U.clamp((t - flipT1) / 0.4, 0, 1);
        const bob = Math.sin(t * 1.3 + i * 1.1) * 0.025;
        card.curPos.set(slot.pos.x, slot.pos.y + bob, slot.pos.z);
        card.curQuat.setFromEuler(new T.Euler(0, Math.sin(t * 1.1 + i) * 0.022, 0));
        card.curScale = slot.scale * (1 + 0.04 * Math.sin(settle * Math.PI));
      }
      card.group.visible = true;
      card.visible = true;
      card.group.position.copy(card.curPos);
      card.group.quaternion.copy(card.curQuat);
      card.group.scale.setScalar(card.curScale);
    }
  };

  LotteryStage3D.prototype._spawnFireworkStream = function (r, dt) {
    const th = this.theme;
    const cols = th.fireCols;
    const rate = r.type === 'refill' ? (this.lowPerf ? 80 : 150) : r.grand ? (this.lowPerf ? 190 : 330) : (this.lowPerf ? 140 : 230);
    r.fwAcc += dt * rate;
    let guard = 0;
    while (r.fwAcc >= 1 && guard < 60) {
      r.fwAcc -= 1;
      guard++;
      const x = (Math.random() * 2 - 1) * (r.grand ? 7.2 : 6.2);
      const y = 5.6 + Math.random() * 1.6;
      const z = -2.6 + Math.random() * 5.4;
      const col = cols[Math.floor(Math.random() * cols.length)];
      this.fwPool.emit(
        x, y, z,
        (Math.random() - 0.5) * 0.7,
        -1.4 - Math.random() * 2.2,
        (Math.random() - 0.5) * 0.5,
        1.3 + Math.random() * 1.8,
        0.09 + Math.random() * 0.16,
        col,
        -0.75,
        0.986,
        1.35
      );
      if (r.grand && Math.random() < 0.35) {
        // 金瀑双帘
        const gx = Math.random() > 0.5 ? 5.2 : -5.2;
        this.fwPool.emit(
          gx + (Math.random() - 0.5) * 0.9, 5.8, 0.6 + (Math.random() - 0.5) * 1.6,
          0, -2.2 - Math.random() * 1.4, 0,
          1.6 + Math.random() * 1.4, 0.12 + Math.random() * 0.1,
          col, -0.6, 0.988, 1.3
        );
      }
    }
    // 顶部炸开
    r.burstT -= dt;
    if (r.burstT <= 0) {
      r.burstT = r.type === 'refill' ? 0.55 : r.grand ? 0.4 : 0.5;
      const bx = (Math.random() * 2 - 1) * 4.8;
      const by = r.type === 'refill' ? 2.4 + Math.random() * 1.2 : 3.1 + Math.random() * 1.6;
      const bz = 0.4 + Math.random() * 2.0;
      const cA = cols[Math.floor(Math.random() * cols.length)];
      const cB = cols[Math.floor(Math.random() * cols.length)];
      this.fwPool.burst(bx, by, bz, {
        count: r.grand ? 42 : r.type === 'refill' ? 20 : 32,
        speed: r.grand ? 6.2 : 5.0,
        size: 0.15,
        life: 1.5,
        gravity: -1.5,
        drag: 0.93,
        colors: [cA, cB],
        fadePow: 1.2
      });
    }
    // 合成音效节拍
    if (r.type !== 'refill') {
      r.cueT -= dt;
      if (r.cueT <= 0) {
        r.cueT = r.grand ? 0.62 : 0.78;
        this._emit('fireworks');
      }
    }
  };

  LotteryStage3D.prototype._updateHero = function (r, t, dt) {
    const th = this.theme;
    const card = r.cards[0];
    const slot = r.slots[0];
    const isRefill = r.type === 'refill';
    const grand = r.grand;

    // 暗场
    if (!isRefill) {
      if (t >= 0.02 && this._once(r, 'dark')) {
        this._emit('heroDark');
        this.dimTarget = 1;
      }
    } else {
      if (t >= 0.12 && this._once(r, 'dark')) {
        this.dimTarget = 0.86;
      }
    }

    const flyEnd = r.flyDur;
    const flipEnd = r.flipEnd;
    const backQuat = new T.Quaternion().setFromEuler(new T.Euler(0, Math.PI, 0));
    const frontQuat = new T.Quaternion();

    // 主牌
    if (t < flyEnd) {
      const p = U.easeOutCubic(U.clamp(t / flyEnd, 0, 1));
      card.curPos.copy(card.fromPos).lerp(slot.pos, p);
      card.curPos.y += Math.sin(p * Math.PI) * 0.55;
      // 曲线旋转，起手带轻微回旋
      const spinStart = card.fromQuat.clone();
      const extra = new T.Quaternion().setFromEuler(new T.Euler(0, Math.sin(p * Math.PI) * 1.0, 0));
      card.curQuat.copy(spinStart).slerp(backQuat, p).multiply(extra);
      card.curScale = U.lerp(card.fromScale, slot.scale, p) * (1 + Math.sin(p * Math.PI) * 0.08);
    } else if (t < flipEnd) {
      const p = U.clamp((t - flyEnd) / (flipEnd - flyEnd), 0, 1);
      const e = U.easeInOutCubic(p);
      card.curPos.copy(slot.pos);
      card.curQuat.setFromEuler(new T.Euler(0, Math.PI * (1 - e), 0));
      card.curScale = slot.scale * (1 + Math.sin(p * Math.PI) * 0.045);
      if (!isRefill && this._once(r, 'flipCue')) {
        this._emit('heroFlip');
      }
    } else {
      const breathe = Math.sin(t * 1.5) * 0.018;
      card.curPos.set(slot.pos.x, slot.pos.y + Math.sin(t * 1.1) * 0.015, slot.pos.z);
      card.curQuat.setFromEuler(new T.Euler(0, Math.sin(t * 0.8) * 0.025 + breathe * 0.6, 0));
      card.curScale = slot.scale * (1 + Math.sin(t * 1.4) * 0.006);
    }
    card.group.position.copy(card.curPos);
    card.group.quaternion.copy(card.curQuat);
    card.group.scale.setScalar(card.curScale);
    card.group.visible = true;
    card.visible = true;

    // 揭晓瞬间
    if (t >= r.revealAt && this._once(r, 'reveal')) {
      if (isRefill) {
        this._emit('refillReveal');
      } else {
        this._emit('heroReveal');
      }
      const sp = this._screenPos(slot.pos);
      this._emit('confettiBurst', { x: sp.x, y: sp.y, count: isRefill ? 30 : grand ? 60 : 46, power: isRefill ? 1.0 : grand ? 1.5 : 1.25 });
      this.trailPool.burst(slot.pos.x, slot.pos.y, slot.pos.z + 0.25, {
        count: isRefill ? 34 : grand ? 70 : 54,
        speed: isRefill ? 3.4 : 4.6,
        size: 0.13,
        life: 1.2,
        gravity: -0.8,
        drag: 0.92,
        colors: th.trailCols
      });
      // 揭晓轻微脉冲环
      r.ringAt = t;
    }

    // 中央光晕
    const glowTarget = isRefill ? 0.5 : grand ? 0.62 : 0.55;
    const glowIn = U.smoothstep(0.2, r.revealAt + 0.2, t) * glowTarget;
    const pulse = 0.86 + 0.14 * Math.sin(t * 3.2);
    this.heroGlow.material.opacity = glowIn * pulse;
    const gs = (grand ? 8.4 : 7.4) * (0.94 + 0.08 * Math.sin(t * 2.4));
    this.heroGlow.scale.set(gs, gs * 0.82, 1);
    this.heroGlow.position.set(slot.pos.x, slot.pos.y + 0.05, slot.pos.z - 0.35);

    // 光柱
    const beamFade = U.smoothstep(0.3, r.revealAt + 0.4, t);
    if (isRefill) {
      this.refillBeam.material.uniforms.uOpacity.value = beamFade * (0.34 + 0.06 * Math.sin(t * 2.6));
    } else {
      let bo = beamFade * 0.46;
      if (t >= r.slamStart && t <= r.slamEnd) {
        bo = beamFade * (0.46 + 0.25 * Math.sin((t - r.slamStart) / (r.slamEnd - r.slamStart) * Math.PI));
      }
      this.beams.forEach(function (b) {
        b.material.uniforms.uOpacity.value = bo;
      });
    }

    // 王冠
    const crown = this.crown;
    if (t >= r.crownRiseStart) {
      crown.visible = true;
      const hoverPos = new T.Vector3(0, r.hoverY, 0.35);
      const slamPos = new T.Vector3(0, 0.55, 6.55);
      const startPos = new T.Vector3(0, -1.45, -0.9);
      let cPos = new T.Vector3();
      let cScale = r.hoverScale;
      let cRotY = -0.12;
      if (t < r.crownRiseEnd) {
        const p = U.easeOutCubic((t - r.crownRiseStart) / (r.crownRiseEnd - r.crownRiseStart));
        cPos.copy(startPos).lerp(hoverPos, p);
        cScale = U.lerp(0.8, r.hoverScale, p);
        cRotY = -0.35 + p * 0.23;
        if (this._once(r, 'crownRise')) {
          this._emit('crownRise');
        }
      } else if (isRefill) {
        // 补抽：王冠轻柔悬浮，不冲屏
        cPos.set(0, r.hoverY + Math.sin(t * 1.5) * 0.045, 0.35);
        cScale = r.hoverScale * (1 + 0.02 * Math.sin(t * 1.8));
        cRotY = -0.12 + Math.sin(t * 0.9) * 0.07;
      } else if (t < r.slamStart) {
        cPos.copy(hoverPos);
        cPos.y += Math.sin(t * 1.6) * 0.04;
        cRotY = -0.12 + Math.sin(t * 1.0) * 0.06;
      } else if (t < r.slamEnd) {
        const p = U.easeInCubic((t - r.slamStart) / (r.slamEnd - r.slamStart));
        cPos.copy(hoverPos).lerp(slamPos, p);
        cPos.y += Math.sin(p * Math.PI) * 0.4;
        cScale = U.lerp(r.hoverScale, r.slamScale, p);
        cRotY = -0.12 + p * 0.17;
        if (p >= 1 && !r.slamFired) {
          r.slamFired = true;
          this.shakeT = 0.62;
          this.shakeDur = 0.62;
          this.shakeAmp = grand ? 0.62 : 0.48;
          r.ringAt = t;
          this._emit('crownSlam', { grand: grand });
          this._emit('fanfare', { grand: grand });
          const sp = this._screenPos(slot.pos);
          this._emit('confettiBurst', { x: sp.x, y: sp.y - 60, count: grand ? 70 : 52, power: 1.6 });
          this.fwPool.burst(0, 0.4, 3.4, {
            count: grand ? 110 : 80,
            speed: 9.0,
            size: 0.2,
            life: 1.5,
            gravity: -1.8,
            drag: 0.93,
            colors: th.fireCols,
            fadePow: 1.25
          });
        }
      } else if (t < r.recedeEnd) {
        const p = U.easeInOutCubic((t - r.slamEnd) / (r.recedeEnd - r.slamEnd));
        cPos.copy(slamPos).lerp(hoverPos, p);
        cScale = U.lerp(r.slamScale, r.hoverScale, p);
        cRotY = -0.12;
      } else {
        cPos.set(0, r.hoverY + Math.sin(t * 1.45) * 0.045, 0.35);
        cScale = r.hoverScale * (1 + 0.015 * Math.sin(t * 1.7));
        cRotY = -0.12 + Math.sin(t * 0.85) * 0.06;
      }
      crown.position.copy(cPos);
      crown.scale.setScalar(cScale);
      crown.rotation.y = cRotY;
      crown.rotation.x = 0.04;
    } else {
      crown.visible = false;
    }

    // 冲击环
    const ringK = t - r.ringAt;
    if (ringK >= 0 && ringK < 1.0) {
      for (let i = 0; i < this.ringMesh.length; i++) {
        const delay = isRefill || r.slamFired === false ? i * 0.16 : i * 0.09;
        const dur = r.slamFired ? 0.78 : 0.62;
        const p = (ringK - (r.slamFired ? delay : 0)) / dur;
        const ring = this.ringMesh[i];
        if (r.slamFired) {
          if (p < 0 || p >= 1) {
            ring.visible = false;
            continue;
          }
          ring.visible = true;
          const e = U.easeOutCubic(p);
          const sc = U.lerp(0.6, grand ? 9.2 : 8.0, e) * (i === 1 ? 0.72 : 1);
          ring.scale.set(sc, sc, 1);
          ring.position.set(slot.pos.x, slot.pos.y, slot.pos.z + 0.7);
          ring.material.opacity = (1 - p) * (i === 1 ? 0.55 : 0.9);
        } else {
          if (i > 0) {
            ring.visible = false;
            continue;
          }
          if (p < 0 || p >= 1) {
            ring.visible = false;
            continue;
          }
          ring.visible = true;
          const e = U.easeOutCubic(p);
          const sc = U.lerp(0.5, isRefill ? 3.4 : 4.4, e);
          ring.scale.set(sc, sc, 1);
          ring.position.set(slot.pos.x, slot.pos.y, slot.pos.z + 0.7);
          ring.material.opacity = (1 - p) * 0.6;
        }
      }
    } else if (this.ringMesh[0].visible || this.ringMesh[1].visible) {
      this.ringMesh.forEach(function (ring) {
        ring.visible = false;
        ring.material.opacity = 0;
      });
    }

    // 烟花瀑布
    if (t >= r.fwStart && t <= r.fwEnd) {
      this._spawnFireworkStream(r, dt);
    }
  };

  LotteryStage3D.prototype._finishReveal = function (r) {
    // 定格
    if (r.type === 'matrix') {
      for (let i = 0; i < r.cards.length; i++) {
        const card = r.cards[i];
        const slot = r.slots[i];
        card.curPos.copy(slot.pos);
        card.curQuat.copy(slot.quat);
        card.curScale = slot.scale;
        card.group.position.copy(card.curPos);
        card.group.quaternion.copy(card.curQuat);
        card.group.scale.setScalar(card.curScale);
      }
    } else if (r.type === 'blindbox') {
      for (let i = 0; i < r.cards.length; i++) {
        const card = r.cards[i];
        const slot = r.slots[i];
        card.curPos.copy(slot.pos);
        card.curQuat.identity();
        card.curScale = slot.scale;
        card.group.position.copy(card.curPos);
        card.group.quaternion.copy(card.curQuat);
        card.group.scale.setScalar(card.curScale);
      }
    } else {
      // hero / refill
      const card = r.cards[0];
      const slot = r.slots[0];
      if (card) {
        card.curPos.copy(slot.pos);
        card.curQuat.identity();
        card.curScale = slot.scale;
        card.group.position.copy(card.curPos);
        card.group.quaternion.copy(card.curQuat);
        card.group.scale.setScalar(card.curScale);
      }
      this.crown.visible = true;
      this.crown.position.set(0, r.hoverY, 0.35);
      this.crown.scale.setScalar(r.hoverScale);
      this.crown.rotation.set(0.04, -0.12, 0);
      if (r.type === 'refill') {
        this.refillBeam.material.uniforms.uOpacity.value = 0.36;
      } else {
        this.beams.forEach(function (b) {
          b.material.uniforms.uOpacity.value = 0.42;
        });
      }
      this.heroGlow.material.opacity = r.type === 'refill' ? 0.46 : 0.5;
      this.resultFx = {
        type: r.type,
        grand: r.grand,
        hoverY: r.hoverY,
        hoverScale: r.hoverScale,
        baseTime: this.time
      };
      this._setCamGoal(7.0, 6.6, 0, 0.5);
      this.mode = 'result';
      this._emit('revealDone', { type: r.type, prize: r.prize, grand: r.grand });
      return;
    }
    // matrix / blindbox 定格
    this.resultFx = { type: r.type };
    this.mode = 'result';
    this._emit('revealDone', { type: r.type, prize: r.prize, grand: false });
  };

  /* ================= 补抽聚光 ================= */

  LotteryStage3D.prototype.playRefill = function (prize, record) {
    const key = record.employeeKey || (record.employee && record.employee.key);
    let card = this.cards[key];
    if (!card && record.employee) {
      card = this._createCard(record.employee);
      this.activeKeys[card.key] = true;
      this._renderCardFace(card);
    }
    if (!card) return false;

    // 清理上一轮定格
    this._cleanupFx();
    this._emit('sceneNormal');

    const wasResult = this.mode === 'result';
    // 隐藏非补抽牌；其余可抽牌淡出
    const losers = [];
    for (let i = 0; i < this.cardList.length; i++) {
      const c = this.cardList[i];
      if (c === card) continue;
      if (c.visible) {
        if (wasResult) {
          // 上一轮获奖牌直接隐藏
          c.group.visible = false;
          c.visible = false;
        } else {
          losers.push({
            card: c,
            fromPos: c.curPos.clone(),
            fromQuat: c.curQuat.clone(),
            fromScale: c.curScale,
            delay: (c.phase || 0) * 0.1,
            drift: new T.Vector3((Math.random() - 0.5) * 1.5, 0.4 + Math.random() * 0.5, -5.5)
          });
        }
      } else {
        c.group.visible = false;
      }
    }
    delete this.activeKeys[card.key];
    this.activeOrder = this._orderedActive();

    card.visible = true;
    card.group.visible = true;
    this._ensureHires(card);
    // 起始位置：若原位置已淡出（scale 过小），从后方飞入
    let fromPos = card.curPos.clone();
    let fromQuat = card.curQuat.clone();
    let fromScale = card.curScale;
    if (!wasResult && fromScale < 0.05) {
      fromPos.set((Math.random() - 0.5) * 2.5, 0.6, -2.2);
      fromQuat.setFromEuler(new T.Euler(0, Math.PI, 0));
      fromScale = 0.3;
    } else if (wasResult) {
      fromPos.set((Math.random() - 0.5) * 2.2, 0.4, -1.6);
      fromQuat.setFromEuler(new T.Euler(0, Math.PI, 0));
      fromScale = 0.35;
    }

    const reveal = {
      type: 'refill',
      prize: prize,
      winners: [record],
      cards: [card],
      losers: losers,
      clock: 0,
      fired: {},
      done: false,
      grand: false
    };
    // 为卡片设置固定起始姿态
    card.fromPos = fromPos;
    card.fromQuat = fromQuat;
    card.fromScale = fromScale;
    card.curPos.copy(fromPos);
    card.curQuat.copy(fromQuat);
    card.curScale = fromScale;
    card.group.position.copy(fromPos);
    card.group.quaternion.copy(fromQuat);
    card.group.scale.setScalar(fromScale);

    this._setupReveal(reveal);
    this.reveal = reveal;
    this.mode = 'reveal';
    return true;
  };

  /* ================= 回到阵型 ================= */

  LotteryStage3D.prototype.returnToFormation = function () {
    this._cleanupFx();
    this.reveal = null;
    this.resultFx = null;
    this._setDim(0);
    this._emit('sceneNormal');
    this.activeOrder = this._orderedActive();
    this.ensureLayout(true);
    this._setFormationCamera();

    this.morphCards = [];
    for (let i = 0; i < this.cardList.length; i++) {
      const c = this.cardList[i];
      if (!this.activeKeys[c.key]) {
        c.group.visible = false;
        c.visible = false;
        continue;
      }
      c.group.visible = true;
      c.visible = true;
      if (!isFinite(c.curScale) || c.curScale < 0.04) {
        c.fromPos.set((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 1.2, -1.5);
        c.fromQuat.setFromEuler(new T.Euler(0, Math.random() * 6, 0));
        c.fromScale = 0.04;
      } else {
        c.fromPos.copy(c.curPos);
        c.fromQuat.copy(c.curQuat);
        c.fromScale = c.curScale;
      }
      c.morphDelay = (c.phase * 0.1) + Math.min(0.12, i * 0.0006);
      c.morphArc = c.phase > 0.5 ? 1 : -1;
      this.morphCards.push(c);
    }
    // 把当前显示状态同步为 from
    for (let i = 0; i < this.morphCards.length; i++) {
      const c = this.morphCards[i];
      c.curPos.copy(c.fromPos);
      c.curQuat.copy(c.fromQuat);
      c.curScale = c.fromScale;
      c.group.position.copy(c.curPos);
      c.group.quaternion.copy(c.curQuat);
      c.group.scale.setScalar(Math.max(0.001, c.curScale));
    }
    this.morphClock = 0;
    this.mode = 'morph';
  };

  LotteryStage3D.prototype._cleanupFx = function () {
    if (!this.coreGlow) return;
    this.coreGlow.visible = false;
    this.coreGlow.material.opacity = 0;
    if (this.crown) this.crown.visible = false;
    if (this.heroGlow) {
      this.heroGlow.visible = false;
      this.heroGlow.material.opacity = 0;
    }
    if (this.beams) {
      this.beams.forEach(function (b) {
        b.visible = false;
        b.material.uniforms.uOpacity.value = 0;
      });
    }
    if (this.refillBeam) {
      this.refillBeam.visible = false;
      this.refillBeam.material.uniforms.uOpacity.value = 0;
    }
    if (this.ringMesh) {
      this.ringMesh.forEach(function (r) {
        r.visible = false;
        r.material.opacity = 0;
      });
    }
    if (this.fwPool) this.fwPool.clear();
    if (this.trailPool) this.trailPool.clear();
    this.shakeT = 0;
  };

  LotteryStage3D.prototype._setDim = function (v) {
    this.dimTarget = v;
  };

  LotteryStage3D.prototype._applyDim = function (dt) {
    const k = 1 - Math.exp(-3.4 * dt);
    this.dim += (this.dimTarget - this.dim) * k;
    const d = this.dim * this.theme.darkDim;
    const f = 1 - d;
    this.hemiLight.intensity = this.theme.hemiInt * (f * 0.92 + 0.08);
    this.ambientLight.intensity = this.theme.ambientInt * f;
    this.dirLight.intensity = this.theme.dirInt * (f * 0.85);
    this.pointA.intensity = this.theme.pointInt * f;
    this.pointB.intensity = this.theme.pointInt * f;
    if (this.dust) this.dust.setOpacity(1 - this.dim * 0.55);
    if (this.glowMain) {
      this.glowMain.material.opacity = this.theme.glowMainOp * (1 - this.dim * 0.62);
      this.glowLeft.material.opacity = this.theme.glowSideOp * (1 - this.dim * 0.62);
      this.glowRight.material.opacity = this.theme.glowSideOp * (1 - this.dim * 0.62);
    }
  };

  /* ================= 相机与主循环 ================= */

  LotteryStage3D.prototype._updateCamera = function (dt) {
    const k = 1 - Math.exp(-3.2 * dt);
    const cs = this.camState;
    const g = this.camGoal;
    cs.w += (g.w - cs.w) * k;
    cs.h += (g.h - cs.h) * k;
    cs.lx += (g.lx - cs.lx) * k;
    cs.ly += (g.ly - cs.ly) * k;

    const tan = Math.tan((this.camera.fov * Math.PI) / 360);
    const aspect = this.camera.aspect || 16 / 9;
    let dist = Math.max(cs.h / 2 / tan, cs.w / 2 / (tan * aspect));
    dist = dist * 1.03 + 1.0;

    let sx = 0;
    let sy = 0;
    if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt);
      const ratio = this.shakeT / this.shakeDur;
      const amp = this.shakeAmp * ratio * ratio;
      sx = (Math.random() - 0.5) * 2 * amp;
      sy = (Math.random() - 0.5) * 2 * amp;
    }
    const desired = new T.Vector3(cs.lx + sx, cs.ly + sy, dist);
    const follow = 1 - Math.exp(-5.5 * dt);
    this.camera.position.lerp(desired, follow);
    this.camera.lookAt(cs.lx + sx * 0.5, cs.ly + sy * 0.5, 0);
  };

  LotteryStage3D.prototype._trackPerf = function (dt) {
    this._perfAcc += dt;
    this._perfFrames++;
    if (this._perfAcc >= 1.2) {
      const fps = this._perfFrames / this._perfAcc;
      this._perfAcc = 0;
      this._perfFrames = 0;
      if (fps < 27) {
        this._slowStreak++;
        if (this._slowStreak >= 2) this.lowPerf = true;
      } else {
        this._slowStreak = 0;
        if (fps > 46) this.lowPerf = false;
      }
    }
  };

  LotteryStage3D.prototype._tick = function (now) {
    requestAnimationFrame(this._tick);
    const tNow = now || performance.now();
    let dt = (tNow - this._last) / 1000;
    this._last = tNow;
    if (!isFinite(dt) || dt <= 0) dt = 0.016;
    dt = Math.min(0.05, dt);
    this.time += dt;
    this.frame++;
    this._trackPerf(dt);

    // 背景
    if (this.ribbons) {
      for (let i = 0; i < this.ribbons.length; i++) {
        this.ribbons[i].material.uniforms.uTime.value = this.time;
      }
    }
    this.dust.update(dt, this.time);
    if (this.glowMain) {
      const p = 1 + 0.035 * Math.sin(this.time * 0.8);
      this.glowMain.scale.set(19 * p, 12 * p, 1);
    }

    const n = this.activeOrder.length;
    const tPos = new T.Vector3();
    const tQuat = new T.Quaternion();

    if (this.mode === 'idle') {
      for (let i = 0; i < n; i++) {
        const card = this.cards[this.activeOrder[i]];
        if (!card) continue;
        if (!card.group.visible) {
          card.group.visible = true;
          card.visible = true;
        }
        const sc = this._formationPose(i, n, this.time, tPos, tQuat);
        card.curPos.copy(tPos);
        card.curQuat.copy(tQuat);
        card.curScale = sc;
        card.group.position.copy(tPos);
        card.group.quaternion.copy(tQuat);
        card.group.scale.setScalar(sc);
      }
    } else if (this.mode === 'morph') {
      this._updateMorph(dt);
    } else if (this.mode === 'spin') {
      this._updateSpin(dt);
    } else if (this.mode === 'reveal') {
      this._updateReveal(dt);
    } else if (this.mode === 'result') {
      if (this.resultFx && this.resultFx.type !== 'matrix' && this.resultFx.type !== 'blindbox') {
        // 王冠与光晕轻微悬浮
        const lt = this.time - this.resultFx.baseTime;
        const hov = this.resultFx;
        this.crown.position.y = hov.hoverY + Math.sin(lt * 1.4) * 0.04;
        this.crown.rotation.y = -0.12 + Math.sin(lt * 0.85) * 0.06;
        this.heroGlow.material.opacity = (hov.type === 'refill' ? 0.46 : 0.5) * (0.9 + 0.1 * Math.sin(lt * 2.2));
      }
    }

    this.trailPool.update(dt);
    this.fwPool.update(dt);
    this._applyDim(dt);
    this._updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
  };

  LotteryStage3D.prototype.getMode = function () {
    return this.mode;
  };

  LotteryStage3D.prototype.getSpinElapsed = function () {
    if (this.mode !== 'spin') return 0;
    return (performance.now() - (this._lastSpinAt || performance.now())) / 1000;
  };

  window.LotteryStage3D = LotteryStage3D;
  window.LotteryStage3D.THEMES = THEMES;
})();
