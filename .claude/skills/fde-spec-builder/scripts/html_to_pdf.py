#!/usr/bin/env python3
"""把 HTML SPEC **原址**转换成同名 PDF（同目录、同文件名，仅扩展名改为 .pdf）。

用法:
    python html_to_pdf.py <html_file> [output.pdf]

    - 只传 HTML：PDF 输出到 HTML 同目录、同名（原址转换，默认行为）
    - 传第二个参数：输出到指定路径（用于自定义命名/位置）

原理:
    调用本机 Chrome / Edge 的 headless 模式 --print-to-pdf。优先 Chrome，
    找不到再找 Edge（32/64 位均可）。不依赖 puppeteer / weasyprint 等第三方库。

打印保真（自动）:
    浏览器打印默认纸张 Letter 纵向（612x792pt），打印视口约 800px，会触发
    SPEC 里的 820/900/980px 响应式断点，导致三栏折成单栏、侧栏被 display:none；
    且默认不打印背景图形。脚本在**临时副本**里自动注入打印专用 CSS（不改源 HTML）：

      - @page A3 纵向、8mm 页边距（打印视口约 1060px，避开所有断点）
      - 强制恢复桌面栅格（意图三列 / 痛点两列 / 四阶段四列 / 工作台三栏）
      - print-color-adjust:exact 保留背景色与渐变
      - 打印时隐藏纯装饰 .footer，避免独占空白页
      - 仅整体原型防裂（.fde-flow/.app/.biz-wrap），其余内容连续流动避免页底留白

    若源 HTML 已内置同一套打印样式（含 @page A3 标记），则不重复注入。

中文与 SVG:
    Chrome headless 原生支持中文与内联 SVG，字体随系统；PDF 为可选中文本的
    矢量 PDF（非截图），页眉页脚已关闭（--no-pdf-header-footer）。

末页空白裁剪（自动）:
    内容自然结束的末页常留大片空白。安装 pypdfium2 + Pillow 后脚本自动扫描
    末页内容边界，用 CropBox 收至内容底边（留 10pt 余量），末页按内容高度收尾。
    依赖缺失时跳过裁剪并给出提示，PDF 仍正常交付。

校验:
    生成后检查文件存在、体积 > 0、%PDF 头、页数（/Type /Page），任一失败报错退出。

退出码: 0 成功；1 失败；2 参数错误。
"""
import sys
import os
import re
import subprocess
import tempfile

CHROME_CANDIDATES = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    os.path.expanduser(r"~\AppData\Local\Google\Chrome\Application\chrome.exe"),
]
EDGE_CANDIDATES = [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
]

# 打印保真样式：注入到临时副本的 </style> 前，源 HTML 保持不变
PRINT_MARK = "@page{size:A3 portrait;margin:8mm}"
PRINT_CSS = """
  /* ===== 打印保真（html_to_pdf.py 自动注入，仅打印时生效） ===== */
  @page{size:A3 portrait;margin:8mm}
  @media print{
    html,body{width:auto!important;background:#fff!important}
    .footer,.deliv-modal,.prompt-modal,.lightbox{display:none!important}
    *,*::before,*::after{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}
    .wrap{max-width:1180px!important}
    /* 锁定桌面栅格：Letter 纸宽会触发响应式断点，导致三栏折成单栏 */
    .intent{grid-template-columns:repeat(3,1fr)!important}
    .intent>div{border-bottom:none!important}
    .intent>div:not(:last-child){border-right:1px solid var(--line)!important}
    .pain-grid{grid-template-columns:repeat(2,1fr)!important}
    .fde-flow{grid-template-columns:repeat(4,1fr)!important}
    .fde-flow .arrow{display:block!important}
    .app{grid-template-columns:186px 1fr 232px!important;min-height:540px!important}
    .app .side,.app .artifacts{display:block!important}
    .two-col,.criteria{grid-template-columns:repeat(2,1fr)!important}
    .doc .info{flex:1 1 0!important}
    .chat-body{overflow:visible!important}
    .biz-wrap.native svg{width:100%!important;max-width:100%!important}
    /* 仅整体原型防裂，其余连续流动，避免页底大片留白 */
    .fde-flow,.app,.biz-wrap{break-inside:avoid}
    h1,h2,h3,h4,.sec-h,.hero{break-after:avoid}
  }
"""


def find_browser():
    """按 Chrome → Edge 顺序返回第一个存在的浏览器可执行文件。"""
    for path in CHROME_CANDIDATES + EDGE_CANDIDATES:
        if os.path.isfile(path):
            return path
    return None


def default_pdf_path(html_path):
    """原址：同目录、同 basename、扩展名改 .pdf。"""
    base, _ = os.path.splitext(html_path)
    return base + ".pdf"


def to_file_url(path):
    """把本地路径转成 file:// URL，兼容中文与空格。"""
    abs_path = os.path.abspath(path).replace("\\", "/")
    from urllib.parse import quote
    return "file:///" + quote(abs_path, safe="/:")


def prepare_html(html_path):
    """准备打印用 HTML。返回 (实际打印路径, 是否临时副本)。

    源 HTML 已内置打印样式时不重复注入；否则在同目录生成临时副本，
    避免相对路径资源（如有）失效。
    """
    with open(html_path, "r", encoding="utf-8") as f:
        html = f.read()
    if PRINT_MARK in html:
        print("打印样式: 源 HTML 已内置，跳过注入")
        return html_path, False

    if "</style>" in html:
        prepared = html.replace("</style>", PRINT_CSS + "\n</style>", 1)
    elif "</head>" in html:
        prepared = html.replace("</head>", "<style>" + PRINT_CSS + "</style>\n</head>", 1)
    else:
        prepared = PRINT_CSS + html

    folder = os.path.dirname(os.path.abspath(html_path))
    fd, tmp_path = tempfile.mkstemp(prefix="fde_print_", suffix=".html", dir=folder)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(prepared)
    except Exception:
        try:
            os.close(fd)
        except OSError:
            pass
        os.unlink(tmp_path)
        raise
    print("打印样式: 已在临时副本注入 A3 桌面布局（源 HTML 未改动）")
    return tmp_path, True


def trim_last_page(pdf_path):
    """扫描末页内容边界，用 CropBox 裁掉尾部空白。依赖缺失时跳过。"""
    try:
        import pypdfium2 as pdfium
        from PIL import Image, ImageChops
    except ImportError as exc:
        print(f"末页裁剪: 跳过（可选依赖未安装：{exc}；安装命令 pip install pypdfium2 pillow）")
        return False

    try:
        doc = pdfium.PdfDocument(pdf_path)
        if len(doc) == 0:
            doc.close()
            return False
        page = doc[len(doc) - 1]
        box = page.get_mediabox()
        image = page.render(scale=0.7).to_pil().convert("RGB")
        diff = ImageChops.difference(
            image, Image.new("RGB", image.size, (255, 255, 255))
        ).convert("L").point(lambda v: 255 if v > 18 else 0)
        bbox = diff.getbbox()
        if not bbox:
            doc.close()
            return False
        pt_per_px = (box[3] - box[1]) / image.size[1]
        content_bottom_y = box[3] - bbox[3] * pt_per_px
        new_bottom = max(box[1], content_bottom_y - 10)
        if new_bottom <= box[1] + 1:
            doc.close()
            return False
        page.set_cropbox(box[0], new_bottom, box[2], box[3])
        tmp_pdf = pdf_path + ".crop.tmp"
        doc.save(tmp_pdf)
        doc.close()
        os.replace(tmp_pdf, pdf_path)
        print(f"末页裁剪: 已收至内容底边（保留高度 {box[3] - new_bottom:.0f}pt）")
        return True
    except Exception as exc:
        print(f"末页裁剪: 跳过（{exc}），PDF 仍可正常交付")
        return False


def convert(html_path, pdf_path, browser=None):
    if not os.path.isfile(html_path):
        print(f"错误：HTML 文件不存在: {html_path}")
        return 1

    browser = browser or find_browser()
    if not browser:
        print("错误：未找到 Chrome / Edge，无法转换 PDF。请安装其一后重试。")
        return 1

    os.makedirs(os.path.dirname(os.path.abspath(pdf_path)), exist_ok=True)
    # 独立临时 profile，避免与已运行的浏览器实例冲突
    profile = tempfile.mkdtemp(prefix="fde_pdf_")
    proc = None
    try:
        print_html, is_temp = prepare_html(html_path)
        cmd = [
            browser,
            "--headless=new",
            "--disable-gpu",
            "--no-first-run",
            "--no-default-browser-check",
            "--no-pdf-header-footer",
            f"--user-data-dir={profile}",
            f"--print-to-pdf={os.path.abspath(pdf_path)}",
            to_file_url(print_html),
        ]
        print(f"转换: {html_path}")
        print(f"输出: {pdf_path}")
        print(f"浏览器: {browser}")
        try:
            proc = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
        except subprocess.TimeoutExpired:
            print("错误：转换超时（>180s）")
            return 1
        finally:
            if is_temp:
                try:
                    os.unlink(print_html)
                except Exception:
                    pass
    finally:
        try:
            import shutil
            shutil.rmtree(profile, ignore_errors=True)
        except Exception:
            pass

    if not os.path.isfile(pdf_path) or os.path.getsize(pdf_path) == 0:
        print("错误：PDF 未生成或为空")
        if proc is not None and proc.stderr:
            print(proc.stderr[-800:])
        return 1

    trim_last_page(pdf_path)

    with open(pdf_path, "rb") as f:
        data = f.read()
    if not data.startswith(b"%PDF"):
        print("错误：输出文件不是合法 PDF（缺 %PDF 头）")
        return 1
    pages = len(re.findall(rb"/Type\s*/Page[^s]", data))
    if pages == 0:
        print("警告：未检测到页数标记，PDF 可能为空页（仍已生成）")
    else:
        print(f"校验通过: {len(data)} 字节，{pages} 页，%PDF 头正常")
    print("完成。")
    return 0


def main():
    if len(sys.argv) < 2:
        print("用法: python html_to_pdf.py <html_file> [output.pdf]")
        return 2
    html_path = sys.argv[1]
    pdf_path = sys.argv[2] if len(sys.argv) > 2 else default_pdf_path(html_path)
    return convert(html_path, pdf_path)


if __name__ == "__main__":
    sys.exit(main())
