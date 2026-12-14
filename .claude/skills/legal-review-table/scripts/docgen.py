#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
docgen.py — 纯标准库生成 .docx / .xlsx（不依赖 python-docx / openpyxl）

用途：把法审表与引用说明的结构化数据落成正式 Office 文件。
设计原则：只用 zipfile + 手写 OOXML，保证在隔离网 / 无第三方包的环境也能跑。

样式口径（与 SKILL.md 第 3 节、第 9 节一致）：
  · 表格边框：#CBCDD1，0.75 磅（sz=6，单位 1/8 磅）
  · 表内字体：仿宋 小五（9pt → sz=18 半磅）
  · 单元格垂直居中、水平左对齐、单倍行距
  · docx 表头无底色；xlsx 表头浅蓝 #E8F0F7（SKILL.md 第 9 节第 8 条）
"""

import os
import re
import zipfile
from xml.sax.saxutils import escape

# ---------------------------------------------------------------- 常量
#
# DOCX 样式取值来源：脱敏资料中 4 份真实法审表样表实测
#   · 吉县 / 威宁 / 南雄 / 算力 —— 正文字体 仿宋_GB2312 三号(16pt)
#   · 标题 黑体 三号(16pt) 加粗 居中；左列不加粗、居中
#   · 边框 single sz=4（0.5 磅）color=auto；表格无表头行
#   · 行距固定 26 磅；首行缩进 2 字符（32 磅 = 640 twips）
#
# XLSX 样式沿用原先口径（浅灰边框 CBCDD1 + 表头浅蓝），与引用说明样表一致。

BORDER_COLOR = "CBCDD1"        # XLSX 边框色
BORDER_SZ = 6                  # XLSX 用；DOCX 另见 DOC_BORDER_SZ
FONT_CN = "仿宋_GB2312"        # 与样表一致
FONT_NOTE = "宋体"             # 注释：宋体五号不加粗
FONT_SIZE_HALF = 32            # 16pt（三号）
TITLE_FONT_CN = "黑体"
TITLE_SIZE_HALF = 32           # 16pt（三号）
XLSX_HEADER_FILL = "4472C4"   # 样例：表头深蓝
XLSX_DATA_FILL = "F8FAFC"     # 样例：数据行浅灰蓝
XLSX_FONT = "Microsoft YaHei"
XLSX_COL_WIDTHS = [6, 18, 50, 18, 55, 25, 25, 55]  # 样例实测

# --- DOCX 专用 ---
DOC_BORDER_COLOR = "auto"
DOC_BORDER_SZ = 4              # 1/8 磅 → 0.5 磅，同样表
DOC_LINE_TWIPS = 520           # 固定行距 26 磅
DOC_INDENT_TWIPS = 640         # 首行缩进 2 字符（16pt×2=32pt=640twips）
DOC_COL_WIDTHS = (1692, 7346)  # 左 84.6pt / 右 367.3pt，合计 9038，同样表
NOTE_SIZE_HALF = 21            # 注释 10.5pt（五号）

# 表格后固定 4 条签字规则注释（同样表；模型未提供 note 时使用此默认值，防止缺失）
DEFAULT_NOTE = (
    "注：1.已设置合规官且由总法律顾问兼任的，由合规官在“总法律顾问”栏签字，单位负责人在“单位负责人”栏签字。\n"
    "2.未配备总法律顾问但由分管领导兼任合规官的，由合规官在“单位负责人”栏签字。\n"
    "3.应设但未设合规官的，总法律顾问（如有）在“总法律顾问”栏签字，“单位负责人”栏由法治建设第一责任人签字。\n"
    "4.无需设置合规官的，总法律顾问（如有）在“总法律顾问”栏签字，单位负责人在“单位负责人”栏签字。"
)
NOTE_INDENT_TWIPS = 420        # 注释首行缩进 2 字符（21pt）

A4_W, A4_H = 11906, 16838  # twips
MARGIN_TB, MARGIN_LR = 1440, 1800   # 上下 1 英寸；左右 1.25 英寸（同样表）


import ast as _ast

def strip_citation_markers(text):
    """去除正文里模型误带的引用编号标记（#9、要点#9、（要点#9）等）。
    编号只应出现在引用说明 G 列，正文是给人读的。"""
    if not isinstance(text, str):
        return text
    # 先整块去掉（要点#N）/（#N）/(#N)
    t = re.sub(r'[（(]\s*(?:要点|审核要点)?\s*#\s*\d{1,3}\s*[）)]', '', text)
    # 再去掉裸露的 #N / 要点#N
    t = re.sub(r'(?:要点|审核要点)?\s*#\s*\d{1,3}', '', t)
    # 清理残留空括号与多余空格
    t = re.sub(r'[（(]\s*[）)]', '', t)
    t = re.sub(r'\s{2,}', ' ', t)
    return t.strip()


def _strip_sig_tail(content):
    """去掉审核正文末尾模型可能附带的 审核人/复核人/日期 行，避免重复（由脚本统一追加）。"""
    lines = _split_lines(content)
    out = []
    for t in lines:
        if re.match(r'^\s*(审核人|复核人|日期)\s*[:：]', t):
            continue
        out.append(t)
    return "\n".join(out)


def _note_para(line):
    """表后注释：宋体五号(10.5pt) 不加粗，段前段后 0，首行缩进 2 字符，左对齐。"""
    return ('<w:p><w:pPr><w:ind w:firstLine="420" w:firstLineChars="200"/></w:pPr>'
            + _run(line, False, NOTE_SIZE_HALF, FONT_NOTE) + '</w:p>')


def unfreeze_list_repr(text):
    """
    模型有时把段落输出成 Python/JSON 列表的字符串形式："['段1', '段2']"。
    直接写入会让整段挤成一行、并残留 [' 与 ']。
    此处安全还原：仅在整体可解析为 list[str] 时，改用换行连接；否则原样返回。
    """
    if not isinstance(text, str):
        return text
    t = text.strip()
    if len(t) < 4 or not (t.startswith("[") and t.endswith("]")):
        return text
    for parser in (_ast.literal_eval, lambda x: __import__("json").loads(x.replace("'", '"'))):
        try:
            v = parser(t)
        except Exception:
            continue
        if isinstance(v, list) and v and all(isinstance(x, str) for x in v):
            return "\n".join(x.strip() for x in v if x.strip())
    return text


def _xml_escape(text):
    if text is None:
        return ""
    return escape(str(text))


def _split_lines(text):
    """把单元格内容按换行/ <br> 拆成多段，供 docx 多段落渲染。"""
    if text is None:
        return [""]
    s = str(text).replace("<br/>", "\n").replace("<br>", "\n")
    parts = [p.strip() for p in s.replace("\r\n", "\n").split("\n")]
    return parts if parts else [""]


# ---------------------------------------------------------------- DOCX

_CONTENT_TYPES = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>"""

_RELS = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>"""

_DOC_RELS = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>"""

_STYLES = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr>
<w:rFonts w:ascii="%(f)s" w:eastAsia="%(f)s" w:hAnsi="%(f)s"/>
<w:sz w:val="%(sz)d"/><w:szCs w:val="%(sz)d"/>
</w:rPr></w:rPrDefault>
<w:pPrDefault><w:pPr><w:spacing w:line="520" w:lineRule="exact"/></w:pPr></w:pPrDefault>
</w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal">
<w:name w:val="Normal"/><w:qFormat/>
</w:style>
</w:styles>""" % {"f": FONT_CN, "sz": FONT_SIZE_HALF}

_CORE = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"
 xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:title>%(t)s</dc:title><dc:creator>法审表生成技能</dc:creator>
</cp:coreProperties>"""

_APP = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">
<Application>docgen.py</Application>
</Properties>"""


def _run(text, bold=False, size_half=FONT_SIZE_HALF, font=None):
    f = font or FONT_CN
    return (
        '<w:r><w:rPr>'
        '<w:rFonts w:ascii="%s" w:eastAsia="%s" w:hAnsi="%s"/>'
        "%s"
        '<w:sz w:val="%d"/><w:szCs w:val="%d"/>'
        "</w:rPr>"
        '<w:t xml:space="preserve">%s</w:t></w:r>'
        % (
            f, f, f,
            "<w:b/><w:bCs/>" if bold else "",
            size_half, size_half,
            _xml_escape(text),
        )
    )


_HEADING_RE = re.compile(r'^(?:[一二三四五六七八九十]+、|（[一二三四五六七八九十]+）|\d+[\.、])')
_SENT_START = re.compile(r'^(根据|经|本|该|已|未|建议|为|如|若|因|但|且|并|同时|此外|其中|上述|前述|律师|出租人|承租人)')


def _auto_bold_range(text):
    """
    返回需要加粗的 (start, end)。依据 4 份样表实测：

      · 带编号标题 —— 只加粗标题本身；若标题与正文同段（如「（一）股权质押。根据…」），
        截到第一个句读处，绝不把整段正文染黑
      · 无编号短标题 —— 「项目建设相关事宜」这类，需额外排除句子开头
      · 段首标识符 —— 「【风险提示】」「建议」「建议一是」
    """
    t = text.strip()
    if not t:
        return (0, 0)
    lead = len(text) - len(text.lstrip())
    body = text[lead:]

    # 1) 带编号标题
    if _HEADING_RE.match(body):
        cut = None
        for ch in "。：，；":
            i = body.find(ch)
            if i > 0 and (cut is None or i < cut):
                cut = i
        if cut is not None and cut <= 30:
            return (lead, lead + cut)          # 只染标题，不含句读
        if len(body) <= 30:
            return (lead, lead + len(body.rstrip()))
        return (lead, lead + 12)               # 兜底：仅染编号前缀

    # 2) 无编号短标题（排除句子开头，避免误伤正文短句）
    if (len(body) <= 16 and not re.search(r'[。，；：！？、]', body)
            and not _SENT_START.match(body) and not body.endswith("】")):
        return (lead, lead + len(body.rstrip()))

    # 3) 段首标识符
    m = re.match(r'(【风险提示】|建议一是|建议|二是|三是|四是|五是)', body)
    if m:
        return (lead, lead + m.end())
    return (0, 0)


_SEQ_RE = re.compile(r'^(一是|二是|三是|四是|五是|六是)')


def _runs_body(text, size_half):
    """把一段普通文字拆成 run，并按样表规律加粗。"""
    if not text:
        return []

    bs, be = _auto_bold_range(text)
    if be > bs:                      # 标题 / 段首标识符
        out = []
        if bs > 0:
            out.append((text[:bs], False))
        out.append((text[bs:be], True))
        rest = text[be:]
        if rest:
            out.extend(_runs_seq(rest))
        return out
    return _runs_seq(text)


_MARK_RE = re.compile(r'(【风险提示】|建议一是)')


def _runs_seq(text):
    """
    句中标记加粗（样表规律）：
      · 「【风险提示】」无论出现在段首还是句中，一律加粗
      · 「建议一是」加粗；其后的「；二是 / ；三是 …」也加粗
    """
    out = []
    for chunk in _MARK_RE.split(text):
        if not chunk:
            continue
        if chunk in ("【风险提示】", "建议一是"):
            out.append((chunk, True))
            continue
        for piece in re.split(r'(；)', chunk):
            if not piece:
                continue
            if piece == "；":
                out.append((piece, False))
                continue
            m = _SEQ_RE.match(piece)
            if m:
                out.append((piece[:m.end()], True))
                if piece[m.end():]:
                    out.append((piece[m.end():], False))
            else:
                out.append((piece, False))
    return out


def _rich_runs(text, bold_default=False, size_half=FONT_SIZE_HALF):
    """
    生成 run 序列：
      1) 支持 **加粗** 显式标记
      2) 无标记时按样表规律自动加粗：
         维度标题整行 / 【风险提示】 / 建议 / 一是二是（含句中）
    """
    if text is None:
        return ""
    s = str(text)
    if s.lstrip().startswith("#"):
        s = s.lstrip().lstrip("#").strip()
    if not s:
        return _run("", bold_default, size_half)

    chunks = []
    for i, part in enumerate(re.split(r"\*\*(.+?)\*\*", s)):
        if not part:
            continue
        if i % 2 == 1 or bold_default:
            chunks.append((part, True))
        else:
            chunks.extend(_runs_body(part, size_half))

    out = [_run(t, b, size_half) for t, b in chunks if t != ""]
    return "".join(out) if out else _run("", bold_default, size_half)


def _para(text, bold=False, size_half=FONT_SIZE_HALF, align=None,
          indent=False, font=None, line=DOC_LINE_TWIPS, indent_twips=None):
    """段落：默认固定行距 26 磅；align/indent 按需开启。"""
    ppr = '<w:spacing w:line="%d" w:lineRule="exact"/>' % line
    if align == "center":
        ppr += '<w:jc w:val="center"/>'
    elif align == "left":
        ppr += '<w:jc w:val="left"/>'
    elif align == "right":
        ppr += '<w:jc w:val="right"/>'
    if indent:
        ppr += '<w:ind w:firstLine="%d"/>' % (indent_twips or DOC_INDENT_TWIPS)
    return "<w:p><w:pPr>%s</w:pPr>%s</w:p>" % (
        ppr, _rich_runs(text, bold, size_half) if font is None
        else _run(str(text), bold, size_half, font))


def _cell(width, paras, bold=False, valign="center"):
    """paras: list[str]，每项渲染成一个段落。"""
    body = "".join(_para(t, bold=bold) if t else "<w:p/>" for t in paras)
    tcpr = (
        '<w:tcPr><w:tcW w:w="%d" w:type="dxa"/>'
        '<w:tcBorders>'
        '<w:top w:val="single" w:sz="%d" w:space="0" w:color="%s"/>'
        '<w:left w:val="single" w:sz="%d" w:space="0" w:color="%s"/>'
        '<w:bottom w:val="single" w:sz="%d" w:space="0" w:color="%s"/>'
        '<w:right w:val="single" w:sz="%d" w:space="0" w:color="%s"/>'
        "</w:tcBorders>"
        '<w:vAlign w:val="%s"/></w:tcPr>'
        % (
            width,
            DOC_BORDER_SZ, DOC_BORDER_COLOR,
            DOC_BORDER_SZ, DOC_BORDER_COLOR,
            DOC_BORDER_SZ, DOC_BORDER_COLOR,
            DOC_BORDER_SZ, DOC_BORDER_COLOR,
            valign,
        )
    )
    return "<w:tc>%s%s</w:tc>" % (tcpr, body)


def write_docx(path, title, note, rows, col_widths=None, header=None):
    """
    按真实样表样式生成法审表。

    rows: list[ (label, content) ]
        label  → 左列（仿宋_GB2312 三号，居中，不加粗）
        content→ 右列（同上，段首自动加粗维度标题/【风险提示】/建议/一是二是）
    header: 已废弃。样表无表头行，传值也不渲染，仅为兼容旧调用。
    """
    col_widths = col_widths or DOC_COL_WIDTHS
    grid = "".join('<w:gridCol w:w="%d"/>' % w for w in col_widths)

    borders = "".join(
        '<w:%s w:val="single" w:sz="%d" w:space="0" w:color="%s"/>'
        % (side, DOC_BORDER_SZ, DOC_BORDER_COLOR)
        for side in ("top", "left", "bottom", "right", "insideH", "insideV")
    )
    tblpr = (
        "<w:tblPr>"
        '<w:tblW w:w="%d" w:type="dxa"/>'
        '<w:jc w:val="center"/>'
        "<w:tblBorders>%s</w:tblBorders>"
        '<w:tblLayout w:type="fixed"/>'
        '<w:tblCellMar>'
        '<w:top w:w="60" w:type="dxa"/><w:left w:w="108" w:type="dxa"/>'
        '<w:bottom w:w="60" w:type="dxa"/><w:right w:w="108" w:type="dxa"/>'
        "</w:tblCellMar>"
        "</w:tblPr>"
        % (sum(col_widths), borders)
    )

    parts = []
    if title:
        parts.append(
            '<w:p><w:pPr><w:spacing w:line="%d" w:lineRule="exact"/>'
            '<w:jc w:val="center"/></w:pPr>%s</w:p>'
            % (DOC_LINE_TWIPS, _run(title, True, TITLE_SIZE_HALF, TITLE_FONT_CN))
        )

    body_rows = []
    for label, content in rows:
        label = re.sub(r'\*\*', '', str(label or "")).lstrip("#").strip()
        # 左列：居中、不加粗；多行标签各自成段
        left = "".join(
            '<w:p><w:pPr><w:spacing w:line="%d" w:lineRule="exact"/>'
            '<w:jc w:val="center"/></w:pPr>%s</w:p>'
            % (DOC_LINE_TWIPS, _run(t, False, FONT_SIZE_HALF))
            for t in _split_lines(label) if t
        ) or "<w:p/>"
        content = unfreeze_list_repr(content)
        raw = str(content or "")

        # 签字行（左列含「意见」、且非核心审核栏）：右列由脚本自动生成，忽略模型内容
        if label.endswith("意见") and label != "法律审核情况及需关注法律风险事项":
            if "合规官" in label:
                sig_title = "合规官/总法律顾问：" if "总法律顾问" in label else "合规官："
            elif "单位负责人" in label:
                sig_title = "单位负责人："
            elif "主要负责人" in label:
                sig_title = "部门主要负责人："
            else:
                sig_title = ""
            segs = ["<w:p/>", "<w:p/>",
                    _para(sig_title, align="center") if sig_title else "<w:p/>",
                    _para("日期：    年   月   日", align="right")]

        # 核心审核栏：正文左对齐缩进；末尾追加 审核人/复核人/日期 右对齐（同样表）
        elif label == "法律审核情况及需关注法律风险事项":
            clean = strip_citation_markers(_strip_sig_tail(content))
            segs = []
            for t in _split_lines(clean):
                segs.append(_para(t, align="left", indent=True) if t else "<w:p/>")
            segs.append(_para("审核人：", align="right"))
            segs.append(_para("复核人：", align="right"))
            segs.append(_para("日期：    年   月   日", align="right"))

        # 其余：短内容居中（事项名称/承办部门），长内容左对齐+缩进
        else:
            short = ("\n" not in raw and "<br" not in raw
                     and len(raw.strip()) <= 40 and "。" not in raw)
            segs = []
            for t in _split_lines(content):
                if not t:
                    segs.append("<w:p/>")
                elif short:
                    segs.append(_para(t, align="center"))
                else:
                    segs.append(_para(t, align="left", indent=True))
        cell_xml = "".join(segs)
        body_rows.append(
            "<w:tr>%s%s</w:tr>"
            % (
                _raw_cell(col_widths[0], left),
                _raw_cell(col_widths[1], cell_xml),
            )
        )

    parts.append("<w:tbl>%s<w:tblGrid>%s</w:tblGrid>%s</w:tbl>"
                 % (tblpr, grid, "".join(body_rows)))

    # 表后注释（同样表：注 1–4 签字规则，五号字，首行缩进 2 字符）
    if not note:
        note = DEFAULT_NOTE          # 兜底：注释不得为空
    for line in _split_lines(note):
        if line:
            parts.append(_note_para(line))
    parts.append("<w:p/>")

    sect = (
        "<w:sectPr>"
        '<w:pgSz w:w="%d" w:h="%d"/>'
        '<w:pgMar w:top="%d" w:right="%d" w:bottom="%d" w:left="%d" '
        'w:header="851" w:footer="992" w:gutter="0"/>'
        "</w:sectPr>"
        % (A4_W, A4_H, MARGIN_TB, MARGIN_LR, MARGIN_TB, MARGIN_LR)
    )

    document = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        "<w:body>%s%s</w:body></w:document>" % ("".join(parts), sect)
    )

    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", _CONTENT_TYPES)
        z.writestr("_rels/.rels", _RELS)
        z.writestr("word/document.xml", document)
        z.writestr("word/_rels/document.xml.rels", _DOC_RELS)
        z.writestr("word/styles.xml", _STYLES)
        z.writestr("docProps/core.xml", _CORE % {"t": _xml_escape(title or "")})
        z.writestr("docProps/app.xml", _APP)
    return path


def _raw_cell(width, inner_xml):
    """单元格：直接接收已渲染好的段落 XML，垂直居中。"""
    return (
        '<w:tc><w:tcPr><w:tcW w:w="%d" w:type="dxa"/>'
        '<w:vAlign w:val="center"/></w:tcPr>%s</w:tc>' % (width, inner_xml)
    )


# ---------------------------------------------------------------- XLSX

_XLSX_CONTENT_TYPES = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>"""

_XLSX_RELS = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>"""

_XLSX_WB = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
 xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="%(name)s" sheetId="1" r:id="rId1"/></sheets>
</workbook>"""

_XLSX_WB_RELS = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>"""

_XLSX_STYLES = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="2">
<font><sz val="11"/><color rgb="FFFFFFFF"/><name val="%(f)s"/><charset val="134"/><b/></font>
<font><sz val="10"/><name val="%(f)s"/><charset val="134"/></font>
</fonts>
<fills count="4">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF%(hfill)s"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF%(dfill)s"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="2">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border>
<left style="thin"><color rgb="FF%(bc)s"/></left>
<right style="thin"><color rgb="FF%(bc)s"/></right>
<top style="thin"><color rgb="FF%(bc)s"/></top>
<bottom style="thin"><color rgb="FF%(bc)s"/></bottom>
<diagonal/>
</border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="3">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
<alignment horizontal="left" vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
<alignment horizontal="center" vertical="center" wrapText="1"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>""" % {"f": XLSX_FONT, "hfill": XLSX_HEADER_FILL, "dfill": XLSX_DATA_FILL, "bc": "D9D9D9"}


def _col_letter(idx):
    s = ""
    idx += 1
    while idx:
        idx, r = divmod(idx - 1, 26)
        s = chr(65 + r) + s
    return s


def write_xlsx(path, headers, rows, widths=None, sheet_name="引用说明", header_fill=True):
    """headers: list[str]; rows: list[list[str]]"""
    ncol = len(headers)
    widths = widths or XLSX_COL_WIDTHS[:ncol]
    while len(widths) < ncol:
        widths.append(20)

    cols = "".join(
        '<col min="%d" max="%d" width="%d" customWidth="1"/>' % (i + 1, i + 1, w)
        for i, w in enumerate(widths)
    )

    def cell(ref, text, style):
        return (
            '<c r="%s" s="%d" t="inlineStr"><is><t xml:space="preserve">%s</t></is></c>'
            % (ref, style, _xml_escape(text))
        )

    sheet_rows = []
    hstyle = 2 if header_fill else 1
    hcells = "".join(
        cell("%s1" % _col_letter(i), h, hstyle) for i, h in enumerate(headers)
    )
    sheet_rows.append('<row r="1">%s</row>' % hcells)

    for ri, row in enumerate(rows, start=2):
        row = [unfreeze_list_repr(v) for v in row]
        cells = []
        for ci in range(ncol):
            val = row[ci] if ci < len(row) else ""
            cells.append(cell("%s%d" % (_col_letter(ci), ri), val, 1))
        sheet_rows.append('<row r="%d">%s</row>' % (ri, "".join(cells)))

    sheet = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        '<sheetViews><sheetView workbookViewId="0">'
        '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>'
        "</sheetView></sheetViews>"
        '<sheetFormatPr defaultRowHeight="15"/>'
        "<cols>%s</cols>"
        "<sheetData>%s</sheetData>"
        '<autoFilter ref="A1:%s%d"/>'
        "</worksheet>" % (cols, "".join(sheet_rows), _col_letter(ncol - 1), len(rows) + 1)
    )

    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", _XLSX_CONTENT_TYPES)
        z.writestr("_rels/.rels", _XLSX_RELS)
        z.writestr("xl/workbook.xml", _XLSX_WB % {"name": _xml_escape(sheet_name)})
        z.writestr("xl/_rels/workbook.xml.rels", _XLSX_WB_RELS)
        z.writestr("xl/styles.xml", _XLSX_STYLES)
        z.writestr("xl/worksheets/sheet1.xml", sheet)
    return path


def _selfcheck():
    import tempfile
    d = tempfile.mkdtemp()
    dp = os.path.join(d, "t.docx")
    xp = os.path.join(d, "t.xlsx")
    write_docx(dp, "标题", "说明", [("事项名称", "测试项目"), ("事项内容", "第一段<br>第二段")])
    write_xlsx(xp, ["序号", "维度", "内容"], [["1", "A", "B"]])
    ok = True
    for p in (dp, xp):
        if not os.path.exists(p) or os.path.getsize(p) < 500:
            ok = False
            print("FAIL", p)
    print("SELFTEST", "OK" if ok else "FAIL", dp, xp)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(_selfcheck())
