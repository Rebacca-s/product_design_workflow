#!/usr/bin/env python3
"""Derive local task JSON and Mermaid from the canonical minutes; no API calls."""
import argparse
import json
from pathlib import Path
import re

SECTIONS = ['📋 基本信息', '📝 内容纪要', '✅ 待办事项', '📌 AI 闪记']
TASK = re.compile(r'^- \[ \] (.+?) - 负责人：(.+?)，截止时间：(.+)$')


def derive(source):
    lines = source.splitlines()
    headings = [x[3:].strip() for x in lines if x.startswith('## ')]
    if headings != SECTIONS:
        raise ValueError('纪要必须依次包含四个规范 H2 模块')
    title = next((x[2:].strip() for x in lines if x.startswith('# ')), '会议纪要')
    nodes = [(0, title)]
    tasks = []
    section = None
    empty_tasks = False
    seen_content = set()
    depth = 1
    for line in lines:
        line = line.strip()
        if not line or line.startswith('# ') or line.startswith('>'):
            continue
        if line.startswith('## '):
            section = line[3:]
            depth = 1
            nodes.append((1, section.split(' ', 1)[1]))
            continue
        if section is None:
            raise ValueError('正文出现在四模块之外')
        seen_content.add(section)
        if line.startswith('### '):
            if section != SECTIONS[1]:
                raise ValueError('仅内容纪要允许 H3/H4')
            depth = 2
            nodes.append((depth, line[4:]))
            continue
        if line.startswith('#### '):
            if section != SECTIONS[1] or depth < 2:
                raise ValueError('H4 缺少所属议题')
            depth = 3
            nodes.append((depth, line[5:]))
            continue
        if line.startswith('#'):
            raise ValueError('不支持 H5 或更深层级')
        if section == SECTIONS[2]:
            if line in ('无', '无（无相关依据）'):
                if tasks:
                    raise ValueError('待办与“无”冲突')
                empty_tasks = True
            else:
                if empty_tasks:
                    raise ValueError('待办与“无”冲突')
                match = TASK.fullmatch(line)
                if not match:
                    raise ValueError('待办格式错误：' + line)
                fields = [x.strip() for x in match.groups()]
                if not all(fields):
                    raise ValueError('待办字段为空，请明确填待定')
                tasks.append(dict(zip(('待办事项', '负责人', '截止时间'), fields)))
        label = re.sub(r'^- (?:\[ \] )?', '', line).replace('**', '')
        nodes.append((depth + 1, label))
    if set(SECTIONS) != seen_content:
        raise ValueError('模块内容为空，请明确填写无相关依据或已知内容')
    # Quoted labels plus numeric HTML entities avoid Mermaid syntax injection.
    diagram = ['```mermaid', 'mindmap']
    for i, (level, label) in enumerate(nodes):
        escaped = ''.join(f'&#{ord(c)};' if c in '&<>"[](){}' else c for c in label)
        diagram.append('  ' * (level + 1) + f'n{i}["{escaped}"]')
    diagram.append('```')
    return tasks, '\n'.join(diagram) + '\n'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('minutes', type=Path)
    parser.add_argument('--out-dir', required=True, type=Path)
    parser.add_argument('--overwrite', action='store_true')
    args = parser.parse_args()
    try:
        tasks, diagram = derive(args.minutes.read_text(encoding='utf-8'))
        targets = [args.out_dir / '待办事项.json', args.out_dir / '思维导图.md']
        if args.minutes.resolve() in [p.resolve() for p in targets]:
            raise ValueError('输出路径不能覆盖输入')
        if not args.overwrite and any(p.exists() for p in targets):
            raise ValueError('输出已存在；需重新派生请显式使用 --overwrite')
        args.out_dir.mkdir(parents=True, exist_ok=True)
        targets[0].write_text(json.dumps(tasks, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        targets[1].write_text(diagram, encoding='utf-8')
        print(f'已派生 {len(tasks)} 项待办及思维导图；内容真实性仍需对照原文审阅。')
    except (ValueError, OSError) as exc:
        parser.exit(1, f'错误：{exc}\n')


if __name__ == '__main__':
    main()
