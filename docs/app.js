// 東方キャラ性格診断 — 画面まわり
(function () {
  'use strict';
  const L = window.TohoLogic;
  const CHARS = window.TOHO_CHARS || [];
  const BY_ID = new Map(CHARS.map(c => [c.id, c]));
  const app = document.getElementById('app');
  const dialog = document.getElementById('detail');
  const settingsDialog = document.getElementById('quiz-settings');
  const spoilerToggle = document.getElementById('spoiler-mode');
  const toastEl = document.getElementById('toast');
  // 分享链接基于当前页面所在目录，兼容根路径和子目录。
  const SITE = new URL('.', document.baseURI).href;

  // ---------- 解析(GoatCounter) ----------
  // index.html の window.GOATCOUNTER_SITE にサイトコードがあるときだけ読み込む。cookie は使わない。
  // ページ送り(ハッシュの変化)とイベント(結果キャラ · モード · シェア · 外部リンク)を数える。
  const GC_SITE = window.GOATCOUNTER_SITE || '';
  if (GC_SITE) {
    window.goatcounter = { no_onload: true, no_events: true };
    const sc = document.createElement('script');
    sc.async = true;
    sc.src = 'https://gc.zgo.at/count.js';
    sc.dataset.goatcounter = `https://${GC_SITE}.goatcounter.com/count`;
    document.head.appendChild(sc);
  }
  function track(path, title, event) {
    if (!GC_SITE) return;
    const gc = window.goatcounter;
    if (!gc || typeof gc.count !== 'function') { setTimeout(() => track(path, title, event), 800); return; }
    try { gc.count({ path, title: title || document.title, event: !!event }); } catch (e) { /* 計測できなくても診断は続く */ }
  }
  // ハッシュ → 計測用のパス(/, /quiz, /quiz-quick, /result, /result-quick, /zukan, /c/<id>)
  const pageOf = h => {
    if (!h || h === '#/') return '/';
    const p = h.replace(/^#\//, '');
    return '/' + (p.startsWith('c/') ? p : p.split('/')[0]);
  };

  // 診断モード。full = 36题、quick = 极速模式(5問)
  const MODES = {
    full: { key: 'toho-seikaku-answers-v1', count: L.QUESTIONS.length, quiz: '#/quiz', result: '#/result', label: '36题' },
    quick: { key: 'toho-seikaku-quick-v1', count: L.QUICK_COUNT, quiz: '#/quiz-quick', result: '#/result-quick', label: `极速模式（${L.QUICK_COUNT}题）` },
  };
  let mode = 'full';
  let answers = new Array(L.QUESTIONS.length).fill(null);
  let seed = 0;
  let qIndex = 0;
  let showImpact = true;
  let quizEntryApproved = false;
  let pendingStart = null;
  // 最後の質問に答えた直後だけ、結果の前に「与你最像的角色是……？」の演出を入れる
  let pendingReveal = false;
  const M = () => MODES[mode];
  // いま出す設問。极速模式は seed から選んだ5問(seed が同じなら同じ5問)
  const qsOf = () => (mode === 'quick' ? L.quickPick(seed).map(i => L.QUESTIONS[i]) : L.QUESTIONS);

  // ---------- 小物 ----------
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const portrait = (c, cls = '') => `<img class="portrait ${cls}" src="img/chars/${c.id}.webp" alt="" width="200" height="250" loading="lazy">`;
  const newSeed = () => Math.floor(Math.random() * 0x7fffffff);
  // 主要登场作品
  const WORK_URLS = window.TOHO_WORK_URLS || {};
  // リンク先ごとのツールチップ
  const workLinkTitle = u => (/steampowered/.test(u) ? '前往 Steam 页面'
    : /kadokawa\.co\.jp/.test(u) ? '前往 KADOKAWA 介绍页面'
    : /bookwalker\.jp/.test(u) ? '前往 BOOK☆WALKER 页面'
    : /hakurei-sukeikai/.test(u) ? '前往东方八百万商店页面'
    : /ichijinsha\.co\.jp/.test(u) ? '前往一迅社介绍页面'
    : '前往销售页面');
  const workChip = w => (WORK_URLS[w]
    ? `<a class="work link" href="${esc(WORK_URLS[w])}" target="_blank" rel="noopener" title="${workLinkTitle(WORK_URLS[w])}">${esc(w)}</a>`
    : `<span class="work">${esc(w)}</span>`);
  const worksLine = c => (c.works && c.works.length
    ? `<p class="works"><span class="works-label">主要登场作品</span>${c.works.map(workChip).join('')}</p>`
    : '');

  function save() {
    try { localStorage.setItem(M().key, JSON.stringify({ a: answers, seed })); } catch (e) { /* 保存できなくても診断は続けられる */ }
  }
  // 保存した回答。古い形式(配列だけ)も読める
  function load(m = mode) {
    try {
      const raw = JSON.parse(localStorage.getItem(MODES[m].key) || 'null');
      const a = Array.isArray(raw) ? raw : raw && raw.a;
      if (Array.isArray(a) && a.length === MODES[m].count) return { a, seed: (raw && raw.seed) || 0 };
    } catch (e) { /* 無視 */ }
    return null;
  }
  const isComplete = a => a.every(v => typeof v === 'number');

  let toastTimer = 0;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  // 軸バー。user / chara は -1〜+1(どちらか片方だけでもよい)
  // サイコロの印(3の目)。极速模式で骰子决定的维度の「あなた」の位置に使う
  const DICE_SVG = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="6" cy="6" r="1.9"/><circle cx="10" cy="10" r="1.9"/><circle cx="14" cy="14" r="1.9"/></svg>';
  // dice: 极速模式で骰子决定的维度の番号。その軸は「あなた」の印をサイコロにする
  function axisRows(user, chara, dice = []) {
    const pct = v => (50 + v * 50).toFixed(1) + '%';
    return L.AXES.map((a, i) => `
      <div class="axis${a.main ? '' : ' axis-sub'}">
        <span class="axis-label neg${(user ? user[i] : chara[i]) < 0 ? ' on' : ''}">${a.neg ? `<b>${a.neg}</b> ` : ''}${a.negLabel}</span>
        <span class="axis-track" role="img" aria-label="${a.negLabel}与${a.posLabel}之间。${user ? '你：' + Math.round(user[i] * 100) + (dice.includes(i) ? '（骰子决定）' : '') : ''}${user && chara ? '、' : ''}${chara ? '角色：' + Math.round(chara[i] * 100) : ''}">
          <span class="axis-mid"></span>
          ${chara ? `<span class="axis-dot chara" style="left:${pct(chara[i])}"></span>` : ''}
          ${user ? (dice.includes(i)
            ? `<span class="axis-dot user dice" style="left:${pct(user[i])}">${DICE_SVG}</span>`
            : `<span class="axis-dot user" style="left:${pct(user[i])}"></span>`) : ''}
        </span>
        <span class="axis-label pos${(user ? user[i] : chara[i]) > 0 ? ' on' : ''}">${a.posLabel}${a.pos ? ` <b>${a.pos}</b>` : ''}</span>
      </div>`).join('');
  }

  // サブ軸の向きを「泰然 · 策士 · …」の文字列で
  function subList(vec) {
    return L.AXES.slice(4).map((a, k) => { const v = vec[4 + k]; return v === 0 ? '' : (v > 0 ? a.posLabel : a.negLabel); }).filter(Boolean);
  }
  function subLabels(vec) {
    return subList(vec).join(' · ');
  }
  // サブタイプの札。主属性より一段控えめな、線だけの札
  const subTags = vec => subList(vec).map(x => `<span class="tag sub">${esc(x)}</span>`).join('');
  // キャラの属性の列(共有ページ · 詳細)。主属性のあとにサブタイプを並べる
  function traitTags(c) {
    const subs = subTags(c.v);
    return `<div class="tags">${c.traits.map(x => `<span class="tag strong">${esc(x)}</span>`).join('')}${subs
      ? `<span class="tags-sub"><span class="tags-sub-label">次级</span>${subs}</span>` : ''}</div>`;
  }

  function typeBadge(mbti, big) {
    const t = L.TYPES[mbti];
    return `<span class="type-badge g-${t.group}${big ? ' big' : ''}"><b>${mbti}</b><span>${t.name}</span></span>`;
  }

  function charTile(c, extra = '') {
    return `<button type="button" class="tile" data-char="${c.id}">
      ${portrait(c)}
      <span class="tile-name">${esc(c.name)}</span>${extra}
    </button>`;
  }

  // ---------- 診断で選ばれた割合(docs/stats.json。tools/stats.mjs が GoatCounter から集計) ----------
  let STATS = null;
  const statsReady = fetch(`stats.json?t=${Math.floor(Date.now() / 3600000)}`)
    .then(r => (r.ok ? r.json() : null))
    .then(s => { STATS = s && s.total > 0 ? s : null; return STATS; })
    .catch(() => null);
  const pickRate = id => (STATS ? ((STATS.chars[id] || 0) / STATS.total) * 100 : null);
  const fmtPct = p => (p >= 10 ? p.toFixed(0) : p >= 1 ? p.toFixed(1) : p > 0 ? p.toFixed(2) : '0');
  const statsDate = () => (STATS ? STATS.updated.replace(/^\d{4}-(\d{2})-(\d{2})$/, (_, m, d) => `${+m}/${+d}`) : '');
  const pickBadge = id => { const p = pickRate(id); return p === null ? '' : `<span class="tile-pct" title="原版测试结果占比">${fmtPct(p)}%</span>`; };
  const pickLine = id => { const p = pickRate(id); return p === null ? '' : `<p class="stat">原版测试结果占比： <b>${fmtPct(p)}%</b> <small>（${(STATS.chars[id] || 0).toLocaleString()}次 ／ 共 ${STATS.total.toLocaleString()} 次，截至 ${statsDate()}）</small></p>`; };
  // 図鑑を描いたあとに stats が届いたら、タイルに割合を足す
  function fillPickRates() {
    if (!STATS) return;
    app.querySelectorAll('.tile[data-char]').forEach(tile => {
      if (tile.querySelector('.tile-pct')) return;
      tile.insertAdjacentHTML('beforeend', pickBadge(tile.dataset.char));
    });
    const note = app.querySelector('#zukan-stats-note');
    if (note) note.textContent = `占比为原版统计（${STATS.total.toLocaleString()} 次，${statsDate()}）。`;
  }

  // スペルカード風のタイプ名。グループ名(知略の者たち → 知略)を冠にして 知略「型破りの仕掛け人」
  function spellName(mbti) {
    const t = L.TYPES[mbti];
    const g = L.GROUPS[t.group].name.replace(/之士$/, '');
    return `${esc(g)}「${esc(t.name)}」`;
  }
  // 匹配度を10発の弾で。満タン=100%
  function matchBullets(sim, quick, spreadN = 1) {
    const full = Math.floor(sim / 10);
    const half = sim % 10 >= 5 ? 1 : 0;
    const dots = Array.from({ length: 10 }, (_, i) => `<i class="${i < full ? 'on' : (i === full && half ? 'half' : '')}"></i>`).join('');
    return `<p class="match" aria-label="匹配度 ${sim}%"><span class="bullets" aria-hidden="true">${dots}</span><b>${sim}%</b><span>匹配${quick ? "（大概）" : ""}</span>${spreadN > 1 ? `<small class="spread">从 ${spreadN} 位并列角色中选择</small>` : ""}</p>`;
  }

  // 折りたたみ(見出しボタン + 開閉アニメーションする中身)
  function accordion(id, title, body, cls = '', open = false) {
    return `
      <section class="acc ${cls}">
        <button type="button" class="acc-head${open ? ' is-open' : ''}" data-toggle="${id}" aria-expanded="${open}" aria-controls="${id}"><span class="acc-title">${esc(title)}<span class="acc-arrow" aria-hidden="true">▾</span></span></button>
        <div class="collapse${open ? ' open' : ''}" id="${id}"><div class="collapse-inner acc-body">${body}</div></div>
      </section>`;
  }
  function toggleCollapse(btn) {
    const box = document.getElementById(btn.dataset.toggle);
    if (!box) return;
    const open = !box.classList.contains('open');
    box.classList.toggle('open', open);
    btn.classList.toggle('is-open', open);
    btn.setAttribute('aria-expanded', String(open));
  }

  // ---------- 結果発表の演出 ----------
  // 暗い画面でスポットライトが回るなか、黒いかたまりがむにょむにょ動いて、だんだん結果のキャラの形に
  // 固まっていき、最後に照らし出される。SVG の feTurbulence + feDisplacementMap で絵をゆがめ、
  // ゆがみの強さを 16fps のコマ送りで弱めていく。
  const REVEAL_FPS = 16;
  function morphFrame(turb, disp, frame, p) {
    // p: 0(かたまり) → 1(本人の形)。種を毎コマ変えてむにょむにょさせる
    const ease = (1 - p) ** 1.6;
    disp.setAttribute('scale', String(Math.round(150 * ease + 8 * (1 - p))));
    turb.setAttribute('seed', String(frame));
    turb.setAttribute('baseFrequency', (0.006 + 0.016 * (1 - p)).toFixed(4) + ' ' + (0.010 + 0.018 * (1 - p)).toFixed(4));
  }
  function playReveal(c) {
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    const el = document.createElement('div');
    el.className = 'reveal';
    el.innerHTML = `
      <svg class="reveal-defs" width="0" height="0" aria-hidden="true">
        <filter id="munyo" x="-40%" y="-40%" width="180%" height="180%" color-interpolation-filters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.02 0.03" numOctaves="2" seed="1" result="n"/>
          <feDisplacementMap in="SourceGraphic" in2="n" scale="150" xChannelSelector="R" yChannelSelector="G"/>
        </filter>
      </svg>
      <div class="spot a"></div><div class="spot b"></div>
      <div class="reveal-stage">
        <img class="reveal-img morph" src="img/chars/${c.id}.webp" alt="" width="200" height="250">
        <p class="reveal-text">与你最像的角色是<span class="dots"><i>.</i><i>.</i><i>.</i></span>？</p>
        <p class="reveal-name"></p>
      </div>
      <button type="button" class="reveal-skip">跳过</button>`;
    document.body.appendChild(el);
    document.body.classList.add('no-scroll');
    const turb = el.querySelector('feTurbulence');
    const disp = el.querySelector('feDisplacementMap');
    const timers = [];
    let raf = 0, done = false;
    const finish = () => {
      if (done) return; done = true;
      timers.forEach(clearTimeout);
      clearInterval(raf);
      el.classList.add('out');
      document.body.classList.remove('no-scroll');
      setTimeout(() => el.remove(), 450);
    };
    // 0〜2.4秒: むにょむにょ → 本人の形へ(16fps)
    const MORPH_MS = 2400;
    const t0 = performance.now();
    let frame = 0;
    morphFrame(turb, disp, frame, 0);
    raf = setInterval(() => {
      frame += 1;
      const p = Math.min(1, (performance.now() - t0) / MORPH_MS);
      morphFrame(turb, disp, frame, p);
      if (p >= 1) { clearInterval(raf); el.classList.add('lock'); el.querySelector('.reveal-img').classList.remove('morph'); }
    }, 1000 / REVEAL_FPS);
    // 3.0秒: 照らし出す → 4.6秒: 关闭
    timers.push(setTimeout(() => {
      el.classList.add('shine');
      el.querySelector('.reveal-name').textContent = c.name;
      el.querySelector('.reveal-text').textContent = '与你最像的角色是';
    }, 3000));
    timers.push(setTimeout(finish, 4600));
    el.querySelector('.reveal-skip').addEventListener('click', finish);
  }

  // キャラのカード(結果 · 共有ページ · 詳細で共通)
  function charHead(c, mbti, extra = '', big = false) {
    return `
      <div class="result-head">
        <img class="card-img" src="img/chars/${c.id}.webp" alt="${esc(c.name)}的角色卡" width="200" height="250">
        <div class="result-main">
          ${typeBadge(mbti, big)}
          ${extra}
        </div>
      </div>`;
  }

  // 东方我乐多丛志《周刊东方角色》へのボタン。記事がないキャラは連載の一覧へ
  const GARAKUTA_INDEX = 'https://touhougarakuta.com/index_interview/weekly_tohochara/';
  function garakutaLink(c) {
    const has = !!c.g;
    return `
      <a class="btn garakuta" href="${has ? c.g : GARAKUTA_INDEX}" target="_blank" rel="noopener">
        <span class="garakuta-title">东方我乐多丛志《周刊东方角色》${has ? `：${esc(c.name)}` : '（文章列表）'}</span>
      </a>`;
  }

  // ---------- 共有 ----------
  // 极速模式の結果は s/<id>-q.html(カード画像がスタンプ入り)を共有する
  const shareUrl = id => `${SITE}s/${id}${isQuickShare() ? '-q' : ''}.html`;
  const HASHTAG = '#东方角色性格测试';
  // 投稿本文。1行目(結果)と2行目(匹配度 · キャッチ)の間に URL を挟む
  function shareText(c, mbti, sim, quick) {
    const t = L.TYPES[mbti];
    const head = `我的东方角色性格测试结果是「${c.name}」。`;
    const detail = `匹配度 ${sim}%${quick ? `（极速模式，以 ${L.QUICK_COUNT} 题得出结果）` : ''} ― ${c.catch}(${mbti} · ${t.name})`;
    return { head, detail };
  }
  // X への投稿と「复制文案」の形: 結果 / URL / 空行 / 匹配度 / ハッシュタグ
  const postText = (t, id) => `${t.head}
${shareUrl(id)}

${t.detail}
${HASHTAG}`;
  // 共有シート用(URL は別に渡すので本文に含めない)
  const shareSheetText = t => `${t.head}
${t.detail}
${HASHTAG}`;
  // 图片类型。'' = 简洁版(1200x630)、'-full' = 説明文つきの詳細版(1200x900)
  const shareKind = () => app.dataset.shareKind || '';
  const shareImageSrc = (id, kind) => `img/og/${id}${kind}.jpg`;
  function sharePanel(c, text) {
    const x = `https://twitter.com/intent/tweet?text=${encodeURIComponent(postText(text, c.id))}`;
    // Bluesky は本文だけ渡す(URL は本文中のものがリンクになる)。LINE は URL スキームで本文を渡す(ハッシュタグは付けない)
    const bsky = `https://bsky.app/intent/compose?text=${encodeURIComponent(postText(text, c.id))}`;
    const line = `https://line.me/R/share?text=${encodeURIComponent(`${text.head}
${shareUrl(c.id)}

${text.detail}`)}`;
    const canFiles = !!(navigator.canShare && navigator.share);
    return `
      <button type="button" class="btn primary share-toggle" data-toggle="share-body" aria-expanded="false" aria-controls="share-body">分享结果 <span class="dd-arrow" aria-hidden="true">▾</span></button>
      <div class="collapse share" id="share-body">
        <div class="collapse-inner share-body">
          <div class="share-kind" role="radiogroup" aria-label="图片类型">
            <button type="button" class="kind selected" data-kind="" aria-pressed="true">简洁版</button>
            <button type="button" class="kind" data-kind="-full" aria-pressed="false">详细版（含介绍）</button>
          </div>
          <div class="share-row">
            <a class="btn primary" data-sns="x" href="${x}" target="_blank" rel="noopener">发布到 X</a>
            <a class="btn bsky" data-sns="bluesky" href="${bsky}" target="_blank" rel="noopener">发布到 Bluesky</a>
            <a class="btn line" data-sns="line" href="${line}" target="_blank" rel="noopener">通过 LINE 发送</a>
            ${canFiles ? '<button type="button" class="btn" data-act="share-image">分享图片</button>' : ''}
            <a class="btn" id="share-dl" href="${shareImageSrc(c.id, '')}" download="toho-${c.id}.jpg">保存图片</a>
            <button type="button" class="btn" data-act="copy-link">复制链接</button>
            <button type="button" class="btn ghost" data-act="copy">复制文案</button>
          </div>
          <img class="share-preview" id="share-preview" src="${shareImageSrc(c.id, '')}" alt="分享图片" loading="lazy">
        </div>
      </div>`;
  }
  // 极速模式の結果は、共有画像に「极速模式判定」のスタンプを押す(ブラウザ上で合成)
  const isQuickShare = () => app.dataset.shareQuick === '1';
  const stampCache = new Map(); // `${id}${kind}` → { blob, url }
  function drawStamp(ctx, W) {
    // 右カラムの下の空き(タグの下、URL の上)に、右端を軸に少し傾けて置く
    const lines = [['极速模式判定', 30], [`仅 ${L.QUICK_COUNT} 题强行得出结果，纯属娱乐！`, 17]];
    const pad = 14, gap = 6;
    const boxW = 420, boxH = pad * 2 + lines[0][1] + gap + lines[1][1];
    ctx.save();
    ctx.translate(W - 56, 476);
    ctx.rotate(-4 * Math.PI / 180);
    ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#c1121f';
    ctx.beginPath(); ctx.roundRect(-boxW, 0, boxW, boxH, 14); ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 3; ctx.setLineDash([10, 7]);
    ctx.beginPath(); ctx.roundRect(-boxW + 7, 7, boxW - 14, boxH - 14, 9); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    let y = pad;
    for (const [t, size] of lines) {
      ctx.font = `700 ${size}px ${getComputedStyle(document.documentElement).getPropertyValue("--font-display")}`;
      ctx.fillText(t, -boxW / 2, y);
      y += size + gap;
    }
    ctx.restore();
  }
  async function stampedImage(id, kind) {
    const key = `${id}${kind}`;
    if (stampCache.has(key)) return stampCache.get(key);
    const img = new Image();
    img.src = shareImageSrc(id, kind);
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    drawStamp(ctx, canvas.width);
    const blob = await new Promise((ok, ng) => canvas.toBlob(b => (b ? ok(b) : ng(new Error('toBlob'))), 'image/jpeg', 0.9));
    const entry = { blob, url: URL.createObjectURL(blob) };
    stampCache.set(key, entry);
    return entry;
  }
  // 共有 · 保存に使う画像。极速模式ならスタンプ入り(合成できない環境では素の画像)
  async function shareBlobAndUrl(id, kind) {
    if (isQuickShare()) {
      try { return await stampedImage(id, kind); } catch (e) { /* file:// などで合成できないときは素の画像 */ }
    }
    const blob = await (await fetch(shareImageSrc(id, kind))).blob();
    return { blob, url: shareImageSrc(id, kind) };
  }
  const shareFileName = (id, kind) => `toho-${id}${kind}${isQuickShare() ? '-quick' : ''}.jpg`;
  async function refreshShareImage() {
    const id = app.dataset.shareId;
    const kind = shareKind();
    const img = document.getElementById('share-preview');
    const dl = document.getElementById('share-dl');
    if (img) img.src = shareImageSrc(id, kind);
    if (dl) { dl.href = shareImageSrc(id, kind); dl.download = shareFileName(id, kind); }
    if (!isQuickShare()) return;
    try {
      const { url } = await stampedImage(id, kind);
      // 合成中に別のキャラ · 種類へ切り替わっていたら捨てる
      if (app.dataset.shareId !== id || shareKind() !== kind) return;
      if (img) img.src = url;
      if (dl) dl.href = url;
    } catch (e) { /* 素の画像のまま */ }
  }
  function setShareKind(kind) {
    app.dataset.shareKind = kind;
    app.querySelectorAll('.share-kind .kind').forEach(b => { const on = b.dataset.kind === kind; b.classList.toggle('selected', on); b.setAttribute('aria-pressed', String(on)); });
    refreshShareImage();
  }
  async function shareImage() {
    const id = app.dataset.shareId;
    const kind = shareKind();
    const text = JSON.parse(app.dataset.copy || '{"head":"","detail":""}');
    try {
      const { blob } = await shareBlobAndUrl(id, kind);
      const file = new File([blob], shareFileName(id, kind), { type: 'image/jpeg' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], text: shareSheetText(text), url: shareUrl(id) });
        return;
      }
      await navigator.share({ text: shareSheetText(text), url: shareUrl(id) });
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      toast('当前环境不支持分享，请保存图片');
    }
  }
  function copy(text, okMsg) {
    const ok = () => toast(okMsg);
    const ng = () => toast('复制失败');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, ng);
    else ng();
  }

  // ---------- トップ ----------
  function viewHome() {
    const saved = load('full');
    const hasResult = saved && isComplete(saved.a);
    const inProgress = saved && !hasResult && saved.a.some(v => typeof v === 'number');
    const quickSaved = load('quick');
    const hasQuick = quickSaved && isComplete(quickSaved.a);
    const picks = CHARS.slice().sort(() => Math.random() - 0.5).slice(0, 18);
    app.innerHTML = `
      <section class="hero">
        <h1>你最像幻想乡的<br>哪位角色？</h1>
        <p class="lede">回答 ${L.QUESTIONS.length} 道问题，通过 16 种性格类型和 4 个次级维度分析你的性格，从 <strong>${CHARS.length} 位</strong>东方角色中找出与你最相似的人。</p>
        <div class="cta">
          <button type="button" class="btn primary" data-act="start">${inProgress ? '重新开始' : '开始测试'}</button>
          ${inProgress ? '<button type="button" class="btn" data-act="resume">继续测试</button>' : ''}
          ${hasResult ? '<a class="btn" href="#/result">查看上次结果</a>' : ''}
          <a class="btn ghost" href="#/zukan">查看角色图鉴</a>
        </div>
        <div class="dopa">
          <div class="dopa-text">
            <b>极速模式</b>
            <span>觉得 ${L.QUESTIONS.length} 题太多？那就只做 ${L.QUICK_COUNT} 题！不足的维度交给骰子决定。<strong>结果纯属娱乐！</strong></span>
          </div>
          <div class="cta">
            <button type="button" class="btn dopa-btn" data-act="start-quick">做 ${L.QUICK_COUNT} 题出结果</button>
            ${hasQuick ? '<a class="btn ghost" href="#/result-quick">上次极速模式结果</a>' : ''}
          </div>
        </div>
      </section>
      <div class="wall">${picks.map(c => `<button type="button" class="wall-item" data-char="${c.id}" aria-label="${esc(c.name)}">${portrait(c)}</button>`).join('')}</div>
      <section class="how">
        <h2>测试原理</h2>
        <ol class="steps">
          <li><b>4 个基础维度</b>根据外向/内向、直觉/感觉、思考/情感、计划/随性，确定你所属的 16 种性格类型之一。</li>
          <li><b>4 个次级维度</b>根据泰然/敏感、谋略/坦率、好战/温和、成熟/天真，在同一类型中进一步区分性格。</li>
          <li><b>最像你的角色</b>在该类型的角色中，选择 8 个维度的得分与你最接近的角色作为测试结果。</li>
        </ol>
      </section>`;
  }

  // ---------- 設問 ----------
  function requestQuiz(fresh, m = 'full', direct = false) {
    if (settingsDialog.open) return;
    pendingStart = { fresh, m, direct };
    spoilerToggle.checked = fresh ? true : showImpact;
    settingsDialog.returnValue = '';
    settingsDialog.showModal();
  }

  settingsDialog.addEventListener('close', () => {
    const start = pendingStart;
    pendingStart = null;
    if (!start) return;
    if (settingsDialog.returnValue === 'start') {
      showImpact = spoilerToggle.checked;
      quizEntryApproved = true;
      startQuiz(start.fresh, start.m);
    } else if (start.direct && location.hash === MODES[start.m].quiz) location.hash = '#/';
  });

  function startQuiz(fresh, m = 'full') {
    mode = m;
    if (fresh) { answers = new Array(M().count).fill(null); seed = newSeed(); qIndex = 0; save(); }
    else {
      const saved = load();
      if (saved) { answers = saved.a; seed = saved.seed; }
      const next = answers.findIndex(v => typeof v !== 'number');
      qIndex = next === -1 ? 0 : next;
    }
    if (location.hash !== M().quiz) location.hash = M().quiz; else viewQuiz();
  }

  function viewQuiz() {
    const qs = qsOf();
    const total = qs.length;
    if (answers.length !== total) { answers = new Array(total).fill(null); qIndex = 0; }
    const q = qs[qIndex];
    const done = answers.filter(v => typeof v === 'number').length;
    const quick = mode === 'quick';
    const previews = L.CHOICES.map(c => L.previewAnswer(answers, qIndex, c.value, quick ? seed : null));
    const { axis, current } = previews[0];
    const axisName = (label, letter) => letter ? `${label}（${letter}）` : label;
    const scoreLabel = value => value === null ? '随机判定'
      : value === 0 ? '中立 0%' : `${value > 0 ? axis.posLabel : axis.negLabel} ${Math.round(Math.abs(value) * 1000) / 10}%`;
    const pointLabel = points => points === 0 ? (quick ? '由骰子决定' : '不加分')
      : `${points > 0 ? axis.posLabel : axis.negLabel} +${Math.abs(points)} 分`;
    const pct = value => `${50 + value * 50}%`;
    const currentLabel = current === null && answers[qIndex] == null ? '未作答' : scoreLabel(current);
    app.innerHTML = `
      <section class="quiz${showImpact ? ' show-impact' : ''}">
        ${quick ? `<p class="dopa-banner"><b>极速模式</b>随机抽取 ${L.QUICK_COUNT} 题得出结果，纯属娱乐！</p>` : ''}
        <div class="progress">
          <span class="progress-num">Q <b>${qIndex + 1}</b> / ${total}</span>
          <span class="progress-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}" aria-label="已回答"><span style="width:${(done / total * 100).toFixed(1)}%"></span></span>
        </div>
        <h1 class="question" id="q-text">${esc(q.text)}</h1>
        <details class="impact-panel"${showImpact ? ' open' : ''}>
          <summary>剧透模式</summary>
          <div class="impact-body">
            <div class="impact-heading"><b>${axis.main ? '基础维度' : '次级维度'}</b><span>${axisName(axis.negLabel, axis.neg)} ↔ ${axisName(axis.posLabel, axis.pos)}</span></div>
            <div class="impact-axis">
              <span class="axis-label neg">${axis.negLabel}</span>
              <span class="axis-track" aria-hidden="true">
                <span class="axis-mid"></span>
                <span class="axis-dot chara" id="impact-current" style="left:${pct(current || 0)}"${current === null ? ' hidden' : ''}></span>
                <span class="axis-dot user" id="impact-next" hidden></span>
              </span>
              <span class="axis-label pos">${axis.posLabel}</span>
            </div>
            <div class="impact-readout" aria-live="polite">
              <span><i class="impact-legend current"></i>当前：<b>${currentLabel}</b></span>
              <span><i class="impact-legend next"></i><span id="impact-label">停留在选项上查看预览</span></span>
            </div>
            <div class="impact-ranking" id="impact-ranking" aria-live="polite"></div>
          </div>
        </details>
        <div class="choices" role="radiogroup" aria-labelledby="q-text">
          ${L.CHOICES.map((c, i) => `
            <button type="button" class="choice${answers[qIndex] === c.value ? ' selected' : ''}" role="radio" aria-checked="${answers[qIndex] === c.value}" data-value="${c.value}">
              <span class="choice-key" aria-hidden="true">${i + 1}</span><span class="choice-label">${c.label}</span>
              <span class="choice-impact" data-direction="${Math.sign(previews[i].points)}"><b>${pointLabel(previews[i].points)}</b><small>→ ${scoreLabel(previews[i].next)}</small></span>
            </button>`).join('')}
        </div>
        <div class="quiz-nav">
          <button type="button" class="btn ghost" data-act="prev" ${qIndex === 0 ? 'disabled' : ''}>← 上一题</button>
          ${typeof answers[qIndex] === 'number' && qIndex < total - 1 ? '<button type="button" class="btn ghost" data-act="next">下一题 →</button>' : ''}
          ${isComplete(answers) ? `<a class="btn primary" href="${M().result}">查看结果</a>` : ''}
        </div>
      </section>`;
    const quiz = app.querySelector('.quiz');
    const details = quiz.querySelector('.impact-panel');
    const nextDot = quiz.querySelector('#impact-next');
    const previewLabel = quiz.querySelector('#impact-label');
    const ranking = quiz.querySelector('#impact-ranking');
    const preview = value => {
      const i = L.CHOICES.findIndex(c => c.value === value);
      const item = previews[i];
      nextDot.hidden = !item || item.next === null;
      if (item && item.next !== null) nextDot.style.left = pct(item.next);
      previewLabel.textContent = item ? `选择后：${scoreLabel(item.next)}` : '停留在选项上查看预览';
      const nextAnswers = answers.slice();
      if (item) nextAnswers[qIndex] = value;
      const hasAnswer = nextAnswers.some(v => typeof v === 'number');
      const result = hasAnswer ? L.previewRanking(nextAnswers, CHARS, quick ? seed : null) : null;
      const heading = item && value !== answers[qIndex] ? '选择后预计 MBTI' : '当前预计 MBTI';
      ranking.innerHTML = `<p class="impact-rank-title">${heading}：<b>${result?.type || '—'}</b>${result?.pattern.includes('?') ? ` <small>（当前轴向 ${result.pattern}）</small>` : ''}</p>
        <p class="impact-rank-sub">Top 5 相似角色</p>
        <ol class="impact-rank-list">${result ? result.top.map(({ c, d }) => `<li><span>${esc(c.name)}</span><b>${L.similarity(d)}%</b></li>`).join('') : '<li><span>待作答</span><b>—</b></li>'.repeat(5)}</ol>
        <p class="note impact-note">${quick ? '未答及中立维度由骰子决定。' : '未答按 0 计，优先匹配当前轴向。'}</p>`;
    };
    details.addEventListener('toggle', () => {
      if (!details.isConnected) return;
      showImpact = details.open;
      quiz.classList.toggle('show-impact', showImpact);
    });
    quiz.querySelectorAll('.choice').forEach(button => {
      const value = Number(button.dataset.value);
      button.addEventListener('pointerenter', () => preview(value));
      button.addEventListener('focus', () => preview(value));
      button.addEventListener('pointerleave', () => preview(button === document.activeElement ? value : answers[qIndex]));
      button.addEventListener('blur', () => preview(answers[qIndex]));
    });
    preview(answers[qIndex]);
  }

  function answer(value) {
    answers[qIndex] = value;
    save();
    const total = M().count;
    if (qIndex < total - 1) { qIndex += 1; viewQuiz(); }
    else if (isComplete(answers)) { pendingReveal = true; location.hash = M().result; }
    else { qIndex = answers.findIndex(v => typeof v !== 'number'); viewQuiz(); }
  }

  // ---------- 結果 ----------
  function viewResult(m) {
    mode = m;
    const saved = load();
    if (!saved || !isComplete(saved.a)) { location.hash = '#/'; return; }
    answers = saved.a; seed = saved.seed;
    const quick = mode === 'quick';
    let user, dice = [];
    if (quick) { const qs = L.quickScore(answers, seed); user = qs.vec; dice = qs.dice; }
    else user = L.score(answers);
    const r = L.spread(L.match(user, CHARS), user);
    const c = r.best;
    const t = L.TYPES[r.type];
    const sim = L.similarity(r.d);
    const mates = r.sameType.slice(0, 4);
    const near = r.others.slice(0, 4);
    const good = L.compat(user, CHARS, c.id).slice(0, 4);
    const text = shareText(c, r.type, sim, quick);
    app.dataset.shareQuick = quick ? '1' : '';
    track(`result-char/${c.id}`, `结果： ${c.name}`, true);
    track(`result-type/${r.type}`, `结果类型： ${r.type}`, true);
    track(`mode/${quick ? 'quick' : 'full'}`, quick ? '极速模式' : '36题', true);
    const diceLabels = dice.map(i => `${L.AXES[i].negLabel}/${L.AXES[i].posLabel}`);
    app.innerHTML = `
      ${quick ? `<p class="dopa-banner"><b>极速模式判定</b>仅供娱乐。${diceLabels.length ? `<small>骰子决定的维度： ${diceLabels.join('、')}</small>` : ''}</p>` : ''}
      <section class="result spell-card g-${t.group}" data-type="${r.type}">
        <p class="spell">${spellName(r.type)}<small>${r.type}</small></p>
        <div class="result-head">
          <img class="card-img" src="img/chars/${c.id}.webp" alt="${esc(c.name)}的角色卡" width="200" height="250">
          <div class="result-main">
            <p class="result-pre">与你最像的是</p>
            <h1>${esc(c.name)}</h1>
            <p class="catch">${esc(c.catch)}</p>
            ${matchBullets(sim, quick, r.spread)}
          </div>
        </div>
        <div class="tags">${c.traits.map(x => `<span class="tag strong">${esc(x)}</span>`).join('')}</div>
        <p class="desc">${esc(c.desc)}</p>
        <div class="hero-actions">
          ${sharePanel(c, text)}
        </div>
        ${accordion('acc-more', '进一步了解角色', `
          ${worksLine(c)}
          <p class="type-blurb"><b>${r.type}「${t.name}」</b> ${t.blurb}</p>
          <p class="more"><a href="${c.url}" target="_blank" rel="noopener">在 pixiv 百科阅读「${esc(c.name)}」条目</a></p>
          ${garakutaLink(c)}`, '', true)}
      </section>

      <section class="panel plain">
        <h2>你的 8 个性格维度</h2>
        <p class="legend"><span class="axis-dot user inline"></span>你 <span class="axis-dot chara inline"></span>${esc(c.name)}${dice.length ? ` <span class="axis-dot user dice inline">${DICE_SVG}</span>骰子决定的维度` : ''}</p>
        <div class="axes">${axisRows(user, c.v, dice)}</div>
        <p class="subtype">你的次级特征 ${subTags(user) || '<span class="tag sub">中立</span>'}</p>
      </section>

      <section class="panel plain compat">
        <h2>与你最合得来的角色</h2>
        <div class="pair">
          <button type="button" class="pair-side" data-char="${c.id}">
            ${portrait(c)}
            <span class="pair-name">${esc(c.name)}</span>
            <span class="pair-role">你</span>
          </button>
          <div class="pair-link" aria-label="契合度 ${L.similarity(good[0].d)}%">
            <svg viewBox="0 0 200 80" preserveAspectRatio="none" aria-hidden="true"><path class="thread" d="M0,42 C30,10 50,72 80,44 S120,10 140,40 S175,70 200,38"/></svg>
            <span class="pair-heart" aria-hidden="true">♥</span>
            <span class="pair-score">契合度 ${L.similarity(good[0].d)}%</span>
          </div>
          <button type="button" class="pair-side" data-char="${good[0].c.id}">
            ${portrait(good[0].c)}
            <span class="pair-name">${esc(good[0].c.name)}</span>
            <span class="pair-role">${good[0].c.mbti} · ${esc(L.TYPES[good[0].c.mbti].name)}</span>
          </button>
        </div>
        <p class="note">直觉/感觉相似，其余维度互补，契合度更高。</p>
        <p class="sub-head">其他契合度高的角色</p>
        <div class="tiles small">${good.slice(1).map(mm => charTile(mm.c, `<span class="tile-sim">${mm.c.mbti} · 契合度 ${L.similarity(mm.d)}%</span>`)).join('')}</div>
      </section>

      ${accordion('acc-near', '其他相似角色', `
          ${mates.length ? `
          <h3>同类型（${r.type}）的伙伴</h3>
          <div class="tiles small">${mates.map(mm => charTile(mm.c, `<span class="tile-sim">${L.similarity(mm.d)}%</span>`)).join('')}</div>` : ''}
          <h3>不同类型的相似角色</h3>
          <div class="tiles small">${near.map(mm => charTile(mm.c, `<span class="tile-sim">${mm.c.mbti} · ${L.similarity(mm.d)}%</span>`)).join('')}</div>`, 'plain-acc')}

      <div class="cta center">
        ${quick ? '<button type="button" class="btn primary" data-act="start">进行完整测试（36题）</button><button type="button" class="btn" data-act="start-quick">再测一次（随机换题）</button>' : '<button type="button" class="btn" data-act="start">再测一次</button><button type="button" class="btn" data-act="start-quick">体验极速模式</button>'}
        <a class="btn ghost" href="#/zukan">查看角色图鉴</a>
      </div>`;
    app.dataset.copy = JSON.stringify(text);
    app.dataset.shareId = c.id;
    app.dataset.shareKind = '';
    refreshShareImage();
    if (pendingReveal) { pendingReveal = false; playReveal(c); }
  }

  // ---------- 共有されたキャラのページ(#/c/<id>) ----------
  function viewShared(id) {
    const c = BY_ID.get(id);
    if (!c) { location.hash = '#/'; return; }
    const t = L.TYPES[c.mbti];
    const mates = CHARS.filter(x => x.mbti === c.mbti && x.id !== c.id).slice(0, 8);
    app.innerHTML = `
      <section class="result g-${t.group}">
        ${charHead(c, c.mbti, `
            <p class="result-pre">测试者最像的角色是</p>
            <h1>${esc(c.name)}</h1>
            <p class="catch">${esc(c.catch)}</p>`, true)}
        ${traitTags(c)}
        ${worksLine(c)}
        <p class="desc">${esc(c.desc)}</p>
        <p class="type-blurb"><b>${c.mbti}「${t.name}」</b> ${t.blurb}</p>
        <div class="axes">${axisRows(null, c.v)}</div>
        <p class="more"><a href="${c.url}" target="_blank" rel="noopener">在 pixiv 百科阅读「${esc(c.name)}」条目</a></p>
        ${garakutaLink(c)}
      </section>
      ${mates.length ? `
      <section class="panel">
        <h2>同类型（${c.mbti}）的伙伴</h2>
        <div class="tiles">${mates.map(x => charTile(x)).join('')}</div>
      </section>` : ''}
      <div class="cta center">
        <button type="button" class="btn primary" data-act="start" data-from="shared-bottom">我也来测一测（36题）</button>
        <button type="button" class="btn" data-act="start-quick" data-from="shared-bottom">极速模式（${L.QUICK_COUNT}题）</button>
        <a class="btn ghost" href="#/zukan">查看角色图鉴</a>
      </div>`;
  }

  // ---------- 図鑑 ----------
  function viewZukan() {
    const groups = ['NT', 'NF', 'SJ', 'SP'];
    app.innerHTML = `
      <section class="zukan-head">
        <h1>16 种类型与 ${CHARS.length} 位角色</h1>
        <p class="note" id="zukan-stats-note"></p>
        <label class="search"><span class="sr">按名字搜索</span><input type="search" id="zukan-q" placeholder="按名字搜索（例如：灵梦）" autocomplete="off"></label>
      </section>
      ${groups.map(g => `
        <section class="zgroup g-${g}">
          <h2 class="zgroup-title">${L.GROUPS[g].name}<small>${L.GROUPS[g].note}</small></h2>
          ${L.TYPE_ORDER.filter(t => L.TYPES[t].group === g).map(t => {
            const list = CHARS.filter(c => c.mbti === t);
            return `
            <div class="ztype" data-type="${t}">
              <div class="ztype-head">${typeBadge(t)}<span class="count">${list.length}人</span></div>
              <p class="ztype-blurb">${L.TYPES[t].blurb}</p>
              <div class="tiles">${list.map(c => charTile(c)).join('') || '<p class="note">暂无此类型的角色。</p>'}</div>
            </div>`;
          }).join('')}
        </section>`).join('')}
      <p class="note center" id="zukan-empty" hidden>没有找到符合条件的角色。</p>`;
    const input = document.getElementById('zukan-q');
    input.addEventListener('input', () => {
      const q = input.value.trim();
      let any = false;
      app.querySelectorAll('.ztype').forEach(sec => {
        let shown = 0;
        sec.querySelectorAll('.tile').forEach(tile => {
          const c = BY_ID.get(tile.dataset.char);
          const hit = !q || [c.name, c.article, c.kana, c.ruby?.map(([name]) => name).join('')].some(name => name && name.includes(q));
          tile.hidden = !hit;
          if (hit) shown += 1;
        });
        sec.hidden = q !== '' && shown === 0;
        if (shown) any = true;
      });
      app.querySelectorAll('.zgroup').forEach(g => { g.hidden = !g.querySelector('.ztype:not([hidden])'); });
      document.getElementById('zukan-empty').hidden = any;
    });
    statsReady.then(fillPickRates);
  }

  // ---------- 詳細ダイアログ ----------
  function openDetail(id) {
    const c = BY_ID.get(id);
    if (!c) return;
    const t = L.TYPES[c.mbti];
    dialog.className = `detail g-${t.group}`;
    dialog.innerHTML = `
      <button type="button" class="close" data-act="close" aria-label="关闭">×</button>
      ${charHead(c, c.mbti, `
          <h2>${esc(c.name)}</h2>
          <p class="catch">${esc(c.catch)}</p>`)}
      ${traitTags(c)}
      ${worksLine(c)}
      <p class="desc">${esc(c.desc)}</p>
      ${pickLine(c.id)}
      <div class="axes">${axisRows(null, c.v)}</div>
      <p class="more"><a href="${c.url}" target="_blank" rel="noopener">在 pixiv 百科阅读</a> ／ <a href="#/c/${c.id}">该角色的页面</a></p>
      ${garakutaLink(c)}`;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }

  // ---------- ルーティングとイベント ----------
  function route() {
    const h = location.hash || '#/';
    if (dialog.open) dialog.close();
    track(pageOf(h));
    if (h === '#/quiz' || h === '#/quiz-quick') {
      const m = h === '#/quiz' ? 'full' : 'quick';
      if (!quizEntryApproved) {
        viewHome();
        requestQuiz(false, m, true);
        return;
      }
      if (mode !== m) { mode = m; const saved = load(); answers = saved ? saved.a : new Array(M().count).fill(null); seed = saved ? saved.seed : newSeed(); const next = answers.findIndex(v => typeof v !== 'number'); qIndex = next === -1 ? 0 : next; }
      viewQuiz();
    }
    else {
      quizEntryApproved = false;
      if (settingsDialog.open) settingsDialog.close('cancel');
      if (h === '#/result') viewResult('full');
      else if (h === '#/result-quick') viewResult('quick');
      else if (h === '#/zukan') viewZukan();
      else if (h.startsWith('#/c/')) viewShared(decodeURIComponent(h.slice(4)));
      else viewHome();
    }
    window.scrollTo(0, 0);
  }

  document.addEventListener('click', e => {
    const choice = e.target.closest('.choice');
    if (choice) { answer(Number(choice.dataset.value)); return; }
    const tile = e.target.closest('[data-char]');
    if (tile) { openDetail(tile.dataset.char); return; }
    const kind = e.target.closest('.share-kind .kind');
    if (kind) { setShareKind(kind.dataset.kind); return; }
    const ext = e.target.closest('a.btn.garakuta, a.work.link, a.btn[download], .share-body a[data-sns]');
    if (ext) {
      if (ext.matches('.btn.garakuta')) track(`garakuta/${app.dataset.shareId || ext.href.split('/').filter(Boolean).pop()}`, '前往周刊东方角色', true);
      else if (ext.matches('.work.link')) track(`work/${ext.textContent.trim()}`, '登场作品链接', true);
      else if (ext.matches('[download]')) track('share/save', '保存图片', true);
      else track(`share/${ext.dataset.sns}`, ext.textContent.trim(), true);
    }
    const tog = e.target.closest('[data-toggle]');
    if (tog) { toggleCollapse(tog); if (tog.dataset.toggle === 'share-body' && tog.classList.contains('is-open')) track('share/open', '打开分享', true); return; }
    const act = e.target.closest('[data-act]');
    if (!act) { if (e.target === dialog) dialog.close(); return; }
    // 测试入口(計測用): ボタンの data-from、なければ今の画面から
    const startFrom = el => el.dataset.from || (location.hash.startsWith('#/result') ? 'result' : location.hash.startsWith('#/c/') ? 'shared' : location.hash.startsWith('#/zukan') ? 'zukan' : 'home');
    switch (act.dataset.act) {
      case 'start': track('start/full', '开始 36 题测试', true); track(`start-from/${startFrom(act)}`, '测试入口', true); requestQuiz(true, 'full'); break;
      case 'start-quick': track('start/quick', '开始极速模式', true); track(`start-from/${startFrom(act)}`, '测试入口', true); requestQuiz(true, 'quick'); break;
      case 'resume': requestQuiz(false, 'full'); break;
      case 'prev': if (qIndex > 0) { qIndex -= 1; viewQuiz(); } break;
      case 'next': if (qIndex < M().count - 1) { qIndex += 1; viewQuiz(); } break;
      case 'close': dialog.close(); break;
      case 'copy': copy(postText(JSON.parse(app.dataset.copy || '{"head":"","detail":""}'), app.dataset.shareId), '已复制文案'); break;
      case 'copy-link': track('share/link', '复制链接', true); copy(shareUrl(app.dataset.shareId), '已复制链接'); break;
      case 'share-image': track('share/image', '分享图片', true); shareImage(); break;
    }
  });

  document.addEventListener('keydown', e => {
    if ((location.hash !== '#/quiz' && location.hash !== '#/quiz-quick') || dialog.open || settingsDialog.open || !quizEntryApproved || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key >= '1' && e.key <= '5') { answer(L.CHOICES[Number(e.key) - 1].value); e.preventDefault(); }
    else if (e.key === 'ArrowLeft' && qIndex > 0) { qIndex -= 1; viewQuiz(); }
  });

  window.addEventListener('hashchange', route);

  // 途中の回答があれば引き継ぐ(設問画面を直接開いたとき用)
  mode = location.hash === '#/quiz-quick' || location.hash === '#/result-quick' ? 'quick' : 'full';
  const saved = load();
  if (saved) {
    answers = saved.a; seed = saved.seed;
    const next = answers.findIndex(v => typeof v !== 'number');
    qIndex = next === -1 ? 0 : next;
  } else { answers = new Array(M().count).fill(null); seed = newSeed(); }
  route();
})();
