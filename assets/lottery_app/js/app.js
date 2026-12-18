/* 2027 公司年会抽奖大屏 · 应用装配层
 * 串联 LotteryStore / LotteryStage3D / LotteryAudio / Confetti2D / LotteryRoster / LotteryExporter
 * 状态机：IDLE → SPIN → REVEAL → RESULT → IDLE
 */
(function () {
  'use strict';

  const U = window.LotteryUtils;
  const E = window.LotteryExporter;
  const R = window.LotteryRoster;
  const Store = window.LotteryStore;

  function el(id) {
    return document.getElementById(id);
  }

  if (!U || !E || !R || !Store || !window.LotteryStage3D || !window.LotteryAudio || !window.Confetti2D) {
    const wrap = document.getElementById('toast-wrap');
    if (wrap) {
      const div = document.createElement('div');
      div.className = 'toast show error';
      div.textContent = '底层模块加载不完整，请确认 lib/ 与 js/ 目录完整。';
      wrap.appendChild(div);
    }
    return;
  }

  /* ================= 基础数据与实例 ================= */

  let sample = { roster: [], sourceName: '内置示例名单（200 人排练池）' };
  try {
    const built = R.getSampleRoster();
    sample = { roster: built.roster, sourceName: built.sourceName || '内置示例名单（200 人排练池）' };
  } catch (e) {
    console.error('示例名单解析失败', e);
  }

  const store = new Store({ roster: sample.roster, sourceName: sample.sourceName });

  const stage = new window.LotteryStage3D({
    canvas: el('stage-canvas'),
    onEvent: handleStageEvent
  });
  const confetti = new window.Confetti2D(el('confetti-canvas'), { theme: store.state.theme });
  const audio = new window.LotteryAudio({ muted: !!store.state.muted });

  // sphere 只是星云球视觉预览，不是 stage 的静态阵型
  if (store.state.formation === 'sphere') {
    store.updateSettings({ formation: '2027' });
  }

  let appState = 'IDLE'; // IDLE / SPIN / REVEAL / RESULT
  let currentPrizeId = pickInitialPrizeId();
  let spinningPrizeId = null;
  let spinStartedAt = 0;
  let activeModal = null;
  let confirmResolver = null;
  let pendingImport = null;
  let pureHintShown = false;
  let dragCounter = 0;

  const posterState = {
    candidates: [],
    index: 0,
    canvas: null,
    blob: null,
    record: null,
    prize: null,
    filename: ''
  };

  const FORMATION_KEYS = ['2027', 'sphere', 'helix', 'ring'];
  const PREVIEW_REVEAL = {
    matrix: { name: '阶梯矩阵', min: 1, max: 20 },
    blindbox: { name: '盲盒翻转', min: 1, max: 5 },
    spotlight: { name: '聚光王冠', min: 1, max: 1 }
  };

  function pickInitialPrizeId() {
    const s = store.state;
    if (s.lastDrawnPrizeId && store.getPrize(s.lastDrawnPrizeId)) return s.lastDrawnPrizeId;
    const next = store.getNextPendingPrize();
    if (next) return next.id;
    return s.prizes[0] ? s.prizes[0].id : null;
  }

  function effectiveFormation() {
    const f = store.state.formation;
    return f === 'helix' || f === 'ring' ? f : '2027';
  }

  function nearestPendingAfter(prizeId) {
    const list = store.state.prizes.slice().sort(function (a, b) { return a.order - b.order; });
    const cur = list.find(function (p) { return p.id === prizeId; });
    if (cur) {
      const after = list.find(function (p) { return p.status === 'pending' && p.order > cur.order; });
      if (after) return after;
    }
    return store.getNextPendingPrize();
  }

  /* ================= 初始化舞台与主题 ================= */

  function applyTheme(key, persist) {
    const k = key === 'aurora' ? 'aurora' : 'red';
    if (persist !== false) store.updateSettings({ theme: k });
    document.body.dataset.theme = k;
    stage.setTheme(k);
    confetti.setTheme(k);
    if (activeModal === 'poster' && posterState.candidates.length) {
      generatePosterPreview();
    }
    renderAll();
    return k;
  }

  function applyMute(muted) {
    const m = typeof muted === 'boolean' ? muted : !store.state.muted;
    store.updateSettings({ muted: m });
    audio.setMuted(m);
    updateControlState();
    return m;
  }

  function applyPureMode(on) {
    const pure = !!on;
    store.updateSettings({ pure: pure });
    document.body.classList.toggle('pure-mode', pure);
    if (pure) {
      closeDrawer();
      closeModals();
      if (!pureHintShown) {
        pureHintShown = true;
        showToast('按 H 显示控制栏 · 空格抽奖 · F 全屏 · M 静音', 'info', 2200);
      }
    }
    renderAll();
    return pure;
  }

  function syncRosterToStage() {
    stage.setRoster(store.getEligibleEmployees(), effectiveFormation());
    confetti.clear();
    audio.stopSpin(0.08);
    appState = 'IDLE';
    spinningPrizeId = null;
  }

  // 初始应用状态
  document.body.dataset.theme = store.state.theme === 'aurora' ? 'aurora' : 'red';
  stage.setTheme(store.state.theme);
  confetti.setTheme(store.state.theme);
  audio.setMuted(store.state.muted);
  document.body.classList.toggle('pure-mode', !!store.state.pure);
  stage.setRoster(store.getEligibleEmployees(), effectiveFormation());

  if (!store.storageOK) {
    setTimeout(function () {
      showToast('本地存储不可用：抽奖记录可能无法持久保存，请关闭无痕模式或检查存储权限。', 'warn', 4600);
    }, 600);
  }

  /* ================= 舞台事件 → 音效 / 礼花 / 揭晓完成 ================= */

  function handleStageEvent(type, data) {
    data = data || {};
    const theme = store.state.theme;
    switch (type) {
      case 'matrixStart':
        audio.playCue('matrixChord');
        break;
      case 'matrixLand':
        audio.playCue('land', { index: data.index });
        if (data.x != null) confetti.burstScreen(data.x, data.y, 10, theme, { power: 0.55 });
        break;
      case 'confettiRain':
        confetti.startRain(data.duration || 4.6, theme, { rate: 42, strength: 1.1 });
        audio.playCue('confetti');
        break;
      case 'blindboxOpen':
        audio.playCue('blindboxOpen');
        break;
      case 'blindboxFlip':
        audio.playCue('blindboxFlip', { index: data.index });
        break;
      case 'blindboxReveal':
        audio.playCue('blindboxReveal', { index: data.index });
        confetti.burstScreen(data.x, data.y, 26, theme, { power: 0.9 });
        break;
      case 'confettiBurst':
        confetti.burstScreen(data.x, data.y, data.count || 26, theme, { power: data.power || 1 });
        break;
      case 'heroDark':
        audio.playCue('darkRiser');
        break;
      case 'heroFlip':
        audio.playCue('heroFlip');
        break;
      case 'heroReveal':
        audio.playCue('heroReveal');
        break;
      case 'refillReveal':
        audio.playCue('refillReveal');
        break;
      case 'crownRise':
        audio.playCue('crownRise');
        break;
      case 'crownSlam':
        audio.playCue('crownSlam');
        break;
      case 'fanfare':
        audio.playCue('fanfare', { grand: !!data.grand });
        break;
      case 'fireworks':
        audio.playCue('fireworks');
        break;
      case 'revealDone':
        onRevealDone(data);
        break;
      default:
        break;
    }
  }

  function onRevealDone(data) {
    appState = 'RESULT';
    spinningPrizeId = null;
    if (data && data.prize && data.prize.id) currentPrizeId = data.prize.id;
    renderAll();
  }

  /* ================= 抽奖状态机 ================= */

  function resolveStartPrize() {
    const selected = store.getPrize(currentPrizeId);
    if (selected && selected.status === 'pending') return selected;
    return store.getNextPendingPrize();
  }

  function startSpin() {
    if (appState !== 'IDLE') {
      if (appState === 'RESULT') {
        const next = store.getNextPendingPrize();
        if (!next) return false;
        return startSpinFor(next);
      }
      return false;
    }
    const prize = resolveStartPrize();
    if (!prize) {
      showToast('全部奖项已抽完，可按 T 换主题或导入新名单开启新场次。', 'info');
      return false;
    }
    return startSpinFor(prize);
  }

  function startSpinFor(prize) {
    if (!prize || prize.status !== 'pending') return false;
    const need = parseInt(prize.count, 10) || 0;
    const eligible = store.getEligibleCount();
    if (eligible < need) {
      showToast('可抽人数不足：' + prize.name + ' 需要 ' + need + ' 人，当前仅剩 ' + eligible + ' 人。请调整奖项名额或导入名单。', 'error', 4200);
      return false;
    }
    audio.unlock();
    currentPrizeId = prize.id;
    spinningPrizeId = prize.id;
    appState = 'SPIN';
    spinStartedAt = performance.now();
    stage.startSpin();
    audio.startSpin();
    renderAll();
    return true;
  }

  function stopSpin(force) {
    if (force === undefined) force = true;
    if (appState !== 'SPIN') return false;
    const elapsed = performance.now() - spinStartedAt;
    if (!force && elapsed < 900) {
      return false;
    }
    const prizeId = spinningPrizeId;
    if (!prizeId) return false;
    const res = store.drawPrize(prizeId);
    audio.stopSpin();
    if (!res.ok) {
      showToast(res.error || '开奖失败', 'error', 4200);
      spinningPrizeId = null;
      appState = 'IDLE';
      stage.returnToFormation();
      renderAll();
      return false;
    }
    const out = res.result;
    const prize = out.prize;
    const winners = out.winners;
    currentPrizeId = prize.id;
    spinningPrizeId = null;
    appState = 'REVEAL';
    audio.playCue('stop');
    renderAll();
    const ok = stage.stopSpin(prize, winners);
    if (!ok) {
      appState = 'RESULT';
      renderAll();
    }
    return true;
  }

  function executeSpace() {
    audio.unlock();
    if (appState === 'IDLE') {
      startSpin();
    } else if (appState === 'SPIN') {
      stopSpin(false);
    } else if (appState === 'REVEAL') {
      // 揭晓期间忽略空格，防误触跳过高潮
    } else if (appState === 'RESULT') {
      const next = store.getNextPendingPrize();
      if (next) {
        startSpinFor(next);
      } else {
        returnToFormation();
      }
    }
  }

  function returnToFormation() {
    if (appState === 'SPIN' || appState === 'REVEAL') return false;
    audio.stopSpin(0.08);
    stage.returnToFormation();
    appState = 'IDLE';
    spinningPrizeId = null;
    renderAll();
    return true;
  }

  function setFormation(name) {
    if (FORMATION_KEYS.indexOf(name) < 0) return false;
    if (appState === 'SPIN' || appState === 'REVEAL') {
      showToast('抽奖与揭晓进行中，暂不能切换阵型', 'warn');
      return false;
    }
    store.updateSettings({ formation: name });
    if (name === 'sphere') {
      appState = 'IDLE';
      spinningPrizeId = null;
      stage.startSpin();
      renderAll();
      return true;
    }
    if (stage.getMode() === 'idle') {
      stage.setFormation(name);
    } else {
      stage.setFormation(name);
      stage.returnToFormation();
    }
    if (appState === 'RESULT') appState = 'IDLE';
    spinningPrizeId = null;
    renderAll();
    return true;
  }

  function selectPrize(prizeId) {
    if (appState === 'SPIN' || appState === 'REVEAL') return false;
    const p = store.getPrize(prizeId);
    if (!p) return false;
    currentPrizeId = prizeId;
    renderAll();
    return true;
  }

  /* ================= 作废 / 补抽 ================= */

  function voidAndRefill(recordId) {
    if (appState === 'SPIN' || appState === 'REVEAL') {
      showToast('抽奖或揭晓进行中，暂不能作废/补抽', 'warn');
      return false;
    }
    const res = store.refillWinner(recordId);
    if (!res.ok) {
      showToast(res.error || '补抽失败', 'error', 4000);
      return false;
    }
    const out = res.result;
    const prize = out.prize;
    const replacement = out.replacement;
    const voided = out.voided;
    currentPrizeId = prize.id;
    audio.unlock();
    appState = 'REVEAL';
    spinningPrizeId = null;
    const theme = store.state.theme;
    const sp = { x: window.innerWidth / 2, y: window.innerHeight * 0.42 };
    confetti.burstScreen(sp.x, sp.y, 26, theme, { power: 1 });
    const played = stage.playRefill(prize, replacement);
    if (!played) appState = 'RESULT';
    renderAll();
    showToast('已作废 ' + voided.employee.name + '（' + prize.name + '），补抽：' + replacement.employee.name, 'success', 3400);
    return replacement;
  }

  function onVoidClick(recordId) {
    const rec = store.state.winners.find(function (w) { return w.recordId === recordId; });
    if (!rec) return;
    askConfirm(
      '确认缺席作废',
      '将把「' + rec.employee.name + '」在「' + rec.prizeName + '」中的中奖记录标记为已作废（不回到抽奖池），并立即从合格池补抽 1 人顶替该名额。\n\n该操作会原子写入本地记录，补抽完成后原记录不可撤销。',
      '缺席作废并补抽 1 人'
    ).then(function (ok) {
      if (ok) voidAndRefill(recordId);
    });
  }

  /* ================= 临时加奖 ================= */

  function addTempPrize(opts) {
    const res = store.addTempPrize(opts || {});
    if (!res.ok) return res;
    const prize = res.result.prize;
    if (appState !== 'SPIN' && appState !== 'REVEAL') {
      currentPrizeId = prize.id;
    }
    renderAll();
    return { ok: true, prize: prize };
  }

  function openTempModal() {
    if (appState === 'SPIN' || appState === 'REVEAL') {
      showToast('抽奖或揭晓进行中，暂不能临时加奖', 'warn');
      return false;
    }
    el('temp-name').value = '特别奖';
    el('temp-reveal').value = 'matrix';
    el('temp-count').value = '1';
    el('temp-error').textContent = '';
    updateTempHint();
    showModal('modal-temp', 'temp');
    setTimeout(function () { try { el('temp-name').focus(); el('temp-name').select(); } catch (e) {} }, 30);
    return true;
  }

  function updateTempHint() {
    const reveal = el('temp-reveal').value;
    const spec = PREVIEW_REVEAL[reveal] || PREVIEW_REVEAL.matrix;
    const eligible = store.getEligibleCount();
    const countInput = el('temp-count');
    countInput.min = String(spec.min);
    countInput.max = String(spec.max);
    let val = parseInt(countInput.value, 10);
    if (!isFinite(val) || val < spec.min) val = spec.min;
    if (val > spec.max) val = spec.max;
    countInput.value = String(val);
    el('temp-hint').textContent = spec.name + '：支持 ' + spec.min + '–' + spec.max + ' 人；当前剩余可抽 ' + eligible + ' 人，临时奖项人数不得超过剩余人数。';
  }

  function submitTempPrize() {
    const name = el('temp-name').value.trim();
    const count = parseInt(el('temp-count').value, 10);
    const reveal = el('temp-reveal').value;
    el('temp-error').textContent = '';
    const res = addTempPrize({ name: name, count: count, reveal: reveal });
    if (!res.ok) {
      el('temp-error').textContent = res.error || '加奖失败';
      return;
    }
    closeModals();
    showToast('已追加临时奖项：' + res.prize.name + ' · ' + res.prize.count + ' 名（' + (PREVIEW_REVEAL[res.prize.reveal] || {}).name + '）', 'success', 3000);
  }

  /* ================= 名单导入 ================= */

  function handleFile(file) {
    if (!file) return;
    if (appState === 'SPIN' || appState === 'REVEAL') {
      showToast('抽奖或揭晓进行中，暂不能导入名单', 'warn');
      return;
    }
    showToast('正在解析名单：' + (file.name || '文件'), 'info', 1400);
    R.parseFile(file).then(function (table) {
      openImportPreview(table, file.name);
    }).catch(function (err) {
      showToast('导入失败：' + ((err && err.message) || err), 'error', 4600);
    });
  }

  function fillMappingSelect(selectId, table, mappedCol) {
    const sel = el(selectId);
    sel.innerHTML = '';
    const optNone = document.createElement('option');
    optNone.value = '';
    optNone.textContent = '— 不使用 —';
    sel.appendChild(optNone);
    for (let i = 0; i < table.columnLabels.length; i++) {
      const opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = table.columnLabels[i];
      sel.appendChild(opt);
    }
    sel.value = mappedCol == null ? '' : String(mappedCol);
  }

  function openImportPreview(table, fileName) {
    pendingImport = {
      table: table,
      fileName: fileName || table.fileName || '导入名单',
      built: null
    };
    fillMappingSelect('map-name', table, table.mapping.name);
    fillMappingSelect('map-id', table, table.mapping.id);
    fillMappingSelect('map-dept', table, table.mapping.dept);
    fillMappingSelect('map-tenure', table, table.mapping.tenure);
    const radios = document.querySelectorAll('input[name="import-mode"]');
    Array.prototype.forEach.call(radios, function (r) { if (r.value === 'preserve') r.checked = true; });
    el('import-source').textContent = '来源文件：' + (fileName || table.fileName) + (table.sheetName ? ' · 工作表：' + table.sheetName : '') + ' · 原始行数 ' + (table.rawRowCount || 0);
    rebuildImportPreview();
    showModal('modal-import', 'import');
  }

  function readImportMapping() {
    function v(id) {
      const raw = el(id).value;
      return raw === '' ? null : parseInt(raw, 10);
    }
    return { name: v('map-name'), id: v('map-id'), dept: v('map-dept'), tenure: v('map-tenure') };
  }

  function rebuildImportPreview() {
    if (!pendingImport) return;
    const table = pendingImport.table;
    const mapping = readImportMapping();
    const built = R.buildRoster(table, mapping, pendingImport.fileName);
    pendingImport.built = built;

    const stats = built.stats || {};
    const statHtml = [
      { num: stats.total || 0, label: '有效人数' },
      { num: stats.rawRows || 0, label: '原始行数' },
      { num: stats.skippedEmpty || 0, label: '缺姓名跳过' },
      { num: stats.duplicateIds || 0, label: '重复工号跳过' },
      { num: stats.missingId || 0, label: '无工号（降级识别）' }
    ].map(function (s) {
      return '<div class="stat-box"><div class="stat-num">' + s.num + '</div><div class="stat-label">' + s.label + '</div></div>';
    }).join('');
    el('import-stats').innerHTML = statHtml;

    const dist = built.distribution || [];
    const maxCount = dist.reduce(function (m, d) { return Math.max(m, d.count); }, 1);
    if (dist.length) {
      el('import-dist').innerHTML = dist.slice(0, 12).map(function (d) {
        const pct = Math.max(4, Math.round(d.count / maxCount * 100));
        return '<div class="dist-row"><span class="dist-name">' + U.escapeHTML(d.name) + '</span><span class="dist-bar"><i style="width:' + pct + '%"></i></span><span class="dist-count">' + d.count + '</span></div>';
      }).join('');
    } else {
      el('import-dist').innerHTML = '<div class="form-hint">暂无可显示部门</div>';
    }

    const msgs = built.messages || [];
    el('import-messages').innerHTML = msgs.map(function (m) {
      return '<li>' + U.escapeHTML(m) + '</li>';
    }).join('');

    el('import-error').textContent = built.ok ? '' : (built.error || '未识别到有效名单');
    el('btn-import-confirm').disabled = !built.ok;
  }

  function confirmImport() {
    if (!pendingImport || !pendingImport.built || !pendingImport.built.ok) return;
    const modeEl = document.querySelector('input[name="import-mode"]:checked');
    const mode = modeEl && modeEl.value === 'new' ? 'new' : 'preserve';
    const built = pendingImport.built;
    const sourceName = pendingImport.fileName + '（' + built.stats.total + ' 人）';
    const res = store.replaceRoster(built.roster, mode, sourceName);
    if (!res.ok) {
      el('import-error').textContent = res.error || '换池失败';
      showToast(res.error || '换池失败', 'error', 4200);
      return;
    }
    pendingImport = null;
    closeModals();
    currentPrizeId = pickInitialPrizeId();
    syncRosterToStage();
    renderAll();
    showToast('名单已更新：' + built.stats.total + ' 人 · ' + (mode === 'new' ? '已开启新场次' : '已保留中奖记录'), 'success', 3200);
  }

  /* ================= 导出 CSV / 电子喜报 ================= */

  function exportCSV() {
    const valid = store.getValidWinners();
    if (!valid.length) {
      showToast('暂无有效中奖记录，无法导出中奖名单 CSV', 'warn');
      return null;
    }
    const res = E.exportCSV(store.snapshot());
    if (res) showToast('已导出 ' + res.count + ' 条有效中奖记录：' + res.filename, 'success', 3200);
    return res;
  }

  function renderPosterCandidates() {
    const box = el('poster-candidates');
    const field = el('poster-cand-field');
    const list = posterState.candidates;
    if (!list.length) {
      box.innerHTML = '';
      field.classList.add('hidden');
      return;
    }
    field.classList.toggle('hidden', list.length <= 1);
    box.innerHTML = list.map(function (c, i) {
      const label = (c.record.employee.name || '') + ' · ' + (c.prize ? c.prize.name : c.record.prizeName || '');
      return '<button class="cand-btn' + (i === posterState.index ? ' active' : '') + '" type="button" data-poster-idx="' + i + '">' + U.escapeHTML(label) + '</button>';
    }).join('');
  }

  function generatePosterPreview() {
    const c = posterState.candidates[posterState.index];
    if (!c) return false;
    try {
      const canvas = E.generatePosterCanvas({
        record: c.record,
        prize: c.prize,
        state: store.snapshot(),
        theme: store.state.theme
      });
      posterState.canvas = canvas;
      posterState.record = c.record;
      posterState.prize = c.prize;
      posterState.blob = null;
      posterState.filename = E.getPosterFilename(c.record, c.prize, store.state);
      el('poster-preview').src = canvas.toDataURL('image/png');
      el('poster-filename').textContent = '文件名：' + posterState.filename;
      el('poster-meta').innerHTML =
        '<strong>' + U.escapeHTML(c.record.employee.name) + '</strong> · ' + U.escapeHTML(c.record.employee.dept || '未填部门') +
        (c.record.employee.id ? ' · 工号 ' + U.escapeHTML(c.record.employee.id) : '') +
        '<br>奖项：<strong>' + U.escapeHTML(c.prize ? c.prize.name : c.record.prizeName) + '</strong>' +
        (c.record.refill ? '（补抽 · 顶替 ' + U.escapeHTML(c.record.replacesName || '原中奖人') + '）' : '') +
        '<br>规格：1600 × 2400 PNG · 当前主题：' + (store.state.theme === 'aurora' ? '深空极光' : '盛世红金');
      E.canvasToBlob(canvas).then(function (blob) {
        if (posterState.canvas === canvas) posterState.blob = blob;
      }).catch(function () {});
      return true;
    } catch (err) {
      showToast('喜报生成失败：' + ((err && err.message) || err), 'error', 4000);
      return false;
    }
  }

  function openPosterModal() {
    const candidates = store.getPosterCandidates();
    if (!candidates.length) {
      showToast('暂无有效中奖记录，先完成一轮抽奖再生成电子喜报', 'warn', 3200);
      return false;
    }
    posterState.candidates = candidates;
    posterState.index = 0;
    renderPosterCandidates();
    if (!generatePosterPreview()) return false;
    showModal('modal-poster', 'poster');
    return true;
  }

  function downloadPoster() {
    if (!posterState.canvas || !posterState.record) {
      if (!openPosterModal()) return false;
    }
    const filename = posterState.filename || E.getPosterFilename(posterState.record, posterState.prize, store.state);
    const finish = function (blob) {
      if (!blob) {
        showToast('喜报图片生成失败', 'error');
        return;
      }
      U.downloadBlob(blob, filename);
      showToast('已开始下载：' + filename, 'success', 2800);
    };
    if (posterState.blob) {
      finish(posterState.blob);
      return true;
    }
    const canvas = posterState.canvas;
    E.canvasToBlob(canvas).then(function (blob) {
      posterState.blob = blob;
      finish(blob);
    }).catch(function (err) {
      showToast('喜报图片生成失败：' + ((err && err.message) || err), 'error', 3600);
    });
    return true;
  }

  function exportPosterPreview() {
    if (!store.getPosterCandidates().length) {
      return Promise.resolve({ ok: false, error: '暂无有效中奖记录' });
    }
    if (!posterState.canvas || !store.getPosterCandidates().some(function (c) { return c.record.recordId === (posterState.record && posterState.record.recordId); })) {
      posterState.candidates = store.getPosterCandidates();
      posterState.index = 0;
      renderPosterCandidates();
      generatePosterPreview();
    } else {
      // 重新按当前状态生成
      generatePosterPreview();
    }
    showModal('modal-poster', 'poster');
    return Promise.resolve({
      ok: true,
      filename: posterState.filename,
      width: posterState.canvas ? posterState.canvas.width : 1600,
      height: posterState.canvas ? posterState.canvas.height : 2400,
      preview: el('poster-preview').src
    });
  }

  /* ================= 重置进度 ================= */

  function resetProgress() {
    if (appState === 'SPIN' || appState === 'REVEAL') {
      showToast('抽奖或揭晓进行中，暂不能重置进度', 'warn');
      return false;
    }
    const res = store.resetProgress();
    if (!res.ok) {
      showToast(res.error || '重置失败', 'error', 4000);
      return false;
    }
    currentPrizeId = pickInitialPrizeId();
    syncRosterToStage();
    renderAll();
    showToast('已重置奖项进度与中奖记录（名单保留）', 'success', 2800);
    return true;
  }

  /* ================= 界面渲染 ================= */

  function renderAll() {
    const titleText = store.state.eventTitle || '2027 公司年会抽奖';
    el('event-title').textContent = titleText;
    document.title = titleText + '大屏';
    const enSubEl = el('top-en-sub');
    if (enSubEl && store.state.eventEnSub) enSubEl.textContent = store.state.eventEnSub;
    const cnSubEl = el('top-cn-sub');
    if (cnSubEl && store.state.eventCnSub) cnSubEl.textContent = store.state.eventCnSub;
    const heroBtn = el('btn-formation-hero');
    if (heroBtn) {
      const heroLabel = String((window.LOTTERY_CONFIG && window.LOTTERY_CONFIG.heroText) || store.state.heroText || '2027').trim() || '2027';
      heroBtn.innerHTML = U.escapeHTML(heroLabel) + ' <kbd>1</kbd>';
    }
    renderTopMeta();
    renderPrizeStrip();
    renderStatusBar();
    renderDrawer();
    updateControlState();
  }

  function renderTopMeta() {
    const total = store.state.roster.length;
    const remaining = store.getEligibleCount();
    const valid = store.getValidWinners().length;
    el('roster-meta').textContent = '名单 ' + total + ' 人 · 剩余可抽 ' + remaining + ' 人 · 已中奖 ' + valid + ' 人';
  }

  function renderPrizeStrip() {
    const wrap = el('prize-strip');
    const prizes = store.state.prizes.slice().sort(function (a, b) { return a.order - b.order; });
    wrap.innerHTML = '';
    prizes.forEach(function (p) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'prize-chip' + (p.id === currentPrizeId ? ' active' : '') +
        (p.status === 'drawn' ? ' drawn' : '') + (p.kind === 'temp' ? ' temp' : '');
      btn.dataset.prizeId = p.id;
      const validCount = store.getWinnersForPrize(p.id).length;
      let stateText = '待抽';
      if (p.kind === 'temp') stateText = '临时';
      if (p.status === 'drawn') stateText = '已开 ' + validCount + '/' + p.count;
      btn.innerHTML =
        '<span class="chip-name">' + U.escapeHTML(p.name) + '</span>' +
        '<span class="chip-count">' + p.count + ' 名</span>' +
        '<span class="chip-state">' + stateText + '</span>';
      wrap.appendChild(btn);
    });
  }

  function renderStatusBar() {
    const p = store.getPrize(currentPrizeId) || store.getNextPendingPrize();
    const chip = el('status-state');
    chip.classList.toggle('is-spin', appState === 'SPIN');
    if (!p) {
      el('status-prize-name').textContent = '暂无待抽奖项';
      el('status-prize-count').textContent = '0 名';
      chip.textContent = '待抽';
      el('status-winners').textContent = '';
      return;
    }
    el('status-prize-name').textContent = p.name;
    el('status-prize-count').textContent = p.count + ' 名';
    if (appState === 'SPIN') {
      chip.textContent = '抽奖中';
    } else if (appState === 'REVEAL') {
      chip.textContent = '揭晓中';
    } else if (p.status === 'drawn') {
      chip.textContent = '已开奖';
    } else {
      chip.textContent = '待抽';
    }
    const winnersEl = el('status-winners');
    if (p.status === 'drawn' && (appState === 'IDLE' || appState === 'RESULT')) {
      const valid = store.getWinnersForPrize(p.id);
      const names = valid.map(function (w) { return w.employee.name + (w.refill ? '（补抽）' : ''); });
      winnersEl.textContent = names.length ? '中奖：' + names.join('、') : '';
    } else {
      winnersEl.textContent = '';
    }
  }

  function renderDrawer() {
    const listEl = el('drawer-list');
    const summaryEl = el('drawer-summary');
    const all = store.state.winners.slice().sort(function (a, b) {
      return (b.seq || 0) - (a.seq || 0);
    });
    const valid = store.state.winners.filter(function (w) { return w.status === 'valid'; }).length;
    const absent = store.state.winners.filter(function (w) { return w.status === 'absent'; }).length;
    summaryEl.textContent = all.length
      ? '共 ' + all.length + ' 条记录 · 有效 ' + valid + ' 人 · 缺席作废 ' + absent + ' 人'
      : '尚无中奖记录';

    const canAct = appState === 'IDLE' || appState === 'RESULT';
    if (!all.length) {
      listEl.innerHTML = '<div class="drawer-empty">还没有中奖记录<br>按空格开始第一轮抽奖吧</div>';
      return;
    }
    const prizeMap = {};
    store.state.prizes.forEach(function (p) { prizeMap[p.id] = p; });

    listEl.innerHTML = all.map(function (w) {
      const prize = prizeMap[w.prizeId];
      const isAbsent = w.status === 'absent';
      const isTemp = prize && prize.kind === 'temp';
      let badges = '';
      if (w.refill) badges += '<span class="win-badge refill">补抽 1 人' + (w.replacesName ? ' · 顶替 ' + U.escapeHTML(w.replacesName) : '') + '</span>';
      if (isTemp) badges += '<span class="win-badge temp">临时加奖</span>';
      if (isAbsent) badges += '<span class="win-badge absent-tag">已作废（缺席）</span>';

      let actions = '';
      if (!isAbsent) {
        actions =
          '<button class="row-btn danger" type="button" data-act="void" data-id="' + U.escapeHTML(w.recordId) + '"' + (canAct ? '' : ' disabled') + '>缺席作废</button>' +
          '<span class="row-note">作废后自动补抽 1 人顶替</span>';
      } else {
        actions =
          '<button class="row-btn" type="button" disabled title="已原子完成作废与补抽，原记录不可恢复">恢复有效</button>' +
          '<button class="row-btn" type="button" disabled title="该名额已由补抽记录顶替">补抽 1 人</button>' +
          '<span class="row-note">' + (w.replacedByRecordId ? '已补抽锁定' : '未补抽') + '</span>';
      }

      return '<div class="win-row' + (isAbsent ? ' absent' : '') + '">' +
        '<div class="win-main"><span class="win-name">' + U.escapeHTML(w.employee.name) + '</span>' +
        '<span class="win-badge">' + U.escapeHTML(w.prizeName || (prize ? prize.name : '奖项')) + '</span>' + badges + '</div>' +
        '<div class="win-sub">' + U.escapeHTML(w.employee.dept || '未填部门') + (w.employee.id ? ' · 工号 ' + U.escapeHTML(w.employee.id) : '') + ' · ' + U.formatTime(w.timestamp) + '</div>' +
        '<div class="win-actions">' + actions + '</div>' +
        '</div>';
    }).join('');
  }

  function updateControlState() {
    const nextPending = store.getNextPendingPrize();
    const btnDraw = el('btn-draw');
    btnDraw.classList.toggle('is-spin', appState === 'SPIN');
    if (appState === 'IDLE') {
      btnDraw.innerHTML = '开始抽奖 <kbd>Space</kbd>';
      btnDraw.disabled = false;
    } else if (appState === 'SPIN') {
      btnDraw.innerHTML = '停止开奖 <kbd>Space</kbd>';
      btnDraw.disabled = false;
    } else if (appState === 'REVEAL') {
      btnDraw.innerHTML = '揭晓中…';
      btnDraw.disabled = true;
    } else {
      btnDraw.innerHTML = nextPending ? '下一奖：' + U.escapeHTML(nextPending.name) + ' <kbd>Space</kbd>' : '回到待抽阵型 <kbd>Space</kbd>';
      btnDraw.disabled = false;
    }

    const locked = appState === 'SPIN' || appState === 'REVEAL';
    const formBtns = document.querySelectorAll('#formation-group [data-formation]');
    Array.prototype.forEach.call(formBtns, function (b) {
      b.classList.toggle('active', b.dataset.formation === store.state.formation);
      b.disabled = locked;
    });

    const btnTheme = el('btn-theme');
    btnTheme.innerHTML = (store.state.theme === 'red' ? '极光主题' : '红金主题') + ' <kbd>T</kbd>';

    const btnMute = el('btn-mute');
    btnMute.innerHTML = (store.state.muted ? '取消静音' : '静音') + ' <kbd>M</kbd>';
    btnMute.classList.toggle('active', !!store.state.muted);

    const btnFs = el('btn-fullscreen');
    btnFs.innerHTML = (document.fullscreenElement ? '退出全屏' : '全屏') + ' <kbd>F</kbd>';

    el('btn-import').disabled = locked;
    el('btn-temp').disabled = locked;
    el('btn-drawer').textContent = '中奖名单 (' + store.getValidWinners().length + ')';

    const hasValid = store.getValidWinners().length > 0;
    el('btn-csv').disabled = !hasValid;
    el('btn-poster').disabled = !hasValid;
    el('btn-drawer-csv').disabled = !hasValid;

    const drawerOpen = el('drawer').classList.contains('open');
    el('btn-drawer').classList.toggle('active', drawerOpen);
  }

  /* ================= Toast / 弹窗 / 抽屉 ================= */

  function showToast(msg, type, duration) {
    const wrap = el('toast-wrap');
    if (!wrap) return;
    const t = document.createElement('div');
    t.className = 'toast ' + (type || 'info');
    t.textContent = msg;
    wrap.appendChild(t);
    while (wrap.children.length > 4) wrap.removeChild(wrap.firstChild);
    requestAnimationFrame(function () { t.classList.add('show'); });
    setTimeout(function () {
      t.classList.remove('show');
      setTimeout(function () {
        if (t.parentNode) t.parentNode.removeChild(t);
      }, 320);
    }, duration || 2600);
  }

  function hideAllModalsRaw() {
    const layers = document.querySelectorAll('.modal-layer');
    Array.prototype.forEach.call(layers, function (m) { m.classList.add('hidden'); });
    activeModal = null;
  }

  function showModal(modalId, name) {
    hideAllModalsRaw();
    const m = el(modalId);
    if (!m) return false;
    m.classList.remove('hidden');
    activeModal = name || modalId;
    return true;
  }

  function closeModals() {
    if (confirmResolver) {
      const r = confirmResolver;
      confirmResolver = null;
      r(false);
    }
    hideAllModalsRaw();
  }

  function askConfirm(title, message, okText) {
    return new Promise(function (resolve) {
      el('confirm-title').textContent = title;
      el('confirm-message').textContent = message;
      el('btn-confirm-ok').textContent = okText || '确认';
      confirmResolver = resolve;
      showModal('modal-confirm', 'confirm');
    });
  }

  function openDrawer() {
    const d = el('drawer');
    d.classList.add('open');
    d.setAttribute('aria-hidden', 'false');
    renderDrawer();
    updateControlState();
  }

  function closeDrawer() {
    const d = el('drawer');
    d.classList.remove('open');
    d.setAttribute('aria-hidden', 'true');
    updateControlState();
  }

  function toggleDrawer() {
    if (el('drawer').classList.contains('open')) closeDrawer();
    else openDrawer();
  }

  function openModalByName(name) {
    if (name === 'drawer') {
      openDrawer();
      return true;
    }
    if (name === 'temp' || name === 'tempPrize' || name === 'prize') {
      return openTempModal();
    }
    if (name === 'poster' || name === 'posterPreview') {
      return openPosterModal();
    }
    if (name === 'import' || name === 'importPreview') {
      if (pendingImport) {
        showModal('modal-import', 'import');
        return true;
      }
      try { el('file-input').click(); } catch (e) {}
      return false;
    }
    if (name === 'confirm') {
      return false;
    }
    const direct = el('modal-' + name);
    if (direct) {
      showModal('modal-' + name, name);
      return true;
    }
    return false;
  }

  /* ================= 全屏 / 拖放 ================= */

  function toggleFullscreen() {
    const doc = document;
    const root = doc.documentElement;
    const exit = doc.exitFullscreen || doc.webkitExitFullscreen;
    const req = root.requestFullscreen || root.webkitRequestFullscreen;
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      try {
        const p = exit.call(doc);
        if (p && p.catch) p.catch(function () {});
      } catch (e) {}
      return;
    }
    if (!req) {
      showToast('当前浏览器不支持全屏 API，请按 F11 手动全屏', 'warn', 3200);
      return;
    }
    try {
      const p = req.call(root);
      if (p && p.catch) {
        p.catch(function () {
          showToast('全屏被浏览器拒绝，请按 F11 手动全屏', 'warn', 3200);
        });
      }
    } catch (e) {
      showToast('全屏失败，请按 F11 手动全屏', 'warn', 3200);
    }
  }

  function hasFileDrag(e) {
    const dt = e.dataTransfer;
    if (!dt) return false;
    if (dt.types) {
      for (let i = 0; i < dt.types.length; i++) {
        if (dt.types[i] === 'Files') return true;
      }
    }
    return false;
  }

  function showDropOverlay(show) {
    el('drop-overlay').classList.toggle('hidden', !show);
  }

  window.addEventListener('dragover', function (e) {
    e.preventDefault();
  });
  window.addEventListener('dragenter', function (e) {
    e.preventDefault();
    if (!hasFileDrag(e)) return;
    dragCounter++;
    if (activeModal) return;
    showDropOverlay(true);
  });
  window.addEventListener('dragleave', function (e) {
    e.preventDefault();
    dragCounter = Math.max(0, dragCounter - 1);
    if (dragCounter === 0) showDropOverlay(false);
  });
  window.addEventListener('drop', function (e) {
    e.preventDefault();
    dragCounter = 0;
    showDropOverlay(false);
    const files = e.dataTransfer && e.dataTransfer.files;
    if (!files || !files.length) return;
    if (activeModal) return;
    handleFile(files[0]);
  });

  /* ================= 事件绑定 ================= */

  el('btn-draw').addEventListener('click', function () {
    executeSpace();
    if (appState === 'SPIN') {
      // 0.9 秒防误停结束后刷新按钮提示
      setTimeout(function () {
        if (appState === 'SPIN') updateControlState();
      }, 50);
    }
  });

  el('formation-group').addEventListener('click', function (e) {
    const btn = e.target.closest ? e.target.closest('[data-formation]') : null;
    if (!btn) return;
    setFormation(btn.dataset.formation);
  });

  el('prize-strip').addEventListener('click', function (e) {
    const btn = e.target.closest ? e.target.closest('[data-prize-id]') : null;
    if (!btn) return;
    if (appState === 'SPIN' || appState === 'REVEAL') {
      showToast('抽奖或揭晓进行中，暂不能切换奖项', 'warn');
      return;
    }
    selectPrize(btn.dataset.prizeId);
  });

  el('btn-theme').addEventListener('click', function () {
    applyTheme(store.state.theme === 'red' ? 'aurora' : 'red');
  });

  el('btn-fullscreen').addEventListener('click', toggleFullscreen);

  document.addEventListener('fullscreenchange', function () {
    document.body.classList.toggle('is-fullscreen', !!document.fullscreenElement);
    updateControlState();
  });

  el('btn-mute').addEventListener('click', function () {
    audio.unlock();
    applyMute(!store.state.muted);
  });

  el('btn-drawer').addEventListener('click', toggleDrawer);
  el('btn-drawer-close').addEventListener('click', closeDrawer);

  el('btn-import').addEventListener('click', function () {
    if (appState === 'SPIN' || appState === 'REVEAL') {
      showToast('抽奖或揭晓进行中，暂不能导入名单', 'warn');
      return;
    }
    try { el('file-input').click(); } catch (e) {}
  });

  el('file-input').addEventListener('change', function (e) {
    const f = e.target.files && e.target.files[0];
    try { e.target.value = ''; } catch (err) {}
    if (f) handleFile(f);
  });

  el('btn-temp').addEventListener('click', openTempModal);
  el('btn-temp-confirm').addEventListener('click', submitTempPrize);
  el('temp-reveal').addEventListener('change', updateTempHint);
  el('temp-name').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); submitTempPrize(); }
  });
  el('temp-count').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); submitTempPrize(); }
  });

  el('btn-csv').addEventListener('click', exportCSV);
  el('btn-drawer-csv').addEventListener('click', exportCSV);
  el('btn-poster').addEventListener('click', openPosterModal);
  el('btn-poster-download').addEventListener('click', downloadPoster);

  el('poster-candidates').addEventListener('click', function (e) {
    const btn = e.target.closest ? e.target.closest('[data-poster-idx]') : null;
    if (!btn) return;
    posterState.index = parseInt(btn.dataset.posterIdx, 10) || 0;
    renderPosterCandidates();
    generatePosterPreview();
  });

  el('btn-reset-progress').addEventListener('click', function () {
    if (appState === 'SPIN' || appState === 'REVEAL') {
      showToast('抽奖或揭晓进行中，暂不能重置进度', 'warn');
      return;
    }
    askConfirm(
      '重置奖项进度',
      '将清空全部中奖、作废与补抽记录，并把奖项恢复为默认待抽状态；当前名单与主题设置保留。\n\n此操作不可撤销，确认继续吗？',
      '确认重置'
    ).then(function (ok) {
      if (ok) resetProgress();
    });
  });

  el('drawer-list').addEventListener('click', function (e) {
    const btn = e.target.closest ? e.target.closest('[data-act="void"]') : null;
    if (!btn || btn.disabled) return;
    onVoidClick(btn.dataset.id);
  });

  // 导入预览
  ['map-name', 'map-id', 'map-dept', 'map-tenure'].forEach(function (id) {
    el(id).addEventListener('change', rebuildImportPreview);
  });
  el('btn-import-confirm').addEventListener('click', confirmImport);

  // 弹窗关闭按钮与遮罩点击
  document.querySelectorAll('[data-close]').forEach(function (btn) {
    btn.addEventListener('click', closeModals);
  });
  document.querySelectorAll('.modal-layer').forEach(function (layer) {
    layer.addEventListener('mousedown', function (e) {
      if (e.target !== layer) return;
      if (layer.id === 'modal-confirm') {
        const r = confirmResolver;
        confirmResolver = null;
        closeModals();
        if (r) r(false);
      } else {
        closeModals();
      }
    });
  });
  el('btn-confirm-x').addEventListener('click', function () {
    const r = confirmResolver;
    confirmResolver = null;
    closeModals();
    if (r) r(false);
  });
  el('btn-confirm-cancel').addEventListener('click', function () {
    const r = confirmResolver;
    confirmResolver = null;
    closeModals();
    if (r) r(false);
  });
  el('btn-confirm-ok').addEventListener('click', function () {
    const r = confirmResolver;
    confirmResolver = null;
    closeModals();
    if (r) r(true);
  });

  // 首次交互解锁 Web Audio
  document.addEventListener('pointerdown', function () {
    audio.unlock();
  }, { passive: true });

  // 键盘快捷键
  document.addEventListener('keydown', function (e) {
    if (U.isEditableTarget(e.target)) return;

    if (activeModal) {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (activeModal === 'confirm') {
          const r = confirmResolver;
          confirmResolver = null;
          closeModals();
          if (r) r(false);
        } else {
          closeModals();
        }
      }
      return;
    }

    const key = e.key;
    if (key === ' ' || e.code === 'Space') {
      e.preventDefault();
      if (e.repeat) return;
      audio.unlock();
      executeSpace();
      return;
    }
    if (e.repeat) return;
    const k = (key || '').toLowerCase();
    if (k === 'h') {
      e.preventDefault();
      applyPureMode(!store.state.pure);
    } else if (k === 't') {
      e.preventDefault();
      audio.unlock();
      applyTheme(store.state.theme === 'red' ? 'aurora' : 'red');
    } else if (k === 'f') {
      e.preventDefault();
      toggleFullscreen();
    } else if (k === 'm') {
      e.preventDefault();
      audio.unlock();
      applyMute(!store.state.muted);
    } else if (k >= '1' && k <= '4' && k.length === 1) {
      e.preventDefault();
      setFormation(FORMATION_KEYS[parseInt(k, 10) - 1]);
    } else if (key === 'Escape') {
      closeDrawer();
    }
  });

  window.addEventListener('resize', function () {
    confetti.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
  });

  /* ================= 验收 / 演示控制接口 ================= */

  function getState() {
    const snap = store.snapshot();
    const prize = store.getPrize(currentPrizeId);
    return {
      state: appState,
      theme: snap.theme,
      formation: snap.formation,
      muted: snap.muted,
      pure: snap.pure,
      currentPrizeId: currentPrizeId,
      currentPrize: prize ? { id: prize.id, name: prize.name, count: prize.count, status: prize.status, reveal: prize.reveal, kind: prize.kind } : null,
      spinningPrizeId: spinningPrizeId,
      lastDrawnPrizeId: snap.lastDrawnPrizeId,
      rosterCount: snap.roster.length,
      eligibleCount: store.getEligibleCount(),
      validWinnerCount: store.getValidWinners().length,
      winnerRecordCount: snap.winners.length,
      nextPrize: (function () {
        const p = store.getNextPendingPrize();
        return p ? { id: p.id, name: p.name, count: p.count, reveal: p.reveal } : null;
      })(),
      prizes: snap.prizes.map(function (p) { return { id: p.id, name: p.name, count: p.count, status: p.status, reveal: p.reveal, kind: p.kind }; }),
      stageMode: stage.getMode(),
      modal: activeModal,
      drawerOpen: el('drawer').classList.contains('open'),
      storageOK: store.storageOK
    };
  }

  function drawCurrentNow() {
    if (appState === 'IDLE') {
      if (!startSpin()) return false;
      return stopSpin(true);
    }
    if (appState === 'SPIN') {
      return stopSpin(true);
    }
    if (appState === 'RESULT') {
      const next = store.getNextPendingPrize();
      if (!next) return false;
      if (!startSpinFor(next)) return false;
      return stopSpin(true);
    }
    return false;
  }

  function setTheme(key) {
    return applyTheme(key);
  }

  window.__LOTTERY_APP = {
    getState: getState,
    setTheme: setTheme,
    setFormation: setFormation,
    selectPrize: selectPrize,
    startSpin: startSpin,
    stopSpin: stopSpin,
    drawCurrentNow: drawCurrentNow,
    voidAndRefill: voidAndRefill,
    addTempPrize: addTempPrize,
    openModal: openModalByName,
    closeModals: closeModals,
    exportPosterPreview: exportPosterPreview,
    setPureMode: applyPureMode,
    resetProgress: resetProgress,
    // 额外演示控制
    setMuted: applyMute,
    toggleMute: function () { audio.unlock(); return applyMute(!store.state.muted); },
    toggleFullscreen: toggleFullscreen,
    exportCSV: exportCSV,
    openDrawer: openDrawer,
    closeDrawer: closeDrawer,
    returnToFormation: returnToFormation,
    downloadPoster: downloadPoster,
    getStore: function () { return store; },
    getStage: function () { return stage; }
  };

  /* ================= 首屏渲染 ================= */

  renderAll();

})();
