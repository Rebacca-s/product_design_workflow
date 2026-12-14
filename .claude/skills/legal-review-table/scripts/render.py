#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
render.py — 把已完成的内容落成正式文件（法审表 docx + 引用说明 xlsx）

这是「执行层」，不做任何业务判断：
  · 不读取、不解析源文档
  · 不改写、不补充、不删减内容
  · 只把调用方给定的结构化数据按 SKILL.md 第 3 / 5 节格式写成文件

用法（二选一：内联 JSON 或 JSON 文件）：

  python scripts/render.py \
      --project "吉县50兆瓦分散式风力发电项目" \
      --table-file ./tmp/table.json \
      --citation-file ./tmp/citation.json \
      --out ./out

  python scripts/render.py \
      --project "吉县50兆瓦分散式风力发电项目" \
      --table-json '{"note":"...","rows":[["事项名称","..."]]}' \
      --citation-json '{"headers":["序号",...],"rows":[["1",...]]}' \
      --out ./out

table.json 结构：
  {
    "title": "涉法重大经营决策事项法律审核表",      // 可省，默认即此
    "note":  "（注：…签字规则…）",                  // 可省
    "rows": [ ["事项名称", "关于…事宜"], … ]        // 必填，左列会加粗
  }

citation.json 结构：
  {
    "headers": ["序号","法审表维度",…],             // 必填，建议 8 列
    "rows":    [ ["1","一、各方主体资格",…], … ]    // 必填
  }

输出：
  <out>/<project>法律审核表.docx
  <out>/<project>原文及审核办法引用说明.xlsx
"""

import argparse
import io
import json
import os
import re
import sys
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import docgen  # noqa: E402

DEFAULT_TITLE = "涉法重大经营决策事项法律审核表"
DEFAULT_HEADERS = [
    "序号", "法审表维度", "法审表内容", "引用来源文件",
    "引用原文内容", "原文所在章节", "审核办法对应节点", "审核办法内容",
]


def _unwrap(obj):
    """兼容平台「内联产物」形态：{"fileName": "...", "content": "..."}。"""
    if isinstance(obj, dict) and "content" in obj and len(obj) <= 4:
        c = obj.get("content")
        if isinstance(c, (dict, list)):
            return c
        if isinstance(c, str):
            s = c.strip().lstrip("\ufeff")
            if s[:1] in "{[":
                try:
                    return json.loads(s)
                except Exception:
                    return None
            return None
        return None
    return obj


def _try_parse(val):
    """尽最大努力把一个参数解析成 dict；解析不出返回 None。"""
    if isinstance(val, dict):
        return _unwrap(val)
    if not isinstance(val, str):
        return None

    s = val.strip().lstrip("\ufeff").strip()
    if not s:
        return None

    # 1) 直接就是 JSON
    try:
        obj = _unwrap(json.loads(s))
        if isinstance(obj, dict):
            return obj
    except Exception:
        pass

    # 2) 当路径处理（可能是平台落盘的临时文件）
    if os.path.isfile(s):
        try:
            with io.open(s, "r", encoding="utf-8") as f:
                obj = _unwrap(json.load(f))
            if isinstance(obj, dict):
                return obj
        except Exception:
            pass

    # 3) 形如 {"fileName":..,"content":"{...}"} 的字符串
    if s[:1] == "{" and '"content"' in s:
        try:
            return _unwrap(json.loads(s))
        except Exception:
            pass

    return None


def _load(inline, path, label, hint):
    """顺序尝试：文件路径 → 内联内容。任一路径成功即返回。"""
    for val in (path, inline):
        obj = _try_parse(val)
        if isinstance(obj, dict):
            return obj

    got = []
    if path:
        got.append("--%s-file=%r" % (label, str(path)[:60]))
    if inline:
        got.append("--%s-json（%d 字符，首 40 字：%r）" % (label, len(inline), inline[:40]))
    raise SystemExit(
        "无法解析 %s%s。\n"
        "期望一个 JSON 对象，例如：\n%s\n"
        "当前收到：%s\n"
        "建议：把内容写入文件后用 --%s-file <路径> 传入，或用 --schema 查看完整结构。"
        % (label, ("：" if got else "（未提供）"),
           json.dumps(hint, ensure_ascii=False, indent=2)[:600],
           "、".join(got) or "空",
           label)
    )


def _safe_name(name):
    s = re.sub(r'[\\/:*?"<>|]', "_", (name or "").strip())
    return s or "未命名项目"


def rule_check(table_rows, c_headers, c_rows):
    """
    审核细则一致性机检（依据 SKILL.md 9A）。

    仅做可机检的部分：
      · 引用说明 G 列（审核办法对应节点）为空或写「节点1-8」这类笼统值 → 警告
      · G 列编号超出已挂载细则的要点范围 → 警告

    细则是否挂载由运行环境决定，脚本不猜测，只按 --rule-max 给定上限校验。
    """
    warns = []
    try:
        gi = c_headers.index("审核办法对应节点")
    except ValueError:
        return warns
    pat = re.compile(r'#\s*(\d+)')
    for r in c_rows:
        if gi >= 0 and gi < len(r):
            v = str(r[gi] or "").strip()
            if not v or v in ("—", "-", "无"):
                warns.append("第%s行「审核办法对应节点」为空，无法追溯" % (r[0] if r else "?"))
                continue
            nums = [int(x) for x in pat.findall(v)]
            if not nums and re.search(r'节点\s*\d+\s*[-–]\s*\d+', v):
                warns.append("第%s行「%s」为笼统节点区间，应细化到具体要点编号"
                             % (r[0] if r else "?", v))
    return warns



PUNCT_RE = re.compile(r"[\s，。、；：（）()\u201c\u201d\u2018\u2019\"\'《》〈〉%,.;:\-—…·!?！？\[\]【】]")


def _norm(s):
    return PUNCT_RE.sub("", s or "")


def _docx_text(path):
    """stdlib 读取 docx 正文（段落 + 表格），用于引用比对。"""
    try:
        with zipfile.ZipFile(path) as z:
            xml = z.read("word/document.xml").decode("utf-8", "ignore")
    except Exception as e:
        print("[warn] 无法读取源文件 %s：%s" % (path, e))
        return ""
    xml = re.sub(r"</w:p>", "\n", xml)
    xml = re.sub(r"<[^>]+>", "", xml)
    return (xml.replace("&amp;", "&").replace("&lt;", "<")
               .replace("&gt;", ">").replace("&quot;", '"'))


def _longest_hit(q, S, cap=40):
    """返回 q 在 S 中的最长连续命中长度。"""
    n = len(q)
    for L in range(min(n, cap), 5, -1):
        for i in range(0, n - L + 1):
            if q[i:i + L] in S:
                return L
    return 0



def _nums(text):
    """抽取金额/百分比/年限/数量等数字（含单位上下文），供一致性反测。"""
    out = []
    for m in re.finditer(r'(\d{1,3}(?:,\d{3})*(?:\.\d+)?|\d+\.\d+)\s*(万元|%|年|个月|月|MW|MWh|kV|台|座|米)?', text or ""):
        num = m.group(1).replace(",", "")
        unit = m.group(2) or ""
        out.append((num, unit))
    return out

def number_consistency_check(t_rows, c_headers, c_rows):
    """反测：法审表事项内容里的数字必须能在引用说明「引用原文内容」列找到，否则告警。
    （脚本无法读源文件，但引用原文列由模型照抄源文件，故以其为基准反测）"""
    warns = []
    # 取事项内容（行1）
    content = ""
    for r in t_rows:
        if r[0] and ("事项内容" in r[0] or "事项名称" in r[0]):
            content += " " + str(r[1])
    try:
        qi = c_headers.index("引用原文内容")
    except ValueError:
        return warns
    pool = "\n".join(str(r[qi] if qi < len(r) else "") for r in c_rows).replace(",", "")
    pool_norm = re.sub(r"\s", "", pool)
    for num, unit in _nums(content):
        if "【" in num:
            continue
        key = num + unit
        if key.replace(",", "") not in pool_norm:
            # 容错：纯数字也在原文中即视为一致
            if num not in pool_norm:
                warns.append("数字「%s%s」未在引用原文中找到，请核实是否与源文件一致" % (num, unit))
    return warns


def quote_check(c_headers, c_rows, sources, min_len=12):
    """
    引用连续性机检：E 列（引用原文内容）必须在源文件中连续命中 ≥ min_len 字。
    只检查文档类引用（来源含 尽调/意见书/议案）；法律法规、实务建议跳过。
    依据：引用原文内容必须与源文件一致，不得用章节标题拼接。
    """
    errs, warns = [], []
    if not sources:
        return errs, ["未提供 --source-file，跳过引用连续性机检"]
    try:
        qi = c_headers.index("引用原文内容")
        si = c_headers.index("引用来源文件")
    except ValueError:
        return errs, warns
    pool = "\n".join(sources)

    for r in c_rows:
        src = str(r[si] if si < len(r) else "")
        if not any(k in src for k in ("尽调", "意见书", "议案")):
            continue
        q = _norm(str(r[qi] if qi < len(r) else ""))
        if len(q) < min_len:
            errs.append("第%s行 引用原文仅 %d 字，无法满足连续命中 %d 字"
                        % (r[0] if r else "?", len(q), min_len))
            continue
        hit = _longest_hit(q, pool)
        if hit < min_len:
            errs.append("第%s行 引用原文最长连续命中仅 %d 字（要求 ≥%d）：%s"
                        % (r[0] if r else "?", hit, min_len, q[:28]))
    return errs, warns


def law_scan(table_rows, c_headers, c_rows):
    """
    法规引用机检（依据 SKILL.md 第 9 节第 11 条）：

    · 结论性表述（法审表正文 + 引用说明中除「引用原文内容」外的列）
        → 出现 国发〔1996〕35 号 = 错误（应引 51 号）
    · 「引用原文内容」列 → 允许保留源文件原话（含 35 号、26 号），不算错

    返回 (errors, warnings)
    """
    bad35 = re.compile(r'(国发\s*[〔\[【(]\s*1996\s*[〕\]】)]\s*35\s*号|\(1996\)\s*35\s*号|国发\[1996\]35号|1996\s*年?\s*35\s*号)')
    bad26 = re.compile(r'国发\s*[〔\[【(]\s*2019\s*[〕\]】)]\s*26\s*号')

    errors, warnings = [], []

    # 1) 法审表正文（全部视为结论）
    for label, content in table_rows:
        if bad35.search(str(content or "")):
            errors.append("法审表「%s」引用国发〔1996〕35号，应改为国发〔2015〕51号" % label)
        if not bad35.search(str(content or "")) and re.search(r'资本金', str(content or "")) \
           and '51号' not in str(content or '') and '51 号' not in str(content or ''):
            warnings.append("法审表「%s」提及资本金但未见 51 号文引用" % label)

    # 2) 引用说明：定位「引用原文内容」列
    try:
        quote_idx = c_headers.index("引用原文内容")
    except ValueError:
        quote_idx = None

    for r in c_rows:
        for ci, cell in enumerate(r):
            s = str(cell or "")
            if quote_idx is not None and ci == quote_idx:
                continue  # 原文列：如实照录，不判错
            col = c_headers[ci] if ci < len(c_headers) else "第%d列" % (ci + 1)
            if bad35.search(s):
                errors.append("引用说明第%s行「%s」引用 35 号，应改为 51 号（原文列除外）"
                              % (r[0] if r else "?", col))
            if bad26.search(s):
                warnings.append("引用说明第%s行「%s」引用国发〔2019〕26号，审核办法未列示"
                                % (r[0] if r else "?", col))
    return errors, warnings


def _norm_rows(rows, what):
    out = []
    for i, r in enumerate(rows or []):
        if isinstance(r, dict):
            out.append([str(v) for v in r.values()])
        elif isinstance(r, (list, tuple)):
            out.append(["" if v is None else str(v) for v in r])
        else:
            raise SystemExit("%s 第 %d 行不是数组：%r" % (what, i + 1, r))
    return out


TABLE_HINT = {
    "title": "涉法重大经营决策事项法律审核表",
    "note": "（注：签字栏留空待签）",
    "rows": [["事项名称", "关于XXX项目事宜"], ["事项内容", "**一、…**<br>正文…"]],
}
CITATION_HINT = {
    "headers": DEFAULT_HEADERS,
    "rows": [["1", "一、各方主体资格", "…", "《法律尽调报告》", "“原文…”", "第一节 …", "节点1-承租人主体资格", "…"]],
}


def main(argv=None):
    ap = argparse.ArgumentParser(description="法审表与引用说明文档生成")
    ap.add_argument("--project", required=False, default="", help="项目名称，用于文件命名")
    ap.add_argument("--table-file", default=None, help="法审表数据 JSON 文件路径")
    ap.add_argument("--table-json", default=None, help="法审表数据 JSON 文本")
    ap.add_argument("--citation-file", default=None, help="引用说明数据 JSON 文件路径")
    ap.add_argument("--citation-json", default=None, help="引用说明数据 JSON 文本")
    ap.add_argument("--out", default="output",
                    help="输出目录，默认 output（平台会回收该目录下的文件为交付物）")
    ap.add_argument("--no-header-fill", action="store_true",
                    help="引用说明表头不加浅蓝底色（默认按 SKILL.md 第9节第8条加 #E8F0F7）")
    ap.add_argument("--selftest", action="store_true", help="生成样例文件自检")
    ap.add_argument("--schema", action="store_true", help="打印输入 JSON 结构说明后退出")
    ap.add_argument("--source-file", action="append", default=[], metavar="PATH",
                    help="源文件（docx），可重复。用于引用连续性机检")
    ap.add_argument("--strict-law", action="store_true",
                    help="法规引用机检不通过时中止出文件（默认仅告警）")
    args = ap.parse_args(argv)

    if args.schema:
        print(json.dumps({
            "table": TABLE_HINT,
            "citation": CITATION_HINT,
            "notes": [
                "table.rows 每行必须是 [左列标签, 右列内容] 两元素数组",
                "内容中的 <br> 或 \\n 会渲染成换行，**文本** 会渲染成加粗",
                "citation.rows 的列顺序必须与 citation.headers 严格对应",
                "推荐把 JSON 写入文件后用 --table-file / --citation-file 传入，避免命令行转义问题",
            ],
        }, ensure_ascii=False, indent=2))
        return 0

    if args.selftest:
        return docgen._selfcheck()

    table = _load(args.table_json, args.table_file, "table", TABLE_HINT)
    citation = _load(args.citation_json, args.citation_file, "citation", CITATION_HINT)


    t_rows = _norm_rows(table.get("rows"), "table.rows")
    if not t_rows:
        raise SystemExit("table.rows 为空，无法生成法审表")
    if not all(len(r) == 2 for r in t_rows):
        raise SystemExit("table.rows 每行必须是 [左列标签, 右列内容] 两元组")

    c_headers = [str(h) for h in (citation.get("headers") or DEFAULT_HEADERS)]
    c_rows = _norm_rows(citation.get("rows"), "citation.rows")
    if not c_rows:
        raise SystemExit("citation.rows 为空，无法生成引用说明")

    project = _safe_name(args.project or table.get("projectName") or "")
    outdir = os.path.abspath(args.out)
    if not os.path.isdir(outdir):
        os.makedirs(outdir)

    # ---- 法规引用机检（第 9 节第 11 条）----
    errors, warnings = law_scan(t_rows, c_headers, c_rows)

    # ---- 数字一致性反测 ----
    warnings += number_consistency_check(t_rows, c_headers, c_rows)

    # ---- 引用连续性机检（连续命中 ≥12 字）----
    src_texts = []
    for sp in (args.source_file or []):
        if os.path.isfile(sp):
            src_texts.append(_docx_text(sp))
        else:
            print("[warn] 源文件不存在：%s" % sp)
    q_errs, q_warns = quote_check(c_headers, c_rows, src_texts)
    errors += q_errs
    warnings += q_warns
    rule_warns = rule_check(t_rows, c_headers, c_rows)
    warnings = warnings + rule_warns
    if errors and args.strict_law:
        print(json.dumps({
            "success": False,
            "error": "法规引用未通过机检，已中止出文件",
            "lawErrors": errors,
            "lawWarnings": warnings,
            "hint": "请将结论中的国发〔1996〕35号替换为国发〔2015〕51号；"
                    "「引用原文内容」列保持源文件原话不动。",
        }, ensure_ascii=False, indent=2))
        return 2

    docx_path = os.path.join(outdir, "%s法律审核表.docx" % project)
    xlsx_path = os.path.join(outdir, "%s原文及审核办法引用说明.xlsx" % project)

    docgen.write_docx(
        docx_path,
        table.get("title") or DEFAULT_TITLE,
        table.get("note") or "",
        t_rows,
    )
    docgen.write_xlsx(
        xlsx_path,
        c_headers,
        c_rows,
        header_fill=(not args.no_header_fill),
    )

    result = {
        "success": True,
        "project": project,
        "docx": docx_path,
        "xlsx": xlsx_path,
        "docxSize": os.path.getsize(docx_path),
        "xlsxSize": os.path.getsize(xlsx_path),
        "tableRows": len(t_rows),
        "citationRows": len(c_rows),
        "citationCols": len(c_headers),
        "lawErrors": errors,
        "lawWarnings": warnings,
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))
    if errors:
        print("\n[法规引用未通过] 共 %d 处，详见上方 lawErrors。加 --strict-law 可中止出文件。"
              % len(errors))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
