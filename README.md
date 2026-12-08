# seat-finder · 教室座位图

<div align="center">

**别再用文字描述「我坐在第几排第几个」了。**

在手机上点几下，画出教室的门、过道和「我 / 朋友坐在哪」，一键生成一张清晰的 PNG 座位图，保存或分享到 QQ / 微信。

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Platform: Web](https://img.shields.io/badge/platform-Web-blue.svg)](index.html)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)]()

</div>

## 预览

<div align="center">
<table>
  <tr>
    <td align="center"><b>普通教室</b><br><img src="docs/preview-classroom.png" width="220" alt="普通教室版预览"></td>
    <td align="center"><b>阶梯教室</b><br><img src="docs/preview-lecture.png" width="220" alt="阶梯教室版预览"></td>
    <td align="center"><b>报告厅 / 剧院式</b><br><img src="docs/preview-theater.png" width="220" alt="报告厅版预览"></td>
  </tr>
  <tr>
    <td align="center"><b>圆桌研讨室</b><br><img src="docs/preview-roundtable.png" width="220" alt="圆桌研讨室预览"></td>
    <td align="center"><b>U 型会议厅</b><br><img src="docs/preview-conference.png" width="220" alt="U 型会议厅预览"></td>
    <td align="center"><b>小组圆桌培训室</b><br><img src="docs/preview-workshop.png" width="220" alt="小组圆桌培训室预览"></td>
  </tr>
</table>
</div>

## 使用场景

和好朋友一起去上课，临时有事没能一起进教室？教室太大，口头说「第三排靠右」总说不清楚？

打开 seat-finder，选好教室形态 → 标出门的位置 → 点一下自己坐的座位 → 生成图片发到 QQ。对方一眼就能看到你在哪。

## 特点

- **打开就能用**：纯前端单页应用，无需安装、无需注册、无后端。
- **离线可用**：断网也能打开；所有数据只留在你的手机里，图片不会上传。
- **手机上顺手**：大按钮、点选操作，3 秒完成一张图。
- **6 种常见布局**：普通教室、阶梯教室、报告厅、圆桌研讨室、U 型会议厅、小组圆桌培训室。
- **多人标记**：「＋ 加同学」用不同颜色标出朋友的位置。
- **可调参数**：排数、列数、门的位置、过道开关与宽窄。
- **图片带落款**：生成的 PNG 底部印有仓库地址，方便朋友找到这个工具。

## 快速开始

**最省事：下载单个 HTML 就能用。** 到 [Releases](https://github.com/jiyeguang25/seat-finder/releases/latest) 下载对应布局的 `standalone-*.html`（自包含单文件，样式与脚本都已内联），下载后直接用手机浏览器打开即可，离线可用、无需其它文件。例如：

- `standalone-classroom.html` — 普通教室
- `standalone-lecture.html` — 阶梯教室
- `standalone-theater.html` — 报告厅 / 剧院式
- `standalone-roundtable.html` — 圆桌研讨室
- `standalone-conference.html` — U 型会议厅
- `standalone-workshop.html` — 小组圆桌培训室

**其它方式：** 打开仓库里的 [index.html](index.html) 选择版本，或直接打开任一版本页（例如 [classroom.html](classroom.html)，需同目录保留 `app.css` / `app.js` / `layouts.js`）。
2. 门默认在左侧靠边两个；点「🚪 门在」可切到左 / 右 / 前 / 后侧，或选「门（两侧）」模式点教室的墙。
3. 讲台 / 黑板 / 投影已画在前方，无需再选。
4. 选「🪑 我的座位」→ 点座位标记；可「＋ 加同学」标记多人。
5. 点「生成图片」→ 保存，或分享到 QQ。QQ / 微信内置浏览器不支持系统分享接口时会自动保存图片，从相册发送即可。

> 用户指南：把仓库下载 / 解压到手机，用浏览器打开 `index.html` 即可；也可以部署到任意静态托管（如 GitHub Pages）后用手机浏览器访问。

## 版本与布局依据

| 版本 | 文件 | 布局形态 |
|---|---|---|
| 普通教室 | `classroom.html` | 左中右三块 + 两条过道，最常用 |
| 阶梯教室 | `lecture.html` | 扇形排布，前排窄、后排宽，逐排抬高 |
| 报告厅 / 剧院式 | `theater.html` | 面向舞台的连排座椅 + 中间通道，容量优先 |
| 圆桌研讨室 | `roundtable.html` | 圆桌围坐 + 桌号，小组讨论 |
| U 型会议厅 | `conference.html` | U 形围坐、面向主讲人，中间会议桌 |
| 小组圆桌培训室 | `workshop.html` | 多圆桌 + 讲师白板 |

布局形态参考了高校活动场地的常见布置说明（[Aurora University — Event Setup Options](https://aurora.edu/about/administration/events-management/setup-options.html)：Lecture/Theater、Classroom、Conference、U-Shaped 等）及常见会议摆台形式（剧院式、课堂式、U 型、回型、圆桌式等）。

## 开发

纯原生 HTML / CSS / JavaScript，零依赖、零构建。目录结构：

```
index.html      版本选择入口
classroom.html 等 6 个版本页  （由 _template.html 生成）
_template.html  版本页模板
app.css         样式
app.js          共用引擎（绘制、交互、图片生成、分享）
layouts.js      6 种布局定义
gen_pages.py    版本页生成脚本
docs/           预览图
```

改动模板或布局后重新生成版本页：

```bash
python gen_pages.py
```

然后在浏览器打开 `index.html` 即可测试。欢迎提 Issue 或 PR 增加新的教室布局。

## 致谢与许可

功能思路参考了 [seating-chart-5000](https://github.com/michielvgrootel-afk/seating-chart-5000) 等排座项目，代码为从零编写，未复制其代码。

Released under the [MIT License](LICENSE).

## 更新记录
- **v1.1（2026-12-08）**：新增配置记忆（localStorage）与「位置链接」——生成的图片弹窗内可复制位置链接，朋友打开即可还原你的教室布局和座位标记；单文件版同样支持。
- **v1.0.4（2026-12-08）**：320px 极窄屏隐藏 GitHub 按钮，消除横向溢出。
- **v1.0.3（2026-12-08）**：修复窄屏标题挤压与画布压扁，360px 小屏排版正常。
- **v1.0.2（2026-12-08）**：修复部分旧手机点「生成图片」无反应的问题（`toBlob` 缺失回退 `toDataURL`）；修复小屏画布被压扁。
- **v1.0.1（2026-12-08）**：修复旧手机浏览器不显示按钮/图片的问题（CSS 变量改为字面色值），修复「加同学」与「生成图片」弹窗可同时出现的层叠问题；所有单文件版已同步修复，重新下载即可。
- v1.0.0：首发 6 种布局。

## 已知限制
- 座位为示意图，不按真实教室尺寸精确还原。
- 单文件版只含当前布局；需要其它布局请下载对应 HTML。
