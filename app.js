// 時綴りの鞄 v0.1 — 画面と保存
//
// 作るのは「取り込み・一覧・本文・本文の中の挿絵」だけ（仕様書 2章）。
// 記録は、この端末のブラウザの保存領域（IndexedDB）にだけ置く。外へは送らない。
// このファイルには、外と通信する処理（fetch・XMLHttpRequest・sendBeacon・WebSocket など）を書かない。

import { parseFrontmatter, renderMarkdown, toText, toList, findImageRefs, refToName } from './md.js';
import { sampleFiles, SAMPLE_PREFIX } from './sample-data.js';

const APP_VERSION = '0.1.0';
const DB_NAME = 'tokitsuzuri';
const DB_VERSION = 1;
const KIND_WORK = '業務日誌';
const KIND_DIARY = '私的な日記';
const MD_EXT = /\.(md|markdown|txt)$/i;
const IMAGE_TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

// ---------------------------------------------------------------
// 保存（IndexedDB）
// ---------------------------------------------------------------

let dbPromise = null;

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('no-indexeddb'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('entries')) db.createObjectStore('entries', { keyPath: 'name' });
        if (!db.objectStoreNames.contains('images')) db.createObjectStore('images', { keyPath: 'name' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function withStore(stores, mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(stores, mode);
    let result;
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
    result = fn(t);
  });
}

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getAll(store) {
  const db = await openDb();
  const t = db.transaction(store, 'readonly');
  return reqToPromise(t.objectStore(store).getAll());
}

async function putMany(store, items) {
  if (items.length === 0) return;
  await withStore([store], 'readwrite', (t) => {
    const s = t.objectStore(store);
    for (const item of items) s.put(item);
  });
}

async function deleteKeys(store, keys) {
  if (keys.length === 0) return;
  await withStore([store], 'readwrite', (t) => {
    const s = t.objectStore(store);
    for (const k of keys) s.delete(k);
  });
}

async function clearAll() {
  await withStore(['entries', 'images'], 'readwrite', (t) => {
    t.objectStore('entries').clear();
    t.objectStore('images').clear();
  });
}

/** 消されにくくするための申請（仕様書 6章） */
async function requestPersist() {
  try {
    if (navigator.storage && navigator.storage.persist) {
      if (!(await navigator.storage.persisted())) await navigator.storage.persist();
    }
  } catch {
    /* 申請できない環境では何もしない */
  }
}

async function persistStatus() {
  try {
    if (navigator.storage && navigator.storage.persisted) {
      return (await navigator.storage.persisted()) ? 'yes' : 'no';
    }
  } catch {
    /* 下へ */
  }
  return 'unknown';
}

// ---------------------------------------------------------------
// 記録の読み取り
// ---------------------------------------------------------------

const state = {
  entries: [],
  images: new Map(), // 名前 → Blob
  urls: new Map(), // 名前 → blob: URL
  filter: 'all',
  listScroll: 0,
  lastView: '',
  result: null, // 取り込みの結果
  confirm: null, // 消す前の確認
  error: null,
};

function kindClass(type) {
  if (type === KIND_WORK) return 'kind-work';
  if (type === KIND_DIARY) return 'kind-diary';
  return 'kind-other';
}

function makeEntry(rec) {
  const name = String(rec.name);
  const { meta, body } = parseFrontmatter(rec.text);
  const fileDate = (/(\d{4}-\d{2}-\d{2})/.exec(name) || [])[1] || '';
  const metaDate = (/^\d{4}-\d{2}-\d{2}/.exec(toText(meta.date)) || [])[0] || '';
  let title = toText(meta.title);
  if (!title) {
    const h = /^#{1,6}\s+(.+?)\s*#*\s*$/m.exec(body);
    title = h ? h[1] : name.replace(MD_EXT, '');
  }
  let type = toText(meta.type);
  if (!type) {
    const m = /\d{4}-\d{2}-\d{2}_([^_.]+)/.exec(name);
    if (m && (m[1] === KIND_WORK || m[1] === KIND_DIARY)) type = m[1];
  }
  const images = toList(meta.images).map(refToName);
  const bodyRefs = findImageRefs(body);
  return {
    name,
    body,
    title,
    type,
    date: metaDate || fileDate,
    period: toText(meta.period),
    canon: toText(meta.canon),
    sources: toList(meta.sources),
    images,
    refs: Array.from(new Set([...images, ...bodyRefs])),
    isSample: name.startsWith(SAMPLE_PREFIX),
  };
}

function sortEntries(list) {
  return list.sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.name.localeCompare(a.name));
}

function revokeUrls() {
  for (const url of state.urls.values()) URL.revokeObjectURL(url);
  state.urls.clear();
}

/** 取り込んだ画像の表示用 URL（blob:）を返す。無ければ null */
function imageUrl(name) {
  if (!name) return null;
  let blob = state.images.get(name);
  if (!blob) {
    // 大文字・小文字の違いだけなら同じ画像とみなす
    const lower = name.toLowerCase();
    for (const [k, v] of state.images) {
      if (k.toLowerCase() === lower) {
        blob = v;
        name = k;
        break;
      }
    }
  }
  if (!blob) return null;
  if (!state.urls.has(name)) state.urls.set(name, URL.createObjectURL(blob));
  return state.urls.get(name);
}

async function loadAll() {
  revokeUrls();
  const [entries, images] = await Promise.all([getAll('entries'), getAll('images')]);
  state.entries = sortEntries(entries.map(makeEntry));
  state.images = new Map(images.map((i) => [i.name, i.blob]));
}

// ---------------------------------------------------------------
// 表示の部品
// ---------------------------------------------------------------

function h(tag, attrs, ...children) {
  const e = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
  }
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return e;
}

function icon(id, cls = 'ico') {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(ns, 'use');
  use.setAttribute('href', `#${id}`);
  svg.appendChild(use);
  return svg;
}

function kindMark(type) {
  return icon(type === KIND_DIARY ? 'i-petal' : 'i-star', 'kind-mark');
}

function parseYmd(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || '');
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(d.getTime())) return null;
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]), wd: WEEKDAYS[d.getDay()] };
}

function formatDate(s) {
  const p = parseYmd(s);
  return p ? `${p.y}年${p.m}月${p.d}日（${p.wd}）` : s;
}

function formatPeriod(s) {
  const found = [...String(s).matchAll(/(\d{4})-(\d{2})-(\d{2})/g)];
  if (found.length !== 2) return s;
  const [a, b] = found.map((m) => ({ y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) }));
  const left = `${a.m}月${a.d}日`;
  const right = a.y === b.y ? `${b.m}月${b.d}日` : `${b.y}年${b.m}月${b.d}日`;
  return a.y === b.y ? `${left}〜${right}` : `${a.y}年${left}〜${right}`;
}

function thumbFor(entry) {
  for (const n of entry.refs) {
    const url = imageUrl(n);
    if (url) return url;
  }
  return null;
}

// ---------------------------------------------------------------
// 画面
// ---------------------------------------------------------------

const view = document.getElementById('view');
const backLink = document.querySelector('.bar-back');
const brand = document.querySelector('.brand');
const importLink = document.querySelector('.bar-action');

function setChrome(mode) {
  document.body.dataset.view = mode;
  backLink.hidden = mode === 'list';
  brand.hidden = mode !== 'list';
  importLink.hidden = mode !== 'list';
}

function mount(node) {
  view.replaceChildren(node);
}

function renderError() {
  setChrome('error');
  document.title = '時綴りの鞄';
  mount(
    h(
      'section',
      { class: 'sheet notice-sheet' },
      h('h1', { class: 'sheet-title', text: '記録を開けませんでした' }),
      h('p', {
        text: 'このブラウザでは、端末の中に記録を保存できないようです。シークレットモードを使っている場合は、通常の画面で開き直してください。',
      })
    )
  );
}

// 一覧 -----------------------------------------------------------

const FILTERS = [
  { key: 'all', label: 'すべて' },
  { key: KIND_WORK, label: KIND_WORK },
  { key: KIND_DIARY, label: KIND_DIARY },
];

function renderEmptyShelf() {
  return h(
    'div',
    { class: 'empty' },
    icon('i-emblem', 'empty-mark'),
    h('p', { class: 'empty-title', text: 'まだ日誌がありません' }),
    h('p', {
      class: 'empty-text',
      text: '取り込みから、ドライブの「時綴りの鞄」フォルダにある日誌・日記（.md）と挿絵を選んでください。',
    }),
    h(
      'div',
      { class: 'empty-actions' },
      h('a', { class: 'btn btn-primary', href: '#/import', text: '取り込みへ' }),
      h('button', { type: 'button', class: 'btn btn-quiet', onclick: addSamples, text: '見本（ダミー）を入れる' })
    )
  );
}

function renderList() {
  setChrome('list');
  document.title = '時綴りの鞄';
  const root = h('section', { class: 'shelf' });

  if (state.entries.length === 0) {
    root.appendChild(renderEmptyShelf());
    mount(root);
    return;
  }

  const nav = h('div', { class: 'filters', role: 'group', 'aria-label': '種類で絞り込む' });
  for (const f of FILTERS) {
    nav.appendChild(
      h('button', {
        type: 'button',
        class: `filter ${f.key === KIND_DIARY ? 'kind-diary' : f.key === KIND_WORK ? 'kind-work' : ''}`,
        'aria-pressed': state.filter === f.key ? 'true' : 'false',
        text: f.label,
        onclick: () => {
          state.filter = f.key;
          state.listScroll = 0;
          renderList();
        },
      })
    );
  }
  root.appendChild(nav);

  const shown = state.entries.filter((e) => state.filter === 'all' || e.type === state.filter);
  if (shown.length === 0) {
    root.appendChild(h('p', { class: 'shelf-empty', text: 'この種類の記録は、まだありません。' }));
    mount(root);
    return;
  }

  let currentMonth = null;
  let list = null;
  for (const e of shown) {
    const p = parseYmd(e.date);
    const month = p ? `${p.y}年${p.m}月` : '日付なし';
    if (month !== currentMonth) {
      currentMonth = month;
      list = h('ol', { class: 'rows' });
      root.appendChild(h('section', { class: 'month' }, h('h2', { class: 'month-label', text: month }), list));
    }
    const thumb = thumbFor(e);
    list.appendChild(
      h(
        'li',
        null,
        h(
          'a',
          { class: `row ${kindClass(e.type)}`, href: `#/read/${encodeURIComponent(e.name)}` },
          h(
            'span',
            { class: 'row-date' },
            h('span', { class: 'row-day', text: p ? String(p.d) : '—' }),
            h('span', { class: 'row-wd', text: p ? p.wd : '' })
          ),
          h(
            'span',
            { class: 'row-main' },
            h('span', { class: 'row-title', text: e.title }),
            e.type ? h('span', { class: 'row-kind' }, kindMark(e.type), e.type) : null
          ),
          thumb ? h('img', { class: 'row-thumb', src: thumb, alt: '', loading: 'lazy', decoding: 'async' }) : null
        )
      )
    );
  }
  mount(root);
}

// 本文 -----------------------------------------------------------

function renderEntry(name) {
  setChrome('entry');
  const e = state.entries.find((x) => x.name === name);
  if (!e) {
    document.title = '時綴りの鞄';
    mount(
      h(
        'section',
        { class: 'sheet notice-sheet' },
        h('h1', { class: 'sheet-title', text: 'この記録は見つかりません' }),
        h('p', { text: '消されたか、まだ取り込まれていないようです。' }),
        h('a', { class: 'btn btn-primary', href: '#/', text: '一覧へ' })
      )
    );
    return;
  }
  document.title = `${e.title} — 時綴りの鞄`;

  const head = h(
    'header',
    { class: 'page-head' },
    e.type ? h('p', { class: 'page-kind' }, kindMark(e.type), e.type) : null,
    h('h1', { class: 'page-title', text: e.title }),
    e.date ? h('p', { class: 'page-date', text: formatDate(e.date) }) : null,
    e.period ? h('p', { class: 'page-period', text: `期間　${formatPeriod(e.period)}` }) : null,
    e.canon && e.canon !== '正史' ? h('p', { class: 'page-canon', text: e.canon }) : null
  );

  const prose = h('div', { class: 'prose' });
  const used = renderMarkdown(e.body, prose, { resolveImage: imageUrl, skipTitle: e.title });

  // frontmatter に書いてあるのに本文で使われていない挿絵は、本文の最後に出す
  for (const n of e.images) {
    if (used.has(n)) continue;
    const url = imageUrl(n);
    if (!url) continue;
    prose.appendChild(h('figure', { class: 'illust' }, h('img', { src: url, alt: '挿絵', loading: 'lazy', decoding: 'async' })));
  }

  const article = h(
    'article',
    { class: `page ${kindClass(e.type)}` },
    head,
    h('div', { class: 'ornament', 'aria-hidden': 'true' }, kindMark(e.type)),
    prose
  );

  if (e.sources.length > 0) {
    const ul = h('ul');
    for (const s of e.sources) ul.appendChild(h('li', { text: s }));
    article.appendChild(h('section', { class: 'sources' }, h('h2', { text: '元にした記録' }), ul));
  }

  article.appendChild(h('footer', { class: 'page-foot' }, h('a', { class: 'btn btn-quiet', href: '#/', text: '一覧へ戻る' })));
  mount(article);
}

// 取り込み -------------------------------------------------------

function imageTypeOf(file) {
  const ext = (/\.([a-z0-9]+)$/i.exec(file.name) || [])[1];
  const byExt = ext ? IMAGE_TYPES[ext.toLowerCase()] : undefined;
  if (byExt) return byExt;
  if (Object.values(IMAGE_TYPES).includes(file.type)) return file.type;
  return null;
}

async function importFiles(fileList) {
  const files = Array.from(fileList || []);
  if (files.length === 0) return;
  const known = new Set(state.entries.map((e) => e.name));
  const entries = [];
  const images = [];
  const skipped = [];
  const failed = [];
  const now = Date.now();

  for (const f of files) {
    const name = f.name.normalize('NFC');
    try {
      if (MD_EXT.test(name)) {
        entries.push({ name, text: await f.text(), importedAt: now });
      } else {
        const type = imageTypeOf(f);
        if (type) {
          const blob = new Blob([await f.arrayBuffer()], { type });
          images.push({ name, blob, importedAt: now });
        } else {
          skipped.push(name);
        }
      }
    } catch {
      failed.push(name);
    }
  }

  try {
    await putMany('entries', entries);
    await putMany('images', images);
  } catch {
    state.result = { error: '保存できませんでした。端末の空き容量を確かめてから、もう一度取り込んでください。' };
    renderImport();
    return;
  }
  await requestPersist();
  state.result = {
    entries: entries.length,
    overwritten: entries.filter((e) => known.has(e.name)).length,
    images: images.length,
    skipped,
    failed,
  };
  state.confirm = null;
  await loadAll();
  renderImport();
}

async function deleteEntry(name) {
  const target = state.entries.find((e) => e.name === name);
  if (!target) return;
  // ほかの記録が使っていない挿絵だけを一緒に消す
  const stillUsed = new Set(state.entries.filter((e) => e.name !== name).flatMap((e) => e.refs));
  const imageKeys = target.refs.filter((n) => state.images.has(n) && !stillUsed.has(n));
  await deleteKeys('entries', [name]);
  await deleteKeys('images', imageKeys);
  state.confirm = null;
  state.result = { message: `「${target.title}」を消しました。` };
  await loadAll();
  renderImport();
}

async function deleteAll() {
  await clearAll();
  state.confirm = null;
  state.result = { message: 'この端末の記録を、すべて消しました。' };
  await loadAll();
  renderImport();
}

async function addSamples() {
  const { entries, images } = sampleFiles();
  const now = Date.now();
  await putMany('entries', entries.map((e) => ({ ...e, importedAt: now })));
  await putMany('images', images.map((i) => ({ ...i, importedAt: now })));
  await requestPersist();
  await loadAll();
  if ((location.hash || '#/') === '#/import') {
    state.result = { message: `見本（ダミー）の日誌・日記を${entries.length}件入れました。` };
    renderImport();
  } else {
    renderList();
  }
}

async function removeSamples() {
  const entryKeys = state.entries.filter((e) => e.isSample).map((e) => e.name);
  const imageKeys = [...state.images.keys()].filter((n) => n.startsWith(SAMPLE_PREFIX));
  await deleteKeys('entries', entryKeys);
  await deleteKeys('images', imageKeys);
  state.result = { message: '見本を消しました。' };
  await loadAll();
  renderImport();
}

function renderResult() {
  const r = state.result;
  const box = h('div', { class: 'result', role: 'status', 'aria-live': 'polite' });
  if (!r) return box;
  box.classList.add('has-result');
  if (r.error) {
    box.classList.add('is-error');
    box.appendChild(h('p', { text: r.error }));
    return box;
  }
  if (r.message) {
    box.appendChild(h('p', { text: r.message }));
    return box;
  }
  const parts = [`日誌・日記 ${r.entries}件`];
  if (r.overwritten > 0) parts[0] += `（うち上書き ${r.overwritten}件）`;
  parts.push(`挿絵 ${r.images}枚`);
  box.appendChild(h('p', { class: 'result-main', text: `${parts.join('、')}を取り込みました。` }));
  if (r.skipped.length > 0) {
    box.appendChild(h('p', { class: 'result-sub', text: `取り込まなかったファイル（対象外の種類）：${r.skipped.join('、')}` }));
  }
  if (r.failed.length > 0) {
    box.appendChild(h('p', { class: 'result-sub', text: `読めなかったファイル：${r.failed.join('、')}` }));
  }
  return box;
}

function renderImport() {
  setChrome('import');
  document.title = '取り込み — 時綴りの鞄';

  const input = h('input', {
    type: 'file',
    multiple: true,
    class: 'visually-hidden',
    id: 'file-input',
    onchange: (ev) => {
      importFiles(ev.target.files);
      ev.target.value = '';
    },
  });

  const root = h(
    'section',
    { class: 'sheet' },
    h('h1', { class: 'sheet-title', text: '取り込み' }),
    h('p', {
      class: 'sheet-lead',
      text: 'ドライブの「時綴りの鞄」フォルダから、日誌・日記（.md）と挿絵（画像）をまとめて選んでください。同じ名前のファイルは上書きされます。',
    }),
    h('label', { class: 'btn btn-primary btn-file', for: 'file-input' }, icon('i-import'), 'ファイルを選ぶ'),
    input,
    renderResult()
  );

  // この端末にある記録
  const count = h('p', { class: 'manage-count', text: `日誌・日記 ${state.entries.length}件／挿絵 ${state.images.size}枚` });
  root.appendChild(h('h2', { class: 'sheet-sub', text: 'この端末にある記録' }));
  root.appendChild(count);

  if (state.entries.length > 0) {
    const ul = h('ul', { class: 'manage' });
    for (const e of state.entries) {
      const confirming = state.confirm && state.confirm.kind === 'one' && state.confirm.name === e.name;
      ul.appendChild(
        h(
          'li',
          { class: `manage-row ${kindClass(e.type)}` },
          h(
            'span',
            { class: 'manage-text' },
            h('span', { class: 'manage-date', text: e.date || '日付なし' }),
            h('span', { class: 'manage-title', text: e.title }),
            h('span', { class: 'manage-file', text: e.name })
          ),
          confirming
            ? h(
                'span',
                { class: 'manage-confirm' },
                h('span', { class: 'manage-ask', text: '消しますか？' }),
                h('button', { type: 'button', class: 'btn btn-danger btn-small', onclick: () => deleteEntry(e.name), text: '消す' }),
                h('button', {
                  type: 'button',
                  class: 'btn btn-quiet btn-small',
                  onclick: () => {
                    state.confirm = null;
                    renderImport();
                  },
                  text: 'やめる',
                })
              )
            : h('button', {
                type: 'button',
                class: 'btn btn-quiet btn-small',
                'aria-label': `「${e.title}」を消す`,
                onclick: () => {
                  state.confirm = { kind: 'one', name: e.name };
                  renderImport();
                },
                text: '消す',
              })
        )
      );
    }
    root.appendChild(ul);

    const confirmingAll = state.confirm && state.confirm.kind === 'all';
    root.appendChild(
      h(
        'div',
        { class: 'danger-zone' },
        confirmingAll
          ? h(
              'div',
              { class: 'manage-confirm' },
              h('span', { class: 'manage-ask', text: 'この端末の記録と挿絵を、すべて消しますか？' }),
              h('button', { type: 'button', class: 'btn btn-danger', onclick: deleteAll, text: '全部消す' }),
              h('button', {
                type: 'button',
                class: 'btn btn-quiet',
                onclick: () => {
                  state.confirm = null;
                  renderImport();
                },
                text: 'やめる',
              })
            )
          : h('button', {
              type: 'button',
              class: 'btn btn-quiet btn-danger-text',
              onclick: () => {
                state.confirm = { kind: 'all' };
                renderImport();
              },
              text: '全部消す',
            })
      )
    );
  }

  const persist = h('p', { class: 'persist' });
  root.appendChild(
    h(
      'div',
      { class: 'sheet-notes' },
      h('p', {
        text: '記録は、この端末のブラウザの中だけに保存しています。消えてしまっても、ドライブの「時綴りの鞄」フォルダから取り込み直せば元に戻ります。',
      }),
      persist
    )
  );
  persistStatus().then((s) => {
    persist.textContent =
      s === 'yes'
        ? '消されにくい保存：有効'
        : s === 'no'
          ? '消されにくい保存：まだ許可されていません（ホーム画面に追加すると許可されやすくなります）'
          : '';
  });

  const hasSamples = state.entries.some((e) => e.isSample);
  root.appendChild(
    h(
      'div',
      { class: 'sample-zone' },
      hasSamples
        ? h('button', { type: 'button', class: 'btn btn-quiet', onclick: removeSamples, text: '見本を消す' })
        : h('button', { type: 'button', class: 'btn btn-quiet', onclick: addSamples, text: '見本（ダミー）を入れる' })
    )
  );

  root.appendChild(h('p', { class: 'version', text: `時綴りの鞄 v${APP_VERSION}` }));
  mount(root);
}

// ---------------------------------------------------------------
// 画面の切り替え（# の後ろで決める）
// ---------------------------------------------------------------

function route() {
  if (state.error) {
    renderError();
    return;
  }
  const hash = location.hash || '#/';
  if (state.lastView === 'list') state.listScroll = window.scrollY;

  if (hash.startsWith('#/read/')) {
    let name = hash.slice('#/read/'.length);
    try {
      name = decodeURIComponent(name);
    } catch {
      /* そのまま */
    }
    renderEntry(name);
    state.lastView = 'entry';
    window.scrollTo(0, 0);
  } else if (hash === '#/import') {
    if (state.lastView !== 'import') {
      state.result = null;
      state.confirm = null;
    }
    renderImport();
    state.lastView = 'import';
    window.scrollTo(0, 0);
  } else {
    renderList();
    const y = state.lastView === 'list' ? window.scrollY : state.listScroll;
    state.lastView = 'list';
    window.scrollTo(0, y);
  }
}

window.addEventListener('hashchange', route);

async function start() {
  try {
    await loadAll();
  } catch {
    state.error = true;
  }
  route();
}

start();

// オフラインでも開けるようにする仕組み（Service Worker）。適用範囲はこのリポジトリのパスの中だけ
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
}
