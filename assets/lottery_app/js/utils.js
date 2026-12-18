/* 2027 年会抽奖大屏 · 通用工具（经典脚本，无模块依赖） */
(function () {
  'use strict';

  const U = {};

  U.$ = function (sel, root) {
    return (root || document).querySelector(sel);
  };

  U.$$ = function (sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  };

  U.escapeHTML = function (value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  U.escapeAttr = U.escapeHTML;

  U.clamp = function (v, min, max) {
    return Math.min(max, Math.max(min, v));
  };

  U.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };

  U.smoothstep = function (edge0, edge1, x) {
    const t = U.clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  U.easeInCubic = function (t) {
    return t * t * t;
  };

  U.easeOutCubic = function (t) {
    return 1 - Math.pow(1 - t, 3);
  };

  U.easeInOutCubic = function (t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  };

  U.easeOutBack = function (t) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  };

  U.easeOutQuint = function (t) {
    return 1 - Math.pow(1 - t, 5);
  };

  U.pad2 = function (n) {
    return n < 10 ? '0' + n : String(n);
  };

  U.formatTime = function (ts) {
    const d = ts ? new Date(ts) : new Date();
    return (
      d.getFullYear() + '-' + U.pad2(d.getMonth() + 1) + '-' + U.pad2(d.getDate()) +
      ' ' + U.pad2(d.getHours()) + ':' + U.pad2(d.getMinutes()) + ':' + U.pad2(d.getSeconds())
    );
  };

  U.formatDateCN = function (ts) {
    const d = ts ? new Date(ts) : new Date();
    return d.getFullYear() + '.' + U.pad2(d.getMonth() + 1) + '.' + U.pad2(d.getDate());
  };

  U.formatFileStamp = function (date) {
    const d = date || new Date();
    return (
      d.getFullYear() + U.pad2(d.getMonth() + 1) + U.pad2(d.getDate()) +
      '-' + U.pad2(d.getHours()) + U.pad2(d.getMinutes())
    );
  };

  U.deepClone = function (obj) {
    return JSON.parse(JSON.stringify(obj));
  };

  U.uid = function (prefix) {
    const rand = Math.floor(Math.random() * 0xffffff).toString(36);
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + rand;
  };

  /* 公平抽选使用浏览器加密随机数（无模偏差） */
  U.secureRandomInt = function (maxExclusive) {
    if (maxExclusive <= 0) return 0;
    const cryptoObj = window.crypto || window.msCrypto;
    if (!cryptoObj || !cryptoObj.getRandomValues) {
      return Math.floor(Math.random() * maxExclusive);
    }
    const range = 0x100000000;
    const limit = Math.floor(range / maxExclusive) * maxExclusive;
    const buf = new Uint32Array(1);
    let value;
    do {
      cryptoObj.getRandomValues(buf);
      value = buf[0];
    } while (value >= limit);
    return value % maxExclusive;
  };

  U.secureShuffle = function (arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = U.secureRandomInt(i + 1);
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  };

  U.sampleWithoutReplacement = function (items, count) {
    const pool = items.slice();
    const n = Math.min(count, pool.length);
    const picked = [];
    for (let i = 0; i < n; i++) {
      const j = i + U.secureRandomInt(pool.length - i);
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
      picked.push(pool[i]);
    }
    return picked;
  };

  /* 视觉特效用的可复现伪随机数 */
  U.mulberry32 = function (seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  U.hashString = function (str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };

  U.downloadBlob = function (blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      try {
        document.body.removeChild(a);
      } catch (e) {}
      URL.revokeObjectURL(url);
    }, 2500);
  };

  U.isEditableTarget = function (target) {
    if (!target) return false;
    const tag = (target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
    return !!target.isContentEditable;
  };

  U.debounce = function (fn, wait) {
    let timer = null;
    return function () {
      const ctx = this;
      const args = arguments;
      clearTimeout(timer);
      timer = setTimeout(function () {
        fn.apply(ctx, args);
      }, wait || 100);
    };
  };

  window.LotteryUtils = U;
})();
