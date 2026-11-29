// 時綴りの鞄 v0.1 — 見本（ダミー）データ
//
// ここにあるのは、画面を確かめるための作りものの記録だけ。
// 本物の日誌・日記・挿絵は、このリポジトリに入れない（仕様書 2章）。
// 見本のファイル名には「見本_」を付け、本物の記録と混ざらないようにしている。

export const SAMPLE_PREFIX = '見本_';

const STAR = 'M0,-10 C1.6,-1.6 1.6,-1.6 10,0 C1.6,1.6 1.6,1.6 0,10 C-1.6,1.6 -1.6,1.6 -10,0 C-1.6,-1.6 -1.6,-1.6 0,-10Z';

// 挿絵の見本1：夜の書斎（業務日誌）
const ILLUST_STUDY = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">
<defs>
<linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c2944"/><stop offset="1" stop-color="#2c3f63"/></linearGradient>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f1a33"/><stop offset="1" stop-color="#2a4270"/></linearGradient>
<linearGradient id="desk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a5536"/><stop offset="1" stop-color="#4e3522"/></linearGradient>
<radialGradient id="glow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffe7a8" stop-opacity="0.55"/><stop offset="1" stop-color="#ffe7a8" stop-opacity="0"/></radialGradient>
<path id="st" d="${STAR}"/>
</defs>
<rect width="1200" height="800" fill="url(#wall)"/>
<path d="M430 520 V250 A170 170 0 0 1 770 250 V520 Z" fill="url(#sky)" stroke="#c7a660" stroke-width="10"/>
<line x1="600" y1="85" x2="600" y2="520" stroke="#c7a660" stroke-width="6"/>
<line x1="430" y1="330" x2="770" y2="330" stroke="#c7a660" stroke-width="6"/>
<circle cx="690" cy="190" r="34" fill="#f3e6c4"/><circle cx="706" cy="180" r="30" fill="#14203d"/>
<g fill="#f6e7b5">
<use href="#st" transform="translate(500 170) scale(1.1)"/>
<use href="#st" transform="translate(545 260) scale(0.6)"/>
<use href="#st" transform="translate(660 285) scale(0.8)"/>
<use href="#st" transform="translate(720 420) scale(0.55)"/>
<use href="#st" transform="translate(480 410) scale(0.7)"/>
<use href="#st" transform="translate(560 125) scale(0.5)"/>
</g>
<circle cx="600" cy="560" r="330" fill="url(#glow)"/>
<rect x="0" y="560" width="1200" height="240" fill="url(#desk)"/>
<rect x="0" y="556" width="1200" height="10" fill="#8f6a46"/>
<path d="M360 640 Q470 600 600 625 Q730 600 840 640 L840 700 Q730 665 600 690 Q470 665 360 700 Z" fill="#fbf6ea" stroke="#d8c9a6" stroke-width="3"/>
<line x1="600" y1="625" x2="600" y2="690" stroke="#cdbb92" stroke-width="3"/>
<g stroke="#9aa6bf" stroke-width="3" stroke-linecap="round">
<line x1="400" y1="645" x2="570" y2="633"/><line x1="400" y1="660" x2="560" y2="649"/><line x1="400" y1="675" x2="540" y2="665"/>
<line x1="630" y1="633" x2="800" y2="645"/><line x1="630" y1="649" x2="790" y2="660"/><line x1="630" y1="665" x2="770" y2="676"/>
</g>
<g transform="translate(225 520)">
<rect x="-18" y="70" width="36" height="40" fill="#8a6a35"/>
<rect x="-55" y="105" width="110" height="18" rx="6" fill="#a7823f"/>
<circle r="82" fill="#c7a660"/><circle r="68" fill="#fbf6ea"/>
<g stroke="#2c3f63" stroke-width="4" stroke-linecap="round">
<line x1="0" y1="-56" x2="0" y2="-48"/><line x1="56" y1="0" x2="48" y2="0"/><line x1="0" y1="56" x2="0" y2="48"/><line x1="-56" y1="0" x2="-48" y2="0"/>
<line x1="0" y1="0" x2="0" y2="-40" stroke-width="6"/><line x1="0" y1="0" x2="28" y2="12" stroke-width="5"/>
</g>
<use href="#st" fill="#c7a660" transform="translate(0 -104) scale(1.3)"/>
</g>
<g transform="translate(960 600)">
<path d="M-40 70 L-40 10 Q-40 -10 -20 -14 L20 -14 Q40 -10 40 10 L40 70 Z" fill="#23365c"/>
<rect x="-14" y="-34" width="28" height="22" fill="#c7a660"/>
<path d="M10 -30 Q60 -170 150 -230 Q90 -140 20 -26 Z" fill="#f3ead2" stroke="#c9b58b" stroke-width="3"/>
</g>
</svg>`;

// 挿絵の見本2：桜とお茶と月（私的な日記）
const ILLUST_TEA = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">
<defs>
<linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b4f7d"/><stop offset="0.55" stop-color="#9aa3c4"/><stop offset="1" stop-color="#f3e3e0"/></linearGradient>
<g id="bl"><g fill="#f5c9cf"><ellipse cx="0" cy="-15" rx="10" ry="16"/><ellipse cx="0" cy="-15" rx="10" ry="16" transform="rotate(72)"/><ellipse cx="0" cy="-15" rx="10" ry="16" transform="rotate(144)"/><ellipse cx="0" cy="-15" rx="10" ry="16" transform="rotate(216)"/><ellipse cx="0" cy="-15" rx="10" ry="16" transform="rotate(288)"/></g><circle r="5" fill="#d98a97"/></g>
<ellipse id="pt" rx="7" ry="11" fill="#f5c9cf"/>
<path id="st" d="${STAR}"/>
</defs>
<rect width="1200" height="800" fill="url(#dusk)"/>
<circle cx="820" cy="250" r="130" fill="#fbf3dc" opacity="0.95"/>
<g fill="#fdf3d0" opacity="0.9">
<use href="#st" transform="translate(240 120) scale(0.7)"/><use href="#st" transform="translate(1040 110) scale(0.9)"/><use href="#st" transform="translate(560 90) scale(0.5)"/>
</g>
<path d="M-20 90 Q180 140 330 230 Q430 290 520 300" fill="none" stroke="#5b3b38" stroke-width="16" stroke-linecap="round"/>
<path d="M250 180 Q300 120 380 110" fill="none" stroke="#5b3b38" stroke-width="9" stroke-linecap="round"/>
<path d="M400 265 Q430 330 420 380" fill="none" stroke="#5b3b38" stroke-width="8" stroke-linecap="round"/>
<use href="#bl" transform="translate(120 120) scale(1.4)"/><use href="#bl" transform="translate(205 150) scale(1.1)"/>
<use href="#bl" transform="translate(300 205) scale(1.5)"/><use href="#bl" transform="translate(375 108) scale(1.2)"/>
<use href="#bl" transform="translate(445 285) scale(1.3)"/><use href="#bl" transform="translate(520 300) scale(1.1)"/>
<use href="#bl" transform="translate(420 380) scale(1.2)"/><use href="#bl" transform="translate(330 150) scale(0.9)"/>
<use href="#pt" transform="translate(620 420) rotate(30)"/><use href="#pt" transform="translate(700 520) rotate(-20)"/>
<use href="#pt" transform="translate(560 560) rotate(60)"/><use href="#pt" transform="translate(880 470) rotate(10)"/>
<ellipse cx="600" cy="730" rx="250" ry="34" fill="#f8efe6" stroke="#d9b9b6" stroke-width="4"/>
<path d="M420 560 Q420 700 600 712 Q780 700 780 560 Z" fill="#fbf6ee" stroke="#d9b9b6" stroke-width="4"/>
<ellipse cx="600" cy="560" rx="180" ry="26" fill="#c49a6c" stroke="#d9b9b6" stroke-width="4"/>
<path d="M780 590 Q850 590 845 635 Q840 675 768 668" fill="none" stroke="#d9b9b6" stroke-width="14"/>
<use href="#bl" transform="translate(520 640) scale(0.9)"/><use href="#bl" transform="translate(690 650) scale(0.7)"/>
<g fill="none" stroke="#fbf6ee" stroke-width="6" stroke-linecap="round" opacity="0.8">
<path d="M560 520 Q540 480 565 445 Q590 410 565 370"/><path d="M630 525 Q610 470 640 430 Q665 395 640 350"/>
</g>
</svg>`;

const ENTRIES = [
  {
    name: '見本_2026-11-29_業務日誌.md',
    text: `---
title: "【見本】霜月第四週の業務日誌"
date: "2026-11-29"
period: "2026-11-23〜2026-11-29"
type: "業務日誌"
canon: "正史"
author: "見本"
sources:
  - "（見本）新しい依頼人2件との契約書類の準備と送付"
  - "（見本）月末の帳簿の見直し"
images:
  - "見本_2026-11-29_業務日誌_01.svg"
revisions:
  - date: "2026-11-30"
    description: "（見本）題名の週の数え方を訂正"
notes:
  - "（見本）「商会」「約定書」は、現実の依頼人と契約書類を物語の言葉に置き換えたもの"
  - "（見本）「足りない一枚」が何の書類かは、未確認"
---

霜が降りはじめた週でした。書斎の窓には、朝になると細い氷の模様が浮かびます。

今週は、新しく縁を結んだ二つの商会のために、約定書を整えて送り出しました。封蝋を押す前に、名前と日付をもう一度だけ読み返す。いつもの小さな儀式です。

![挿絵](見本_2026-11-29_業務日誌_01.svg)

## 帳簿の森で

月の終わりが近づくと、帳簿の頁はどれも少しだけ重くなります。数字そのものではなく、数字の向こうにある誰かの一か月が、そこに挟まっているからだと思います。

- 届いた書類は、日付の順に綴じ直しました
- 足りない一枚は、来週の便で頼むことにしました

> 急がないこと。けれど、止まらないこと。

来週は、冬の大仕事に向けて、棚を一段あけておきます。
`,
  },
  {
    name: '見本_2026-11-28_私的な日記.md',
    text: `---
title: "【見本】ティーポットと遅い月"
date: "2026-11-28"
type: "私的な日記"
canon: "正史"
author: "見本"
images:
  - "見本_2026-11-28_私的な日記_01.svg"
revisions:
  - date: "2026-11-29"
    description: "（見本）お茶をいれた時刻の書き方を訂正"
notes:
  - "（見本）カップの桜は、物語のための創作"
  - "（見本）読みかけの本の題名は、書いていない"
---

今夜は、仕事の手紙を閉じてから、少し遅いお茶をいれました。
湯気の向こうで、窓の月がゆっくり傾いていきます。

![挿絵](見本_2026-11-28_私的な日記_01.svg)

桜の季節はまだずっと先なのに、カップの縁の花びらを見ていると、春の匂いを少しだけ思い出します。

今日できたこと：

- 机の上を、半分だけ片づけた
- 読みかけの本を、三頁すすめた

*半分でも、三頁でも、昨日とは違う一歩。* そう書いておけば、明日のわたしが読み返して、笑ってくれる気がします。
`,
  },
  {
    name: '見本_2026-11-22_業務日誌.md',
    text: `---
title: 【見本】霜月第三週の業務日誌
date: 2026-11-22
period: 2026-11-16〜2026-11-22
type: 業務日誌
canon: 正史
author: 見本
sources:
  - （見本）届いた書類の仕分け
  - （見本）来月の段取りの相談
revisions: []
---

今週は、机に積もった封書を、差出人ごとに仕分けることから始めました。

**一通ずつ、開けて、読んで、置き場所を決める。** 地味な作業ですが、これを済ませると書斎の空気が澄んでいく気がします。

週の半ばには、来月の段取りについて相談を受けました。冬至までに片づけたいことを書き出すと、思ったよりも短い一覧になりました。短い一覧は、心を軽くしてくれます。
`,
  },
  {
    name: '見本_2026-11-15_私的な日記.md',
    text: `---
title: 【見本】鞄の中の小さな時計
date: 2026-11-15
type: 私的な日記
canon: 番外編
author: 見本
revisions: []
---

鞄の内ポケットに、ずっと止まったままの小さな時計が入っています。

ねじを巻けば動くのかもしれません。けれど、止まった針が指している時刻を、わたしはわりと気に入っています。

日誌を綴じるたびに、その時計をそっと撫でてから、留め金を閉じます。
`,
  },
  {
    name: '見本_2026-10-31_私的な日記.md',
    text: `---
title: 【見本】万聖節の夜のランプ
date: 2026-10-31
type: 私的な日記
canon: 正史
author: 見本
revisions: []
---

街のあちこちで、かぼちゃの灯りがゆれていました。

書斎のランプも、今夜だけは少し橙色に見えます。机の端に飴をひとつ置いて、誰も来ない扉を、ときどき眺めていました。
`,
  },
];

const IMAGES = [
  { name: '見本_2026-11-29_業務日誌_01.svg', svg: ILLUST_STUDY },
  { name: '見本_2026-11-28_私的な日記_01.svg', svg: ILLUST_TEA },
];

/** 見本の記録と挿絵を、取り込みと同じ形で返す */
export function sampleFiles() {
  return {
    entries: ENTRIES.map((e) => ({ name: e.name, text: e.text })),
    images: IMAGES.map((i) => ({ name: i.name, blob: new Blob([i.svg], { type: 'image/svg+xml' }) })),
  };
}
