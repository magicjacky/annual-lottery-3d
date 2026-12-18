/* 2027 年会抽奖大屏 · 名单导入层
 * - Excel(.xlsx) / Word(.docx)：纯浏览器端 ZIP 中央目录 + DecompressionStream('deflate-raw')，带纯 JS inflate 兜底
 * - CSV / TSV / TXT / MD：UTF-8 / GB18030(GBK) 自动识别，支持表格、分组部门、序号列表或每行一个姓名
 * - PDF(.pdf)：纯离线文本流 + ToUnicode CMap 提取（扫描版图片 PDF 给出清晰提示）
 * - 不依赖任何第三方库，不发起网络请求
 */
(function () {
  'use strict';

  const R = {};

  const ALIASES = {
    name: ['姓名', '名字', '员工姓名', '人员姓名', 'name'],
    id: ['工号', '员工工号', '员工编号', '职工号', '编号', 'employeeid', 'empid', 'id'],
    dept: ['部门', '所属部门', '部门名称', '组织', '组织架构', 'department', 'dept'],
    tenure: ['司龄', '入职年限', '工龄', '年限', 'tenure']
  };

  const FIELD_LABEL = { name: '姓名', id: '工号', dept: '部门', tenure: '司龄' };

  function toArray(list) {
    return Array.prototype.slice.call(list || []);
  }

  function cleanCell(value) {
    if (value == null) return '';
    let s = String(value).replace(/\u00a0/g, ' ').replace(/^\uFEFF/, '').trim();
    // 数值型工号被 Excel 存成 1001.0 时还原为 1001
    if (/^-?\d+\.0+$/.test(s)) s = s.replace(/\.0+$/, '');
    return s;
  }

  function normHeader(value) {
    return cleanCell(value)
      .replace(/[\s\u3000_\-—－:：()（）\[\]【】/\\]/g, '')
      .toLowerCase();
  }

  /* ============ CSV ============ */

  function parseDelimited(text, delimiter) {
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;
    const src = String(text == null ? '' : text);
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (inQuotes) {
        if (ch === '"') {
          if (src[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"' && field === '') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(field);
        field = '';
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && src[i + 1] === '\n') i++;
        row.push(field);
        field = '';
        if (row.some(function (c) { return String(c).trim() !== ''; })) rows.push(row.map(cleanCell));
        row = [];
      } else {
        field += ch;
      }
    }
    if (field !== '' || row.length) {
      row.push(field);
      if (row.some(function (c) { return String(c).trim() !== ''; })) rows.push(row.map(cleanCell));
    }
    return rows;
  }

  function detectDelimiter(text) {
    const candidates = [',', '\t', ';'];
    let best = ',';
    let bestScore = -1;
    candidates.forEach(function (delim) {
      const rows = parseDelimited(text, delim);
      let score = 0;
      const head = rows.slice(0, 8);
      head.forEach(function (r) {
        if (r.length > 1) score += 10 + Math.min(r.length, 20);
        if (r.length > 1) score += 1;
      });
      if (rows.length > 1) score += 2;
      // 逗号在平分时优先
      if (score > bestScore || (score === bestScore && delim === ',')) {
        bestScore = score;
        best = delim;
      }
    });
    return best;
  }

  function decodeTextBuffer(buffer) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
      return new TextDecoder('utf-8').decode(bytes.subarray(3));
    }
    if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
      return new TextDecoder('utf-16le').decode(bytes.subarray(2));
    }
    if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
      return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    }
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch (e) {
      try {
        return new TextDecoder('gb18030').decode(bytes);
      } catch (e2) {
        return new TextDecoder('utf-8').decode(bytes);
      }
    }
  }

  R.decodeTextBuffer = decodeTextBuffer;
  R.parseDelimited = parseDelimited;

  /* ============ 纯 JS Inflate（DEFLATE raw，兜底用） ============ */

  const LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  const LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  const CODE_LEN_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

  let fixedLitHuff = null;
  let fixedDistHuff = null;

  function buildHuffman(lengths) {
    const blCount = new Array(16).fill(0);
    let maxLen = 0;
    for (let i = 0; i < lengths.length; i++) {
      const len = lengths[i];
      if (len < 0 || len > 15) throw new Error('无效的 Huffman 码长');
      if (len > 0) {
        blCount[len]++;
        if (len > maxLen) maxLen = len;
      }
    }
    const tables = new Array(maxLen + 1);
    for (let l = 1; l <= maxLen; l++) tables[l] = Object.create(null);
    if (maxLen === 0) return { tables: tables, maxLen: 0 };
    const nextCode = new Array(16).fill(0);
    let code = 0;
    for (let bits = 1; bits <= maxLen; bits++) {
      code = (code + blCount[bits - 1]) << 1;
      nextCode[bits] = code;
    }
    for (let sym = 0; sym < lengths.length; sym++) {
      const len = lengths[sym];
      if (len > 0) {
        const c = nextCode[len]++;
        tables[len][c] = sym;
      }
    }
    return { tables: tables, maxLen: maxLen };
  }

  function getFixedTrees() {
    if (!fixedLitHuff) {
      const lit = new Array(288);
      for (let i = 0; i <= 143; i++) lit[i] = 8;
      for (let i = 144; i <= 255; i++) lit[i] = 9;
      for (let i = 256; i <= 279; i++) lit[i] = 7;
      for (let i = 280; i <= 287; i++) lit[i] = 8;
      fixedLitHuff = buildHuffman(lit);
      fixedDistHuff = buildHuffman(new Array(32).fill(5));
    }
  }

  function inflateRaw(input) {
    const data = input instanceof Uint8Array ? input : new Uint8Array(input);
    let pos = 0;
    let bitBuf = 0;
    let bitCnt = 0;

    function readBits(n) {
      if (n === 0) return 0;
      while (bitCnt < n) {
        if (pos >= data.length) throw new Error('压缩数据不完整');
        bitBuf |= data[pos++] << bitCnt;
        bitCnt += 8;
      }
      const val = bitBuf & ((1 << n) - 1);
      bitBuf >>>= n;
      bitCnt -= n;
      return val;
    }

    function alignByte() {
      bitBuf = 0;
      bitCnt = 0;
    }

    function decodeSymbol(h) {
      let code = 0;
      for (let len = 1; len <= h.maxLen; len++) {
        code = (code << 1) | readBits(1);
        const sym = h.tables[len][code];
        if (sym !== undefined) return sym;
      }
      throw new Error('无效的 DEFLATE 编码');
    }

    let out = new Uint8Array(Math.max(4096, data.length * 3));
    let outPos = 0;

    function ensure(extra) {
      if (outPos + extra <= out.length) return;
      let cap = out.length;
      while (cap < outPos + extra) cap *= 2;
      const next = new Uint8Array(cap);
      next.set(out.subarray(0, outPos));
      out = next;
    }

    let finalBlock = 0;
    while (!finalBlock) {
      finalBlock = readBits(1);
      const type = readBits(2);
      if (type === 0) {
        alignByte();
        if (pos + 4 > data.length) throw new Error('压缩数据不完整');
        const len = data[pos] | (data[pos + 1] << 8);
        const nlen = data[pos + 2] | (data[pos + 3] << 8);
        pos += 4;
        if ((len ^ 0xffff) !== nlen) throw new Error('存储块长度校验失败');
        if (pos + len > data.length) throw new Error('压缩数据不完整');
        ensure(len);
        out.set(data.subarray(pos, pos + len), outPos);
        outPos += len;
        pos += len;
      } else if (type === 1 || type === 2) {
        let litHuff;
        let distHuff;
        if (type === 1) {
          getFixedTrees();
          litHuff = fixedLitHuff;
          distHuff = fixedDistHuff;
        } else {
          const hlit = readBits(5) + 257;
          const hdist = readBits(5) + 1;
          const hclen = readBits(4) + 4;
          const codeLenLens = new Array(19).fill(0);
          for (let i = 0; i < hclen; i++) codeLenLens[CODE_LEN_ORDER[i]] = readBits(3);
          const codeLenHuff = buildHuffman(codeLenLens);
          const total = hlit + hdist;
          const lens = new Array(total).fill(0);
          let idx = 0;
          while (idx < total) {
            const sym = decodeSymbol(codeLenHuff);
            if (sym < 16) {
              lens[idx++] = sym;
            } else if (sym === 16) {
              if (idx === 0) throw new Error('无效的码长重复');
              const prev = lens[idx - 1];
              const rep = 3 + readBits(2);
              if (idx + rep > total) throw new Error('码长表越界');
              for (let k = 0; k < rep; k++) lens[idx++] = prev;
            } else if (sym === 17) {
              const rep = 3 + readBits(3);
              if (idx + rep > total) throw new Error('码长表越界');
              idx += rep;
            } else if (sym === 18) {
              const rep = 11 + readBits(7);
              if (idx + rep > total) throw new Error('码长表越界');
              idx += rep;
            } else {
              throw new Error('无效的码长符号');
            }
          }
          litHuff = buildHuffman(lens.slice(0, hlit));
          distHuff = buildHuffman(lens.slice(hlit));
        }

        while (true) {
          const sym = decodeSymbol(litHuff);
          if (sym < 256) {
            ensure(1);
            out[outPos++] = sym;
          } else if (sym === 256) {
            break;
          } else if (sym <= 285) {
            const li = sym - 257;
            const len = LEN_BASE[li] + readBits(LEN_EXTRA[li]);
            const dsym = decodeSymbol(distHuff);
            if (dsym > 29) throw new Error('无效的距离编码');
            const dist = DIST_BASE[dsym] + readBits(DIST_EXTRA[dsym]);
            if (dist > outPos) throw new Error('压缩距离越界');
            ensure(len);
            for (let k = 0; k < len; k++) {
              out[outPos] = out[outPos - dist];
              outPos++;
            }
          } else {
            throw new Error('无效的字面量编码');
          }
        }
      } else {
        throw new Error('不支持的 DEFLATE 块类型');
      }
    }
    return out.slice(0, outPos);
  }

  R.inflateRaw = inflateRaw;

  /* ============ ZIP / XLSX ============ */

  function findEntry(entries, path) {
    if (entries[path]) return entries[path];
    const lower = path.toLowerCase();
    const keys = Object.keys(entries);
    for (let i = 0; i < keys.length; i++) {
      if (keys[i].toLowerCase() === lower) return entries[keys[i]];
    }
    return null;
  }

  function parseZip(data) {
    const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const minPos = Math.max(0, data.length - 22 - 65535);
    let eocd = -1;
    for (let i = data.length - 22; i >= minPos; i--) {
      if (dv.getUint32(i, true) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) throw new Error('不是有效的 .xlsx 文件（未找到 ZIP 结束记录）');
    const totalEntries = dv.getUint16(eocd + 10, true);
    const cdOffset = dv.getUint32(eocd + 16, true);
    if (cdOffset === 0xffffffff) throw new Error('暂不支持 ZIP64 格式的超大表格');
    const utf8 = new TextDecoder('utf-8');
    const entries = {};
    let off = cdOffset;
    for (let i = 0; i < totalEntries; i++) {
      if (off + 46 > data.length || dv.getUint32(off, true) !== 0x02014b50) {
        throw new Error('Excel 压缩包目录损坏');
      }
      const method = dv.getUint16(off + 10, true);
      const compSize = dv.getUint32(off + 20, true);
      const uncompSize = dv.getUint32(off + 24, true);
      const nameLen = dv.getUint16(off + 28, true);
      const extraLen = dv.getUint16(off + 30, true);
      const commentLen = dv.getUint16(off + 32, true);
      const localOffset = dv.getUint32(off + 42, true);
      const nameBytes = data.subarray(off + 46, off + 46 + nameLen);
      const name = utf8.decode(nameBytes).replace(/\\/g, '/');
      entries[name] = { name: name, method: method, compSize: compSize, uncompSize: uncompSize, localOffset: localOffset };
      off += 46 + nameLen + extraLen + commentLen;
    }
    return { entries: entries };
  }

  async function inflateNative(bytes) {
    if (typeof DecompressionStream !== 'function') throw new Error('no DecompressionStream');
    const ds = new DecompressionStream('deflate-raw');
    const stream = new Blob([bytes]).stream().pipeThrough(ds);
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }

  async function extractEntry(zipData, entry) {
    const data = zipData;
    const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const lo = entry.localOffset;
    if (lo + 30 > data.length || dv.getUint32(lo, true) !== 0x04034b50) {
      throw new Error('Excel 压缩包条目损坏');
    }
    const nameLen = dv.getUint16(lo + 26, true);
    const extraLen = dv.getUint16(lo + 28, true);
    const start = lo + 30 + nameLen + extraLen;
    const end = start + entry.compSize;
    if (end > data.length) throw new Error('Excel 压缩包数据不完整');
    const comp = data.subarray(start, end);
    if (entry.method === 0) return comp.slice();
    if (entry.method === 8) {
      if (comp.length === 0) return new Uint8Array(0);
      try {
        return await inflateNative(comp);
      } catch (e) {
        return inflateRaw(comp);
      }
    }
    throw new Error('Excel 使用了不支持的压缩方式');
  }

  function parseXml(xmlText) {
    const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
    const errs = doc.getElementsByTagName('parsererror');
    if (errs && errs.length) throw new Error('Excel 内部 XML 解析失败');
    return doc;
  }

  function byLocal(root, localName) {
    return toArray(root.getElementsByTagNameNS('*', localName));
  }

  function resolveZipPath(baseDir, target) {
    if (!target) return '';
    let t = String(target).replace(/\\/g, '/');
    if (t.charAt(0) === '/') return t.replace(/^\/+/, '');
    const parts = (baseDir ? baseDir.replace(/\/+$/, '') + '/' + t : t).split('/');
    const out = [];
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (!p || p === '.') continue;
      if (p === '..') out.pop();
      else out.push(p);
    }
    return out.join('/');
  }

  function attrByLocal(el, localName) {
    if (!el || !el.attributes) return null;
    for (let i = 0; i < el.attributes.length; i++) {
      const a = el.attributes[i];
      if (a.localName === localName || a.name === localName) return a.value;
    }
    return null;
  }

  function colIndexFromRef(ref) {
    if (!ref) return -1;
    const m = /^([A-Za-z]+)/.exec(ref);
    if (!m) return -1;
    const letters = m[1].toUpperCase();
    let n = 0;
    for (let i = 0; i < letters.length; i++) n = n * 26 + (letters.charCodeAt(i) - 64);
    return n - 1;
  }

  function parseSharedStrings(xmlText) {
    if (!xmlText) return [];
    const doc = parseXml(xmlText);
    const list = [];
    byLocal(doc, 'si').forEach(function (si) {
      let text = '';
      byLocal(si, 't').forEach(function (t) {
        let p = t.parentNode;
        let phonetic = false;
        while (p && p !== si) {
          if (p.localName === 'rPh') {
            phonetic = true;
            break;
          }
          p = p.parentNode;
        }
        if (!phonetic) text += t.textContent || '';
      });
      list.push(text);
    });
    return list;
  }

  function parseSheetXml(xmlText, sharedStrings) {
    const doc = parseXml(xmlText);
    const rows = [];
    byLocal(doc, 'row').forEach(function (rowEl) {
      const arr = [];
      let autoCol = 0;
      toArray(rowEl.children).forEach(function (cell) {
        if (cell.localName !== 'c') return;
        const ref = cell.getAttribute('r');
        let col = ref ? colIndexFromRef(ref) : autoCol;
        if (col < 0) col = autoCol;
        autoCol = col + 1;
        const type = cell.getAttribute('t') || 'n';
        let val = '';
        if (type === 'inlineStr') {
          const parts = byLocal(cell, 't').map(function (t) { return t.textContent || ''; });
          val = parts.join('');
        } else {
          let vEl = null;
          for (let i = 0; i < cell.children.length; i++) {
            if (cell.children[i].localName === 'v') {
              vEl = cell.children[i];
              break;
            }
          }
          const raw = vEl ? vEl.textContent || '' : '';
          if (type === 's') {
            const si = parseInt(raw, 10);
            val = sharedStrings[si] != null ? sharedStrings[si] : '';
          } else if (type === 'b') {
            val = raw === '1' ? 'TRUE' : 'FALSE';
          } else if (type === 'e') {
            val = raw || '#ERROR';
          } else {
            val = raw;
          }
        }
        arr[col] = cleanCell(val);
      });
      for (let i = 0; i < arr.length; i++) if (arr[i] == null) arr[i] = '';
      if (arr.some(function (c) { return String(c).trim() !== ''; })) rows.push(arr);
    });
    return rows;
  }

  async function parseXlsxBuffer(buffer, fileName) {
    const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const zip = parseZip(data);
    const entries = zip.entries;
    const utf8 = new TextDecoder('utf-8');
    const cache = {};

    async function readText(path) {
      if (Object.prototype.hasOwnProperty.call(cache, path)) return cache[path];
      const entry = findEntry(entries, path);
      if (!entry) {
        cache[path] = null;
        return null;
      }
      const bytes = await extractEntry(data, entry);
      const text = utf8.decode(bytes);
      cache[path] = text;
      return text;
    }

    const wbXml = await readText('xl/workbook.xml');
    const relsXml = await readText('xl/_rels/workbook.xml.rels');
    const rels = {};
    if (relsXml) {
      try {
        const relDoc = parseXml(relsXml);
        byLocal(relDoc, 'Relationship').forEach(function (rel) {
          const id = rel.getAttribute('Id');
          const target = rel.getAttribute('Target');
          if (id && target) rels[id] = target;
        });
      } catch (e) {}
    }

    const sheets = [];
    if (wbXml) {
      try {
        const wbDoc = parseXml(wbXml);
        byLocal(wbDoc, 'sheet').forEach(function (sheetEl, idx) {
          const name = sheetEl.getAttribute('name') || ('Sheet' + (idx + 1));
          const rid = attrByLocal(sheetEl, 'id');
          let target = rid && rels[rid] ? rels[rid] : '';
          if (!target) target = 'worksheets/sheet' + (idx + 1) + '.xml';
          sheets.push({ name: name, path: resolveZipPath('xl', target) });
        });
      } catch (e) {}
    }
    if (!sheets.length) sheets.push({ name: 'Sheet1', path: 'xl/worksheets/sheet1.xml' });

    const sharedXml = await readText('xl/sharedStrings.xml');
    let shared = [];
    if (sharedXml) {
      try {
        shared = parseSharedStrings(sharedXml);
      } catch (e) {
        shared = [];
      }
    }

    const tables = [];
    for (let i = 0; i < sheets.length; i++) {
      const sheet = sheets[i];
      let xml = null;
      try {
        xml = await readText(sheet.path);
      } catch (e) {
        xml = null;
      }
      if (!xml) continue;
      let rows;
      try {
        rows = parseSheetXml(xml, shared);
      } catch (e) {
        continue;
      }
      if (!rows.length) continue;
      const analysis = detectHeader(rows);
      tables.push({ sheetName: sheet.name, rows: rows, analysis: analysis });
    }
    if (!tables.length) throw new Error('Excel 中没有找到可读取的工作表或数据');

    let chosen = null;
    for (let i = 0; i < tables.length; i++) {
      if (tables[i].analysis.hasHeader) {
        chosen = tables[i];
        break;
      }
    }
    if (!chosen) chosen = tables[0];
    const table = finalizeTable(chosen.sheetName, chosen.rows, chosen.analysis, fileName || '名单.xlsx', 'xlsx');
    table.sheetCount = tables.length;
    return table;
  }

  /* ============ 表头识别与标准化 ============ */

  function scoreHeaderCell(cell, field) {
    const n = normHeader(cell);
    if (!n) return 0;
    const aliases = ALIASES[field];
    let best = 0;
    for (let i = 0; i < aliases.length; i++) {
      const a = aliases[i];
      if (n === a) best = Math.max(best, 100 + a.length);
      else if (n.indexOf(a) !== -1) best = Math.max(best, 10 + a.length);
    }
    return best;
  }

  function mapHeaderRow(row) {
    const fields = ['name', 'id', 'dept', 'tenure'];
    const mapping = { name: null, id: null, dept: null, tenure: null };
    const scores = { name: 0, id: 0, dept: 0, tenure: 0 };
    const candidates = [];
    fields.forEach(function (field) {
      (row || []).forEach(function (cell, col) {
        const sc = scoreHeaderCell(cell, field);
        if (sc > 0) candidates.push({ field: field, col: col, score: sc });
      });
    });
    candidates.sort(function (a, b) { return b.score - a.score || a.col - b.col; });
    const usedCols = {};
    const usedFields = {};
    candidates.forEach(function (c) {
      if (usedCols[c.col] || usedFields[c.field]) return;
      usedCols[c.col] = true;
      usedFields[c.field] = true;
      mapping[c.field] = c.col;
      scores[c.field] = c.score;
    });
    return { mapping: mapping, scores: scores };
  }

  function detectHeader(rows) {
    if (!rows || !rows.length) {
      return {
        hasHeader: false,
        headerRowIndex: -1,
        dataStartIndex: 0,
        headers: null,
        mapping: { name: null, id: null, dept: null, tenure: null }
      };
    }
    let bestIdx = -1;
    let bestTotal = -1;
    let bestMapped = null;
    const limit = Math.min(rows.length, 20);
    for (let i = 0; i < limit; i++) {
      const mapped = mapHeaderRow(rows[i]);
      const m = mapped.mapping;
      if (m.name == null) continue;
      let total = mapped.scores.name;
      if (m.id != null) total += 8;
      if (m.dept != null) total += 8;
      if (m.tenure != null) total += 4;
      if (total > bestTotal) {
        bestTotal = total;
        bestIdx = i;
        bestMapped = m;
      }
    }
    if (bestIdx >= 0) {
      return {
        hasHeader: true,
        headerRowIndex: bestIdx,
        dataStartIndex: bestIdx + 1,
        headers: rows[bestIdx].slice(),
        mapping: bestMapped
      };
    }
    return {
      hasHeader: false,
      headerRowIndex: -1,
      dataStartIndex: 0,
      headers: null,
      mapping: { name: null, id: null, dept: null, tenure: null }
    };
  }

  function colLetter(col) {
    let n = col + 1;
    let s = '';
    while (n > 0) {
      const r = (n - 1) % 26;
      s = String.fromCharCode(65 + r) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function finalizeTable(sheetName, rows, analysis, fileName, fileType) {
    let colCount = 0;
    rows.forEach(function (r) { if (r.length > colCount) colCount = r.length; });
    colCount = Math.min(Math.max(colCount, 1), 60);
    const columnLabels = [];
    for (let c = 0; c < colCount; c++) {
      const h = analysis.headers ? cleanCell(analysis.headers[c]) : '';
      const sample = rows[analysis.dataStartIndex] && rows[analysis.dataStartIndex][c] != null ? cleanCell(rows[analysis.dataStartIndex][c]) : '';
      if (analysis.hasHeader && h) columnLabels.push(h + '（列 ' + colLetter(c) + '）');
      else columnLabels.push('列 ' + colLetter(c) + (sample ? '（如：' + sample.slice(0, 8) + '）' : ''));
    }
    return {
      fileType: fileType,
      fileName: fileName || '名单',
      sheetName: sheetName || '',
      rows: rows,
      dataStartIndex: analysis.dataStartIndex,
      headerRowIndex: analysis.headerRowIndex,
      hasHeader: analysis.hasHeader,
      mapping: Object.assign({}, analysis.mapping),
      columnCount: colCount,
      columnLabels: columnLabels,
      rawRowCount: rows.length
    };
  }

  function parseCSVText(text, fileName) {
    const src = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    const delim = detectDelimiter(src);
    const rows = parseDelimited(src, delim);
    if (!rows.length) throw new Error('CSV 文件是空的');
    const analysis = detectHeader(rows);
    return finalizeTable('CSV', rows, analysis, fileName || '名单.csv', 'csv');
  }

  /* ============ 自由文本 / Word(.docx) / PDF(.pdf) 离线解析 ============ */

  const DEPT_HINT_RE = /(?:部|组|室|中心|团队|学院|班级|班|门店|分店|大区|片区|事业群|事业部|处|科|线|厂|所|院|店)$/;
  const EMP_ID_RE = /^(?:[A-Za-z]{1,6}[-_]?\d{2,10}|\d{4,12})$/;
  const TENURE_RE = /^\d+(?:\.\d+)?\s*(?:年|个月|月|yrs?|years?)$/i;
  const SECTION_DEPT_RE = /^(?:[#]{1,4}\s*|[【\[（(]|[一二三四五六七八九十]+[、.．]\s*|(?:第?[0-9]+[、.．]\s*))?([^:：,，、\t|]{2,18}(?:部|组|室|中心|团队|学院|班级|班|门店|分店|大区|事业群|事业部|处|科|研发|产品|设计|市场|销售|运营|财务|人事|行政|客服|供应链|技术|工程))[】\]）)]?\s*[:：]?\s*(?:[(（]\s*\d+\s*人?\s*[)）])?\s*$/;
  const INLINE_DEPT_LIST_RE = /^(?:[#]{1,4}\s*|[-*•]\s*|[【\[])?([^:：,，\t|]{2,18}?)[】\]]?\s*[:：]\s*(.+)$/;
  const TITLE_NOISE_RE = /(?:年会|抽奖|花名册|员工名单|人员名单|参会名单|签到表|总计|合计|共\s*\d+\s*人|备注|说明|日期|制表|file:\/\/|https?:\/\/)/i;
  const ROW_FOOTER_NOISE_RE = /^(?:file:\/\/|https?:\/\/|\d{4}[-/年]\d{1,2}[-/月]\d{1,2}|\d{1,3}\s*\/\s*\d{1,3}$|第\s*\d+\s*页)/i;

  function stripBullet(line) {
    return String(line || '').trim()
      .replace(/^(?:[-*•·▪▫●○◆◇▶►]\s+|\(?\d{1,4}\)?[、.．)）]\s*|[（(]\d{1,4}[)）]\s*)/, '')
      .trim();
  }

  function classifyFreeTokens(tokens, defaultDept) {
    let empId = '', tenure = '', dept = '';
    const rest = [];
    for (let i = 0; i < tokens.length; i++) {
      const t = cleanCell(tokens[i]);
      if (!t) continue;
      if (!empId && EMP_ID_RE.test(t)) empId = t;
      else if (!tenure && TENURE_RE.test(t)) tenure = t;
      else rest.push(t);
    }
    if (!rest.length) return null;
    let name = rest[0];
    if (rest.length === 1) {
      dept = defaultDept || '';
    } else {
      let deptIdx = -1;
      for (let i = 0; i < rest.length; i++) {
        if (DEPT_HINT_RE.test(rest[i])) { deptIdx = i; break; }
      }
      if (deptIdx >= 0) {
        dept = rest[deptIdx];
        const others = rest.filter(function (_, idx) { return idx !== deptIdx; });
        name = others[0] || rest[0];
      } else {
        name = rest[0];
        dept = rest[1];
      }
    }
    return [empId, name, dept || defaultDept || '', tenure];
  }

  function parseFreeTextRows(rawText) {
    const lines = String(rawText == null ? '' : rawText)
      .replace(/^\uFEFF/, '')
      .replace(/\u00a0|\u3000/g, ' ')
      .split(/\r?\n/)
      .map(function (s) { return s.trim(); })
      .filter(Boolean);
    if (!lines.length) return [];

    // 1. Markdown 管道表格
    const pipeLines = lines.filter(function (ln) { return (ln.match(/\|/g) || []).length >= 2; });
    if (pipeLines.length >= 2 && pipeLines.length >= lines.length * 0.45) {
      const mdRows = [];
      pipeLines.forEach(function (ln) {
        if (/^\|?[\s:\-|]+\|?$/.test(ln)) return;
        const cells = ln.replace(/^\||\|$/g, '').split('|').map(cleanCell);
        if (cells.some(Boolean)) mdRows.push(cells);
      });
      if (mdRows.length >= 2) return mdRows;
    }

    // 2. 标准分隔符表格（Tab / 逗号 / 分号 / 中文逗号）
    const delims = ['\t', ',', ';', '，'];
    for (let di = 0; di < delims.length; di++) {
      const d = delims[di];
      const sample = lines.slice(0, 40);
      const multiCount = sample.filter(function (ln) { return ln.indexOf(d) !== -1; }).length;
      if (multiCount >= Math.max(2, Math.floor(sample.length * 0.6))) {
        if ((d === ',' || d === '，') && sample.slice(0, 10).some(function (ln) { return INLINE_DEPT_LIST_RE.test(ln); })) {
          continue;
        }
        const rows = (d === '，')
          ? lines.map(function (ln) { return ln.split('，').map(cleanCell); })
          : parseDelimited(lines.join('\n'), d);
        const analysis = detectHeader(rows);
        if (rows.length >= 2 && (analysis.hasHeader || rows[0].length >= 2)) {
          return rows;
        }
      }
    }

    // 3. 空白分列表格（若前 12 行存在表头）
    const wsRows = [];
    lines.forEach(function (ln) {
      const compactLn = ln.replace(/\s+/g, '');
      if (ROW_FOOTER_NOISE_RE.test(compactLn) || compactLn.indexOf('file://') !== -1 || compactLn.indexOf('http://') !== -1 || compactLn.indexOf('https://') !== -1) return;
      const p2 = ln.split(/\s{2,}/).map(cleanCell).filter(Boolean);
      wsRows.push(p2.length > 1 ? p2 : ln.split(/\s+/).map(cleanCell).filter(Boolean));
    });
    const wsAnalysis = detectHeader(wsRows.slice(0, 12));
    if (wsAnalysis.hasHeader) {
      return wsRows.slice(wsAnalysis.headerRowIndex);
    }

    // 4. 自由文本花名册（支持部门分组、部门：A、B、C、序号列表、姓名（部门）、每行一人）
    const records = [];
    let currentDept = '';
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      if (/^[-=_*─━]{3,}$/.test(raw)) continue;
      if (/^(?:[-—–]\s*\d+\s*[-—–]|第\s*\d+\s*页(?:\s*\/\s*共\s*\d+\s*页)?|\d+\s*\/\s*\d+)$/.test(raw)) continue;

      const mInline = raw.match(INLINE_DEPT_LIST_RE);
      if (mInline) {
        const headDept = cleanCell(mInline[1]);
        const body = cleanCell(mInline[2]);
        if (!TITLE_NOISE_RE.test(headDept) && /[、,，;；/|\s]/.test(body)) {
          const names = body.split(/[、,，;；/|]+|\s+/).map(cleanCell).filter(Boolean);
          if (names.length >= 2 && names.every(function (n) { return n.length <= 16; })) {
            names.forEach(function (n) {
              const mp = n.match(/^([^\s(（]+)[(（]([^)）]+)[)）]$/);
              if (mp) {
                const eid = EMP_ID_RE.test(mp[2].trim()) ? mp[2].trim() : '';
                records.push([eid, mp[1].trim(), headDept, '']);
              } else {
                records.push(['', n, headDept, '']);
              }
            });
            continue;
          }
        }
      }

      const mSec = raw.match(SECTION_DEPT_RE);
      if (mSec) {
        const cand = cleanCell(mSec[1]);
        if (!TITLE_NOISE_RE.test(cand)) {
          currentDept = cand;
          continue;
        }
      }

      if (TITLE_NOISE_RE.test(raw) && raw.length >= 6 && !/[\t,|]/.test(raw)) continue;

      const clean = stripBullet(raw);
      if (!clean) continue;

      const mParen = clean.match(/^([^\s(（]{1,20})\s*[(（]([^)）]{1,30})[)）]$/);
      if (mParen) {
        const nm = mParen[1].trim();
        const extras = mParen[2].split(/[,，、/\s-]+/).map(cleanCell).filter(Boolean);
        const rec = classifyFreeTokens([nm].concat(extras), currentDept);
        if (rec) records.push(rec);
        continue;
      }

      const toks = /\s[-—–/|]\s|[/|]/.test(clean)
        ? clean.split(/\s*[-—–/|]\s*/).map(cleanCell).filter(Boolean)
        : clean.split(/[\t,，;；]+|\s+/).map(cleanCell).filter(Boolean);

      if (!toks.length) continue;
      if (toks.length === 1 && toks[0].indexOf('、') !== -1) {
        toks[0].split('、').map(cleanCell).filter(Boolean).forEach(function (nm) {
          if (nm.length <= 20) records.push(['', nm, currentDept, '']);
        });
        continue;
      }
      const rec = classifyFreeTokens(toks, currentDept);
      if (rec) records.push(rec);
    }

    if (!records.length) return [];
    return [['工号', '姓名', '部门', '司龄']].concat(records);
  }

  function parseTextTable(text, fileName, fileType, sheetLabel) {
    const rows = parseFreeTextRows(text);
    if (!rows.length) throw new Error((sheetLabel || '文本') + '文件中未解析到有效人员名单');
    const analysis = detectHeader(rows);
    if (!analysis.hasHeader && rows[0].length === 1) {
      const synth = [['姓名']].concat(rows);
      return finalizeTable(sheetLabel || 'TXT', synth, detectHeader(synth), fileName || '名单.txt', fileType || 'txt');
    }
    return finalizeTable(sheetLabel || 'TXT', rows, analysis, fileName || '名单.txt', fileType || 'txt');
  }

  async function parseDocxBuffer(buffer, fileName) {
    const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const zip = parseZip(data);
    const entry = findEntry(zip.entries, 'word/document.xml');
    if (!entry) throw new Error('Word 文档无效（未找到 word/document.xml），请确认是 .docx 文件');
    const xmlBytes = await extractEntry(data, entry);
    const docXml = new TextDecoder('utf-8').decode(xmlBytes);
    const doc = parseXml(docXml);

    function elText(node) {
      const parts = [];
      const walk = function (el) {
        const kids = el.childNodes || [];
        for (let i = 0; i < kids.length; i++) {
          const k = kids[i];
          if (k.nodeType === 1) {
            const ln = k.localName || (k.nodeName || '').split(':').pop();
            if (ln === 't') parts.push(k.textContent || '');
            else if (ln === 'tab') parts.push('\t');
            else if (ln === 'br') parts.push(' ');
            else walk(k);
          }
        }
      };
      walk(node);
      return cleanCell(parts.join(''));
    }

    // 1. 优先提取 Word 表格
    const tables = byLocal(doc, 'tbl');
    const tableRows = [];
    for (let ti = 0; ti < tables.length; ti++) {
      const trs = byLocal(tables[ti], 'tr');
      const curRows = [];
      for (let ri = 0; ri < trs.length; ri++) {
        if (trs[ri].parentNode !== tables[ti]) continue;
        const cells = [];
        const kids = trs[ri].childNodes || [];
        for (let ci = 0; ci < kids.length; ci++) {
          const tc = kids[ci];
          if (tc.nodeType === 1 && (tc.localName === 'tc' || (tc.nodeName || '').split(':').pop() === 'tc')) {
            const ps = byLocal(tc, 'p').map(elText).filter(Boolean);
            cells.push(cleanCell(ps.join(' ')));
          }
        }
        if (cells.some(Boolean)) curRows.push(cells);
      }
      if (curRows.length) {
        if (tableRows.length && JSON.stringify(curRows[0]) === JSON.stringify(tableRows[0])) {
          for (let k = 1; k < curRows.length; k++) tableRows.push(curRows[k]);
        } else {
          for (let k = 0; k < curRows.length; k++) tableRows.push(curRows[k]);
        }
      }
    }
    if (tableRows.length >= 2) {
      const analysis = detectHeader(tableRows);
      return finalizeTable('Word 表格', tableRows, analysis, fileName || '名单.docx', 'docx');
    }

    // 2. 兜底提取 Word 段落文本
    const pLines = byLocal(doc, 'p').map(elText).filter(Boolean);
    return parseTextTable(pLines.join('\n'), fileName || '名单.docx', 'docx', 'Word 文档');
  }

  function decodePdfHex(hexStr, cmap) {
    let clean = String(hexStr || '').replace(/\s+/g, '');
    if (clean.length % 2 === 1) clean += '0';
    if (!clean) return '';
    if (cmap && Object.keys(cmap).length) {
      let out = '';
      for (let i = 0; i < clean.length;) {
        const k4 = clean.slice(i, i + 4).toUpperCase();
        const k2 = clean.slice(i, i + 2).toUpperCase();
        if (k4.length === 4 && cmap[k4]) { out += cmap[k4]; i += 4; }
        else if (k2.length === 2 && cmap[k2]) { out += cmap[k2]; i += 2; }
        else { i += 2; }
      }
      if (out) return out;
    }
    const bytes = new Uint8Array(clean.length / 2);
    for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
    if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
      return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    }
    return decodeTextBuffer(bytes);
  }

  function parsePdfCmap(text) {
    const cmap = {};
    const decodeU16 = function (hex) {
      let s = '';
      for (let i = 0; i + 3 < hex.length; i += 4) {
        s += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16));
      }
      return s;
    };
    let m;
    const reChar = /beginbfchar([\s\S]*?)endbfchar/g;
    while ((m = reChar.exec(text))) {
      let p;
      const rePair = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
      while ((p = rePair.exec(m[1]))) cmap[p[1].toUpperCase()] = decodeU16(p[2]);
    }
    const reRange = /beginbfrange([\s\S]*?)endbfrange/g;
    while ((m = reRange.exec(text))) {
      let p;
      const reTri = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
      while ((p = reTri.exec(m[1]))) {
        const sInt = parseInt(p[1], 16), eInt = parseInt(p[2], 16), dInt = parseInt(p[3], 16);
        if (eInt - sInt > 4096) continue;
        const w = p[1].length, dw = Math.max(4, p[3].length);
        for (let c = sInt; c <= eInt; c++) {
          const src = c.toString(16).toUpperCase().padStart(w, '0');
          const dst = (dInt + (c - sInt)).toString(16).toUpperCase().padStart(dw, '0');
          cmap[src] = decodeU16(dst);
        }
      }
    }
    return cmap;
  }

  async function decompressZlib(chunk) {
    if (typeof DecompressionStream === 'function') {
      try {
        const ds = new DecompressionStream('deflate');
        const w = ds.writable.getWriter();
        w.write(chunk);
        w.close();
        const ab = await new Response(ds.readable).arrayBuffer();
        return new Uint8Array(ab);
      } catch (e) {}
    }
    // 跳过 2 字节 zlib 头用纯 JS inflateRaw 解压
    if (chunk.length > 6 && (chunk[0] & 0x0f) === 8) {
      try { return inflateRaw(chunk.subarray(2, chunk.length - 4)); } catch (e2) {}
    }
    try { return inflateRaw(chunk); } catch (e3) {}
    return chunk;
  }

  async function parsePdfBuffer(buffer, fileName) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    let latin = '';
    for (let i = 0; i < bytes.length; i += 32768) {
      latin += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(bytes.length, i + 32768)));
    }

    // 1. 按对象编号索引，给每个字体 (/F4, /F5...) 绑定各自独立的 ToUnicode CMap
    const objRaw = {};
    const objStream = {};
    const reObj = /(\d+)\s+\d+\s+obj\b([\s\S]*?)endobj/g;
    let m;
    while ((m = reObj.exec(latin))) {
      const oid = m[1];
      const body = m[2];
      objRaw[oid] = body;
      const sm = /stream\r?\n([\s\S]*?)\r?\nendstream/.exec(body);
      if (sm) {
        const start = m.index + m[0].indexOf(body) + sm.index + sm[0].indexOf(sm[1]);
        const chunk = bytes.subarray(start, start + sm[1].length);
        const dec = await decompressZlib(chunk);
        let s = '';
        for (let i = 0; i < dec.length; i += 32768) {
          s += String.fromCharCode.apply(null, dec.subarray(i, Math.min(dec.length, i + 32768)));
        }
        objStream[oid] = s;
      }
    }

    const cmapsByObj = {};
    const mergedCmap = {};
    Object.keys(objStream).forEach(function (oid) {
      const st = objStream[oid];
      if (st.indexOf('beginbfchar') !== -1 || st.indexOf('beginbfrange') !== -1) {
        const cm = parsePdfCmap(st);
        cmapsByObj[oid] = cm;
        Object.assign(mergedCmap, cm);
      }
    });

    const fontCmaps = {};
    Object.keys(objRaw).forEach(function (oid) {
      const body = objRaw[oid];
      if (body.indexOf('/Font') === -1) return;
      const reF = /\/(F[A-Za-z0-9_]+)\s+(\d+)\s+\d+\s+R/g;
      let fm;
      while ((fm = reF.exec(body))) {
        const fname = '/' + fm[1];
        const fbody = objRaw[fm[2]] || '';
        const tm = /\/ToUnicode\s+(\d+)\s+\d+\s+R/.exec(fbody);
        if (tm && cmapsByObj[tm[1]]) fontCmaps[fname] = cmapsByObj[tm[1]];
      }
    });

    const lines = [];
    Object.keys(objStream).forEach(function (oid) {
      const st = objStream[oid];
      if (st.indexOf('BT') === -1 || (st.indexOf('Tj') === -1 && st.indexOf('TJ') === -1)) return;
      const yBuckets = {};
      let curX = 0, curY = 0, curFont = '';
      const reTok = /\/(F[A-Za-z0-9_]+)\s+-?\d+(?:\.\d+)?\s+Tf|\[((?:[^\[\]]|\([^\)]*\))*)\]\s*TJ|\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj|<([0-9A-Fa-f\s]+)>\s*Tj|(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+Tm|(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+T[dD]|\b(T\*|BT|ET)\b/g;
      let t;
      while ((t = reTok.exec(st))) {
        const activeCmap = fontCmaps[curFont] || mergedCmap;
        let txt = '';
        if (t[1] != null) {
          curFont = '/' + t[1];
        } else if (t[2] != null) {
          const reItem = /\(([^()\\]*(?:\\.[^()\\]*)*)\)|<([0-9A-Fa-f\s]+)>|(-?\d+(?:\.\d+)?)/g;
          let it;
          while ((it = reItem.exec(t[2]))) {
            if (it[1] != null) txt += it[1].replace(/\\([()\\])/g, '$1');
            else if (it[2] != null) txt += decodePdfHex(it[2], activeCmap);
            else if (it[3] != null && parseFloat(it[3]) < -180) txt += ' ';
          }
        } else if (t[3] != null) {
          txt = t[3].replace(/\\([()\\])/g, '$1');
        } else if (t[4] != null) {
          txt = decodePdfHex(t[4], activeCmap);
        } else if (t[9] != null) {
          curX = parseFloat(t[9]); curY = parseFloat(t[10]);
        } else if (t[11] != null) {
          curX += parseFloat(t[11]); curY += parseFloat(t[12]);
        } else if (t[13] === 'T*') {
          curY -= 12;
        } else if (t[13] === 'BT') {
          curX = 0; curY = 0;
        }
        txt = txt.trim();
        if (txt) {
          const yk = String(Math.round(curY / 3));
          if (!yBuckets[yk]) yBuckets[yk] = [];
          yBuckets[yk].push([curX, txt]);
        }
      }
      const ys = Object.keys(yBuckets).map(Number).sort(function (a, b) { return b - a; });
      const pageLines = [];
      ys.forEach(function (yk) {
        const items = yBuckets[String(yk)].sort(function (a, b) { return a[0] - b[0]; });
        const rowTxt = items.map(function (p) { return p[1]; }).join('  ').trim();
        if (rowTxt) pageLines.push(rowTxt);
      });
      if (pageLines.length >= 3) {
        const topHas = detectHeader(pageLines.slice(0, 5).map(function (ln) { return ln.split(/\s{2,}/); })).hasHeader;
        const botHas = detectHeader(pageLines.slice(-5).map(function (ln) { return ln.split(/\s{2,}/); })).hasHeader;
        if (botHas && !topHas) pageLines.reverse();
      }
      pageLines.forEach(function (ln) { lines.push(ln); });
    });

    const fullText = lines.join('\n').trim();
    if (!fullText) {
      throw new Error('该 PDF 未检测到可选中文字（可能是扫描图片版）。建议直接在豆包工作里把 PDF 发给 AI 生成大屏，或导出为 Word/TXT/Excel 后拖入。');
    }
    return parseTextTable(fullText, fileName || '名单.pdf', 'pdf', 'PDF 文档');
  }

  R.detectHeader = detectHeader;
  R.parseCSVText = parseCSVText;
  R.parseTextTable = parseTextTable;
  R.parseXlsxBuffer = parseXlsxBuffer;
  R.parseDocxBuffer = parseDocxBuffer;
  R.parsePdfBuffer = parsePdfBuffer;

  function readFileBuffer(file) {
    if (file && typeof file.arrayBuffer === 'function') return file.arrayBuffer();
    return new Promise(function (resolve, reject) {
      const fr = new FileReader();
      fr.onload = function () { resolve(fr.result); };
      fr.onerror = function () { reject(new Error('读取文件失败')); };
      fr.readAsArrayBuffer(file);
    });
  }

  R.parseFile = async function (file) {
    if (!file) throw new Error('没有选择文件');
    const name = file.name || '名单';
    const lower = name.toLowerCase();
    if (!/\.(xlsx|csv|tsv|docx|txt|md|pdf)$/.test(lower)) {
      if (/\.(xls|doc)$/.test(lower)) {
        throw new Error('暂不支持旧版 .xls / .doc，请在 Office 或 WPS 中「另存为」.xlsx / .docx / .pdf / .txt 后再拖入。');
      }
      throw new Error('仅支持 .xlsx / .csv / .tsv / .docx / .txt / .md / .pdf 名单文件，当前文件：' + name);
    }
    const buffer = await readFileBuffer(file);
    if (!buffer || !buffer.byteLength) throw new Error('文件内容为空：' + name);
    if (/\.xlsx$/.test(lower)) {
      return await parseXlsxBuffer(buffer, name);
    }
    if (/\.docx$/.test(lower)) {
      return await parseDocxBuffer(buffer, name);
    }
    if (/\.pdf$/.test(lower)) {
      return await parsePdfBuffer(buffer, name);
    }
    const text = decodeTextBuffer(buffer);
    if (/\.(txt|md)$/.test(lower)) {
      return parseTextTable(text, name, lower.endsWith('.md') ? 'md' : 'txt', lower.endsWith('.md') ? 'Markdown' : 'TXT');
    }
    return parseCSVText(text, name);
  };

  R.parseCSVBuffer = function (buffer, fileName) {
    return parseCSVText(decodeTextBuffer(buffer), fileName || '名单.csv');
  };

  function normalizeMapping(mapping) {
    const out = { name: null, id: null, dept: null, tenure: null };
    ['name', 'id', 'dept', 'tenure'].forEach(function (f) {
      const v = mapping ? mapping[f] : null;
      if (v !== null && v !== undefined && v !== '' && !isNaN(parseInt(v, 10))) out[f] = parseInt(v, 10);
    });
    return out;
  }
  R.normalizeMapping = normalizeMapping;

  R.buildRoster = function (table, rawMapping, sourceName) {
    const mapping = normalizeMapping(rawMapping || table.mapping);
    if (mapping.name == null) {
      return {
        ok: false,
        error: '请先指定「姓名」所在的列',
        roster: [],
        stats: null,
        distribution: [],
        sourceName: sourceName || table.fileName
      };
    }
    const rows = table.rows || [];
    const start = table.dataStartIndex || 0;
    const roster = [];
    const usedIds = {};
    const usedKeys = {};
    const distMap = {};
    const stats = {
      total: 0,
      rawRows: rows.length,
      skippedEmpty: 0,
      duplicateIds: 0,
      duplicateFallback: 0,
      missingDept: 0,
      missingTenure: 0,
      missingId: 0,
      longNames: 0
    };

    function cell(row, col) {
      if (col == null || col < 0) return '';
      return cleanCell(row[col]);
    }

    for (let i = start; i < rows.length; i++) {
      const row = rows[i];
      const nameRaw = cell(row, mapping.name).replace(/\s+/g, ' ');
      const id = cell(row, mapping.id);
      const deptRaw = cell(row, mapping.dept);
      const tenureRaw = cell(row, mapping.tenure);
      const rowHasData = row && row.some(function (c) { return String(c == null ? '' : c).trim() !== ''; });
      if (!rowHasData) continue;
      if (!nameRaw) {
        stats.skippedEmpty++;
        continue;
      }
      let name = nameRaw;
      if (name.length > 24) {
        name = name.slice(0, 24);
        stats.longNames++;
      }
      const dept = deptRaw || '未填部门';
      const tenure = tenureRaw || '—';
      if (!deptRaw) stats.missingDept++;
      if (!tenureRaw) stats.missingTenure++;
      let key;
      if (id) {
        key = 'ID:' + id;
        if (usedIds[id]) {
          stats.duplicateIds++;
          continue;
        }
        usedIds[id] = true;
        usedKeys[key] = true;
      } else {
        stats.missingId++;
        const base = 'ND:' + name + '|' + dept + '|' + tenure;
        key = base;
        if (usedKeys[key]) {
          stats.duplicateFallback++;
          let n = 2;
          while (usedKeys[base + '#' + n]) n++;
          key = base + '#' + n;
        }
        usedKeys[key] = true;
      }
      const emp = { key: key, id: id, name: name, dept: dept, tenure: tenure };
      roster.push(emp);
      distMap[dept] = (distMap[dept] || 0) + 1;
    }
    stats.total = roster.length;
    const distribution = Object.keys(distMap).map(function (k) {
      return { name: k, count: distMap[k] };
    }).sort(function (a, b) { return b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'); });

    const messages = [];
    if (stats.duplicateIds) messages.push('跳过 ' + stats.duplicateIds + ' 行重复工号');
    if (stats.duplicateFallback) messages.push(stats.duplicateFallback + ' 人无工号且同名同部门，已按行区分');
    if (stats.skippedEmpty) messages.push('跳过 ' + stats.skippedEmpty + ' 行缺少姓名');
    if (stats.missingId) messages.push(stats.missingId + ' 人无工号（降级为姓名+部门+司龄识别）');
    if (stats.missingDept) messages.push(stats.missingDept + ' 人无部门，已填「未填部门」');
    if (stats.longNames) messages.push(stats.longNames + ' 个超长姓名已截断到 24 字');

    return {
      ok: roster.length > 0,
      error: roster.length > 0 ? '' : '没有读到有效员工行（姓名列不能为空）',
      roster: roster,
      stats: stats,
      distribution: distribution,
      messages: messages,
      sourceName: sourceName || table.fileName || '导入名单',
      mapping: mapping
    };
  };

  R.DEFAULT_PRIZES = null; // 由 store.js 持有，名单层不关心奖项

  R.getSampleRoster = function () {
    const csv = window.SAMPLE_ROSTER_CSV || '';
    const name = window.SAMPLE_ROSTER_NAME || '示例名单_200人公司年会.csv';
    if (!csv) throw new Error('内置示例名单缺失');
    const table = parseCSVText(csv, name);
    const built = R.buildRoster(table, table.mapping, '内置示例名单（200 人排练池）');
    if (!built.ok) throw new Error('内置示例名单解析失败：' + (built.error || '未知错误'));
    built.table = table;
    return built;
  };

  window.LotteryRoster = R;
})();
