/* 2027 年会抽奖大屏 · 状态与持久化层
 * - 名单、奖项、中奖/作废/补抽记录、主题/阵型/静音/纯净模式全部落 localStorage
 * - 抽人、换池、加奖、作废补抽均为「先写库成功再提交内存」，写库失败不改状态
 */
(function () {
  'use strict';

  const U = window.LotteryUtils;
  const CFG = window.LOTTERY_CONFIG || {};
  const STORAGE_KEY = String(CFG.storageKey || 'lottery2027.state.v1');

  const FALLBACK_PRIZES = [
    { id: 'prize_third', name: '三等奖', count: 10, reveal: 'matrix', kind: 'normal', rank: 1, order: 0 },
    { id: 'prize_second', name: '二等奖', count: 3, reveal: 'blindbox', kind: 'normal', rank: 2, order: 1 },
    { id: 'prize_first', name: '一等奖', count: 1, reveal: 'spotlight', kind: 'normal', rank: 3, order: 2 },
    { id: 'prize_grand', name: '特等奖', count: 1, reveal: 'grand', kind: 'normal', rank: 4, order: 3 }
  ];

  const REVEAL_LIMITS = {
    matrix: { min: 1, max: 20 },
    blindbox: { min: 1, max: 5 },
    spotlight: { min: 1, max: 1 },
    grand: { min: 1, max: 1 }
  };

  const REVEAL_NAMES = {
    matrix: '阶梯矩阵',
    blindbox: '盲盒翻转',
    spotlight: '聚光王冠',
    grand: '特等奖暗场'
  };

  const REVEAL_RANK = { matrix: 1, blindbox: 2, spotlight: 3, grand: 4 };

  const DEFAULT_PRIZES = (Array.isArray(CFG.prizes) && CFG.prizes.length ? CFG.prizes : FALLBACK_PRIZES).map(function (p, i) {
    const rawReveal = REVEAL_LIMITS[p && p.reveal] ? p.reveal : 'matrix';
    const lim = REVEAL_LIMITS[rawReveal];
    const count = U.clamp(parseInt(p && p.count, 10) || lim.min, lim.min, lim.max);
    return {
      id: (p && p.id) ? String(p.id) : ('prize_' + (i + 1)),
      name: (p && p.name) ? String(p.name) : ('奖项' + (i + 1)),
      count: count,
      reveal: rawReveal,
      kind: 'normal',
      rank: (p && typeof p.rank === 'number') ? p.rank : (REVEAL_RANK[rawReveal] || (i + 1)),
      order: i
    };
  });

  function cloneDefaultPrizes() {
    return DEFAULT_PRIZES.map(function (p, i) {
      return {
        id: p.id,
        name: p.name,
        count: p.count,
        reveal: p.reveal,
        kind: 'normal',
        rank: p.rank,
        order: i,
        status: 'pending',
        drawnAt: null,
        roundId: null,
        createdAt: 0
      };
    });
  }

  function pickEmployee(emp) {
    return {
      id: emp.id || '',
      name: emp.name,
      dept: emp.dept || '未填部门',
      tenure: emp.tenure || '—'
    };
  }

  function createInitialState(sample) {
    return {
      version: 1,
      eventTitle: String(CFG.eventTitle || '2027 公司年会抽奖'),
      eventEnSub: String(CFG.eventEnSub || '2027 · ANNUAL CEREMONY'),
      eventCnSub: String(CFG.eventCnSub || '荣耀之夜 · 幸运加冕'),
      heroText: String(CFG.heroText || '2027'),
      theme: CFG.defaultTheme === 'aurora' ? 'aurora' : 'red',
      formation: '2027',
      muted: false,
      pure: false,
      roster: U.deepClone(sample.roster || []),
      rosterSource: sample.sourceName || '内置示例名单（200 人排练池）',
      prizes: cloneDefaultPrizes(),
      winners: [],
      seq: 0,
      roundSeq: 0,
      tempSeq: 0,
      lastDrawnPrizeId: null,
      updatedAt: Date.now()
    };
  }

  function resetProgressFields(draft) {
    draft.prizes = cloneDefaultPrizes();
    draft.winners = [];
    draft.seq = 0;
    draft.roundSeq = 0;
    draft.tempSeq = 0;
    draft.lastDrawnPrizeId = null;
  }

  function eligibleOf(state) {
    const won = {};
    (state.winners || []).forEach(function (w) {
      won[w.employeeKey] = true;
    });
    return (state.roster || []).filter(function (e) {
      return !won[e.key];
    });
  }

  function sanitizeLoadedState(raw) {
    if (!raw || raw.version !== 1) return null;
    if (!Array.isArray(raw.roster) || !raw.roster.length) return null;
    if (!Array.isArray(raw.prizes) || !Array.isArray(raw.winners)) return null;
    if (!raw.prizes.length) return null;
    const roster = raw.roster.filter(function (e) {
      return e && e.key && e.name;
    }).map(function (e) {
      return {
        key: String(e.key),
        id: e.id == null ? '' : String(e.id),
        name: String(e.name),
        dept: e.dept == null || e.dept === '' ? '未填部门' : String(e.dept),
        tenure: e.tenure == null || e.tenure === '' ? '—' : String(e.tenure)
      };
    });
    if (!roster.length) return null;

    const prizes = raw.prizes.filter(function (p) { return p && p.id && p.name; }).map(function (p, idx) {
      const reveal = REVEAL_LIMITS[p.reveal] ? p.reveal : 'matrix';
      const lim = REVEAL_LIMITS[reveal];
      const count = U.clamp(parseInt(p.count, 10) || lim.min, lim.min, lim.max);
      return {
        id: String(p.id),
        name: String(p.name),
        count: count,
        reveal: reveal,
        kind: p.kind === 'temp' ? 'temp' : 'normal',
        rank: typeof p.rank === 'number' ? p.rank : (REVEAL_RANK[reveal] || 1),
        order: typeof p.order === 'number' ? p.order : idx,
        status: p.status === 'drawn' ? 'drawn' : 'pending',
        drawnAt: p.drawnAt || null,
        roundId: p.roundId || null,
        createdAt: p.createdAt || 0
      };
    });
    if (!prizes.length) return null;

    const prizeIds = {};
    prizes.forEach(function (p) { prizeIds[p.id] = true; });
    const winners = raw.winners.filter(function (w) {
      return w && w.recordId && w.prizeId && prizeIds[w.prizeId] && w.employee && w.employeeKey;
    }).map(function (w) {
      return {
        recordId: String(w.recordId),
        prizeId: String(w.prizeId),
        prizeName: String(w.prizeName || ''),
        employeeKey: String(w.employeeKey),
        employee: pickEmployee(w.employee),
        status: w.status === 'absent' ? 'absent' : 'valid',
        refill: !!w.refill,
        replacesRecordId: w.replacesRecordId || null,
        replacesName: w.replacesName || '',
        replacedByRecordId: w.replacedByRecordId || null,
        timestamp: w.timestamp || Date.now(),
        roundId: w.roundId || '',
        roundSeq: w.roundSeq || 0,
        seq: w.seq || 0,
        absentAt: w.absentAt || null
      };
    });

    return {
      version: 1,
      eventTitle: raw.eventTitle || String(CFG.eventTitle || '2027 公司年会抽奖'),
      eventEnSub: raw.eventEnSub || String(CFG.eventEnSub || '2027 · ANNUAL CEREMONY'),
      eventCnSub: raw.eventCnSub || String(CFG.eventCnSub || '荣耀之夜 · 幸运加冕'),
      heroText: raw.heroText || String(CFG.heroText || '2027'),
      theme: raw.theme === 'aurora' ? 'aurora' : 'red',
      formation: ['2027', 'helix', 'ring', 'sphere'].indexOf(raw.formation) >= 0 ? raw.formation : '2027',
      muted: !!raw.muted,
      pure: !!raw.pure,
      roster: roster,
      rosterSource: raw.rosterSource || '导入名单',
      prizes: prizes,
      winners: winners,
      seq: raw.seq || winners.length,
      roundSeq: raw.roundSeq || 0,
      tempSeq: raw.tempSeq || 0,
      lastDrawnPrizeId: raw.lastDrawnPrizeId && prizeIds[raw.lastDrawnPrizeId] ? raw.lastDrawnPrizeId : null,
      updatedAt: raw.updatedAt || Date.now()
    };
  }

  function LotteryStore(sample) {
    this.storageOK = true;
    this.storageError = '';
    this.state = null;
    this._load(sample);
  }

  LotteryStore.prototype._load = function (sample) {
    let raw = null;
    try {
      if (typeof localStorage === 'undefined') throw new Error('浏览器不支持 localStorage');
      const text = localStorage.getItem(STORAGE_KEY);
      if (text) raw = JSON.parse(text);
    } catch (e) {
      this.storageOK = false;
      this.storageError = e && e.message ? e.message : String(e);
    }
    const loaded = raw ? sanitizeLoadedState(raw) : null;
    if (loaded) {
      this.state = loaded;
    } else {
      this.state = createInitialState(sample);
      if (this.storageOK) {
        // 首次启动写入初态，顺便探测存储是否可写
        this.storageOK = this._write(this.state);
        if (!this.storageOK) this.storageError = this.storageError || '本地存储不可写';
      }
    }
  };

  LotteryStore.prototype._write = function (draft) {
    const json = JSON.stringify(draft);
    try {
      if (typeof localStorage === 'undefined') throw new Error('浏览器不支持 localStorage');
      localStorage.setItem(STORAGE_KEY, json);
      const check = localStorage.getItem(STORAGE_KEY);
      if (check !== json) throw new Error('写入校验失败');
      this.storageOK = true;
      return true;
    } catch (e) {
      this.storageOK = false;
      this.storageError = e && e.message ? e.message : String(e);
      return false;
    }
  };

  /* 严格写入：写库失败则不改内存状态 */
  LotteryStore.prototype._mutate = function (fn) {
    let draft;
    try {
      draft = U.deepClone(this.state);
    } catch (e) {
      return { ok: false, error: '状态克隆失败' };
    }
    let result;
    try {
      result = fn(draft);
    } catch (e) {
      return { ok: false, error: (e && e.message) || String(e) };
    }
    draft.updatedAt = Date.now();
    if (!this._write(draft)) {
      return {
        ok: false,
        error: '本地存储不可用（' + (this.storageError || '写入失败') + '），为防止刷新丢记录，本次操作已取消。请关闭无痕模式或检查浏览器存储权限。'
      };
    }
    this.state = draft;
    return { ok: true, result: result, state: this.state };
  };

  /* 宽松写入：设置项（主题/阵型/静音/纯净）即使存储失败也先保证界面可用 */
  LotteryStore.prototype._mutateSoft = function (fn) {
    const draft = U.deepClone(this.state);
    fn(draft);
    draft.updatedAt = Date.now();
    this._write(draft);
    this.state = draft;
    return this.state;
  };

  LotteryStore.prototype.snapshot = function () {
    return U.deepClone(this.state);
  };

  LotteryStore.prototype.getPrize = function (prizeId) {
    return this.state.prizes.filter(function (p) { return p.id === prizeId; })[0] || null;
  };

  LotteryStore.prototype.getEligibleEmployees = function () {
    return eligibleOf(this.state);
  };

  LotteryStore.prototype.getEligibleCount = function () {
    return eligibleOf(this.state).length;
  };

  LotteryStore.prototype.getValidWinners = function () {
    return this.state.winners.filter(function (w) { return w.status === 'valid'; });
  };

  LotteryStore.prototype.getWinnersForPrize = function (prizeId) {
    return this.state.winners.filter(function (w) {
      return w.prizeId === prizeId && w.status === 'valid';
    });
  };

  LotteryStore.prototype.getNextPendingPrize = function () {
    const list = this.state.prizes.filter(function (p) { return p.status === 'pending'; });
    list.sort(function (a, b) { return a.order - b.order; });
    return list[0] || null;
  };

  LotteryStore.prototype.getPrizeStats = function () {
    const winners = this.state.winners;
    return this.state.prizes.map(function (p) {
      let valid = 0;
      let absent = 0;
      winners.forEach(function (w) {
        if (w.prizeId !== p.id) return;
        if (w.status === 'valid') valid++;
        else if (w.status === 'absent') absent++;
      });
      return {
        id: p.id,
        name: p.name,
        count: p.count,
        reveal: p.reveal,
        kind: p.kind,
        status: p.status,
        validCount: valid,
        absentCount: absent,
        refillCount: winners.filter(function (w) { return w.prizeId === p.id && w.status === 'valid' && w.refill; }).length
      };
    });
  };

  /* 抽奖：按下停止时调用；先落盘再返回结果 */
  LotteryStore.prototype.drawPrize = function (prizeId) {
    return this._mutate(function (draft) {
      const prize = draft.prizes.filter(function (p) { return p.id === prizeId; })[0];
      if (!prize) throw new Error('奖项不存在');
      if (prize.status !== 'pending') throw new Error('该奖项已经抽过，不能重复开奖');
      const count = parseInt(prize.count, 10) || 0;
      if (count < 1) throw new Error('奖项名额无效');
      const eligible = eligibleOf(draft);
      if (eligible.length < count) {
        throw new Error('可抽人数不足：' + prize.name + ' 需要 ' + count + ' 人，当前仅剩 ' + eligible.length + ' 人');
      }
      const selected = U.sampleWithoutReplacement(eligible, count);
      const ts = Date.now();
      draft.roundSeq = (draft.roundSeq || 0) + 1;
      const roundId = 'round_' + draft.roundSeq;
      const records = [];
      selected.forEach(function (emp) {
        draft.seq = (draft.seq || 0) + 1;
        records.push({
          recordId: U.uid('w'),
          prizeId: prize.id,
          prizeName: prize.name,
          employeeKey: emp.key,
          employee: pickEmployee(emp),
          status: 'valid',
          refill: false,
          replacesRecordId: null,
          replacesName: '',
          replacedByRecordId: null,
          timestamp: ts,
          roundId: roundId,
          roundSeq: draft.roundSeq,
          seq: draft.seq,
          absentAt: null
        });
      });
      prize.status = 'drawn';
      prize.drawnAt = ts;
      prize.roundId = roundId;
      Array.prototype.push.apply(draft.winners, records);
      draft.lastDrawnPrizeId = prize.id;
      return {
        prize: U.deepClone(prize),
        winners: U.deepClone(records),
        roundId: roundId
      };
    });
  };

  /* 缺席作废并立即补抽 1 人：原子写入 */
  LotteryStore.prototype.refillWinner = function (identifier) {
    return this._mutate(function (draft) {
      let old = null;
      if (identifier) {
        old = draft.winners.filter(function (w) {
          return w.recordId === identifier && w.status === 'valid';
        })[0] || null;
        if (!old) {
          old = draft.winners.filter(function (w) {
            return w.employeeKey === identifier && w.status === 'valid';
          })[0] || null;
        }
      }
      if (!old) throw new Error('未找到有效的原中奖记录');
      const prize = draft.prizes.filter(function (p) { return p.id === old.prizeId; })[0];
      if (!prize) throw new Error('原奖项不存在');
      const eligible = eligibleOf(draft);
      if (!eligible.length) throw new Error('可抽池已空，无法补抽 1 人');
      const picked = U.sampleWithoutReplacement(eligible, 1)[0];
      const ts = Date.now();
      draft.seq = (draft.seq || 0) + 1;
      const newRecord = {
        recordId: U.uid('w'),
        prizeId: prize.id,
        prizeName: prize.name,
        employeeKey: picked.key,
        employee: pickEmployee(picked),
        status: 'valid',
        refill: true,
        replacesRecordId: old.recordId,
        replacesName: old.employee.name,
        replacedByRecordId: null,
        timestamp: ts,
        roundId: 'refill_' + draft.seq,
        roundSeq: draft.roundSeq,
        seq: draft.seq,
        absentAt: null
      };
      old.status = 'absent';
      old.absentAt = ts;
      old.replacedByRecordId = newRecord.recordId;
      draft.winners.push(newRecord);
      draft.lastDrawnPrizeId = prize.id;
      return {
        voided: U.deepClone(old),
        replacement: U.deepClone(newRecord),
        prize: U.deepClone(prize)
      };
    });
  };

  function validateTempReveal(reveal, count) {
    const lim = REVEAL_LIMITS[reveal];
    if (!lim || reveal === 'grand') return '临时加奖仅支持阶梯矩阵、盲盒翻转、聚光王冠三种规格';
    if (count < lim.min || count > lim.max) {
      return REVEAL_NAMES[reveal] + '规格支持 ' + lim.min + '–' + lim.max + ' 人';
    }
    return '';
  }

  LotteryStore.prototype.addTempPrize = function (opts) {
    opts = opts || {};
    return this._mutate(function (draft) {
      const name = String(opts.name == null ? '' : opts.name).trim().slice(0, 20);
      if (!name) throw new Error('请填写奖项名称');
      const count = parseInt(opts.count, 10);
      if (!isFinite(count) || count < 1) throw new Error('人数必须为正整数');
      const reveal = opts.reveal || 'matrix';
      const vErr = validateTempReveal(reveal, count);
      if (vErr) throw new Error(vErr);
      const eligible = eligibleOf(draft);
      if (count > eligible.length) {
        throw new Error('当前可抽仅剩 ' + eligible.length + ' 人，临时奖项不能超过剩余人数');
      }
      let maxOrder = -1;
      draft.prizes.forEach(function (p) { if (p.order > maxOrder) maxOrder = p.order; });
      draft.tempSeq = (draft.tempSeq || 0) + 1;
      const prize = {
        id: U.uid('prize_tmp'),
        name: name,
        count: count,
        reveal: reveal,
        kind: 'temp',
        rank: REVEAL_RANK[reveal] || 1,
        order: maxOrder + 1,
        status: 'pending',
        drawnAt: null,
        roundId: null,
        createdAt: Date.now()
      };
      draft.prizes.push(prize);
      return { prize: U.deepClone(prize) };
    });
  };

  LotteryStore.prototype.updatePendingPrizes = function (edits) {
    return this._mutate(function (draft) {
      if (!Array.isArray(edits)) throw new Error('参数错误');
      edits.forEach(function (edit) {
        const prize = draft.prizes.filter(function (p) { return p.id === edit.id; })[0];
        if (!prize) throw new Error('奖项不存在');
        if (prize.status !== 'pending') return; // 已抽奖项锁定
        const name = String(edit.name == null ? prize.name : edit.name).trim().slice(0, 20);
        if (!name) throw new Error('奖项名称不能为空');
        const count = parseInt(edit.count, 10);
        if (!isFinite(count) || count < 1) throw new Error(name + ' 的人数必须为正整数');
        const lim = REVEAL_LIMITS[prize.reveal] || { min: 1, max: 20 };
        if (count < lim.min || count > lim.max) {
          throw new Error(name + ' 的规格最多支持 ' + lim.max + ' 人、最少 ' + lim.min + ' 人');
        }
        prize.name = name;
        prize.count = count;
      });
      return { prizes: U.deepClone(draft.prizes) };
    });
  };

  LotteryStore.prototype.removeTempPrize = function (prizeId) {
    return this._mutate(function (draft) {
      const idx = draft.prizes.findIndex(function (p) { return p.id === prizeId; });
      if (idx < 0) throw new Error('奖项不存在');
      const prize = draft.prizes[idx];
      if (prize.kind !== 'temp') throw new Error('仅可删除尚未开抽的临时奖项');
      if (prize.status !== 'pending') throw new Error('已开抽的临时奖项不可删除');
      draft.prizes.splice(idx, 1);
      return { removed: prize.id };
    });
  };

  LotteryStore.prototype.replaceRoster = function (roster, mode, sourceName) {
    if (!Array.isArray(roster) || !roster.length) {
      return { ok: false, error: '名单为空，无法导入' };
    }
    const importMode = mode === 'new' ? 'new' : 'preserve';
    return this._mutate(function (draft) {
      draft.roster = U.deepClone(roster);
      draft.rosterSource = sourceName || '导入名单';
      if (importMode === 'new') resetProgressFields(draft);
      return { mode: importMode, rosterCount: draft.roster.length };
    });
  };

  LotteryStore.prototype.resetProgress = function () {
    return this._mutate(function (draft) {
      resetProgressFields(draft);
      return { reset: 'progress' };
    });
  };

  LotteryStore.prototype.resetAll = function (sample) {
    const draft = createInitialState(sample);
    if (!this._write(draft)) {
      return {
        ok: false,
        error: '本地存储不可用（' + (this.storageError || '写入失败') + '），无法完成重置。'
      };
    }
    this.state = draft;
    return { ok: true, result: { reset: 'all' }, state: this.state };
  };

  LotteryStore.prototype.updateSettings = function (partial) {
    partial = partial || {};
    const state = this._mutateSoft(function (draft) {
      if (partial.theme === 'red' || partial.theme === 'aurora') draft.theme = partial.theme;
      if (['2027', 'helix', 'ring', 'sphere'].indexOf(partial.formation) >= 0) draft.formation = partial.formation;
      if (typeof partial.muted === 'boolean') draft.muted = partial.muted;
      if (typeof partial.pure === 'boolean') draft.pure = partial.pure;
    });
    return state;
  };

  /* 电子喜报对象：默认特等奖；若未抽则取当前最高有效奖项 */
  LotteryStore.prototype.getPosterCandidates = function () {
    const prizeMap = {};
    this.state.prizes.forEach(function (p) { prizeMap[p.id] = p; });
    const valid = this.state.winners.filter(function (w) {
      return w.status === 'valid' && prizeMap[w.prizeId];
    });
    if (!valid.length) return [];
    const sorted = valid.slice().sort(function (a, b) {
      const pa = prizeMap[a.prizeId];
      const pb = prizeMap[b.prizeId];
      if (pb.rank !== pa.rank) return pb.rank - pa.rank;
      if (pa.kind !== pb.kind) return pa.kind === 'normal' ? -1 : 1;
      if (pa.order !== pb.order) return pb.order - pa.order;
      return a.seq - b.seq;
    });
    const topPrizeId = sorted[0].prizeId;
    return sorted.filter(function (w) { return w.prizeId === topPrizeId; }).sort(function (a, b) {
      return a.seq - b.seq;
    }).map(function (w) {
      return { record: w, prize: prizeMap[w.prizeId] };
    });
  };

  window.LotteryStore = LotteryStore;
  window.LotteryStore.STORAGE_KEY = STORAGE_KEY;
  window.LotteryStore.DEFAULT_PRIZES = DEFAULT_PRIZES;
  window.LotteryStore.REVEAL_LIMITS = REVEAL_LIMITS;
  window.LotteryStore.REVEAL_NAMES = REVEAL_NAMES;
  window.LotteryStore.REVEAL_RANK = REVEAL_RANK;
})();
