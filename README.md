# 东方角色性格测试（简体中文版）

回答 36 道问题，了解自己的性格类型，并从 137 位东方 Project 角色中找到与你最相似的一位。也可以查看与自己性格互补的角色、浏览完整角色图鉴，或体验只需要 5 道题的极速模式。

公开版以原创文字角色卡代替原版立绘，不包含原插画及其衍生分享图。

本项目是 [原版日文项目](https://github.com/nishikawa251/touhou-seikaku-shindan) 的本地简体中文版本，保留原版的题目顺序、评分规则、角色数据及匹配算法。它是同人娱乐测试，不是正式的 MBTI® 测评。

## 在线体验

GitHub Pages 地址：<https://renko6626.github.io/th-char/>

## 本地使用

需要 Node.js。无需安装前端依赖或构建，直接启动原项目的静态文件服务器：

```bash
npm run serve
```

打开 http://localhost:4173/ 。也可直接打开 `docs/index.html`，不过统计文件的读取及部分浏览器分享功能需要通过 HTTP 访问。

## 测试机制

- 四个基础维度：外向/内向、直觉/感觉、思考/情感、计划/随性，确定 16 种类型之一。
- 四个次级维度：泰然/敏感、谋略/坦率、好战/温和、成熟/天真，用于进一步区分同类型的角色。
- 正式测试共 36 题；极速模式随机抽取 5 题，未回答的维度及中立回答的维度通过随机数决定，仅供娱乐。
- 剧透模式默认开启，在进入测试前可通过弹窗选择是否启用。答题时可以查看每个选项影响的维度、原始加分方向，以及选择后的预计归一化得分；同时实时显示预计 MBTI 与前五名相似角色，停留在选项上或使用键盘聚焦即可预览选择后的变化，不会改变答案。可随时收起预览。
- 角色匹配、评分与相性算法位于 `docs/logic.js`，页面交互位于 `docs/app.js`。

## 维护数据

`docs/data.js` 是生成文件，请在以下源文件中修改数据，再运行 `npm run data`。

- `tools/characters.json`：角色 ID、中文名、原版 Pixiv 文章名和图片位置。
- `tools/profiles/part*.json`：八轴分数、评语、主要特质及介绍。
- `tools/overrides.json`：对角色档案字段的个别覆盖。
- `tools/meta.json`：原版日文读音（保留用于搜索）及中文登场作品名。
- `tools/ruby.json`：原版日文姓名读音分段，仅保留作为原始元数据。
- `tools/works.json`：作品名对应的原作页面地址。
- `tools/garakuta.json`：东方我乐多丛志的角色相关文章。

启动服务器后打开 http://localhost:4173/tools/review.html 可在中文维护工具中检查全部角色的文案及分数。编辑模式可修改评语、主要特质和介绍，修改暂存在浏览器中；导出得到的 `overrides.json` 可替换原文件，再运行数据生成命令。

```bash
npm run data
npm test
```

原版测试包含角色匹配与随机作答分布检查，中文版额外验证剧透模式的预览得分与原算法一致。

## 生成分享页和分享图

```bash
npm run data
npm run share
python3 tools/og.py
```

图片生成工具使用 Python 的 Pillow 和简体中文字体（Linux 默认由 fontconfig 查找 Noto Sans CJK SC，Windows 默认使用微软雅黑；可通过 `OG_FONT`、`OG_FONT_BOLD` 指定字体文件，TTC 字体可通过 `OG_FONT_INDEX` 指定索引）。网站本身不需要 Python 或 Pillow。

分享页位于 `docs/s/`，包含普通模式与极速模式两种版本；图片位于 `docs/img/og/`，包括 1200×630 简洁版、极速版和 1200×900 详细版，以及首页分享图。默认生成适合本地访问的相对链接。如果日后在已确定的公开地址托管，可设置 `SITE_URL`（含站点路径）重新生成分享页的绝对 OGP 地址，并更新首页的 OGP 和 Sitemap 配置。实时分享链接会使用当前网站地址。

公开版的 `tools/og.py` 同时生成 `docs/img/chars/` 下的原创文字角色卡。仓库不包含原版角色素材；所有分享图均使用文字卡，不需要外部图片。

## 统计

本地中文版关闭了原版的 GoatCounter 访问分析，不向原作者的统计服务发送数据。图鉴里显示的占比保留了原版 `docs/stats.json` 的历史统计，并在界面上明确标识为原版测试结果。

## 来源与许可

- 原作项目：[nishikawa251/touhou-seikaku-shindan](https://github.com/nishikawa251/touhou-seikaku-shindan)，作者 [@nishikawa_huton](https://x.com/nishikawa_huton)。
- 原版角色插画（本公开版本未收录）：[粗茶](https://x.com/socha1980)。插画版权归原作者，不属于代码的 MIT 许可范围，请勿擅自转载或再分发。
- 角色性格参考：[Pixiv 百科](https://dic.pixiv.net/)；角色中文译名参考 [THBWiki](https://thwiki.cc/官方角色列表/纯文字列表)。
- [东方 Project 二次创作指南](https://touhou-project.news/guideline/)。
- 程序（HTML、CSS、JavaScript 及工具脚本）沿用 MIT License，详见 `LICENSE`。原始角色介绍和判定数据是同人创作资料。
- 仓库保留原版 Zen Maru Gothic 字体文件（SIL Open Font License 1.1），中文版界面改用本地简体中文系统字体。
