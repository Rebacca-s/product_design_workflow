#!/usr/bin/env python3
"""Derive task JSON and a UI-neutral JSON mindmap from canonical minutes."""
import argparse
import json
from pathlib import Path
import re

SECTIONS = ['📋 基本信息', '📝 内容纪要', '✅ 待办事项', '📌 AI 闪记']
TASK = re.compile(r'^- \[ \] (.+?) - 负责人：(.+?)，截止时间：(.+)$')
FLASH = re.compile(r'^- \*\*(.+?)\*\*：(.+)（提出人：(.+?)，时间：(.+?)）$')
EMPTY = {'无', '暂无', '无（无相关依据）', '无相关依据', '暂无待办', '暂无闪记'}


def plain(text):
    return text.replace('**', '')


def preview(text):
    return text if len(text) <= 32 else text[:32] + '…'


def derive(source):
    lines = source.splitlines()
    headings = [line[3:].strip() for line in lines if line.startswith('## ')]
    if (headings[:2] != SECTIONS[:2] or len(headings) != len(set(headings))
            or any(h not in SECTIONS for h in headings)
            or headings != sorted(headings, key=SECTIONS.index)):
        raise ValueError('需基本信息、内容纪要，随后可选待办事项和 AI 闪记，按规范顺序输出')
    titles = [line[2:].strip() for line in lines if line.startswith('# ')]
    if len(titles) != 1 or not titles[0]:
        raise ValueError('需且仅需一个会议主题 H1')
    counter = 0

    def node(kind, text, content=None):
        nonlocal counter
        item = {'id': f'n{counter}', 'type': kind, 'text': text,
                'content': text if content is None else content, 'children': []}
        counter += 1
        return item

    root = node('root', titles[0])
    tree = {'schema_version': '1.0', 'root': root}
    tasks = []
    sections = {}
    current = None
    topic = None
    subtopic = None
    metadata = {}
    for raw in lines:
        line = raw.strip()
        if not line or line.startswith('# '):
            continue
        if line.startswith('## '):
            current = line[3:]
            section = node('section', current.split(' ', 1)[1])
            root['children'].append(section)
            sections[current] = section
            topic = subtopic = None
            continue
        if current is None:
            raise ValueError('正文出现在模块之外')
        if line.startswith('>'):
            raise ValueError('不输出引用式说明或功能前言，请保留实际会议条目')
        section = sections[current]
        if line.startswith('### '):
            if current != SECTIONS[1] or not line[4:].strip():
                raise ValueError('仅内容纪要允许非空 H3')
            topic = node('topic', line[4:])
            section['children'].append(topic)
            subtopic = None
            continue
        if line.startswith('#### '):
            if current != SECTIONS[1] or topic is None or not line[5:].strip():
                raise ValueError('H4 缺少所属议题或标题为空')
            subtopic = node('subtopic', line[5:])
            topic['children'].append(subtopic)
            continue
        if line.startswith('#'):
            raise ValueError('不支持 H5 或更深层级')
        if current in SECTIONS[2:] and line in EMPTY:
            raise ValueError('无内容时省略整个可选模块，不输出占位')
        content = plain(re.sub(r'^- ', '', line))
        if current == SECTIONS[2]:
            match = TASK.fullmatch(line)
            if not match or not all(s.strip() for s in match.groups()):
                raise ValueError('待办须包含非空事项、负责人、截止时间')
            action, assignee, due = [s.strip() for s in match.groups()]
            tasks.append({'待办事项': action, '负责人': assignee, '截止时间': due})
            item = node('task', preview(action), content[4:])
            item['data'] = {'task_index': len(tasks), 'assignee': assignee, 'due_date': due}
            section['children'].append(item)
        elif current == SECTIONS[3]:
            match = FLASH.fullmatch(line)
            if not match or not all(s.strip() for s in match.groups()):
                raise ValueError('闪记直接列实际条目，需要点名、内容、提出人和时间；不含说明前言')
            section['children'].append(node('flash', preview(match[1]), content))
        elif current == SECTIONS[0]:
            match = re.fullmatch(r'- \*\*(时间|地点|人员)\*\*：(.+)', line)
            if match:
                key, value = match.groups()
                if key in metadata:
                    raise ValueError('基本信息字段重复')
                if key in ('时间', '地点') and (not value.strip() or value.strip().startswith('待定')):
                    raise ValueError('时间和地点未知时显示无')
                metadata[key] = value.strip()
                section['children'].append(node('metadata', preview(content), content))
            else:
                section['children'].append(node('paragraph', preview(content), content))
        else:
            parent = subtopic if subtopic is not None else topic
            if parent is None:
                parent = section
            bold = re.match(r'^- \*\*(.+?)\*\*：', line)
            kind = 'point' if line.startswith('- ') else 'paragraph'
            parent['children'].append(node(kind, preview(bold[1] if bold else content), content))
    if not {'时间', '地点', '人员'}.issubset(metadata):
        raise ValueError('基本信息需包含时间、地点、人员字段')
    if any(not section['children'] for section in sections.values()):
        raise ValueError('不允许空模块；空待办/闪记须连同标题省略')
    return tasks, tree


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('minutes', type=Path)
    parser.add_argument('--out-dir', required=True, type=Path)
    parser.add_argument('--overwrite', action='store_true')
    args = parser.parse_args()
    try:
        tasks, tree = derive(args.minutes.read_text(encoding='utf-8'))
        targets = [args.out_dir / '待办事项.json', args.out_dir / '思维导图.json']
        if args.minutes.resolve() in [p.resolve() for p in targets]:
            raise ValueError('输出路径不能覆盖输入')
        if not args.overwrite and any(p.exists() for p in targets):
            raise ValueError('输出已存在；需重新派生请显式使用 --overwrite')
        args.out_dir.mkdir(parents=True, exist_ok=True)
        for target, data in zip(targets, (tasks, tree)):
            target.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        print(f'已派生 {len(tasks)} 项待办及树形 JSON；内容真实性仍需对照原文审阅。')
    except (ValueError, OSError) as exc:
        parser.exit(1, f'错误：{exc}\n')


if __name__ == '__main__':
    main()
