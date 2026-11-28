// 東方キャラ性格診断 — 設問・採点・マッチングのロジック(ブラウザと Node の両方で動く)
(function (root) {
  'use strict';

  // 8軸。前半4つが MBTI の基本軸、後半4つが 16タイプを細分化するサブ軸。
  // スコアは -1〜+1。正が pos 側、負が neg 側。
  const AXES = [
    { key: 'ei', main: true, pos: 'E', neg: 'I', posLabel: '外向', negLabel: '内向', posDesc: '从社交中获得能量', negDesc: '从独处中获得能量' },
    { key: 'sn', main: true, pos: 'N', neg: 'S', posLabel: '直觉', negLabel: '感觉', posDesc: '追寻想象和灵感', negDesc: '重视现实与切身感受' },
    { key: 'tf', main: true, pos: 'T', neg: 'F', posLabel: '思考', negLabel: '情感', posDesc: '凭道理和逻辑做决定', negDesc: '凭内心感受与情感决定' },
    { key: 'jp', main: true, pos: 'J', neg: 'P', posLabel: '计划', negLabel: '随性', posDesc: '喜欢安排与规律', negDesc: '喜欢顺其自然和自由' },
    { key: 'at', main: false, posLabel: '泰然', negLabel: '敏感', posDesc: '自信而不易动摇', negDesc: '心思细腻，容易在意' },
    { key: 'hs', main: false, posLabel: '谋略', negLabel: '坦率', posDesc: '善于博弈，难以看透', negDesc: '表里如一，直率坦诚' },
    { key: 'ag', main: false, posLabel: '好战', negLabel: '温和', posDesc: '争强好胜，乐于应战', negDesc: '不喜争斗，为人平和' },
    { key: 'mt', main: false, posLabel: '成熟', negLabel: '天真', posDesc: '沉着稳重，成熟老练', negDesc: '好奇心旺盛，天真烂漫' },
  ];

  // dir: +1 なら「そう思う」が pos 側、-1 なら neg 側に加点
  const QUESTIONS = [
    { axis: 'ei', dir: +1, text: '听说神社要举办宴会时，即使没受到邀请，我也想去参加。' },
    { axis: 'sn', dir: +1, text: '我喜欢想象“如果……会怎么样”。' },
    { axis: 'tf', dir: +1, text: '朋友向我倾诉烦恼时，我常常先考虑怎样解决问题，而不是先说“我理解你”。' },
    { axis: 'jp', dir: +1, text: '如果不提前安排好行程，我就会觉得不安。' },
    { axis: 'at', dir: +1, text: '我通常对自己的能力和想法很有信心。' },
    { axis: 'ei', dir: -1, text: '如果没有独自安静度过的时间，我就会感到非常疲惫。' },
    { axis: 'sn', dir: -1, text: '比起不知道有没有用的内容，我更喜欢马上能用上的知识。' },
    { axis: 'tf', dir: -1, text: '即使是正确的话，如果可能伤害到对方，我也会换一种说法，或选择不说。' },
    { axis: 'jp', dir: -1, text: '作业或约定的事情，我往往到了最后关头才认真起来。' },
    { axis: 'hs', dir: +1, text: '为了达成目标，隐藏真实想法或运用一些策略是很正常的。' },
    { axis: 'ei', dir: +1, text: '即使是第一次见面的人，我也能轻松地上前搭话。' },
    { axis: 'sn', dir: +1, text: '比起细节，我更在意整体的意义，以及“为什么会这样”。' },
    { axis: 'tf', dir: +1, text: '做决定时，比起感受，我更看重事情是否合乎逻辑。' },
    { axis: 'jp', dir: +1, text: '我的书桌和房间通常收拾得井井有条。' },
    { axis: 'ag', dir: +1, text: '如果有人向我发起挑战，我就忍不住想要应战。' },
    { axis: 'ei', dir: -1, text: '比起在人群中热热闹闹地玩，我更喜欢和少数几个人深入交流。' },
    { axis: 'sn', dir: -1, text: '比起尝试新方法，我更相信经过时间检验的可靠方法。' },
    { axis: 'tf', dir: -1, text: '看到遇到困难的人，不管对自己有没有好处，我都无法放着不管。' },
    { axis: 'jp', dir: -1, text: '按当天的心情改变计划，反而让我觉得很有趣。' },
    { axis: 'mt', dir: +1, text: '身边的人经常说我“很沉稳”“很成熟”。' },
    { axis: 'ei', dir: +1, text: '比起独自在脑海中思考，我更喜欢和别人边聊边整理思绪。' },
    { axis: 'sn', dir: +1, text: '像结界另一边那样从未有人见过的世界，非常吸引我。' },
    { axis: 'tf', dir: +1, text: '讨论时如果发现对方说得不合理，我就忍不住想指出来。' },
    { axis: 'jp', dir: +1, text: '即使有些麻烦，我也想认真遵守规则和约定。' },
    { axis: 'at', dir: -1, text: '曾经的失败或别人说过的话，往往让我很久都放不下。' },
    { axis: 'hs', dir: -1, text: '我的想法常常直接表现在脸上或态度中。' },
    { axis: 'ag', dir: -1, text: '如果事情可能发展成争吵，我更愿意退让一步，让大家和气相处。' },
    { axis: 'mt', dir: -1, text: '发现有趣的东西时，我往往顾不上之后的事情，马上就沉迷其中。' },
    { axis: 'ei', dir: -1, text: '休息日最适合待在自己的房间里或泡在图书馆中度过。' },
    { axis: 'sn', dir: -1, text: '比起谈论遥远的梦想，我更愿意享受眼前的饭菜、茶水和四季风景。' },
    { axis: 'tf', dir: -1, text: '现场的气氛与大家的心情是否融洽，对我而言最重要。' },
    { axis: 'jp', dir: -1, text: '即使还有事情要做，一旦发现有趣的东西，我也会被它吸引过去。' },
    { axis: 'at', dir: +1, text: '遇到意料之外的事情时，我通常也不会慌乱。' },
    { axis: 'hs', dir: +1, text: '我比较擅长捉弄别人，或巧妙地说服别人。' },
    { axis: 'ag', dir: +1, text: '对于无法认同的事情，无论对方是谁，我都会明确反驳。' },
    { axis: 'mt', dir: +1, text: '我经常承担照顾年纪比我小的人的角色。' },
  ];
  // {漢字|よみ} を外した素の文(コピー用や読み上げ用)
  const plainText = s => String(s).replace(/\{([^|{}]+)\|[^}]*\}/g, '$1');

  const CHOICES = [
    { value: 2, label: '同意' },
    { value: 1, label: '比较同意' },
    { value: 0, label: '中立' },
    { value: -1, label: '比较不同意' },
    { value: -2, label: '不同意' },
  ];

  // 16タイプの呼び名(本診断オリジナル)と気質グループ
  const TYPES = {
    INTJ: { name: '孤高的策谋家', group: 'NT', blurb: '目光长远，独自谋划，随后默默付诸行动。' },
    INTP: { name: '求知的学者', group: 'NT', blurb: '钻研感兴趣的事物是最大的乐趣，沉浸在逻辑与知识的世界里。' },
    ENTJ: { name: '气度不凡的统帅', group: 'NT', blurb: '设立宏伟目标，调动人与资源，把目标变为现实。' },
    ENTP: { name: '打破常规的谋士', group: 'NT', blurb: '凭好奇心和奇思妙想颠覆常识，往往成为异变的导火索。' },
    INFJ: { name: '静默的引路人', group: 'NF', blurb: '静静思索他人与世界的未来，以自己的信念提供支持。' },
    INFP: { name: '逐梦的幻想家', group: 'NF', blurb: '珍视自己的内心世界与感受，敏感而富有想象力。' },
    ENFJ: { name: '仁爱的领路人', group: 'NF', blurb: '以理想吸引他人，努力带领大家走向更好的方向。' },
    ENFP: { name: '天真烂漫的自由人', group: 'NF', blurb: '追随灵感与好奇心四处探索，让身边的人也快乐起来。' },
    ISTJ: { name: '诚实可靠的守卫', group: 'SJ', blurb: '恪守职责与规则，默默而可靠地完成任务。' },
    ISFJ: { name: '无私奉献的依靠', group: 'SJ', blurb: '为了珍视的人或地方，在不起眼的角落细心付出。' },
    ESTJ: { name: '井井有条的管理者', group: 'SJ', blurb: '明辨是非，以务实的方式安排各种事务。' },
    ESFJ: { name: '热心肠的人气王', group: 'SJ', blurb: '善于交际又乐于照顾他人，是人群中活跃气氛的核心。' },
    ISTP: { name: '独来独往的匠人', group: 'SP', blurb: '不爱扎堆，相信自己的本领与感觉，冷静而注重实践。' },
    ISFP: { name: '随性的风雅之人', group: 'SP', blurb: '珍视自己的生活节奏和喜爱之物，温和而注重感受。' },
    ESTP: { name: '豪爽的胜负师', group: 'SP', blurb: '先行动再思考，享受较量和刺激的行动派。' },
    ESFP: { name: '宴会的主角', group: 'SP', blurb: '全力享受当下，开朗热闹，善于活跃气氛。' },
  };
  const TYPE_ORDER = ['INTJ', 'INTP', 'ENTJ', 'ENTP', 'INFJ', 'INFP', 'ENFJ', 'ENFP', 'ISTJ', 'ISFJ', 'ESTJ', 'ESFJ', 'ISTP', 'ISFP', 'ESTP', 'ESFP'];
  const GROUPS = {
    NT: { name: '智略之士', note: '直觉 × 思考' },
    NF: { name: '理想之士', note: '直觉 × 情感' },
    SJ: { name: '秩序之士', note: '感觉 × 计划' },
    SP: { name: '自由之士', note: '感觉 × 随性' },
  };

  // 回答(設問順に -2〜+2、未回答は null)→ 8軸スコア(-1〜+1)
  function score(answers) {
    const sum = {}, cnt = {};
    AXES.forEach(a => { sum[a.key] = 0; cnt[a.key] = 0; });
    QUESTIONS.forEach((q, i) => {
      const v = answers[i];
      cnt[q.axis] += 1;
      if (typeof v === 'number') sum[q.axis] += v * q.dir;
    });
    return AXES.map(a => sum[a.key] / (cnt[a.key] * 2));
  }

  // 预览选项对本题所属维度的影响，不修改已保存的答案。
  // 极速模式的中立答案将由随机数决定，预览时用 null 表示尚未确定。
  function previewAnswer(answers, index, value, seed = null) {
    const quick = seed !== null;
    const q = QUESTIONS[quick ? quickPick(seed)[index] : index];
    const axisIndex = AXES.findIndex(a => a.key === q.axis);
    const points = value * q.dir;
    if (quick) {
      const previous = answers[index];
      return { axis: AXES[axisIndex], points, current: previous ? previous * q.dir / 2 : null, next: points ? points / 2 : null };
    }
    const updated = answers.slice();
    updated[index] = value;
    return { axis: AXES[axisIndex], points, current: score(answers)[axisIndex], next: score(updated)[axisIndex] };
  }

  // MBTI 4文字(E/I, S/N, T/F, J/P の順)。0 のときは neg 側の文字になるので、
  // 表示用には match() が返すキャラ側のタイプを使う。
  function typeOf(vec) {
    return (vec[0] > 0 ? 'E' : 'I') + (vec[1] > 0 ? 'N' : 'S') + (vec[2] > 0 ? 'T' : 'F') + (vec[3] > 0 ? 'J' : 'P');
  }

  function distance(u, c) {
    let d = 0;
    for (let i = 0; i < 8; i++) { const x = u[i] - c[i]; d += x * x; }
    return d;
  }
  // 距離 → 一致度(%)。8軸すべて正反対(差2)で 0%。
  function similarity(d) {
    return Math.round(100 * (1 - Math.sqrt(d / 32)));
  }

  // 人の回答は「ややそう思う」が多く、キャラの値より穏やかに出る(回答ベクトルの長さは 1.4 ほど、キャラは 1.8 ほど)。
  // そのまま距離を取ると、同じタイプの中で値の穏やかなキャラが誰にとってもいちばん近くなってしまう
  // (公開初日はマエリベリーが INFP の 65%、ルナチャイルドが INTP の 69% を取った)。
  // そこで、回答ベクトルの向きは変えずに、長さだけキャラの平均まで伸ばしてから比べる。v1.1.0 から。
  let meanLenCache = null;
  function meanLen(chars) {
    if (!meanLenCache || meanLenCache.n !== chars.length) {
      const sum = chars.reduce((a, c) => a + Math.sqrt(c.v.reduce((x, y) => x + y * y, 0)), 0);
      meanLenCache = { n: chars.length, len: sum / chars.length };
    }
    return meanLenCache.len;
  }
  function stretch(userVec, chars) {
    const len = Math.sqrt(userVec.reduce((a, x) => a + x * x, 0));
    if (!len) return userVec.slice();
    const k = meanLen(chars) / len;
    return userVec.map(x => x * k);
  }

  // まず基本4軸の向きで 16タイプを決め(ちょうど 0 の軸はどちらも可)、
  // そのタイプに属するキャラの中から、8軸の距離がいちばん近いキャラを選ぶ(距離は伸ばした回答ベクトルで取る)。
  function match(userVec, chars) {
    const u = stretch(userVec, chars);
    const fits = c => {
      for (let i = 0; i < 4; i++) {
        if (userVec[i] === 0) continue;
        if ((userVec[i] > 0) !== (c.v[i] > 0)) return false;
      }
      return true;
    };
    let pool = chars.filter(fits);
    let relaxed = false;
    if (!pool.length) { pool = chars.slice(); relaxed = true; }
    const ranked = pool
      .map(c => ({ c, d: distance(u, c.v) }))
      .sort((a, b) => a.d - b.d || (a.c.id < b.c.id ? -1 : 1));
    const best = ranked[0].c;
    const sameType = chars
      .filter(c => c.mbti === best.mbti && c.id !== best.id)
      .map(c => ({ c, d: distance(u, c.v) }))
      .sort((a, b) => a.d - b.d);
    const others = chars
      .filter(c => c.mbti !== best.mbti)
      .map(c => ({ c, d: distance(u, c.v) }))
      .sort((a, b) => a.d - b.d);
    return { best, d: ranked[0].d, type: best.mbti, relaxed, sameType, others, u };
  }


  // 同じタイプの中で表示上の一致度(%)が同じ候補が複数いるときは、
  // 回答内容から決まる固定の1人を選ぶ。同じ回答なら必ず同じキャラになる。
  // v1.1.1 では 5 ポイント以内を「僅差」として散らしたが、仲間欄に自分より高い%のキャラが見えて
  // 「なぜ選ばれない?」になったので、v1.1.2 で同率(0 ポイント差)のときだけに戻した。
  const SPREAD_MARGIN = 0;
  function answerHash(vec) {
    let h = 2166136261;
    for (const x of vec) { h ^= Math.round((x + 1) * 1000); h = Math.imul(h, 16777619) >>> 0; }
    return h / 4294967296;
  }
  function spread(result, userVec, margin = SPREAD_MARGIN) {
    const top = similarity(result.d);
    const cands = [{ c: result.best, d: result.d }, ...result.sameType].filter(x => top - similarity(x.d) <= margin);
    if (cands.length < 2) return { ...result, spread: 1 };
    const pick = cands[Math.floor(answerHash(userVec) * cands.length)];
    const sameType = [{ c: result.best, d: result.d }, ...result.sameType].filter(x => x.c.id !== pick.c.id);
    return { ...result, best: pick.c, d: pick.d, sameType, spread: cands.length };
  }
  // ---------- ドパガキモード ----------
  // 36問は多いという人向けに、5問だけで無理やり決める。基本4軸は1問ずつ、サブ軸は4つのうち1つを1問。
  // どの5問にするかは seed から毎回ランダムに選ぶ。答えなかった軸と「どちらでもない」だった軸は
  // サイコロで決めるので、当たらなくても文句は言えない。
  const QUICK_COUNT = 5;

  // seed から決まる疑似乱数(同じ seed なら同じ列を返す。結果ページを開き直しても同じ結果になるように)
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // seed → 今回の5問(QUESTIONS の添字)。基本4軸から1問ずつ、サブ4軸のうち1軸から1問
  function quickPick(seed) {
    const r = rng(seed ^ 0x5bd1e995);
    const pickFrom = axis => {
      const idx = QUESTIONS.map((q, i) => (q.axis === axis ? i : -1)).filter(i => i >= 0);
      return idx[Math.floor(r() * idx.length)];
    };
    const picks = AXES.filter(a => a.main).map(a => pickFrom(a.key));
    const subs = AXES.filter(a => !a.main);
    picks.push(pickFrom(subs[Math.floor(r() * subs.length)].key));
    return picks;
  }

  // 5問の回答(quickPick(seed) の順に -2〜+2)と seed → { vec: 8軸スコア, dice: サイコロで決めた軸の番号 }
  function quickScore(answers5, seed) {
    const r = rng(seed);
    const vec = AXES.map(() => 0);
    quickPick(seed).forEach((qi, k) => {
      const q = QUESTIONS[qi];
      const v = answers5[k];
      const i = AXES.findIndex(a => a.key === q.axis);
      vec[i] = (typeof v === 'number' ? v * q.dir : 0) / 2;
    });
    const dice = [];
    AXES.forEach((a, i) => {
      if (vec[i] !== 0) return;
      vec[i] = (r() < 0.5 ? -1 : 1) * (1 + Math.floor(r() * 3)) / 3;
      dice.push(i);
    });
    return { vec, dice };
  }

  // ---------- 相性 ----------
  // 直観/感覚だけ同じで、ほかの7軸は反対の相手を「足りないところを補い合う相性」とみなす
  function partnerVec(u) { return u.map((v, i) => (i === 1 ? v : -v)); }
  // 相性のいい順に並べたキャラ(exclude は結果に出たキャラなど外したい id)
  function compat(userVec, chars, exclude) {
    const p = partnerVec(stretch(userVec, chars));
    return chars
      .filter(c => c.id !== exclude)
      .map(c => ({ c, d: distance(p, c.v) }))
      .sort((a, b) => a.d - b.d || (a.c.id < b.c.id ? -1 : 1));
  }

  // 用当前答案运行原匹配算法；优先列出符合当前基础轴方向的候选。
  function previewRanking(answers, chars, seed = null) {
    const vec = seed === null ? score(answers) : quickScore(answers, seed).vec;
    const r = spread(match(vec, chars), vec);
    const fits = c => vec.slice(0, 4).every((v, i) => v === 0 || (v > 0) === (c.v[i] > 0));
    const rest = [...r.sameType, ...r.others].sort((a, b) =>
      Number(fits(b.c)) - Number(fits(a.c)) || a.d - b.d || a.c.id.localeCompare(b.c.id));
    const pattern = AXES.slice(0, 4).map((a, i) => vec[i] === 0 ? '?' : vec[i] > 0 ? a.pos : a.neg).join('');
    return { type: r.type, pattern, top: [{ c: r.best, d: r.d }, ...rest].slice(0, 5) };
  }

  const api = { AXES, QUESTIONS, CHOICES, TYPES, TYPE_ORDER, GROUPS, QUICK_COUNT, quickPick, plainText, score, previewAnswer, previewRanking, quickScore, typeOf, distance, similarity, stretch, match, spread, SPREAD_MARGIN, partnerVec, compat };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TohoLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
