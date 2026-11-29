#!/usr/bin/env python3
"""時綴りの鞄 — リポジトリに本物の記録が入っていないかを確かめる（仕様書 8章）

使い方（リポジトリの一番上のフォルダで）:
    python3 tools/check_records.py

git に登録されているファイル（コミットされる中身）を調べる。
- Markdown は README.md・VERIFICATION.md・AGENTS.md・CLAUDE.md・test/fixtures の中だけ。fixtures の題名は【テスト】で始まること
- 画像は icons と test/fixtures の中だけ
- 見本データ（sample-data.js）の題名は、すべて【見本】で始まること
"""
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IMAGE_EXT = {'.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'}


def tracked_files():
    out = subprocess.run(['git', 'ls-files', '-z'], cwd=ROOT, capture_output=True, check=True).stdout
    return [p for p in out.decode('utf-8').split('\0') if p]


def main() -> int:
    problems = []
    files = tracked_files()
    for f in files:
        p = Path(f)
        suffix = p.suffix.lower()
        if suffix in {'.md', '.markdown', '.txt'}:
            if f in {'README.md', 'VERIFICATION.md', 'AGENTS.md', 'CLAUDE.md', 'fonts/OFL.txt'}:
                continue
            if not f.startswith('test/fixtures/'):
                problems.append(f'{f}: test/fixtures の外に Markdown があります')
                continue
            text = (ROOT / f).read_text(encoding='utf-8')
            m = re.search(r'^title:\s*["\'\[]?(.*)$', text, re.M) or re.search(r'^#\s+(.*)$', text, re.M)
            if not m or not m.group(1).strip().startswith('【テスト】'):
                problems.append(f'{f}: テスト用の印（題名の【テスト】）がありません')
        elif suffix in IMAGE_EXT:
            if not (f.startswith('icons/') or f.startswith('test/fixtures/')):
                problems.append(f'{f}: icons・test/fixtures の外に画像があります')

    sample = (ROOT / 'sample-data.js').read_text(encoding='utf-8')
    titles = [x.strip('"\'') for x in re.findall(r'^title:\s*(.*)$', sample, re.M)]
    if not titles:
        problems.append('sample-data.js: 見本の題名が見つかりません')
    for t in titles:
        if not t.startswith('【見本】'):
            problems.append(f'sample-data.js: 【見本】で始まらない題名があります: {t}')

    print(f'調べたファイル: {len(files)}件')
    if problems:
        print('確認が必要です:')
        for p in problems:
            print('  - ' + p)
        return 1
    print('OK: 本物の記録らしいファイルは入っていません。')
    return 0


if __name__ == '__main__':
    sys.exit(main())
