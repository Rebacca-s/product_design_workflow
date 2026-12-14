#!/usr/bin/env python3
"""verify_answer_against_kb.py

验证模型回答中的法律依据，是否确实出现在天枢知识库召回切片中（防幻觉）。

背景：南方电网智能体唯一数据来源是南方电网知识库。模型生成回答后，
用本脚本检查回答中引用的《法规名》、「第X条/款/项」等标识，是否能在
知识库召回切片里找到对应原文。找不到的引用 = 疑似编造，必须剔除。

用法：
  python3 verify_answer_against_kb.py \
      --answer "回答文本" \
      --chunks "切片1文本" "切片2文本"

  --answer 和 --chunks 均支持两种形式：
    - 直接传文本字符串；
    - 传 @文件路径（读取该文件内容，如 --answer @answer.txt --chunks @chunk1.txt @chunk2.txt）。

返回码：
  0 = 所有引用都在切片中找到（PASS，可输出）
  1 = 存在切片中找不到的引用（FAIL，疑似编造，应剔除后重新校验）
  2 = 回答中无任何可验证的法条引用（NO_CITATIONS）

边界说明：本脚本做的是字符串级匹配，能拦截「编造的法规名/条款号」，
但无法判断「引用的语义是否正确」。语义正确性仍需人工/模型复核。

天枢平台接入说明：
  本脚本需「知识库召回切片」作为输入。若天枢「脚本技能」能接收知识检索
  节点返回的切片作为参数，则可作为运行时校验；若不能，则作为离线审计工具，
  由人工在输出前运行校验。具体以平台实际能力为准。
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

# 中文法律引用模式
CITATION_PATTERNS = [
    r"《[^》\n]{1,40}》",                      # 《XX法》《XX条例》《XX办法》
    r"第[一二三四五六七八九十百千万0-9]{1,6}条",   # 第X条
    r"第[一二三四五六七八九十百千万0-9]{1,6}款",   # 第X款
    r"第[一二三四五六七八九十百千万0-9]{1,6}项",   # 第X项
    r"第[一二三四五六七八九十百千万0-9]{1,6}章",   # 第X章
]


def load_arg(value: str) -> str:
    """支持 @文件路径 或直接文本。"""
    if value.startswith("@"):
        return Path(value[1:]).read_text(encoding="utf-8")
    return value


def normalize(s: str) -> str:
    """去掉空白，匹配时忽略换行/空格差异。"""
    return re.sub(r"\s+", "", s)


def extract_citations(text: str) -> set[str]:
    cites: set[str] = set()
    for pat in CITATION_PATTERNS:
        cites.update(re.findall(pat, text))
    return cites


def main() -> int:
    ap = argparse.ArgumentParser(description="验证回答引用是否在知识库切片中")
    ap.add_argument("--answer", required=True, help="回答文本，或 @文件路径")
    ap.add_argument("--chunks", nargs="+", required=True,
                    help="知识库召回切片（可多个），每个为文本或 @文件路径")
    args = ap.parse_args()

    answer = load_arg(args.answer)
    chunks_text = normalize("".join(load_arg(c) for c in args.chunks))

    cites = extract_citations(answer)
    if not cites:
        print("[NO_CITATIONS] 回答中未发现可验证的法条引用，跳过验证")
        return 2

    missing = [c for c in sorted(cites) if normalize(c) not in chunks_text]

    if missing:
        print("[FAIL] 以下引用未在知识库切片中找到，疑似编造，请剔除后再输出：")
        for c in missing:
            print(f"    - {c}")
        return 1

    print(f"[PASS] 共 {len(cites)} 处引用，全部能在知识库切片中找到依据")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
