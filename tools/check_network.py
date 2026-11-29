#!/usr/bin/env python3
"""時綴りの鞄 — 通信の処理が増えていないかを確かめる（仕様書 7章-8）

使い方（リポジトリの一番上のフォルダで）:
    python3 tools/check_network.py           # 確かめる。基準より増えていたら失敗（終了コード 1）
    python3 tools/check_network.py --update  # いまの数を基準として保存する（増やすと決めたときだけ）

画面のコード（一番上のフォルダの .js / .html / .css / .webmanifest）を読み、
通信につながる書き方の数を数えて、tools/network-baseline.json の基準と比べる。
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASELINE = ROOT / 'tools' / 'network-baseline.json'

# 通信につながる書き方
PATTERNS = {
    'fetch': r'\bfetch\s*\(',
    'XMLHttpRequest': r'XMLHttpRequest',
    'sendBeacon': r'sendBeacon',
    'WebSocket': r'WebSocket',
    'EventSource': r'EventSource',
    'RTCPeerConnection': r'RTCPeerConnection',
    'importScripts': r'importScripts',
    'dynamic import()': r'\bimport\s*\(',
    'Worker': r'new\s+(Shared)?Worker\s*\(',
    'cache.add/addAll': r'\.addAll?\s*\(',
    'serviceWorker.register': r'serviceWorker\s*\.\s*register',
    'window.open': r'window\s*\.\s*open\s*\(',
    'url()': r'url\s*\(',
    'http(s) URL': r'https?://(?!www\.w3\.org/2000/svg)',
    'html src/href': r'\b(src|href)\s*=\s*["\'](?!#)',
}

TARGET_SUFFIXES = {'.js', '.html', '.css', '.webmanifest'}


def strip_comments(text: str, suffix: str) -> str:
    """説明のための注釈（コメント）は数えない"""
    if suffix in {'.js', '.css'}:
        text = re.sub(r'/\*[\s\S]*?\*/', '', text)
    if suffix == '.js':
        text = re.sub(r'^\s*//.*$', '', text, flags=re.M)
    if suffix == '.html':
        text = re.sub(r'<!--[\s\S]*?-->', '', text)
    return text


def count() -> dict:
    result = {}
    for path in sorted(ROOT.iterdir()):
        if not path.is_file() or path.suffix not in TARGET_SUFFIXES:
            continue
        text = strip_comments(path.read_text(encoding='utf-8'), path.suffix)
        counts = {name: len(re.findall(rx, text)) for name, rx in PATTERNS.items()}
        result[path.name] = {k: v for k, v in counts.items() if v}
    return result


def main() -> int:
    now = count()
    if '--update' in sys.argv:
        BASELINE.write_text(json.dumps(now, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        print(f'基準を保存しました: {BASELINE.relative_to(ROOT)}')
        return 0

    base = json.loads(BASELINE.read_text(encoding='utf-8'))
    problems = []
    for file, counts in now.items():
        if file not in base:
            if counts:
                problems.append(f'{file}: 基準にないファイルに通信の書き方があります {counts}')
            continue
        for name, n in counts.items():
            b = base[file].get(name, 0)
            if n > b:
                problems.append(f'{file}: {name} が {b} → {n} に増えています')

    print('いまの数:')
    for file, counts in now.items():
        print(f'  {file}: {counts or "なし"}')
    if problems:
        print('\n確認が必要です:')
        for p in problems:
            print('  - ' + p)
        return 1
    print('\nOK: 通信の処理は基準より増えていません。')
    return 0


if __name__ == '__main__':
    sys.exit(main())
