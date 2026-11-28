// 生成角色分享页与分享图的文本数据。
// 运行 node tools/build-share.mjs，再运行 python3 tools/og.py 生成图片。
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const L = require(path.join(root, 'docs/logic.js'));
const SITE = process.env.SITE_URL ? new URL(process.env.SITE_URL.replace(/\/?$/, '/')).href : '';
const pageUrl = file => SITE ? new URL(file, SITE).href : '../' + file;

const data = fs.readFileSync(path.join(root, 'docs/data.js'), 'utf8');
const chars = JSON.parse(data.match(/window\.TOHO_CHARS\s*=\s*(\[[\s\S]*?\]);/)[1]);

// style.css のグループ色(ライトテーマ)
const COLORS = {
  NT: { main: '#5a48b5', soft: '#ebe7fa' },
  NF: { main: '#c22f6c', soft: '#fbe3ec' },
  SJ: { main: '#2c6aa6', soft: '#e1eef9' },
  SP: { main: '#b96a0c', soft: '#fbecd2' },
};

const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

const outDir = path.join(root, 'docs/s');
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(path.join(root, 'docs/img/og'), { recursive: true });

const og = [];
for (const c of chars) {
  const t = L.TYPES[c.mbti];
  // quick = ドパガキモードの結果用(s/<id>-q.html)。カード画像はスタンプ入りの <id>-q.jpg
  for (const quick of [false, true]) {
  const file = `${c.id}${quick ? '-q' : ''}`;
  const title = quick ? `极速模式测试结果：${c.name}（${c.mbti} · ${t.name}）` : `测试结果：${c.name}（${c.mbti} · ${t.name}）`;
  const desc = quick
    ? `只答了 ${L.QUICK_COUNT} 题就强行得出结果，肯定不准！${c.catch}。认真完成36题，便能从16种类型、${chars.length}名东方角色中找到与你最相似的一位。`
    : `${c.catch}。东方角色性格测试——通过36道题，从16种类型、${chars.length}名东方角色中找到与你最相似的一位。`;
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(c.name)} ― 东方角色性格测试</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="noindex">
<meta property="og:type" content="website">
<meta property="og:site_name" content="东方角色性格测试">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(pageUrl('img/og/' + file + '.jpg'))}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:url" content="${esc(pageUrl('s/' + file + '.html'))}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(pageUrl('img/og/' + file + '.jpg'))}">
<link rel="canonical" href="${esc(pageUrl('#/c/' + c.id))}">
<script>location.replace('../#/c/${c.id}');</script>
<style>body{font-family:sans-serif;padding:24px;text-align:center}img{max-width:100%;height:auto}</style>
</head>
<body>
<p><a href="../#/c/${c.id}">查看测试结果：${esc(c.name)}</a></p>
<img src="../img/og/${file}.jpg" alt="${esc(title)}" width="1200" height="630">
</body>
</html>
`;
  fs.writeFileSync(path.join(outDir, `${file}.html`), html);
  }
  og.push({ id: c.id, name: c.name, mbti: c.mbti, typeName: t.name, catch: c.catch, traits: c.traits, desc: c.desc, typeBlurb: t.blurb, color: COLORS[t.group].main, soft: COLORS[t.group].soft });
}
// 分享图上的中文文本。
const labels = {
  title: '东方角色性格测试',
  pre: '与你最相似的角色是',
  siteEyebrow: '非官方同人测试',
  siteMeta: `36 题 × 16 种类型 × ${chars.length} 名角色`,
  siteTitle: '东方角色性格测试',
  siteSub: '你与幻想乡的哪位角色最相似？',
  credit: '角色卡：文字版',
  credit2: '原作：@nishikawa_huton',
  stampTitle: '极速模式结果',
  stampSub: `仅凭 ${L.QUICK_COUNT} 题强行判定，肯定不准！！`,
};
fs.writeFileSync(path.join(root, 'docs/img/og/og-data.json'), JSON.stringify({ site: SITE, labels, chars: og }, null, 2) + '\n');
console.log(`已生成 ${og.length} 名角色的普通和极速模式分享页及图片数据。`);
