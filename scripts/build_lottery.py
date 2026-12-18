#!/usr/bin/env python3
"""
Annual Lottery 3D Stage Builder & Customizer (Pure Python stdlib, zero pip dependencies).

Subcommands:
  doctor     Check Python runtime and bundled offline 3D lottery engine integrity.
  inspect    Inspect an .xlsx or .csv roster file (counts, departments, column mapping, issues).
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
import sys
import xml.etree.ElementTree as ET
import zipfile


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


def _read_csv_rows(path: Path) -> list[list[str]]:
    raw = path.read_bytes()
    text = None
    for enc in ("utf-8-sig", "utf-8", "gb18030", "gbk", "utf-16", "latin1"):
        try:
            text = raw.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    if text is None:
        raise ValueError("无法识别 CSV 文件编码，请另存为 UTF-8 CSV 或 .xlsx")
    sample = text[:2048]
    delimiter = ","
    if sample.count("\t") > sample.count(","):
        delimiter = "\t"
    elif sample.count(";") > sample.count(",") and sample.count(",") == 0:
        delimiter = ";"
    reader = csv.reader(io.StringIO(text), delimiter=delimiter)
    return [[cell.strip() for cell in row] for row in reader if any(cell.strip() for cell in row)]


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


def parse_roster_file(path: Path) -> dict:
    if not path.exists():
        raise FileNotFoundError(f"未找到名单文件：{path}")
    ext = path.suffix.lower()
    if ext == ".xlsx":
        rows = _read_xlsx_rows(path)
    elif ext in (".csv", ".tsv", ".txt"):
        rows = _read_csv_rows(path)
    else:
        raise ValueError(f"暂不支持的文件格式：{ext}（请使用 .xlsx 或 .csv）")

    non_empty = [r for r in rows if any(c.strip() for c in r)]
    if len(non_empty) < 2:
        raise ValueError("名单文件至少需要包含 1 行表头和 1 行员工数据")

    headers = non_empty[0]
    mapping = _detect_columns(headers)
    if mapping["name"] < 0:
        return {
            "ok": False,
            "error": "未自动识别到「姓名」列，请检查表头并确认姓名列名称。",
            "headers": headers,
            "source_file": str(path),
        }

    employees = []
    seen_ids: set[str] = set()
    stats = {
        "total_rows": len(non_empty) - 1,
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

    for row in non_empty[1:]:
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
   - 临时换名单：把最新 .xlsx 或 .csv 文件直接拖进网页窗口，预览核对后点「确认换池」。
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
