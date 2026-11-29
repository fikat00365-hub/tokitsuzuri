// 時綴りの鞄 v0.1 — 記録の読み取りと表示
//
// 安全のための決まり（仕様書 7章）
// - frontmatter は、コードを実行しない簡単な読み取り方で読む（eval や YAML ライブラリを使わない）
// - Markdown の中の HTML は実行しない。要素は createElement と textContent だけで作り、innerHTML は使わない
// - 画像は、取り込んだローカルの画像だけを表示する。外部 URL・data: などは読み込まない
// - リンクは文字として出し、押せるリンクにはしない

// ---------------------------------------------------------------
// frontmatter
// ---------------------------------------------------------------

/** 引用符で始まる値の、閉じの引用符の位置を返す（無ければ -1） */
function closingQuote(s) {
  const q = s[0];
  for (let i = 1; i < s.length; i++) {
    if (q === '"' && s[i] === '\\') {
      i++;
      continue;
    }
    if (s[i] === q) {
      if (q === "'" && s[i + 1] === "'") {
        i++; // '' は ' の書き方
        continue;
      }
      return i;
    }
  }
  return -1;
}

/** 文字列の前後の引用符を外す（"..." と '...' のどちらでも。囲まれていなければそのまま） */
function unquote(s) {
  if (s.length >= 2 && (s[0] === '"' || s[0] === "'") && closingQuote(s) === s.length - 1) {
    const inner = s.slice(1, -1);
    if (s[0] === "'") return inner.replace(/''/g, "'");
    return inner.replace(/\\(["\\\/nt])/g, (_, c) => ({ n: '\n', t: '\t' })[c] ?? c);
  }
  return s;
}

/** 行末の「 # コメント」を取り除く（引用符で囲んだ値の中の # は残す） */
function stripComment(raw) {
  const s = raw.trim();
  if (s[0] === '"' || s[0] === "'") {
    const end = closingQuote(s);
    if (end > 0) return s.slice(0, end + 1);
    return s;
  }
  const m = /(^|\s)#/.exec(s);
  return (m ? s.slice(0, m.index) : s).trimEnd();
}

/** [a, "b, c"] の中身を、引用符の中のカンマでは区切らずに分ける */
function splitFlow(inner) {
  const out = [];
  let buf = '';
  let quote = null;
  for (let i = 0; i < inner.length; i++) {
    const c = inner[i];
    if (quote) {
      buf += c;
      if (quote === '"' && c === '\\' && i + 1 < inner.length) {
        buf += inner[++i];
      } else if (c === quote) {
        quote = null;
      }
    } else if (c === '"' || c === "'") {
      quote = c;
      buf += c;
    } else if (c === ',') {
      out.push(buf);
      buf = '';
    } else {
      buf += c;
    }
  }
  out.push(buf);
  return out;
}

/** 値を読む。配列 [a, b] と引用符だけを解釈し、ほかはすべて文字列のまま */
function parseScalar(raw) {
  const s = raw.trim();
  if (s === '' || s === '~' || s === 'null') return '';
  if (s.startsWith('[') && s.endsWith(']')) {
    const inner = s.slice(1, -1).trim();
    if (inner === '') return [];
    return splitFlow(inner)
      .map((x) => unquote(x.trim()))
      .filter((x) => x !== '');
  }
  return unquote(s);
}

/**
 * Markdown の先頭の frontmatter（--- で囲んだ部分）を読む。
 * 読めない行は飛ばす。何があっても例外を投げない。
 * @returns {{meta: Object, body: string}}
 */
export function parseFrontmatter(text) {
  let src = String(text ?? '').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const meta = {};
  if (!src.startsWith('---\n')) return { meta, body: src };
  const rest = src.slice(4);
  const end = rest.search(/^(---|\.\.\.)[ \t]*$/m);
  if (end < 0) return { meta, body: src };
  const head = rest.slice(0, end);
  const body = rest.slice(end).replace(/^(---|\.\.\.)[ \t]*\n?/, '');

  let currentKey = null; // 直前のキー（リストや入れ子の受け皿）
  let lastItem = null; // 直前のリスト項目（入れ子の受け皿）
  let blockKey = null; // | や > で始まる複数行の値
  let blockLines = [];

  const flushBlock = () => {
    if (blockKey) meta[blockKey] = blockLines.join('\n').trim();
    blockKey = null;
    blockLines = [];
  };

  for (const line of head.split('\n')) {
    if (blockKey) {
      if (line.trim() === '' || /^\s/.test(line)) {
        blockLines.push(line.trim());
        continue;
      }
      flushBlock();
    }
    if (line.trim() === '' || /^\s*#/.test(line)) continue;

    const top = /^([^\s:#\-][^:]*?)\s*:(?:\s+(.*)|\s*)$/.exec(line);
    if (top && !/^\s/.test(line)) {
      const key = top[1].trim();
      const value = stripComment(top[2] ?? '');
      currentKey = key;
      lastItem = null;
      if (value === '|' || value === '>' || value === '|-' || value === '>-') {
        blockKey = key;
        blockLines = [];
      } else if (value === '') {
        meta[key] = '';
      } else {
        meta[key] = parseScalar(value);
      }
      continue;
    }

    const item = /^\s*-\s?(.*)$/.exec(line);
    if (item && currentKey) {
      if (!Array.isArray(meta[currentKey])) meta[currentKey] = [];
      const raw = item[1].trim();
      // 「- date: "2026-11-29"」のような、キーと値を持つ項目
      const kv = /^["']/.test(raw) ? null : /^([^\s:#][^:]*?)\s*:(?:\s+(.*)|\s*)$/.exec(raw);
      if (kv) {
        lastItem = { [kv[1].trim()]: parseScalar(stripComment(kv[2] ?? '')) };
        meta[currentKey].push(lastItem);
      } else {
        lastItem = null;
        meta[currentKey].push(parseScalar(stripComment(raw)));
      }
      continue;
    }

    const nested = /^\s+([^\s:#][^:]*?)\s*:\s*(.*)$/.exec(line);
    if (nested && currentKey) {
      const k = nested[1].trim();
      const v = parseScalar(stripComment(nested[2]));
      if (lastItem && typeof lastItem === 'object') {
        lastItem[k] = v;
      } else {
        if (typeof meta[currentKey] !== 'object' || meta[currentKey] === null || Array.isArray(meta[currentKey])) {
          meta[currentKey] = {};
        }
        meta[currentKey][k] = v;
      }
    }
    // それ以外の行は読めない行として飛ばす
  }
  flushBlock();
  return { meta, body };
}

/** どんな値でも表示用の文字列にする */
export function toText(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v.trim();
  if (Array.isArray(v)) return v.map(toText).filter(Boolean).join('、');
  if (typeof v === 'object') {
    return Object.entries(v)
      .map(([k, x]) => `${k}: ${toText(x)}`)
      .join(' / ');
  }
  return String(v);
}

/** どんな値でも文字列の配列にする */
export function toList(v) {
  if (v === null || v === undefined || v === '') return [];
  if (Array.isArray(v)) return v.map(toText).filter(Boolean);
  return [toText(v)].filter(Boolean);
}

// ---------------------------------------------------------------
// 画像の参照
// ---------------------------------------------------------------

/** 外部を指す参照か（http:, https:, data:, javascript:, // など） */
export function isExternalRef(src) {
  const s = String(src ?? '').trim();
  return /^[a-z][a-z0-9+.\-]*:/i.test(s) || s.startsWith('//') || s.startsWith('\\\\');
}

/** 参照からファイル名だけを取り出す（./ や フォルダ名を外す） */
export function refToName(src) {
  let s = String(src ?? '').trim();
  // ![a](name "title") の title を外す
  s = s.replace(/\s+("[^"]*"|'[^']*')\s*$/, '');
  if (s.startsWith('<') && s.endsWith('>')) s = s.slice(1, -1);
  s = s.split(/[?#]/)[0];
  const parts = s.split(/[\\/]/);
  let name = parts[parts.length - 1] || '';
  try {
    name = decodeURIComponent(name);
  } catch {
    /* そのまま使う */
  }
  return name.normalize('NFC');
}

// ---------------------------------------------------------------
// Markdown → DOM
// ---------------------------------------------------------------

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

/**
 * 行内の書式を DOM にする。対応：`code` / **太字** / *強調* / ~~取り消し~~ / ![画像](名前) / [リンク](URL) / \ によるエスケープ
 * _ による強調は、ファイル名（2026-11-29_業務日誌_01.png など）を崩すため扱わない。
 */
function renderInline(text, parent, ctx) {
  const patterns = [
    { type: 'escape', re: /\\([\\`*_{}\[\]()#+\-.!~>|])/ },
    { type: 'code', re: /`([^`\n]+)`/ },
    { type: 'image', re: /!\[([^\]\n]*)\]\(([^)\n]*)\)/ },
    { type: 'link', re: /\[([^\]\n]+)\]\(([^)\n]*)\)/ },
    { type: 'strong', re: /\*\*(?=\S)([\s\S]*?\S)\*\*/ },
    { type: 'strike', re: /~~(?=\S)([\s\S]*?\S)~~/ },
    { type: 'em', re: /\*(?=[^\s*])([^*\n]*?[^\s*])\*/ },
  ];
  let rest = text;
  while (rest.length > 0) {
    let best = null;
    for (const p of patterns) {
      const m = p.re.exec(rest);
      if (m && (best === null || m.index < best.m.index)) best = { p, m };
    }
    if (!best) {
      parent.appendChild(document.createTextNode(rest));
      break;
    }
    const { p, m } = best;
    if (m.index > 0) parent.appendChild(document.createTextNode(rest.slice(0, m.index)));
    switch (p.type) {
      case 'escape':
        parent.appendChild(document.createTextNode(m[1]));
        break;
      case 'code':
        parent.appendChild(el('code', '', m[1]));
        break;
      case 'image':
        parent.appendChild(renderImage(m[1], m[2], ctx, true));
        break;
      case 'link': {
        const span = el('span', 'link-text');
        renderInline(m[1], span, ctx);
        parent.appendChild(span);
        const url = m[2].trim();
        if (url && url !== m[1].trim()) {
          parent.appendChild(el('span', 'link-url', `（${url}）`));
        }
        break;
      }
      case 'strong': {
        const s = el('strong');
        renderInline(m[1], s, ctx);
        parent.appendChild(s);
        break;
      }
      case 'strike': {
        const s = el('s');
        renderInline(m[1], s, ctx);
        parent.appendChild(s);
        break;
      }
      case 'em': {
        const s = el('em');
        renderInline(m[1], s, ctx);
        parent.appendChild(s);
        break;
      }
    }
    rest = rest.slice(m.index + m[0].length);
  }
}

/** 挿絵を作る。ローカルに取り込んだ画像だけを表示し、それ以外は文字の札にする */
function renderImage(alt, src, ctx, inline) {
  const name = refToName(src);
  const fig = el(inline ? 'span' : 'figure', 'illust');
  if (ctx.used) ctx.used.add(name);
  if (isExternalRef(src)) {
    fig.classList.add('illust-missing');
    fig.appendChild(el('span', 'illust-note', `外部の画像は読み込みません（${alt || '画像'}）`));
    return fig;
  }
  const url = ctx.resolveImage ? ctx.resolveImage(name) : null;
  if (!url) {
    fig.classList.add('illust-missing');
    fig.appendChild(
      el('span', 'illust-note', `挿絵「${name || alt || '名前なし'}」はまだ取り込まれていません`)
    );
    return fig;
  }
  const img = document.createElement('img');
  img.src = url;
  img.alt = alt || '挿絵';
  img.loading = 'lazy';
  img.decoding = 'async';
  fig.appendChild(img);
  return fig;
}

const RE_HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const RE_HR = /^ {0,3}([-*_])(\s*\1){2,}\s*$/;
const RE_QUOTE = /^ {0,3}>\s?(.*)$/;
const RE_UL = /^(\s*)[-*+]\s+(.*)$/;
const RE_OL = /^(\s*)(\d{1,9})[.)]\s+(.*)$/;
const RE_FENCE = /^ {0,3}(```|~~~)(.*)$/;
const RE_IMAGE_LINE = /^\s*!\[([^\]\n]*)\]\(([^)\n]*)\)\s*$/;

function isBlockStart(line) {
  return (
    RE_HEADING.test(line) ||
    RE_HR.test(line) ||
    RE_QUOTE.test(line) ||
    RE_UL.test(line) ||
    RE_OL.test(line) ||
    RE_FENCE.test(line) ||
    RE_IMAGE_LINE.test(line)
  );
}

/** リスト（入れ子あり）を作る */
function renderList(lines, start, parent, ctx) {
  let i = start;
  const first = RE_UL.exec(lines[i]) || RE_OL.exec(lines[i]);
  const ordered = !RE_UL.test(lines[i]);
  const baseIndent = first[1].length;
  const list = el(ordered ? 'ol' : 'ul');
  if (ordered) {
    const n = parseInt(first[2], 10);
    if (n !== 1) list.start = n;
  }
  let li = null;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === '') {
      // 空行のあとにリストが続くなら同じリストとして扱う
      const next = lines[i + 1];
      if (next !== undefined && (RE_UL.test(next) || RE_OL.test(next))) {
        i++;
        continue;
      }
      break;
    }
    const m = ordered ? RE_OL.exec(line) : RE_UL.exec(line);
    const other = ordered ? RE_UL.exec(line) : RE_OL.exec(line);
    const anyItem = m || other;
    if (anyItem) {
      const indent = anyItem[1].length;
      if (indent > baseIndent && li) {
        i = renderList(lines, i, li, ctx);
        continue;
      }
      if (indent < baseIndent) break;
      if (!m) break; // 同じ深さで種類が変わったら別のリスト
      li = el('li');
      renderInline(ordered ? m[3] : m[2], li, ctx);
      list.appendChild(li);
      i++;
      continue;
    }
    if (/^\s+/.test(line) && li) {
      // 続きの行
      li.appendChild(el('br'));
      renderInline(line.trim(), li, ctx);
      i++;
      continue;
    }
    break;
  }
  parent.appendChild(list);
  return i;
}

/** 行の並びをブロック要素にする */
function renderBlocks(lines, parent, ctx) {
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === '') {
      i++;
      continue;
    }

    const fence = RE_FENCE.exec(line);
    if (fence) {
      const marker = fence[1];
      const buf = [];
      i++;
      while (i < lines.length && !lines[i].trimStart().startsWith(marker)) {
        buf.push(lines[i]);
        i++;
      }
      i++; // 閉じの行
      const pre = el('pre');
      pre.appendChild(el('code', '', buf.join('\n')));
      parent.appendChild(pre);
      continue;
    }

    const h = RE_HEADING.exec(line);
    if (h) {
      const level = Math.min(h[1].length + 1, 6); // 題名が h1 なので、本文の # は h2 から
      const text = h[2];
      if (!(ctx.skipTitle && ctx.headingCount === 0 && text.trim() === ctx.skipTitle)) {
        const e = el(`h${level}`);
        renderInline(text, e, ctx);
        parent.appendChild(e);
      }
      ctx.headingCount = (ctx.headingCount || 0) + 1;
      i++;
      continue;
    }

    if (RE_HR.test(line)) {
      parent.appendChild(el('hr'));
      i++;
      continue;
    }

    const img = RE_IMAGE_LINE.exec(line);
    if (img) {
      parent.appendChild(renderImage(img[1], img[2], ctx, false));
      i++;
      continue;
    }

    if (RE_QUOTE.test(line)) {
      const buf = [];
      while (i < lines.length && RE_QUOTE.test(lines[i])) {
        buf.push(RE_QUOTE.exec(lines[i])[1]);
        i++;
      }
      const bq = el('blockquote');
      renderBlocks(buf, bq, ctx);
      parent.appendChild(bq);
      continue;
    }

    if (RE_UL.test(line) || RE_OL.test(line)) {
      i = renderList(lines, i, parent, ctx);
      continue;
    }

    // 段落。1行の改行は改行として見せる（日本語の文章では空白にすると読みにくいため）
    const p = el('p');
    let firstLine = true;
    while (i < lines.length && lines[i].trim() !== '' && (firstLine || !isBlockStart(lines[i]))) {
      if (!firstLine) p.appendChild(el('br'));
      renderInline(lines[i].trim(), p, ctx);
      firstLine = false;
      i++;
    }
    parent.appendChild(p);
  }
}

/**
 * 本文の Markdown を DOM にして container に入れる。
 * @param {string} body
 * @param {HTMLElement} container
 * @param {{resolveImage?: (name: string) => string|null, skipTitle?: string}} options
 * @returns {Set<string>} 本文の中で参照した画像の名前
 */
export function renderMarkdown(body, container, options = {}) {
  const ctx = { ...options, used: new Set(), headingCount: 0 };
  const lines = String(body ?? '').replace(/\r\n?/g, '\n').split('\n');
  renderBlocks(lines, container, ctx);
  return ctx.used;
}

/** 本文から挿絵の参照を拾う（一覧の小さな絵に使う） */
export function findImageRefs(body) {
  const out = [];
  const re = /!\[[^\]\n]*\]\(([^)\n]*)\)/g;
  let m;
  while ((m = re.exec(String(body ?? '')))) {
    if (!isExternalRef(m[1])) out.push(refToName(m[1]));
  }
  return out;
}
