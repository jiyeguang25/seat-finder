# seat-finder · 教室座位图

一个**纯前端、零依赖、离线可用**的小工具：在手机上点几下，画出教室的门、过道和「我/朋友坐在哪」，一键生成 PNG 图片，保存或分享到 QQ / 微信，再也不用口头描述位置。

代码由本会话从零编写，思路参考了 [seating-chart-5000](https://github.com/michielvgrootel-afk/seating-chart-5000) 等排座项目（未复制其代码）。

## 打开就用

- **最简单**：用手机浏览器直接打开仓库里的任一 `.html` 文件（把仓库下载/解压到手机即可）。
- **无需安装、无需联网、无后端**：所有计算都在浏览器里完成，图片不会上传。
- 也支持任意静态托管（GitHub Pages 等）。

## 版本（6 种常见布局）

| 版本 | 文件 | 说明 |
|---|---|---|
| 普通教室 | `classroom.html` | 左中右三块 + 两条过道，最常用（默认推荐） |
| 阶梯教室 | `lecture.html` | 扇形排布，前排窄、后排宽，逐排抬高 |
| 报告厅 / 剧院式 | `theater.html` | 面向舞台的连排座椅，中间一条通道，容量优先 |
| 圆桌研讨室 | `roundtable.html` | 圆桌围坐，带桌号，适合小组讨论 / 研讨会 |
| U 型会议厅 | `conference.html` | U 形围坐、面向前方主讲人，中间会议桌 |
| 小组圆桌培训室 | `workshop.html` | 多张圆桌 + 讲师白板，培训互动场景 |

布局形态参考了高校活动场地常见布置说明（[Aurora University Event Setup Options](https://aurora.edu/about/administration/events-management/setup-options.html)：Lecture/Theater、Classroom、Conference、U-Shaped 等）及常见会议摆台形式（剧院式、课堂式、U 型、回型、圆桌式等）。

打开 `index.html` 可选择版本；每个版本页面右上角下拉菜单也能随时切换。

## 怎么用

1. 打开任一版本，画布会按默认排数/列数画出教室。
2. **门**：默认在左侧靠边的两个门；点「🚪 门在」可切到左/右/前/后侧，或选「门（两侧）」模式点教室的墙。
3. **讲台 / 黑板 / 电脑**：已画在教室前方，无需再选。
4. 选「🪑 我的座位」→ 点座位标记；「＋ 加同学」可添加朋友并用不同颜色标记多人。
5. 排数/列数：点击增加，长按减少；过道可开关、切换宽窄。
6. 点「生成图片」→ 预览 → 保存图片或分享到 QQ。QQ / 微信内置浏览器通常不支持系统分享接口，会自动保存图片，从相册发到 QQ 即可。
7. 生成的图片底部印有本项目仓库地址：`https://github.com/jiyeguang25/seat-finder`

## 开发与重新生成版本页

版本页由 `_template.html` 用 `gen_pages.py` 批量生成，共用逻辑在 `app.js`（引擎）、`layouts.js`（6 种布局定义）、`app.css`（样式）。改完模板/布局后运行：

```bash
python gen_pages.py
```

## 许可

MIT
