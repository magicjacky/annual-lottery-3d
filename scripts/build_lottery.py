#!/usr/bin/env python3
"""
Annual Lottery 3D Stage Builder & Customizer (Pure Python stdlib, zero pip dependencies).

Subcommands:
  doctor     Check Python runtime and bundled offline 3D lottery engine integrity.
  inspect    Inspect a roster file (.xlsx/.csv/.tsv/.docx/.pdf/.txt/.md) for counts, departments, and issues.
  build      Generate a standalone offline 3D lottery stage folder from a roster + custom config.
  customize  Update title, 3D hero text, theme, prizes, or roster in place on an existing stage folder.
  verify     Verify an output stage folder for offline integrity and zero external links.
"""
from __future__ import annotations

import argparse
from collections import Counter
import csv
import hashlib
import io
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import xml.etree.ElementTree as ET
import zipfile
import zlib


SKILL_DIR = Path(__file__).resolve().parent.parent
ENGINE_DIR = SKILL_DIR / "assets" / "lottery_app"
SAMPLE_XLSX = SKILL_DIR / "samples" / "示例名单_200人公司年会.xlsx"
SAMPLE_CSV = SKILL_DIR / "samples" / "示例名单_200人公司年会.csv"

REQUIRED_ENGINE_FILES = [
    "index.html",
    "css/style.css",
    "lib/three.min.js",
    "data/config.js",
    "data/sample-roster.js",
    "js/utils.js",
    "js/roster.js",
    "js/store.js",
    "js/audio.js",
    "js/fx.js",
    "js/confetti.js",
    "js/exporter.js",
    "js/stage3d.js",
    "js/app.js",
]

DEFAULT_PRIZES = [
    {"id": "prize_third", "name": "三等奖", "count": 10, "reveal": "matrix", "kind": "normal", "rank": 1, "order": 0},
    {"id": "prize_second", "name": "二等奖", "count": 3, "reveal": "blindbox", "kind": "normal", "rank": 2, "order": 1},
    {"id": "prize_first", "name": "一等奖", "count": 1, "reveal": "spotlight", "kind": "normal", "rank": 3, "order": 2},
    {"id": "prize_grand", "name": "特等奖", "count": 1, "reveal": "grand", "kind": "normal", "rank": 4, "order": 3},
]

REVEAL_LIMITS = {
    "matrix": (1, 20),
    "blindbox": (1, 5),
    "spotlight": (1, 1),
    "grand": (1, 1),
}
REVEAL_RANK = {"matrix": 1, "blindbox": 2, "spotlight": 3, "grand": 4}

HEADER_ALIASES = {
    "name": ["姓名", "员工姓名", "名字", "人员姓名", "成员姓名", "昵称", "name", "fullname", "full name", "employeename"],
    "id": ["工号", "员工编号", "员工工号", "编号", "学号", "序号", "id", "empid", "employeeid", "employee id", "code"],
    "dept": ["部门", "所属部门", "团队", "部门名称", "科室", "门店", "班级", "学院", "分组", "dept", "department", "team", "group"],
    "tenure": ["司龄", "工龄", "入职年限", "年限", "年级", "职位", "岗位", "组别", "tenure", "years", "role"],
}


def _col_letters_to_index(ref: str) -> int:
    m = re.match(r"^([A-Za-z]+)", ref or "")
    if not m:
        return -1
    idx = 0
    for ch in m.group(1).upper():
        idx = idx * 26 + (ord(ch) - ord("A") + 1)
    return idx - 1


def _read_xlsx_rows(path: Path) -> list[list[str]]:
    with zipfile.ZipFile(path, "r") as zf:
        names = set(zf.namelist())
        shared_strings: list[str] = []
        if "xl/sharedStrings.xml" in names:
            root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
            for si in root.iter():
                if si.tag.endswith("}si") or si.tag == "si":
                    parts = []
                    for t in si.iter():
                        if t.tag.endswith("}t") or t.tag == "t":
                            parts.append(t.text or "")
                    shared_strings.append("".join(parts))

        sheet_path = "xl/worksheets/sheet1.xml"
        if sheet_path not in names:
            candidates = sorted(n for n in names if n.startswith("xl/worksheets/sheet") and n.endswith(".xml"))
            if not candidates:
                raise ValueError("Excel 文件中未找到工作表（xl/worksheets/sheet*.xml）")
            sheet_path = candidates[0]

        root = ET.fromstring(zf.read(sheet_path))
        rows: list[list[str]] = []
        for row_el in root.iter():
            if not (row_el.tag.endswith("}row") or row_el.tag == "row"):
                continue
            row_cells: dict[int, str] = {}
            next_col = 0
            for c_el in row_el:
                if not (c_el.tag.endswith("}c") or c_el.tag == "c"):
                    continue
                ref = c_el.attrib.get("r", "")
                col_idx = _col_letters_to_index(ref)
                if col_idx < 0:
                    col_idx = next_col
                next_col = col_idx + 1
                ctype = c_el.attrib.get("t", "")
                val = ""
                if ctype == "s":
                    v_el = next((ch for ch in c_el if ch.tag.endswith("}v") or ch.tag == "v"), None)
                    if v_el is not None and v_el.text is not None:
                        try:
                            s_idx = int(v_el.text.strip())
                            val = shared_strings[s_idx] if 0 <= s_idx < len(shared_strings) else ""
                        except ValueError:
                            val = v_el.text
                elif ctype == "inlineStr":
                    parts = [t.text or "" for t in c_el.iter() if t.tag.endswith("}t") or t.tag == "t"]
                    val = "".join(parts)
                else:
                    v_el = next((ch for ch in c_el if ch.tag.endswith("}v") or ch.tag == "v"), None)
                    if v_el is not None and v_el.text is not None:
                        val = v_el.text
                        if ctype == "" and re.match(r"^\d+\.0$", val):
                            val = val[:-2]
                row_cells[col_idx] = val.strip()
            if row_cells:
                max_col = max(row_cells.keys())
                rows.append([row_cells.get(i, "") for i in range(max_col + 1)])
        return rows


def _decode_bytes(raw: bytes) -> str:
    for enc in ("utf-8-sig", "utf-8", "gb18030", "gbk", "utf-16", "latin1"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    raise ValueError("无法识别文本编码，请另存为 UTF-8 编码或 .xlsx")


def _read_csv_rows(path: Path) -> list[list[str]]:
    text = _decode_bytes(path.read_bytes())
    sample = text[:2048]
    delimiter = ","
    if sample.count("\t") > sample.count(","):
        delimiter = "\t"
    elif sample.count(";") > sample.count(",") and sample.count(",") == 0:
        delimiter = ";"
    reader = csv.reader(io.StringIO(text), delimiter=delimiter)
    return [[cell.strip() for cell in row] for row in reader if any(cell.strip() for cell in row)]


_DEPT_HINT_RE = re.compile(
    r"(?:部|组|室|中心|团队|学院|班级|班|门店|分店|大区|片区|事业群|事业部|处|科|线|厂|所|院|店)$"
)
_EMP_ID_RE = re.compile(r"^(?:[A-Za-z]{1,6}[-_]?\d{2,10}|\d{4,12})$")
_TENURE_RE = re.compile(r"^\d+(?:\.\d+)?\s*(?:年|个月|月|yrs?|years?)$", re.I)
_SECTION_DEPT_RE = re.compile(
    r"^(?:[#]{1,4}\s*|[【\[（(]|[一二三四五六七八九十]+[、.．]\s*|(?:第?[0-9]+[、.．]\s*))?"
    r"([^:：,，、\t|]{2,18}(?:部|组|室|中心|团队|学院|班级|班|门店|分店|大区|事业群|事业部|处|科|研发|产品|设计|市场|销售|运营|财务|人事|行政|客服|供应链|技术|工程))"
    r"[】\]）)]?\s*[:：]?\s*(?:[(（]\s*\d+\s*人?\s*[)）])?\s*$"
)
_INLINE_DEPT_LIST_RE = re.compile(
    r"^(?:[#]{1,4}\s*|[-*•]\s*|[【\[])?"
    r"([^:：,，\t|]{2,18}?)[】\]]?\s*[:：]\s*(.+)$"
)
_TITLE_NOISE_RE = re.compile(
    r"(?:年会|抽奖|花名册|员工名单|人员名单|参会名单|签到表|总计|合计|共\s*\d+\s*人|备注|说明|日期|制表|file://|https?://)",
    re.I,
)
_ROW_FOOTER_NOISE_RE = re.compile(
    r"^(?:file://|https?://|\d{4}[-/年]\d{1,2}[-/月]\d{1,2}|\d{1,3}\s*/\s*\d{1,3}$|第\s*\d+\s*页)",
    re.I,
)


def _strip_bullet(line: str) -> str:
    s = line.strip()
    s = re.sub(r"^(?:[-*•·▪▫●○◆◇▶►]\s+|\(?\d{1,4}\)?[、.．)）]\s*|[（(]\d{1,4}[)）]\s*)", "", s)
    return s.strip()


def _classify_free_tokens(tokens: list[str], default_dept: str) -> tuple[str, str, str, str]:
    """Infer (id, name, dept, tenure) from 1-4 free-form tokens on a roster line."""
    emp_id = ""
    tenure = ""
    dept = ""
    rest: list[str] = []

    for tok in tokens:
        t = tok.strip()
        if not t:
            continue
        if not emp_id and _EMP_ID_RE.match(t):
            emp_id = t
        elif not tenure and _TENURE_RE.match(t):
            tenure = t
        else:
            rest.append(t)

    if len(rest) == 1:
        name = rest[0]
        dept = default_dept
    elif len(rest) >= 2:
        dept_idx = -1
        for i, item in enumerate(rest):
            if _DEPT_HINT_RE.search(item):
                dept_idx = i
                break
        if dept_idx >= 0:
            dept = rest[dept_idx]
            others = [x for i, x in enumerate(rest) if i != dept_idx]
            name = others[0] if others else rest[0]
        else:
            name = rest[0]
            dept = rest[1]
    else:
        return ("", "", "", "")

    return (emp_id, name, dept or default_dept, tenure)


def _parse_text_to_rows(text: str) -> list[list[str]]:
    """Parse structured or semi-structured text (TXT/MD/Word paragraphs/PDF text) into table rows."""
    raw_lines = [ln.replace("\u00a0", " ").replace("\u3000", " ").strip() for ln in text.splitlines()]
    lines = [ln for ln in raw_lines if ln]
    if not lines:
        return []

    # 1. Markdown pipe table
    pipe_lines = [ln for ln in lines if ln.count("|") >= 2]
    if len(pipe_lines) >= 2 and len(pipe_lines) >= len(lines) * 0.45:
        rows: list[list[str]] = []
        for ln in pipe_lines:
            if re.match(r"^\|?[\s:\-|]+\|?$", ln):
                continue
            cells = [c.strip() for c in ln.strip("|").split("|")]
            if any(cells):
                rows.append(cells)
        if len(rows) >= 2:
            return rows

    # 2. Delimited tabular lines (tab / comma / Chinese comma / semicolon)
    for delim in ("\t", ",", ";", "，"):
        hit_counts = [ln.count(delim) for ln in lines[:40]]
        multi = [c for c in hit_counts if c >= 1]
        if len(multi) >= max(2, int(len(hit_counts) * 0.6)):
            # Avoid misclassifying "部门：张三，李四，王五" as CSV rows
            if delim in (",", "，") and any(_INLINE_DEPT_LIST_RE.match(ln) for ln in lines[:10]):
                continue
            if delim in (",", "\t", ";"):
                parsed = [
                    [c.strip() for c in row]
                    for row in csv.reader(io.StringIO("\n".join(lines)), delimiter=delim)
                    if any(c.strip() for c in row)
                ]
            else:
                parsed = [[c.strip() for c in ln.split(delim)] for ln in lines]
            if len(parsed) >= 2 and max(len(r) for r in parsed) >= 2:
                # Verify first 20 rows contain header OR consistent column width
                head_found = any(_detect_columns(r)["name"] >= 0 for r in parsed[:10])
                col_widths = [len(r) for r in parsed[:30]]
                consistent = max(col_widths) <= 12 and (sum(1 for w in col_widths if w == col_widths[0]) >= len(col_widths) * 0.6)
                if head_found or consistent:
                    return parsed

    # 3. Whitespace-aligned table (e.g. pdftotext -layout or TXT columns separated by 2+ spaces or clean spaces)
    ws_rows: list[list[str]] = []
    for ln in lines:
        compact_ln = re.sub(r"\s+", "", ln)
        if _ROW_FOOTER_NOISE_RE.search(compact_ln) or "file://" in compact_ln or "http://" in compact_ln or "https://" in compact_ln:
            continue
        parts = [p.strip() for p in re.split(r"\s{2,}", ln) if p.strip()]
        if len(parts) == 1:
            parts = [p.strip() for p in ln.split() if p.strip()]
        ws_rows.append(parts)
    for idx, r in enumerate(ws_rows[:12]):
        if len(r) >= 2 and _detect_columns(r)["name"] >= 0:
            return ws_rows[idx:]

    # 4. Smart free-text roster parser: supports dept headers, inline "部门：A、B、C",
    #    numbered/bulleted lists, "张三（研发部）", "张三 - 研发部", or 1 name per line.
    records: list[list[str]] = []
    current_dept = ""

    for raw in lines:
        if re.match(r"^[-=_*─━]{3,}$", raw):
            continue
        # Skip page numbers like "- 1 -" or "第 1 页" or "1/3"
        if re.match(r"^(?:[-—–]\s*\d+\s*[-—–]|第\s*\d+\s*页(?:\s*/\s*共\s*\d+\s*页)?|\d+\s*/\s*\d+)$", raw):
            continue

        # Inline "研发部：张三、李四、王五"
        m_inline = _INLINE_DEPT_LIST_RE.match(raw)
        if m_inline:
            head_dept = m_inline.group(1).strip()
            body = m_inline.group(2).strip()
            if not _TITLE_NOISE_RE.search(head_dept) and re.search(r"[、,，;；/|\s]", body):
                names = [n.strip() for n in re.split(r"[、,，;；/|]+|\s{2,}|\s+", body) if n.strip()]
                if len(names) >= 2 and all(len(n) <= 16 for n in names):
                    for n in names:
                        m_p = re.match(r"^([^\s(（]+)[(（]([^)）]+)[)）]$", n)
                        if m_p:
                            nm, extra = m_p.group(1).strip(), m_p.group(2).strip()
                            eid = extra if _EMP_ID_RE.match(extra) else ""
                            records.append([eid, nm, head_dept, ""])
                        else:
                            records.append(["", n, head_dept, ""])
                    continue

        # Standalone department section header like "【研发部】" or "## 市场部" or "一、研发部"
        m_sec = _SECTION_DEPT_RE.match(raw)
        if m_sec:
            cand_dept = m_sec.group(1).strip()
            if not _TITLE_NOISE_RE.search(cand_dept):
                current_dept = cand_dept
                continue

        # Skip obvious document title / footer lines
        if _TITLE_NOISE_RE.search(raw) and len(raw) >= 6 and not re.search(r"[\t,|]", raw):
            continue

        clean = _strip_bullet(raw)
        if not clean:
            continue

        # Handle "张三（研发部）" / "张三(FZ1001, 研发部)"
        m_paren = re.match(r"^([^\s(（]{1,20})\s*[(（]([^)）]{1,30})[)）]$", clean)
        if m_paren:
            nm = m_paren.group(1).strip()
            extras = [x.strip() for x in re.split(r"[,，、/\s-]+", m_paren.group(2)) if x.strip()]
            eid, _, dept, tenure = _classify_free_tokens([nm] + extras, current_dept)
            if nm:
                records.append([eid, nm, dept, tenure])
            continue

        # Handle "张三 - 研发部 - FZ1001" or "张三 / 研发部" or whitespace tokens
        if re.search(r"\s[-—–/|]\s|[/|]", clean):
            toks = [t.strip() for t in re.split(r"\s*[-—–/|]\s*", clean) if t.strip()]
        else:
            toks = [t.strip() for t in re.split(r"[\t,，;；]+|\s+", clean) if t.strip()]

        if not toks:
            continue
        # If line has many Chinese names separated by 、 (e.g. "张三、李四、王五")
        if len(toks) == 1 and "、" in toks[0]:
            for nm in [x.strip() for x in toks[0].split("、") if x.strip()]:
                if len(nm) <= 20:
                    records.append(["", nm, current_dept, ""])
            continue

        eid, nm, dept, tenure = _classify_free_tokens(toks, current_dept)
        if nm:
            records.append([eid, nm, dept, tenure])

    if not records:
        return []
    return [["工号", "姓名", "部门", "司龄"]] + records


def _read_docx_rows(path: Path) -> list[list[str]]:
    """Read tables or paragraph lists from a .docx Word file using pure Python stdlib."""
    with zipfile.ZipFile(path, "r") as zf:
        if "word/document.xml" not in zf.namelist():
            raise ValueError("Word 文档中未找到 word/document.xml，请确认是有效的 .docx 文件")
        root = ET.fromstring(zf.read("word/document.xml"))

    def _el_text(el: ET.Element) -> str:
        parts: list[str] = []
        for node in el.iter():
            tag = node.tag.rsplit("}", 1)[-1]
            if tag == "t" and node.text:
                parts.append(node.text)
            elif tag == "tab":
                parts.append("\t")
            elif tag == "br":
                parts.append(" ")
        return "".join(parts).strip()

    # 1. Extract all Word tables first
    table_rows: list[list[str]] = []
    for tbl in root.iter():
        if tbl.tag.rsplit("}", 1)[-1] != "tbl":
            continue
        cur_rows: list[list[str]] = []
        for tr in tbl:
            if tr.tag.rsplit("}", 1)[-1] != "tr":
                continue
            cells: list[str] = []
            for tc in tr:
                if tc.tag.rsplit("}", 1)[-1] != "tc":
                    continue
                p_texts = [
                    _el_text(p)
                    for p in tc
                    if p.tag.rsplit("}", 1)[-1] == "p"
                ]
                cell_val = " ".join(t for t in p_texts if t).strip()
                cells.append(cell_val)
            if any(cells):
                cur_rows.append(cells)
        if cur_rows:
            # Skip duplicate header when Word splits a table across pages
            if table_rows and cur_rows[0] == table_rows[0]:
                table_rows.extend(cur_rows[1:])
            else:
                table_rows.extend(cur_rows)

    if len(table_rows) >= 2:
        return table_rows

    # 2. Fallback: extract all paragraphs from body and parse as free-text roster
    body = None
    for ch in root:
        if ch.tag.rsplit("}", 1)[-1] == "body":
            body = ch
            break
    para_lines: list[str] = []
    target_root = body if body is not None else root
    for el in target_root.iter():
        if el.tag.rsplit("}", 1)[-1] == "p":
            txt = _el_text(el)
            if txt:
                para_lines.append(txt)
    return _parse_text_to_rows("\n".join(para_lines))


def _decode_pdf_hex_string(hex_str: str, cmap: dict[str, str]) -> str:
    clean = re.sub(r"\s+", "", hex_str)
    if len(clean) % 2 == 1:
        clean += "0"
    if not clean:
        return ""
    if cmap:
        # Try 4-hex-digit (2-byte CID) then 2-hex-digit lookup
        out: list[str] = []
        i = 0
        while i < len(clean):
            k4 = clean[i:i + 4].upper()
            k2 = clean[i:i + 2].upper()
            if len(k4) == 4 and k4 in cmap:
                out.append(cmap[k4])
                i += 4
            elif len(k2) == 2 and k2 in cmap:
                out.append(cmap[k2])
                i += 2
            else:
                i += 2
        if out:
            return "".join(out)
    raw = bytes.fromhex(clean)
    if raw.startswith(b"\xfe\xff"):
        return raw[2:].decode("utf-16-be", errors="ignore")
    try:
        return raw.decode("utf-8")
    except UnicodeDecodeError:
        return raw.decode("latin1", errors="ignore")


def _parse_tounicode_cmap(data: bytes) -> dict[str, str]:
    text = data.decode("latin1", errors="ignore")
    cmap: dict[str, str] = {}
    for m in re.finditer(r"beginbfchar(.*?)endbfchar", text, re.S):
        for pair in re.finditer(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", m.group(1)):
            src = pair.group(1).upper()
            dst_hex = pair.group(2)
            try:
                cmap[src] = bytes.fromhex(dst_hex).decode("utf-16-be", errors="ignore")
            except Exception:
                pass
    for m in re.finditer(r"beginbfrange(.*?)endbfrange", text, re.S):
        for rng in re.finditer(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", m.group(1)):
            s_int = int(rng.group(1), 16)
            e_int = int(rng.group(2), 16)
            d_int = int(rng.group(3), 16)
            width = len(rng.group(1))
            dst_w = max(4, len(rng.group(3)))
            if e_int - s_int > 4096:
                continue
            for code in range(s_int, e_int + 1):
                src = f"{code:0{width}X}"
                dst_hex = f"{(d_int + (code - s_int)):0{dst_w}X}"
                try:
                    cmap[src] = bytes.fromhex(dst_hex).decode("utf-16-be", errors="ignore")
                except Exception:
                    pass
    return cmap


def _extract_pdf_text_stdlib(path: Path) -> str:
    """Zero-dependency stdlib PDF text extractor (per-font ToUnicode CMap + Y-grouped Tj/TJ)."""
    raw = path.read_bytes()

    # 1. Index PDF indirect objects so each font (/F4, /F5, ...) gets its own ToUnicode CMap
    obj_raw: dict[int, bytes] = {}
    obj_stream: dict[int, bytes] = {}
    for m in re.finditer(rb"(\d+)\s+\d+\s+obj\b(.*?)endobj", raw, re.S):
        oid = int(m.group(1))
        body = m.group(2)
        obj_raw[oid] = body
        sm = re.search(rb"stream\r?\n(.*?)\r?\nendstream", body, re.S)
        if sm:
            chunk = sm.group(1)
            try:
                obj_stream[oid] = zlib.decompress(chunk)
            except Exception:
                try:
                    obj_stream[oid] = zlib.decompress(chunk, -zlib.MAX_WBITS)
                except Exception:
                    obj_stream[oid] = chunk

    cmaps_by_obj: dict[int, dict[str, str]] = {}
    merged_cmap: dict[str, str] = {}
    for oid, st in obj_stream.items():
        if b"beginbfchar" in st or b"beginbfrange" in st:
            cm = _parse_tounicode_cmap(st)
            cmaps_by_obj[oid] = cm
            merged_cmap.update(cm)

    font_cmaps: dict[str, dict[str, str]] = {}
    # Resolve /Font << /F4 12 0 R ... >> -> font obj -> /ToUnicode 18 0 R
    for body in obj_raw.values():
        if b"/Font" not in body:
            continue
        for fm in re.finditer(rb"/(F[A-Za-z0-9_]+)\s+(\d+)\s+\d+\s+R", body):
            fname = "/" + fm.group(1).decode("latin1")
            foid = int(fm.group(2))
            fbody = obj_raw.get(foid, b"")
            tm = re.search(rb"/ToUnicode\s+(\d+)\s+\d+\s+R", fbody)
            if tm:
                tu_oid = int(tm.group(1))
                if tu_oid in cmaps_by_obj:
                    font_cmaps[fname] = cmaps_by_obj[tu_oid]

    tok_re = re.compile(
        r"/(F[A-Za-z0-9_]+)\s+-?\d+(?:\.\d+)?\s+Tf"
        r"|\[((?:[^\[\]]|\([^\)]*\))*)\]\s*TJ"
        r"|\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj"
        r"|<([0-9A-Fa-f\s]+)>\s*Tj"
        r"|(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+Tm"
        r"|(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+T[dD]"
        r"|\b(T\*|BT|ET)\b"
    )

    lines: list[str] = []
    for st in obj_stream.values():
        if b"BT" not in st or (b"Tj" not in st and b"TJ" not in st):
            continue
        s = st.decode("latin1", errors="ignore")
        y_buckets: dict[int, list[tuple[float, str]]] = {}
        cur_x, cur_y = 0.0, 0.0
        cur_font = ""
        for tok in tok_re.finditer(s):
            active_cmap = font_cmaps.get(cur_font, merged_cmap)
            if tok.group(1) is not None:
                cur_font = "/" + tok.group(1)
            elif tok.group(2) is not None:
                parts: list[str] = []
                for item in re.finditer(r"\(([^()\\]*(?:\\.[^()\\]*)*)\)|<([0-9A-Fa-f\s]+)>|(-?\d+(?:\.\d+)?)", tok.group(2)):
                    if item.group(1) is not None:
                        parts.append(re.sub(r"\\([()\\])", r"\1", item.group(1)))
                    elif item.group(2) is not None:
                        parts.append(_decode_pdf_hex_string(item.group(2), active_cmap))
                    elif item.group(3) is not None:
                        try:
                            if float(item.group(3)) < -180:
                                parts.append(" ")
                        except ValueError:
                            pass
                txt = "".join(parts).strip()
                if txt:
                    y_buckets.setdefault(int(round(cur_y / 3.0)), []).append((cur_x, txt))
            elif tok.group(3) is not None:
                txt = re.sub(r"\\([()\\])", r"\1", tok.group(3)).strip()
                if txt:
                    y_buckets.setdefault(int(round(cur_y / 3.0)), []).append((cur_x, txt))
            elif tok.group(4) is not None:
                txt = _decode_pdf_hex_string(tok.group(4), active_cmap).strip()
                if txt:
                    y_buckets.setdefault(int(round(cur_y / 3.0)), []).append((cur_x, txt))
            elif tok.group(9) is not None:
                cur_x = float(tok.group(9))
                cur_y = float(tok.group(10))
            elif tok.group(11) is not None:
                cur_x += float(tok.group(11))
                cur_y += float(tok.group(12))
            elif tok.group(13) == "T*":
                cur_y -= 12.0
            elif tok.group(13) == "BT":
                cur_x, cur_y = 0.0, 0.0

        sorted_ys = sorted(y_buckets.keys(), reverse=True)
        page_lines: list[str] = []
        for yk in sorted_ys:
            items = sorted(y_buckets[yk], key=lambda pair: pair[0])
            row_txt = "  ".join(t for _, t in items if t).strip()
            if row_txt:
                page_lines.append(row_txt)
        if page_lines and len(page_lines) >= 3:
            head_top = any(_detect_columns(re.split(r"\s{2,}", ln))["name"] >= 0 for ln in page_lines[:5])
            head_bot = any(_detect_columns(re.split(r"\s{2,}", ln))["name"] >= 0 for ln in page_lines[-5:])
            if head_bot and not head_top:
                page_lines.reverse()
        lines.extend(page_lines)
    return "\n".join(lines)


def _read_pdf_rows(path: Path, force_stdlib: bool = False) -> tuple[list[list[str]], str]:
    """Extract table/text rows from a PDF using best available backend, with pure-stdlib fallback."""
    if not force_stdlib:
        # Tier 1: pdfplumber (tables + text)
        try:
            import pdfplumber  # type: ignore

            table_rows: list[list[str]] = []
            text_parts: list[str] = []
            with pdfplumber.open(str(path)) as pdf:
                for page in pdf.pages:
                    for tbl in page.extract_tables() or []:
                        for r in tbl:
                            cleaned = [(c or "").replace("\n", " ").strip() for c in r]
                            if any(cleaned):
                                table_rows.append(cleaned)
                    t = page.extract_text() or ""
                    if t.strip():
                        text_parts.append(t)
            if len(table_rows) >= 2:
                return table_rows, "pdfplumber_tables"
            if text_parts:
                return _parse_text_to_rows("\n".join(text_parts)), "pdfplumber_text"
        except ImportError:
            pass
        except Exception:
            pass

        # Tier 2: PyMuPDF (fitz)
        try:
            import fitz  # type: ignore

            text_parts = []
            with fitz.open(str(path)) as doc:
                for page in doc:
                    # Group words by vertical line (y coordinate) so table columns stay on one row
                    words = page.get_text("words")
                    if words:
                        words.sort(key=lambda w: (round(w[1] / 4.0), w[0]))
                        cur_y = None
                        cur_row: list[str] = []
                        prev_x1 = None
                        for x0, y0, x1, y1, wtxt, *_ in words:
                            if cur_y is None or abs(y0 - cur_y) > 4.5:
                                if cur_row:
                                    text_parts.append("".join(cur_row).strip())
                                cur_y = y0
                                cur_row = [wtxt]
                            else:
                                gap = x0 - (prev_x1 or x0)
                                cur_row.append(("  " if gap > 8 else " ") + wtxt)
                            prev_x1 = x1
                        if cur_row:
                            text_parts.append("".join(cur_row).strip())
                    else:
                        t = page.get_text("text") or ""
                        if t.strip():
                            text_parts.append(t)
            if text_parts:
                rows = _parse_text_to_rows("\n".join(text_parts))
                if rows:
                    return rows, "pymupdf"
        except ImportError:
            pass
        except Exception:
            pass

        # Tier 3: pypdf / PyPDF2
        for mod_name in ("pypdf", "PyPDF2"):
            try:
                mod = __import__(mod_name)
                reader = mod.PdfReader(str(path))
                text_parts = [(p.extract_text() or "") for p in reader.pages]
                joined = "\n".join(t for t in text_parts if t.strip())
                if joined.strip():
                    rows = _parse_text_to_rows(joined)
                    if rows:
                        return rows, mod_name
            except ImportError:
                continue
            except Exception:
                continue

        # Tier 4: pdftotext CLI
        pdftotext_bin = shutil.which("pdftotext")
        if pdftotext_bin:
            try:
                out = subprocess.check_output(
                    [pdftotext_bin, "-layout", "-enc", "UTF-8", str(path), "-"],
                    stderr=subprocess.DEVNULL,
                    timeout=20,
                ).decode("utf-8", errors="ignore")
                if out.strip():
                    rows = _parse_text_to_rows(out)
                    if rows:
                        return rows, "pdftotext"
            except Exception:
                pass

    # Tier 5: Pure Python stdlib fallback
    txt = _extract_pdf_text_stdlib(path)
    if txt.strip():
        return _parse_text_to_rows(txt), "stdlib_pdf"
    return [], "none"


def _normalize_header(h: str) -> str:
    return re.sub(r"[\s_\-()（）:：]+", "", h.strip().lower())


def _detect_columns(headers: list[str]) -> dict[str, int]:
    mapping = {"name": -1, "id": -1, "dept": -1, "tenure": -1}
    norm_headers = [_normalize_header(h) for h in headers]

    # Exact alias match first
    for field, aliases in HEADER_ALIASES.items():
        norm_aliases = {_normalize_header(a) for a in aliases}
        for idx, nh in enumerate(norm_headers):
            if nh in norm_aliases and idx not in mapping.values():
                mapping[field] = idx
                break

    # Substring fallback
    sub_rules = [
        ("name", ["姓名", "名字", "name"]),
        ("id", ["工号", "编号", "学号", "id"]),
        ("dept", ["部门", "团队", "班级", "科室", "门店", "dept"]),
        ("tenure", ["司龄", "工龄", "年限", "职位", "岗位", "tenure"]),
    ]
    for field, keys in sub_rules:
        if mapping[field] >= 0:
            continue
        for idx, nh in enumerate(norm_headers):
            if idx in mapping.values():
                continue
            if any(k in nh for k in keys):
                mapping[field] = idx
                break

    return mapping


def _infer_headerless_rows(rows: list[list[str]]) -> tuple[list[str], dict[str, int], list[list[str]]]:
    """Handle headerless single-column or multi-column tables gracefully."""
    max_cols = max(len(r) for r in rows)
    if max_cols == 1:
        synthesized = []
        for r in rows:
            txt = r[0].strip()
            if txt:
                synthesized.extend(_parse_text_to_rows(txt)[1:] if len(_parse_text_to_rows(txt)) >= 2 else [["", txt, "", ""]])
        headers = ["工号", "姓名", "部门", "司龄"]
        return headers, {"id": 0, "name": 1, "dept": 2, "tenure": 3}, synthesized

    synthesized = []
    for r in rows:
        toks = [c.strip() for c in r if c.strip()]
        if not toks:
            continue
        eid, nm, dept, tenure = _classify_free_tokens(toks, "")
        if nm:
            synthesized.append([eid, nm, dept, tenure])
    headers = ["工号", "姓名", "部门", "司龄"]
    return headers, {"id": 0, "name": 1, "dept": 2, "tenure": 3}, synthesized


def parse_roster_file(path: Path) -> dict:
    if not path.exists():
        raise FileNotFoundError(f"未找到名单文件：{path}")
    ext = path.suffix.lower()
    parser_backend = ext.lstrip(".")
    if ext == ".xlsx":
        rows = _read_xlsx_rows(path)
    elif ext in (".csv", ".tsv"):
        rows = _read_csv_rows(path)
    elif ext in (".txt", ".md"):
        rows = _parse_text_to_rows(_decode_bytes(path.read_bytes()))
    elif ext == ".docx":
        rows = _read_docx_rows(path)
    elif ext == ".pdf":
        rows, pdf_backend = _read_pdf_rows(path)
        parser_backend = f"pdf:{pdf_backend}"
        if not rows:
            return {
                "ok": False,
                "needs_ocr": True,
                "error": "该 PDF 未提取到可选中文字（可能是扫描图片版 PDF）。请先让 AI 识别图片内容导出为 .txt 或 .csv 名单，或转成可编辑 Word/Excel 后重试。",
                "source_file": str(path),
                "source_name": path.name,
                "parser_backend": parser_backend,
            }
    elif ext in (".xls", ".doc"):
        raise ValueError(f"暂不支持旧版二进制格式 {ext}，请在 Office/WPS 中「另存为」.xlsx / .docx / .pdf 或 .txt 后使用")
    else:
        raise ValueError(
            f"暂不支持的文件格式：{ext}（当前支持 .xlsx / .csv / .tsv / .docx / .pdf / .txt / .md）"
        )

    non_empty = [r for r in rows if any(c.strip() for c in r)]
    if not non_empty:
        return {
            "ok": False,
            "error": "名单文件为空或未解析到有效人员行。",
            "headers": [],
            "source_file": str(path),
            "source_name": path.name,
            "parser_backend": parser_backend,
        }

    # Scan first 10 rows for a recognizable header row (handles title banners in Excel/Word/PDF)
    header_idx = -1
    mapping = {"name": -1, "id": -1, "dept": -1, "tenure": -1}
    for i, cand in enumerate(non_empty[:10]):
        m = _detect_columns(cand)
        if m["name"] >= 0:
            header_idx = i
            mapping = m
            break

    if header_idx >= 0:
        headers = non_empty[header_idx]
        data_rows = non_empty[header_idx + 1:]
    else:
        headers, mapping, data_rows = _infer_headerless_rows(non_empty)

    if mapping["name"] < 0 or not data_rows:
        return {
            "ok": False,
            "error": "未自动识别到「姓名」列或有效人员行，请检查文件内容。",
            "headers": headers,
            "source_file": str(path),
            "source_name": path.name,
            "parser_backend": parser_backend,
        }

    employees = []
    seen_ids: set[str] = set()
    stats = {
        "total_rows": len(data_rows),
        "valid": 0,
        "skipped_empty": 0,
        "duplicate_ids": 0,
        "missing_id": 0,
        "missing_dept": 0,
        "long_names": 0,
    }
    dept_counter: Counter[str] = Counter()

    def cell(row: list[str], idx: int) -> str:
        if idx < 0 or idx >= len(row):
            return ""
        return row[idx].strip()

    for row in data_rows:
        name = cell(row, mapping["name"])
        if not name:
            stats["skipped_empty"] += 1
            continue
        if len(name) > 24:
            name = name[:24]
            stats["long_names"] += 1

        emp_id = cell(row, mapping["id"])
        if emp_id:
            if emp_id in seen_ids:
                stats["duplicate_ids"] += 1
                continue
            seen_ids.add(emp_id)
        else:
            stats["missing_id"] += 1

        dept = cell(row, mapping["dept"])
        if not dept:
            dept = "未填部门"
            stats["missing_dept"] += 1

        tenure = cell(row, mapping["tenure"]) or "—"
        employees.append({"id": emp_id, "name": name, "dept": dept, "tenure": tenure})
        dept_counter[dept] += 1

    stats["valid"] = len(employees)
    notices = []
    if stats["duplicate_ids"]:
        notices.append(f"跳过 {stats['duplicate_ids']} 行重复工号")
    if stats["skipped_empty"]:
        notices.append(f"跳过 {stats['skipped_empty']} 行空姓名")
    if stats["missing_id"]:
        notices.append(f"{stats['missing_id']} 人无工号（网页端将按姓名+部门+司龄自动防重）")
    if stats["missing_dept"]:
        notices.append(f"{stats['missing_dept']} 人未填部门（已默认归入「未填部门」）")
    if stats["long_names"]:
        notices.append(f"{stats['long_names']} 个超长姓名已截断至 24 字")

    return {
        "ok": stats["valid"] > 0,
        "error": "" if stats["valid"] > 0 else "没有解析到有效员工行",
        "source_file": str(path),
        "source_name": path.name,
        "parser_backend": parser_backend,
        "headers": headers,
        "mapping": {k: (headers[v] if v >= 0 else None) for k, v in mapping.items()},
        "stats": stats,
        "departments": [{"dept": d, "count": c} for d, c in dept_counter.most_common()],
        "preview": employees[:5],
        "notices": notices,
        "employees": employees,
    }


def _js_template_escape(s: str) -> str:
    return s.replace("\\", "\\\\").replace("`", "\\`").replace("${", "\\${")


def _csv_cell(v: str) -> str:
    if any(ch in v for ch in (",", '"', "\r", "\n")):
        return '"' + v.replace('"', '""') + '"'
    return v


def employees_to_sample_js(employees: list[dict], source_name: str) -> str:
    lines = ["工号,姓名,部门,司龄"]
    for emp in employees:
        lines.append(",".join(_csv_cell(emp.get(k, "")) for k in ("id", "name", "dept", "tenure")))
    csv_body = "\n".join(lines)
    safe_name = json.dumps(source_name, ensure_ascii=False)
    return (
        f"/* 内置名单池（由 annual-lottery-3d Skill 自动生成 · 共 {len(employees)} 人）\n"
        f" * 以本地脚本字符串内置，避免断网双击 file:// 时被浏览器拦截。\n"
        f" */\n"
        f"window.SAMPLE_ROSTER_NAME = {safe_name};\n"
        f"window.SAMPLE_ROSTER_CSV = `{_js_template_escape(csv_body)}`;\n"
    )


def normalize_prizes(raw_prizes: list[dict] | None) -> tuple[list[dict], list[str]]:
    if not raw_prizes:
        return [dict(p) for p in DEFAULT_PRIZES], []
    out = []
    notes = []
    for idx, p in enumerate(raw_prizes):
        name = str(p.get("name") or f"奖项{idx + 1}").strip()[:20]
        try:
            count = int(p.get("count", 1))
        except (TypeError, ValueError):
            count = 1
        count = max(1, min(20, count))
        reveal = str(p.get("reveal") or "").strip().lower()
        if reveal not in REVEAL_LIMITS:
            if count == 1 and idx == len(raw_prizes) - 1:
                reveal = "grand"
            elif count == 1:
                reveal = "spotlight"
            elif count <= 5:
                reveal = "blindbox"
            else:
                reveal = "matrix"
        min_c, max_c = REVEAL_LIMITS[reveal]
        if count > max_c:
            old_reveal = reveal
            reveal = "blindbox" if count <= 5 else "matrix"
            notes.append(f"「{name}」名额为 {count} 人，已自动将揭晓规格从 {old_reveal} 调整为 {reveal}")
        pid = str(p.get("id") or f"prize_{idx + 1}")
        out.append({
            "id": pid,
            "name": name,
            "count": count,
            "reveal": reveal,
            "kind": "normal",
            "rank": int(p.get("rank") or REVEAL_RANK.get(reveal, idx + 1)),
            "order": idx,
        })
    return out, notes


def make_storage_key(event_title: str, hero_text: str, prizes: list[dict], roster_count: int, salt: str = "") -> str:
    payload = json.dumps(
        {"t": event_title, "h": hero_text, "p": prizes, "n": roster_count, "s": salt},
        ensure_ascii=False,
        sort_keys=True,
    )
    digest = hashlib.sha1(payload.encode("utf-8")).hexdigest()[:8]
    return f"lottery3d.{digest}.v1"


def write_config_js(out_dir: Path, cfg: dict) -> None:
    content = (
        "/* 年会 3D 抽奖大屏 · 活动配置层（由 annual-lottery-3d Skill 自动生成）\n"
        " * 修改本文件或运行 build_lottery.py customize 即可无损定制标题、3D 字阵、皮肤与奖项。\n"
        " */\n"
        f"window.LOTTERY_CONFIG = {json.dumps(cfg, ensure_ascii=False, indent=2)};\n"
    )
    (out_dir / "data" / "config.js").write_text(content, encoding="utf-8")


def read_config_js(out_dir: Path) -> dict:
    cfg_path = out_dir / "data" / "config.js"
    if not cfg_path.exists():
        raise FileNotFoundError(f"未找到配置文件：{cfg_path}")
    text = cfg_path.read_text(encoding="utf-8")
    m = re.search(r"window\.LOTTERY_CONFIG\s*=\s*(\{[\s\S]*?\})\s*;", text)
    if not m:
        raise ValueError("无法解析 data/config.js 中的 window.LOTTERY_CONFIG")
    return json.loads(m.group(1))


def patch_index_html(out_dir: Path, cfg: dict) -> None:
    idx_path = out_dir / "index.html"
    html = idx_path.read_text(encoding="utf-8")
    title = cfg["eventTitle"]
    en_sub = cfg["eventEnSub"]
    cn_sub = cfg["eventCnSub"]
    hero = cfg["heroText"]
    theme = cfg["defaultTheme"]

    html = re.sub(r"<title>[^<]*</title>", f"<title>{title}大屏</title>", html, count=1)
    html = re.sub(r'<body data-theme="[^"]*">', f'<body data-theme="{theme}">', html, count=1)
    html = re.sub(r'(<h1 id="event-title">)[^<]*(</h1>)', rf"\g<1>{title}\g<2>", html, count=1)
    html = re.sub(r'(<div id="top-en-sub">)[^<]*(</div>)', rf"\g<1>{en_sub}\g<2>", html, count=1)
    html = re.sub(r'(<div id="top-cn-sub">)[^<]*(</div>)', rf"\g<1>{cn_sub}\g<2>", html, count=1)
    html = re.sub(
        r'(<button class="btn" id="btn-formation-hero" type="button" data-formation="2027">)[^<]*(<kbd>1</kbd></button>)',
        rf"\g<1>{hero} \g<2>",
        html,
        count=1,
    )
    idx_path.write_text(html, encoding="utf-8")


def write_quickstart_txt(out_dir: Path, cfg: dict, roster_count: int) -> None:
    prize_lines = "\n".join(
        f"  - {p['name']}：{p['count']} 名（{p['reveal']}）" for p in cfg["prizes"]
    )
    txt = f"""{cfg['eventTitle']} · 3D 离线抽奖大屏使用说明
========================================

1. 打开方式（纯离线，断网可用）
   - 直接双击本文件夹中的 index.html，使用 Chrome 或 Edge 浏览器打开即可。
   - 带去酒店会场时，把整个文件夹拷进 U 盘复制到投屏电脑即可运行，无需安装任何软件或连接网络。

2. 当前定制信息
   - 活动标题：{cfg['eventTitle']}
   - 3D 立体字阵：{cfg['heroText']}
   - 默认皮肤：{'深空极光' if cfg['defaultTheme'] == 'aurora' else '盛世红金'}（按 T 一键切换）
   - 内置有效名单：{roster_count} 人
   - 奖项设置：
{prize_lines}

3. 现场常用快捷键
   - Space（空格）：开始滚动 / 停止并揭晓
   - 1 / 2 / 3 / 4：切换 {cfg['heroText']} 立体字阵 / 星云球 / 双螺旋塔 / 荣誉环
   - T：切换「盛世红金」与「深空极光」双主题
   - F：全屏显示（推荐投 LED 大屏前开启）
   - H：隐藏/显示底部控制栏（纯净投屏模式）
   - M：静音 / 开启本地合成音效

4. 现场突发应急操作
   - 临时换名单：把最新 .xlsx / .csv / .docx / .txt / .md / .pdf 名单文件直接拖进网页窗口，预览核对后点「确认换池」。
   - 中奖人不在场：点右下「中奖名单」抽屉，在对应条目点「标记缺席并补抽 1 人」。
   - 老板临时加奖：点底部「临时加奖」，填奖名与人数 3 秒直接开抽。
   - 彩排清零：正式开场前，在「中奖名单」抽屉左下点「重置进度」清空彩排记录（名单保留）。
"""
    (out_dir / "使用说明.txt").write_text(txt, encoding="utf-8")


def verify_output_dir(out_dir: Path) -> dict:
    errors = []
    warnings = []
    for rel in REQUIRED_ENGINE_FILES:
        p = out_dir / rel
        if not p.exists() or p.stat().st_size == 0:
            errors.append(f"缺失或空文件：{rel}")

    idx_path = out_dir / "index.html"
    if idx_path.exists():
        html = idx_path.read_text(encoding="utf-8")
        if re.search(r'https?://', html, re.I):
            errors.append("index.html 存在外部 http/https 链接，违反纯离线约束")

    cfg = None
    try:
        cfg = read_config_js(out_dir)
    except Exception as e:
        errors.append(f"config.js 解析失败：{e}")

    roster_count = 0
    roster_js = out_dir / "data" / "sample-roster.js"
    if roster_js.exists():
        txt = roster_js.read_text(encoding="utf-8")
        m = re.search(r"window\.SAMPLE_ROSTER_CSV\s*=\s*`([\s\S]*?)`;", txt)
        if m:
            lines = [ln for ln in m.group(1).splitlines() if ln.strip()]
            roster_count = max(0, len(lines) - 1)
        else:
            errors.append("sample-roster.js 中缺少 SAMPLE_ROSTER_CSV 数据")

    if cfg:
        total_prizes = sum(int(p.get("count", 0)) for p in cfg.get("prizes", []))
        if roster_count > 0 and total_prizes > roster_count:
            errors.append(f"奖项总名额（{total_prizes}）超过有效员工人数（{roster_count}）")
        if roster_count < 15:
            warnings.append(f"有效员工人数较少（{roster_count} 人），3D 字阵会较稀疏，建议不少于 30 人效果最佳")

    total_bytes = sum(p.stat().st_size for p in out_dir.rglob("*") if p.is_file())
    return {
        "ok": len(errors) == 0,
        "output_dir": str(out_dir.resolve()),
        "entry_html": str((out_dir / "index.html").resolve()),
        "roster_count": roster_count,
        "total_prizes": sum(int(p.get("count", 0)) for p in (cfg or {}).get("prizes", [])),
        "bundle_size_kb": round(total_bytes / 1024, 1),
        "errors": errors,
        "warnings": warnings,
    }


def _load_prizes_arg(prizes_json: str | None, prizes_file: str | None) -> list[dict] | None:
    if prizes_file:
        return json.loads(Path(prizes_file).read_text(encoding="utf-8"))
    if prizes_json:
        return json.loads(prizes_json)
    return None


def cmd_doctor(_args: argparse.Namespace) -> int:
    missing = [rel for rel in REQUIRED_ENGINE_FILES if not (ENGINE_DIR / rel).exists()]
    result = {
        "ok": len(missing) == 0,
        "python_version": sys.version.split()[0],
        "external_dependencies": "none (pure Python stdlib)",
        "supported_roster_formats": [".xlsx", ".csv", ".tsv", ".docx", ".pdf", ".txt", ".md"],
        "skill_dir": str(SKILL_DIR),
        "engine_dir": str(ENGINE_DIR),
        "sample_roster_exists": SAMPLE_XLSX.exists(),
        "missing_engine_files": missing,
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result["ok"] else 1


def cmd_inspect(args: argparse.Namespace) -> int:
    roster_path = Path(args.roster) if args.roster else SAMPLE_XLSX
    parsed = parse_roster_file(roster_path)
    out = {k: v for k, v in parsed.items() if k != "employees"}
    print(json.dumps(out, ensure_ascii=False, indent=2))
    return 0 if parsed.get("ok") else 1


def cmd_build(args: argparse.Namespace) -> int:
    roster_path = Path(args.roster) if args.roster else SAMPLE_XLSX
    used_sample = args.roster is None
    parsed = parse_roster_file(roster_path)
    if not parsed.get("ok"):
        print(json.dumps({k: v for k, v in parsed.items() if k != "employees"}, ensure_ascii=False, indent=2))
        return 1

    out_dir = Path(args.output).resolve()
    if out_dir.exists() and any(out_dir.iterdir()):
        if not args.force and not (out_dir / "data" / "config.js").exists():
            print(json.dumps({
                "ok": False,
                "error": f"输出目录非空且不是已有抽奖大屏目录：{out_dir}（如需覆盖请加 --force 或更换新目录名）",
            }, ensure_ascii=False, indent=2))
            return 1

    # Copy engine files cleanly
    for rel in REQUIRED_ENGINE_FILES:
        src = ENGINE_DIR / rel
        dst = out_dir / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst)

    title = (args.title or "2027 公司年会抽奖").strip()
    hero_text = (args.hero_text or "").strip()
    if not hero_text:
        ym = re.search(r"(\d{4})", title)
        hero_text = ym.group(1) if ym else "2027"
    hero_text = hero_text[:6]

    theme = "aurora" if (args.theme or "").strip().lower() == "aurora" else "red"
    ym = re.search(r"(\d{4})", title)
    year_tag = ym.group(1) if ym else hero_text
    en_sub = (args.en_sub or f"{year_tag} · ANNUAL CEREMONY").strip()
    cn_sub = (args.cn_sub or "荣耀之夜 · 幸运加冕").strip()

    raw_prizes = _load_prizes_arg(args.prizes_json, args.prizes_file)
    prizes, prize_notes = normalize_prizes(raw_prizes)

    employees = parsed["employees"]
    source_label = "内置示例名单（200 人排练池）" if used_sample else parsed["source_name"]
    (out_dir / "data" / "sample-roster.js").write_text(
        employees_to_sample_js(employees, source_label),
        encoding="utf-8",
    )

    cfg = {
        "storageKey": make_storage_key(title, hero_text, prizes, len(employees), source_label),
        "eventTitle": title,
        "eventEnSub": en_sub,
        "eventCnSub": cn_sub,
        "heroText": hero_text,
        "defaultTheme": theme,
        "prizes": prizes,
    }
    write_config_js(out_dir, cfg)
    patch_index_html(out_dir, cfg)
    write_quickstart_txt(out_dir, cfg, len(employees))

    check = verify_output_dir(out_dir)
    result = {
        "ok": check["ok"],
        "used_sample_roster": used_sample,
        "source_roster": str(roster_path),
        "config": cfg,
        "roster_stats": parsed["stats"],
        "departments": parsed["departments"],
        "notices": parsed["notices"] + prize_notes,
        "verify": check,
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result["ok"] else 1


def cmd_customize(args: argparse.Namespace) -> int:
    out_dir = Path(args.dir).resolve()
    cfg = read_config_js(out_dir)
    notices = []
    changed = []

    if args.title:
        cfg["eventTitle"] = args.title.strip()
        changed.append("eventTitle")
    if args.hero_text:
        cfg["heroText"] = args.hero_text.strip()[:6]
        changed.append("heroText")
    if args.theme:
        cfg["defaultTheme"] = "aurora" if args.theme.strip().lower() == "aurora" else "red"
        changed.append("defaultTheme")
    if args.en_sub:
        cfg["eventEnSub"] = args.en_sub.strip()
        changed.append("eventEnSub")
    if args.cn_sub:
        cfg["eventCnSub"] = args.cn_sub.strip()
        changed.append("eventCnSub")

    raw_prizes = _load_prizes_arg(args.prizes_json, args.prizes_file)
    if raw_prizes is not None:
        prizes, pnotes = normalize_prizes(raw_prizes)
        cfg["prizes"] = prizes
        notices.extend(pnotes)
        changed.append("prizes")

    roster_count = None
    roster_salt = ""
    if args.roster:
        parsed = parse_roster_file(Path(args.roster))
        if not parsed.get("ok"):
            print(json.dumps({k: v for k, v in parsed.items() if k != "employees"}, ensure_ascii=False, indent=2))
            return 1
        employees = parsed["employees"]
        roster_count = len(employees)
        roster_salt = parsed["source_name"]
        (out_dir / "data" / "sample-roster.js").write_text(
            employees_to_sample_js(employees, parsed["source_name"]),
            encoding="utf-8",
        )
        notices.extend(parsed["notices"])
        changed.append("roster")

    pre_check = verify_output_dir(out_dir)
    final_count = roster_count if roster_count is not None else pre_check["roster_count"]

    # Rotate storageKey whenever config/roster changes so browser refresh reflects new settings immediately
    if changed or args.reset_state:
        cfg["storageKey"] = make_storage_key(
            cfg["eventTitle"],
            cfg["heroText"],
            cfg["prizes"],
            final_count,
            f"{roster_salt}|{cfg['defaultTheme']}|{cfg['eventEnSub']}|{cfg['eventCnSub']}",
        )

    write_config_js(out_dir, cfg)
    patch_index_html(out_dir, cfg)
    write_quickstart_txt(out_dir, cfg, final_count)

    check = verify_output_dir(out_dir)
    result = {
        "ok": check["ok"],
        "changed_fields": changed,
        "config": cfg,
        "notices": notices,
        "verify": check,
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result["ok"] else 1


def cmd_verify(args: argparse.Namespace) -> int:
    res = verify_output_dir(Path(args.dir).resolve())
    print(json.dumps(res, ensure_ascii=False, indent=2))
    return 0 if res["ok"] else 1


def main() -> int:
    parser = argparse.ArgumentParser(description="Annual Lottery 3D Stage Skill Builder")
    sub = parser.add_subparsers(dest="cmd", required=True)

    sub.add_parser("doctor", help="Check runtime and engine files")

    p_ins = sub.add_parser("inspect", help="Inspect an .xlsx or .csv roster")
    p_ins.add_argument("--roster", help="Path to .xlsx or .csv roster (defaults to bundled 200-person sample)")

    p_bld = sub.add_parser("build", help="Generate an offline 3D lottery stage folder")
    p_bld.add_argument("--roster", help="Path to .xlsx or .csv roster (defaults to bundled 200-person sample)")
    p_bld.add_argument("--output", required=True, help="Output folder path")
    p_bld.add_argument("--title", default="2027 公司年会抽奖", help="Event title")
    p_bld.add_argument("--hero-text", default="", help="3D formation text (2-6 chars, e.g. 2027 or company initials)")
    p_bld.add_argument("--theme", default="red", choices=["red", "aurora"], help="Default skin: red or aurora")
    p_bld.add_argument("--en-sub", default="", help="Top-right English subtitle")
    p_bld.add_argument("--cn-sub", default="", help="Top-right Chinese subtitle")
    p_bld.add_argument("--prizes-json", default=None, help="JSON array of prize tiers")
    p_bld.add_argument("--prizes-file", default=None, help="Path to JSON file of prize tiers")
    p_bld.add_argument("--force", action="store_true", help="Allow writing into a non-empty folder")

    p_cus = sub.add_parser("customize", help="Update config/roster in place on an existing output folder")
    p_cus.add_argument("--dir", required=True, help="Existing lottery output folder")
    p_cus.add_argument("--title", default=None)
    p_cus.add_argument("--hero-text", default=None)
    p_cus.add_argument("--theme", default=None, choices=["red", "aurora"])
    p_cus.add_argument("--en-sub", default=None)
    p_cus.add_argument("--cn-sub", default=None)
    p_cus.add_argument("--prizes-json", default=None)
    p_cus.add_argument("--prizes-file", default=None)
    p_cus.add_argument("--roster", default=None)
    p_cus.add_argument("--reset-state", action="store_true")

    p_ver = sub.add_parser("verify", help="Verify an existing lottery output folder")
    p_ver.add_argument("--dir", required=True)

    args = parser.parse_args()
    handlers = {
        "doctor": cmd_doctor,
        "inspect": cmd_inspect,
        "build": cmd_build,
        "customize": cmd_customize,
        "verify": cmd_verify,
    }
    return handlers[args.cmd](args)


if __name__ == "__main__":
    raise SystemExit(main())
