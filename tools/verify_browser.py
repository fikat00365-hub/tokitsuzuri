#!/usr/bin/env python3
"""時綴りの鞄 — ブラウザでの検証（仕様書 8章）

使い方:
    python3 tools/verify_browser.py BASE_URL [SHOT_DIR]
    例) python3 tools/verify_browser.py http://127.0.0.1:8765/tokitsuzuri/ /tmp/shots

Playwright（Chrome）で次を確かめ、結果を表示する。スクリーンショットは SHOT_DIR に保存する。
- ダミーデータで、一覧・本文・挿絵がスマホと PC で表示できる
- 同じファイル名で取り込み直すと、重複せず上書きされる
- 機内モード（オフライン）でも開けて、読める
- 通信ログに、外部への送信・読み込みがない
- <script> や外部画像を入れたテストファイルで、実行も読み込みもされない
- 1件消す・全部消すが働く
"""
import sys
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8765/tokitsuzuri/'
SHOTS = Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/tokitsuzuri-shots')
SHOTS.mkdir(parents=True, exist_ok=True)
FIX = Path(__file__).resolve().parent.parent / 'test' / 'fixtures'
ORIGIN = '{0.scheme}://{0.netloc}'.format(urlparse(BASE))
SCOPE = BASE

results = []
requests = []
dialogs = []
console_errors = []


def check(name, ok, detail=''):
    results.append((name, bool(ok), detail))
    print(('OK  ' if ok else 'NG  ') + name + (f'  [{detail}]' if detail else ''))


def watch(ctx, label):
    def on_request(req):
        requests.append((label, req.url, req.resource_type))
    ctx.on('request', on_request)


def watch_page(page, label):
    page.on('dialog', lambda d: (dialogs.append((label, d.message)), d.dismiss()))
    page.on('console', lambda m: console_errors.append((label, m.text)) if m.type == 'error' else None)
    page.on('pageerror', lambda e: console_errors.append((label, str(e))))


def rows(page):
    return page.locator('.row').count()


def wait_sw(page):
    page.evaluate('navigator.serviceWorker.ready.then(() => true)')
    # 制御下に入るまで待つ（初回は clients.claim で切り替わる）
    page.wait_for_function('() => navigator.serviceWorker.controller !== null', timeout=10000)


with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome')

    # ---------- スマホ ----------
    mobile = browser.new_context(
        viewport={'width': 412, 'height': 915},
        device_scale_factor=2.625,
        is_mobile=True,
        has_touch=True,
        locale='ja-JP',
        service_workers='allow',
    )
    watch(mobile, 'mobile')
    page = mobile.new_page()
    watch_page(page, 'mobile')
    page.goto(BASE)
    page.wait_for_selector('.empty')
    check('スマホ: 初回は「まだ日誌がありません」と案内が出る', page.locator('.empty-title').inner_text() == 'まだ日誌がありません')
    page.screenshot(path=str(SHOTS / 'm01_empty.png'))

    page.get_by_role('button', name='見本（ダミー）を入れる').click()
    page.wait_for_selector('.row')
    check('スマホ: 見本を入れると一覧に5件並ぶ', rows(page) == 5, f'{rows(page)}件')
    first_title = page.locator('.row-title').first.inner_text()
    check('スマホ: 新しい順（先頭が 11/29 の業務日誌）', '霜月第四週' in first_title, first_title)
    check('スマホ: 月ごとの見出しが出る', page.locator('.month-label').all_inner_texts() == ['2026年11月', '2026年10月'])
    page.screenshot(path=str(SHOTS / 'm02_list.png'), full_page=True)

    page.get_by_role('button', name='業務日誌', exact=True).click()
    check('スマホ: 絞り込み「業務日誌」で2件', rows(page) == 2, f'{rows(page)}件')
    page.get_by_role('button', name='私的な日記', exact=True).click()
    check('スマホ: 絞り込み「私的な日記」で3件', rows(page) == 3, f'{rows(page)}件')
    page.screenshot(path=str(SHOTS / 'm03_filter_diary.png'))
    page.get_by_role('button', name='すべて', exact=True).click()
    check('スマホ: 絞り込み「すべて」で5件', rows(page) == 5)

    page.locator('.row').first.click()
    page.wait_for_selector('.page')
    img = page.locator('.prose .illust img').first
    img.wait_for()
    page.wait_for_function('() => { const i = document.querySelector(".prose .illust img"); return i && i.complete && i.naturalWidth > 0; }')
    box = img.bounding_box()
    check('スマホ: 本文の挿絵が表示される', box is not None and box['height'] > 100)
    check('スマホ: 挿絵が画面の幅いっぱい', box is not None and abs(box['width'] - 412) <= 1, f"幅 {box['width'] if box else '?'}")
    check('スマホ: 業務日誌の末尾に「元にした記録」が出る', page.locator('.sources h2').inner_text() == '元にした記録')
    fs = page.evaluate('getComputedStyle(document.querySelector(".prose p")).fontSize')
    lh = page.evaluate('getComputedStyle(document.querySelector(".prose p")).lineHeight')
    check('スマホ: 本文の文字は18px・行間2倍', fs == '18px' and lh == '36px', f'{fs} / {lh}')
    page.screenshot(path=str(SHOTS / 'm04_entry_work.png'), full_page=True)

    page.go_back()
    page.wait_for_selector('.row')
    page.locator('.row').nth(1).click()
    page.wait_for_selector('.page.kind-diary')
    page.wait_for_function('() => { const i = document.querySelector(".prose .illust img"); return i && i.complete && i.naturalWidth > 0; }')
    check('スマホ: 私的な日記は柔らかな見た目（kind-diary）', page.locator('.page.kind-diary').count() == 1)
    check('スマホ: 私的な日記には「元にした記録」が出ない', page.locator('.sources').count() == 0)
    page.screenshot(path=str(SHOTS / 'm05_entry_diary.png'), full_page=True)

    # 取り込み
    page.goto(BASE + '#/import')
    page.wait_for_selector('.sheet-title')
    page.screenshot(path=str(SHOTS / 'm06_import.png'), full_page=True)
    files = [str(x) for x in sorted(FIX.iterdir()) if x.is_file()]
    page.set_input_files('#file-input', files)
    page.wait_for_selector('.result-main')
    msg = page.locator('.result-main').inner_text()
    check('取り込み: 件数が表示される（日誌・日記4件、挿絵1枚）', '日誌・日記 4件' in msg and '挿絵 1枚' in msg, msg)
    skipped = page.locator('.result-sub').first.inner_text()
    check('取り込み: 対象外のファイル（.pdf）は取り込まない', 'skip-me.pdf' in skipped, skipped)
    count_before = page.locator('.manage-row').count()
    check('取り込み: 端末の記録が9件になる', count_before == 9, f'{count_before}件')
    page.screenshot(path=str(SHOTS / 'm07_import_done.png'), full_page=True)

    page.set_input_files('#file-input', [str(FIX / 'overwrite' / '2026-01-01_業務日誌.md')])
    page.wait_for_function('() => { const r = document.querySelector(".result-main"); return r && r.textContent.includes("上書き"); }')
    msg2 = page.locator('.result-main').inner_text()
    count_after = page.locator('.manage-row').count()
    check('上書き: 同じファイル名で取り込み直すと「上書き 1件」', 'うち上書き 1件' in msg2, msg2)
    check('上書き: 件数が増えない（重複しない）', count_after == count_before, f'{count_before} → {count_after}')
    check('上書き: 題名が訂正版に置き換わる', page.locator('.manage-title', has_text='訂正版の業務日誌').count() == 1)

    # もう一度、安全確認用のファイルを取り込んで中身を確かめる
    page.set_input_files('#file-input', [str(FIX / '2026-01-01_業務日誌.md')])
    page.wait_for_selector('.result-main')
    page.goto(BASE + '#/read/' + '2026-01-01_%E6%A5%AD%E5%8B%99%E6%97%A5%E8%AA%8C.md')
    page.wait_for_selector('.page')
    page.wait_for_timeout(500)
    xss = page.evaluate('window.__xss')
    check('安全: <script> などが実行されない', xss is None and not dialogs, f'__xss={xss} dialogs={dialogs}')
    tags = page.evaluate('''() => ({
        script: document.querySelectorAll('#view script').length,
        iframe: document.querySelectorAll('#view iframe').length,
        a: document.querySelectorAll('#view a[href^="http"], #view a[href^="javascript"]').length,
        extimg: [...document.querySelectorAll('#view img')].filter(i => !i.src.startsWith('blob:')).length,
    })''')
    check('安全: 本文に script・iframe・外部リンク・外部画像の要素が作られない', all(v == 0 for v in tags.values()), str(tags))
    text = page.locator('.prose').inner_text()
    check('安全: HTML は文字として表示される', '<script>' in text and '<iframe' in text, '')
    check('安全: 外部画像は「読み込みません」と表示', page.locator('.illust-note', has_text='外部の画像は読み込みません').count() == 3)
    check('安全: 題名の <b> は文字のまま', '<b>' in page.locator('.page-title').inner_text())
    check('読み取り: _ を含むファイル名が崩れない', '2026-01-01_業務日誌_01.png は崩れない' in text)
    check('読み取り: frontmatter の注記（# 以降）は表示されない', 'この注記' not in page.locator('.sources').inner_text())
    page.screenshot(path=str(SHOTS / 'm08_entry_safety.png'), full_page=True)

    page.goto(BASE)
    page.wait_for_selector('.row')
    kinds = page.locator('.row-kind').all_inner_texts()
    check('将来の種類: 「学習ノート（創作）」も一覧に出る', any('学習ノート（創作）' in k for k in kinds))
    check('壊れた項目: 「日付なし」に入って一覧に出る', '日付なし' in page.locator('.month-label').all_inner_texts())
    page.locator('.row-title', has_text='frontmatter のない日記').click()
    page.wait_for_selector('.page.kind-diary')
    page.wait_for_function('() => { const i = document.querySelector(".prose .illust img"); return i && i.complete && i.naturalWidth > 0; }')
    check('frontmatter なし: 本文と PNG の挿絵が読める（種類はファイル名から）', True)

    # オフライン（機内モード）
    page.goto(BASE)
    wait_sw(page)
    page.reload()
    page.wait_for_selector('.row')
    mobile.set_offline(True)
    page.reload()
    page.wait_for_selector('.row', timeout=10000)
    check('オフライン: 開けて一覧が出る', rows(page) >= 9, f'{rows(page)}件')
    page.locator('.row').filter(has_text='霜月第四週').click()
    page.wait_for_selector('.page')
    page.wait_for_function('() => { const i = document.querySelector(".prose .illust img"); return i && i.complete && i.naturalWidth > 0; }')
    check('オフライン: 本文と挿絵が読める', True)
    page.screenshot(path=str(SHOTS / 'm09_offline_entry.png'))
    mobile.set_offline(False)

    # 1件消す・全部消す
    page.goto(BASE + '#/import')
    page.wait_for_selector('.manage-row')
    n0 = page.locator('.manage-row').count()
    row = page.locator('.manage-row', has_text='壊れた')
    row.get_by_role('button', name='消す').click()
    page.locator('.manage-row', has_text='壊れた').get_by_role('button', name='消す', exact=True).click()
    page.wait_for_function(f'() => document.querySelectorAll(".manage-row").length === {n0 - 1}')
    check('消す: 1件消せる', page.locator('.manage-row').count() == n0 - 1)
    page.get_by_role('button', name='全部消す').click()
    page.screenshot(path=str(SHOTS / 'm10_confirm_all.png'))
    page.get_by_role('button', name='全部消す').click()
    page.wait_for_function('() => document.querySelectorAll(".manage-row").length === 0')
    check('消す: 全部消せる', page.locator('.manage-count').inner_text() == '日誌・日記 0件／挿絵 0枚')
    mobile.close()

    # ---------- PC ----------
    for label, vp in [('pc', {'width': 1280, 'height': 860}), ('fold', {'width': 884, 'height': 1104})]:
        ctx = browser.new_context(viewport=vp, locale='ja-JP', service_workers='allow')
        watch(ctx, label)
        pg = ctx.new_page()
        watch_page(pg, label)
        pg.goto(BASE)
        pg.get_by_role('button', name='見本（ダミー）を入れる').click()
        pg.wait_for_selector('.row')
        check(f'{label}: 一覧が出る', rows(pg) == 5)
        pg.screenshot(path=str(SHOTS / f'{label}01_list.png'), full_page=True)
        pg.locator('.row').first.click()
        pg.wait_for_function('() => { const i = document.querySelector(".prose .illust img"); return i && i.complete && i.naturalWidth > 0; }')
        page_box = pg.locator('.page').bounding_box()
        img_box = pg.locator('.prose .illust img').first.bounding_box()
        check(f'{label}: 本文と挿絵が出る（挿絵は頁の幅いっぱい）', abs(img_box['width'] - (page_box['width'] - 2)) <= 1, f"挿絵 {img_box['width']} / 頁 {page_box['width']}")
        pg.screenshot(path=str(SHOTS / f'{label}02_entry_work.png'), full_page=True)
        pg.go_back()
        pg.locator('.row').nth(1).click()
        pg.wait_for_function('() => { const i = document.querySelector(".prose .illust img"); return i && i.complete && i.naturalWidth > 0; }')
        pg.screenshot(path=str(SHOTS / f'{label}03_entry_diary.png'), full_page=True)
        ctx.close()

    browser.close()

# ---------- 通信ログ ----------
outside = [r for r in requests if not (r[1].startswith(SCOPE) or r[1].startswith('blob:') or r[1].startswith('data:'))]
check('通信: 読み込みはすべてこのアプリの範囲の中（外部への通信なし）', not outside, str(outside[:5]))
kinds = sorted({r[2] for r in requests})
check('通信: 記録を外へ送る種類の通信（fetch/xhr/beacon/websocket）がない',
      not [r for r in requests if r[2] in ('fetch', 'xhr', 'ping', 'websocket', 'eventsource') and not r[1].startswith(SCOPE)],
      ', '.join(kinds))
check('コンソールにエラーが出ない', not console_errors, str(console_errors[:5]))

print()
print(f'通信の件数: {len(requests)}（種類: {", ".join(kinds)}）')
ng = [r for r in results if not r[1]]
print(f'結果: {len(results) - len(ng)} / {len(results)} 件 OK')
sys.exit(1 if ng else 0)
