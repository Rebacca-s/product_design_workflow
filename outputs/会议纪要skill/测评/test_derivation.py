"""Behavioral regression tests for the JSON output contract."""
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / 'meeting-minutes/scripts/derive_outputs.py'
spec = importlib.util.spec_from_file_location('derive_outputs', SCRIPT)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


def document(task=None, flash=None, detail='- **状态**：测试完成'):
    text = f'''# 测试会议
## 📋 基本信息
- **时间**：无
- **地点**：无
- **人员**：Speaker 1、Speaker 2

讨论测试安排。
## 📝 内容纪要
### 测试
#### 结果
{detail}
'''
    if task is not None:
        text += '\n## ✅ 待办事项\n' + task + '\n'
    if flash is not None:
        text += '\n## 📌 AI 闪记\n' + flash + '\n'
    return text


TASK = '- [ ] 提交报告 - 负责人：Speaker 2，截止时间：本周五前'
FLASH = '- **兼容问题**：仍未解决。（提出人：Speaker 1，时间：00:00:15）'


def walk(node):
    yield node
    for child in node['children']:
        yield from walk(child)


class DerivationTests(unittest.TestCase):
    def test_task_fields_order_and_node_data(self):
        tasks, tree = module.derive(document(TASK + '\n- [ ] 归档 - 负责人：待定，截止时间：待定'))
        self.assertEqual(tasks, [
            {'待办事项': '提交报告', '负责人': 'Speaker 2', '截止时间': '本周五前'},
            {'待办事项': '归档', '负责人': '待定', '截止时间': '待定'},
        ])
        leaves = [n for n in walk(tree['root']) if n['type'] == 'task']
        self.assertEqual(leaves[0]['content'], '提交报告 - 负责人：Speaker 2，截止时间：本周五前')
        self.assertEqual(leaves[0]['data'], {'task_index': 1, 'assignee': 'Speaker 2', 'due_date': '本周五前'})

    def test_optional_sections_all_combinations(self):
        for task, flash in [(None, None), (TASK, None), (None, FLASH), (TASK, FLASH)]:
            with self.subTest(task=task, flash=flash):
                tasks, tree = module.derive(document(task, flash))
                names = [n['text'] for n in tree['root']['children']]
                expected = ['基本信息', '内容纪要']
                if task:
                    expected.append('待办事项')
                if flash:
                    expected.append('AI 闪记')
                self.assertEqual(names, expected)
                self.assertEqual(len(tasks), 1 if task else 0)

    def test_parent_child_hierarchy(self):
        _, tree = module.derive(document())
        content = tree['root']['children'][1]
        topic = content['children'][0]
        subtopic = topic['children'][0]
        point = subtopic['children'][0]
        self.assertEqual((topic['type'], topic['text']), ('topic', '测试'))
        self.assertEqual((subtopic['type'], subtopic['text']), ('subtopic', '结果'))
        self.assertEqual((point['type'], point['text']), ('point', '状态'))

    def test_unknown_time_location_show_no(self):
        _, tree = module.derive(document())
        nodes = tree['root']['children'][0]['children']
        self.assertEqual([n['content'] for n in nodes[:2]], ['时间：无', '地点：无'])
        for old in ['待定', '待定（原文无依据）']:
            with self.subTest(old=old), self.assertRaises(ValueError):
                module.derive(document().replace('**时间**：无', '**时间**：' + old))

    def test_flash_has_only_real_entries(self):
        _, tree = module.derive(document(flash=FLASH))
        node = tree['root']['children'][-1]['children'][0]
        self.assertEqual(node['type'], 'flash')
        self.assertIn('提出人：Speaker 1，时间：00:00:15', node['content'])
        for preface in ['> 自动提炼有依据的重要信息与关键结论。', 'AI 闪记功能自动捕捉重要信息。']:
            with self.subTest(preface=preface), self.assertRaises(ValueError):
                module.derive(document(flash=preface + '\n' + FLASH))

    def test_empty_optional_sections_rejected(self):
        for value in ['', '无', '暂无', '无（无相关依据）']:
            for field in ['task', 'flash']:
                with self.subTest(value=value, field=field), self.assertRaises(ValueError):
                    module.derive(document(**{field: value}))

    def test_json_schema_and_unique_ids(self):
        _, tree = module.derive(document(TASK, FLASH))
        decoded = json.loads(json.dumps(tree, ensure_ascii=False))
        self.assertEqual(decoded['schema_version'], '1.0')
        nodes = list(walk(decoded['root']))
        self.assertEqual(len({n['id'] for n in nodes}), len(nodes))
        for node in nodes:
            self.assertTrue({'id', 'type', 'text', 'content', 'children'} <= node.keys())
            self.assertIsInstance(node['children'], list)
            for key in ['id', 'type', 'text', 'content']:
                self.assertIsInstance(node[key], str)

    def test_short_preview_keeps_full_content(self):
        detail = '一段非常长的事实。' * 30
        _, tree = module.derive(document(detail=detail))
        leaf = list(walk(tree['root']))[-1]
        self.assertLessEqual(len(leaf['text']), 33)
        self.assertEqual(leaf['content'], detail)

    def test_special_characters_roundtrip_as_plain_text(self):
        value = '检查 [A] 与 "B" (待定) <标签> & 路径\\文件'
        _, tree = module.derive(document(detail='- **状态**：' + value))
        decoded = json.loads(json.dumps(tree, ensure_ascii=False))
        leaf = list(walk(decoded['root']))[-1]
        self.assertEqual(leaf['content'], '状态：' + value)

    def test_invalid_sections_and_blank_input(self):
        cases = ['', document().replace('## 📝 内容纪要', '## 其他'),
                 document() + '\n## 📋 基本信息\n重复',
                 document().replace('## 📋 基本信息', '## 📌 AI 闪记')]
        for value in cases:
            with self.subTest(value=value), self.assertRaises(ValueError):
                module.derive(value)

    def test_missing_metadata(self):
        with self.assertRaises(ValueError):
            module.derive(document().replace('- **地点**：无', ''))

    def test_unstructured_tasks_rejected(self):
        for value in ['- 交报告', '- [ ] 交报告 - 负责人：，截止时间：待定', '无\n' + TASK, TASK + '\n无']:
            with self.subTest(value=value), self.assertRaises(ValueError):
                module.derive(document(value))

    def test_subtopic_without_topic_rejected(self):
        with self.assertRaises(ValueError):
            module.derive(document().replace('### 测试\n', ''))

    def test_cli_json_files_and_overwrite_safety(self):
        with tempfile.TemporaryDirectory() as folder:
            folder = Path(folder)
            source = folder / '会议纪要.md'
            source.write_text(document(), encoding='utf-8')
            command = [sys.executable, str(SCRIPT), str(source), '--out-dir', str(folder)]
            first = subprocess.run(command, capture_output=True)
            self.assertEqual(first.returncode, 0, first.stderr)
            target = folder / '待办事项.json'
            self.assertEqual(json.loads(target.read_text()), [])
            self.assertIsInstance(json.loads((folder / '思维导图.json').read_text())['root'], dict)
            self.assertFalse((folder / '思维导图.md').exists())
            target.write_text('保留人工修改', encoding='utf-8')
            second = subprocess.run(command, capture_output=True)
            self.assertNotEqual(second.returncode, 0)
            self.assertEqual(target.read_text(encoding='utf-8'), '保留人工修改')


if __name__ == '__main__':
    unittest.main()
