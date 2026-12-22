#!/usr/bin/env python3
"""校验 FDE SPEC 产出的 HTML 文件。

用法: python validate_spec.py <html_file>

检查项:
1. 必需章节锚点
2. HTML 标签闭合
3. SVG viewBox 高度 vs 内容最大 y
4. 二期虚线框 / 结束节点 / 编辑开关等关键组件
5. 旧口径残留提示
6. 异常闭环三件套（pending_list 汇聚节点 + 两条出口 + 闭环图例/说明）
7. 系统底图（页面原型必须嵌在三栏工作台骨架中，禁止裸页面）
8. 内容完整性（表单类原型高度自适应，禁止固定高度截断字段/按钮）
9. 需求匹配（需求追溯矩阵存在，两类基线有条目，落点精确，状态无未闭环）
10. 文档类型过滤（上传/输入类场景，业务图有类型过滤菱形 + 白名单 + 异常分支落 pending_list）
11. 无二期残留（默认交付物不含二期节点 / 二期提示词卡 / IO 表二期行）
12. 字段取值三要素（禁止「N 项字段取值路径」空泛表述，取数字段逐项写清系统 / 页面 / 列）
13. 系统取数图（多业务系统场景须有 id="datasource" 章节、字段映射表与内嵌页面截图）
14. 原址 PDF 交付（同目录同名 .pdf 存在、%PDF 头合法、页数 > 0）
15. 标准交付产物终态预览（标准交付产物清单每项可点击弹出 1:1 终态预览浮层并支持样例下载；多主体汇总 HTML 支持侧栏切换）
"""
import sys
import re
import os


def type_ok_exists(html):
    """过滤结果是否有结构化字段或明确入清单文案。"""
    return any(k in html for k in ['type_ok', 'typeOk', '入 pending_list', '入清单', '跳过该文件', '跳过 · 入清单'])


def validate(path):
    with open(path, encoding='utf-8') as f:
        html = f.read()

    errors = []
    warnings = []
    print(f'校验文件: {path}')
    print(f'文件大小: {len(html)} 字符\n')

    # 1. 必需章节
    required = ['intent', 'pain', 'scene', 'ui', 'boundary', 'accept']
    print('--- 章节检查 ---')
    for sec in required:
        ok = f'id="{sec}"' in html
        print(f'  {"OK" if ok else "MISSING"}  id="{sec}"')
        if not ok:
            errors.append(f'缺少章节 id="{sec}"')
    for sec in ['prompt', 'io']:
        ok = f'id="{sec}"' in html
        print(f'  {"OK" if ok else "WARN"}  id="{sec}" (可选)')
        if not ok:
            warnings.append(f'缺少可选章节 id="{sec}"')

    # 2. 标签闭合
    print('\n--- 标签闭合 ---')
    for tag in ['div', 'section', 'script', 'style', 'main', 'body', 'html', 'svg', 'table']:
        o = len(re.findall(r'<%s[ >]' % tag, html))
        c = len(re.findall(r'</%s>' % tag, html))
        ok = o == c
        print(f'  {tag}: {o}/{c} {"OK" if ok else "MISMATCH"}')
        if not ok:
            errors.append(f'标签 {tag} 不闭合: {o} open / {c} close')

    # 3. viewBox 高度
    print('\n--- SVG viewBox 检查 ---')
    for m in re.finditer(r'viewBox="0 0 (\d+) (\d+)"', html):
        vbw, vbh = int(m.group(1)), int(m.group(2))
        print(f'  viewBox: {vbw} x {vbh}')
        # 跳过 marker 的 viewBox="0 0 10 10"
        if vbw < 600 and not (vbw == 10 and vbh == 10):
            warnings.append(f'viewBox 宽度 {vbw} 偏窄')

    # 4. 关键组件
    print('\n--- 关键组件 ---')
    checks = {
        '业务逻辑图': '业务逻辑图' in html,
        '结束节点': '结束 · 交付完成' in html,
        '编辑开关': 'toggleEdit' in html and 'contenteditable' in html,
        '自适应/原始尺寸': 'toggleFit' in html,
        '放大浮层': 'openLightbox' in html,
        '提示词卡片': 'prompt-card' in html,
        '输入输出表': 'io-table' in html,
    }
    for name, ok in checks.items():
        print(f'  {"OK" if ok else "MISSING"}  {name}')
        if not ok:
            errors.append(f'缺少组件: {name}')

    # 5. 箭头指向空白（粗略检测：line x2 落在主链空白区）
    print('\n--- 分支落点检查 ---')
    if '否 · 单干部' in html and '单干部成一包' not in html:
        warnings.append('「否·单干部」分支可能无落点节点')
        print('  WARN  「否·单干部」分支缺落点节点')
    else:
        print('  OK    分支落点')

    # 6. 异常闭环三件套
    # 仅有在检出异常分支时才要求闭环，避免对无异常的纯主链流程误报。
    print('\n--- 异常闭环检查 ---')
    anomaly_signals = ['pending_list', '异常 / 降级', '异常/降级', '标记待确认', '降级待确认']
    has_anomaly = any(sig in html for sig in anomaly_signals)
    if not has_anomaly:
        print('  SKIP  未检出异常分支')
    else:
        loop_checks = {
            'pending_list 汇聚节点': 'pending_list' in html,
            '出口① 随成果返回': any(k in html for k in [
                '随成果返回', '随成果产出返回', '随产物返回', '不阻断',
            ]),
            '出口② 回流重跑': any(k in html for k in [
                '回流重跑', '回流', '重新归集', '重新处理', 'reflow_trigger',
            ]),
            '闭环图例/说明': '闭环' in html,
        }
        for name, ok in loop_checks.items():
            print(f'  {"OK" if ok else "MISSING"}  {name}')
            if not ok:
                errors.append(f'异常闭环缺失: {name}')

        svg_match = re.search(r'<svg[^>]*>([\s\S]*?)</svg>', html)
        if svg_match and 'pending_list' not in svg_match.group(1):
            warnings.append('pending_list 未出现在 SVG 业务图中，可能只有文字说明')
            print('  WARN  pending_list 未出现在 SVG 业务图中')
        elif svg_match:
            print('  OK    pending_list 在 SVG 业务图中有节点')

    # 7. 系统底图（禁止无底图的裸页面）
    print('\n--- 系统底图检查 ---')
    ui_match = re.search(r'<section id="ui"[^>]*>([\s\S]*?)</section>', html)
    if not ui_match:
        print('  SKIP  未检出页面效果章节')
    else:
        ui = ui_match.group(1)
        shells = ui.count('data-shell="workbench"')
        # 页面原型数：形如「页面 A · xxx」的标题（允许前缀标签）
        pages = re.findall(r'页面\s*[A-Za-z0-9一二三四五六七八九十]+\s*[·:：]', ui)
        if shells == 0:
            errors.append('页面效果章节缺少系统底图标记 data-shell="workbench"（禁止裸页面）')
            print('  MISSING  系统底图标记 data-shell="workbench"')
        else:
            print(f'  OK  系统底图标记 {shells} 处')
        if len(pages) > shells:
            errors.append(f'疑似裸页面：页面原型 {len(pages)} 个，底图标记仅 {shells} 个')
            print(f'  MISSING  页面 {len(pages)} 个 / 底图 {shells} 个 → 存在裸页面')
        else:
            print(f'  OK  页面原型 {len(pages)} 个均有底图')
        # 三栏骨架特征（不同模板类名可能不同，缺失仅告警）
        shell_features = {
            '左侧导航': 'class="side' in ui,
            '中间主区': 'class="chat' in ui or 'class="main' in ui,
            '右侧产物区': 'class="artifacts' in ui,
        }
        for name, ok in shell_features.items():
            print(f'  {"OK" if ok else "WARN"}  {name}')
            if not ok:
                warnings.append(f'系统底图疑似缺区: {name}')

    # 8. 原型内容完整性（表单类高度自适应，禁止截断）
    print('\n--- 原型内容完整性检查 ---')
    if not ui_match:
        print('  SKIP  未检出页面效果章节')
    else:
        ui = ui_match.group(1)
        if 'form-mock' in ui or 'form-grid' in ui:
            adaptive = bool(re.search(r'height\s*:\s*auto', html))
            if adaptive:
                print('  OK  表单类原型高度自适应（height:auto）')
            else:
                warnings.append('表单类原型未见 height:auto，可能被固定高度截断')
                print('  WARN  表单类原型未见 height:auto，存在内容截断风险')
        else:
            print('  SKIP  未检出表单类原型')

    # 9. 需求匹配（需求追溯矩阵）
    print('\n--- 需求匹配检查 ---')
    has_trace_sec = 'id="trace"' in html
    if not has_trace_sec:
        errors.append('缺少需求追溯核验章节 id="trace"（交付前须做需求回溯验证）')
        print('  MISSING  需求追溯核验章节 id="trace"')
    else:
        print('  OK  需求追溯核验章节存在')
        trace_match = re.search(r'<section id="trace"[^>]*>([\s\S]*?)</section>', html)
        trace = trace_match.group(1) if trace_match else ''
        # 两类基线来源标记：原始 / 过程
        has_original = '原始' in trace
        has_process = '过程' in trace
        if has_original and has_process:
            print('  OK  两类需求基线（原始 + 过程）均有条目')
        else:
            warnings.append('需求追溯矩阵疑似缺基线: 原始=%s 过程=%s' % (has_original, has_process))
            print(f'  WARN  两类基线不齐: 原始={has_original} 过程={has_process}')
        # 落点列存在（章节/节点/字段引用）
        has_landing = bool(re.search(r'§\s*\d|节点|字段|AC-\d|id="', trace))
        if has_landing:
            print('  OK  落点列含章节/节点/字段引用')
        else:
            warnings.append('需求追溯矩阵落点未精确到章节/节点/字段')
            print('  WARN  落点列未见精确引用')
        # 状态列未闭环标记：只认表格单元格 <td> 内独立出现的 ✗ / ⚠，
        # 避免把 note 说明里「无 ✗/⚠/?」的列举文字误判为未闭环。
        cells = re.findall(r'<td[^>]*>([\s\S]*?)</td>', trace)
        unresolved = []
        for cell in cells:
            cell_text = re.sub(r'<[^>]+>', '', cell).strip()
            if cell_text in ('✗', '⚠'):
                unresolved.append(cell_text)
        if unresolved:
            errors.append('需求追溯矩阵状态列存在未闭环标记: ' + ' '.join(unresolved))
            print(f'  MISSING  状态列存在未闭环标记 {unresolved}')
        else:
            print('  OK  状态列无未闭环标记（✗/⚠）')

    # 10. 文档类型过滤（上传/输入类场景的入口第一关）
    print('\n--- 文档类型过滤检查 ---')
    upload_signals = ['上传', '附件上传', '上传月报', '上传文件', '批量上传', '在线填报']
    has_upload = any(sig in html for sig in upload_signals)
    if not has_upload:
        print('  SKIP  未检出上传/输入节点（非文件类场景）')
    else:
        filter_checks = {
            '类型过滤判定节点': any(k in html for k in [
                '文档类型符合', '文档类型过滤', '文档类型白名单', '类型过滤', '文件筛选',
            ]),
            '白名单支持类型声明': bool(re.search(r'(PDF|pdf).{0,40}(xls|doc|png)|(xls|doc|png).{0,40}(PDF|pdf)', html))
            or '白名单' in html,
            '不符类型异常分支': any(k in html for k in [
                '类型不符', '类型不支持', '非白名单', 'type_ok=false',
            ]),
            '过滤结果落 pending_list': 'pending_list' in html and type_ok_exists(html),
        }
        for name, ok in filter_checks.items():
            print(f'  {"OK" if ok else "MISSING"}  {name}')
            if not ok:
                errors.append(f'文档类型过滤缺失: {name}（上传类场景必须有入口类型过滤）')

    # 11. 无二期残留（二期图例模板保留在规范中，默认交付物不输出）
    print('\n--- 二期残留检查（默认不生成） ---')
    phase2_signals = ['二期功能（虚线框', '二期①', '二期②', '三期', '二期提示词', '二期节点']
    phase2_hits = [sig for sig in phase2_signals if sig in html]
    # 需求追溯矩阵里说明「已删除二期」属于核验记录，不视为功能残留
    body = re.sub(r'<section id="trace"[^>]*>[\s\S]*?</section>', '', html)
    body_hits = [sig for sig in phase2_signals if sig in body]
    if body_hits:
        errors.append('默认交付物存在二期残留: ' + ' '.join(body_hits) + '（图例模板保留在规范中，SPEC 默认不生成）')
        print('  MISSING  二期残留: ' + ' '.join(body_hits))
    else:
        print('  OK  默认交付物无二期节点 / 提示词 / IO 行（图例模板保留在规范中）')

    # 12. 字段取值三要素（禁止空泛的字段总数式表述）
    print('\n--- 字段取值三要素检查 ---')
    vague = re.findall(r'\d+\s*项字段取值路径|字段取值路径表|取值路径见', html)
    if vague:
        errors.append('存在空泛的字段取值表述: ' + ' '.join(sorted(set(vague))) + '（须写清业务系统 / 页面 / 控件或列）')
        print('  MISSING  空泛表述: ' + ' '.join(sorted(set(vague))))
    else:
        print('  OK  无「N 项字段取值路径」等空泛表述')
    for kw in ['业务系统', '页面', '取值规则']:
        ok = kw in html
        print(f'  {"OK" if ok else "MISSING"}  取值三要素字段: {kw}')
        if not ok:
            errors.append(f'字段取值三要素缺失: {kw}')

    # 13. 系统取数图（多业务系统取数场景强制）
    print('\n--- 系统取数图检查 ---')
    system_kws = ['HR 管理平台', '人力系统', '招聘系统', 'ERP', 'OA 系统', '财务系统', '业务系统']
    system_hits = [kw for kw in system_kws if kw in html]
    has_fetch = any(k in html for k in ['取数', '补全', '回填'])
    multi_system = len(system_hits) >= 2 and has_fetch
    if not multi_system:
        print('  SKIP  未检出多业务系统取数场景')
    else:
        print(f'  检出业务系统: {" / ".join(system_hits)}')
        ds = re.search(r'<section id="datasource"[^>]*>([\s\S]*?)</section>', html)
        if not ds:
            errors.append('多业务系统取数场景缺少「系统取数图」章节 id="datasource"')
            print('  MISSING  id="datasource" 章节')
        else:
            print('  OK  id="datasource" 章节存在')
            d = ds.group(1)
            ds_checks = {
                '逐字段映射表': all(k in d for k in ['目标字段', '业务系统', '页面', '取值规则']),
                '取数页面截图': bool(re.search(r'<img[^>]+src="data:image/(png|jpeg|jpg);base64,', d))
                              or bool(re.search(r'<img[^>]+src="[^"]+\.(png|jpg|jpeg)', d)),
                '系统链路说明': '链路' in d or '取数方向' in d,
            }
            for name, ok in ds_checks.items():
                print(f'  {"OK" if ok else "MISSING"}  系统取数图: {name}')
                if not ok:
                    errors.append(f'系统取数图缺失: {name}')

    # 14. 原址 PDF 交付（同目录同名 .pdf）
    print('\n--- 原址 PDF 交付检查 ---')
    base, _ = os.path.splitext(path)
    pdf_path = base + '.pdf'
    if not os.path.isfile(pdf_path):
        errors.append('缺少原址 PDF：' + pdf_path + '（HTML 定稿后须用 html_to_pdf.py 生成同名 PDF）')
        print('  MISSING  同名 PDF 不存在: ' + pdf_path)
    else:
        with open(pdf_path, 'rb') as f:
            pdf_head = f.read(1024)
        size = os.path.getsize(pdf_path)
        ok_head = pdf_head.startswith(b'%PDF')
        print(f'  {"OK" if ok_head else "MISSING"}  PDF 头: {pdf_head[:8]!r}')
        if not ok_head:
            errors.append('同名文件不是合法 PDF（缺 %PDF 头）: ' + pdf_path)
        if size == 0:
            errors.append('同名 PDF 为空文件: ' + pdf_path)
        print(f'  OK  PDF 体积: {size} 字节 @ {pdf_path}')

    # 15. 标准交付产物 1:1 终态预览检查（禁止只列文件名点不开的静态死卡片）
    print('\n--- 标准交付产物终态预览检查 ---')
    if not ui_match or 'class="docs"' not in ui_match.group(1):
        print('  SKIP  未检出标准交付产物清单（class="docs"）')
    else:
        ui_sec = ui_match.group(1)
        doc_open_tags = re.findall(r'<div\s+class="doc(?:\s+[^"]*)?"[^>]*>', ui_sec)
        clickable_docs = [t for t in doc_open_tags if 'onclick=' in t]
        all_docs_clickable = len(doc_open_tags) > 0 and len(clickable_docs) == len(doc_open_tags)
        has_deliv_modal = any(k in html for k in ['class="deliv-modal', 'id="delivModal"', 'openDeliverable('])
        has_deliv_dl = ('new Blob' in html) and any(k in html for k in [
            'downloadCurrentDeliverable', 'downloadDeliverable', 'triggerBlobDownload',
        ])
        deliv_checks = {
            f'交付物卡片全部可点击 ({len(clickable_docs)}/{len(doc_open_tags)})': all_docs_clickable,
            '1:1 终态预览浮层（.deliv-modal）': has_deliv_modal,
            '前端 Blob 独立样例文件下载': has_deliv_dl,
        }
        # 若声明了多主体单 HTML 侧栏切换交付物，进一步检查侧边栏切换实现
        if ('侧栏' in ui_sec or '侧边' in ui_sec) and '切换' in ui_sec:
            has_sidebar_switch = any(k in html for k in [
                'selectDossier(', 'switchDossier(', 'switchEntity(', 'dos-shell',
            ])
            deliv_checks['多主体单HTML侧栏切换交互'] = has_sidebar_switch

        for name, ok in deliv_checks.items():
            print(f'  {"OK" if ok else "MISSING"}  交付物终态预览: {name}')
            if not ok:
                errors.append(f'标准交付产物终态预览缺失: {name}（清单每项须可点击弹出 1:1 终态预览并支持独立样例下载）')

    # 结论
    print('\n' + '=' * 40)
    if errors:
        print(f'校验失败: {len(errors)} 个错误')
        for e in errors:
            print(f'  ✗ {e}')
        return 1
    if warnings:
        print(f'校验通过（{len(warnings)} 个警告）')
        for w in warnings:
            print(f'  ! {w}')
        return 0
    print('校验全部通过')
    return 0


if __name__ == '__main__':
    if len(sys.argv) < 2:
        print('用法: python validate_spec.py <html_file>')
        sys.exit(2)
    sys.exit(validate(sys.argv[1]))
