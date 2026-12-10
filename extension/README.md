# CourseDesk 浏览器插件版

和桌面版同一套设计语言（共享 `src/shared/tokens.css` 的 `--s-*` 变量），面向 C 端零配置使用。

## 它是什么

一个 Chrome / Edge 的 MV3 扩展。它**不重新登录、不碰你的 cookie、不发任何外部请求**——
只读取你**已经登录并打开**的雨课堂 / 学习通页面 DOM 上渲染出来的卡片，把
「在课 / 待签到 / 作业」汇总到插件弹窗里，有新签到或接口结构变化时发系统通知。

数据全部存在 `chrome.storage.local`，不出本机。

## 目录

```
extension/
  manifest.json            MV3 清单
  icons/                   16 / 48 / 128 品牌图标（绿方 + 对勾）
  src/
    background.js          service worker：定时闹钟 → 采集 → 汇总快照 → 通知/角标
    shared/
      tokens.css           与桌面版同源的 --s-* 设计 token（色/阴影/间距/圆角/缓动）
      components.css       灵动岛胶囊、卡片、行、按钮、空状态
    popup/
      popup.html/.css/.js  弹窗：顶栏（品牌 + 灵动岛 + 设置）/ 今天 / 待办 / 页脚
    options/
      options.html/.css/.js 设置页：轮询间隔、通知开关、连接状态、接口变更
    content/
      yuketang.js          雨课堂页面采集（宽松选择器 + fieldCount 上报）
      chaoxing.js          学习通页面采集
```

## 设计要点

- **灵动岛胶囊**：顶栏中央的健康信标，常态「监控中」带呼吸点；有待签到时变琥珀「N 个待签到」，
  连接异常变红。点击可展开小卡（预留 `island__card` 浮层，居中放大动画 `card-in`）。
- **与桌面版一致**：`tokens.css` 直接镜像桌面版 `--s-*` 变量（accent #0b6e4f、阴影 3 档、8pt 间距、
  圆角 3 档、弹性缓动），插件与桌面端视觉无缝。
- **零权限焦虑**：只请求 `storage / alarms / notifications / scripting / tabs` 与两个平台 host；
  不做跨域 fetch，因此不需要任何接口密钥，也不碰登录态。

## 现场签到提醒

二维码 / 拍照 / 人脸签到，content script 会识别出来并标为「需现场 · 去现场」，通知标题也改成
「需要现场完成的签到」——只提醒你去现场操作，不尝试识别二维码或代拍，和桌面版的能力边界一致。
普通数字码 / 位置 / 手势签到仍按「去签到」正常提示。

## 接口变更检测（防"悄悄挂掉"）

content script 每次采集回报 `fieldCount`（结果对象的字段数）。background 在
`cd_drift` 里记录每个平台的基线字段数；一旦变化就弹一次「接口结构可能变了」通知并更新基线。
——只提示、不自动改，避免误报时把正确的逻辑也带偏。

## 本地加载调试

1. 打开 `chrome://extensions`，开启「开发者模式」。
2. 「加载已解压的扩展程序」→ 选择本 `extension/` 目录。
3. 登录并打开雨课堂或学习通任意页面，插件角标与弹窗即开始显示数据。

> 也可以直接下载发版里的 `CourseDesk-plug-1.2.0.zip`（[Releases](https://github.com/Qiuizi/CourseDesk/releases) 页面），解压后按上面第 2 步加载。

历史协议 / 排障资料（从旧独立仓库归档）见 [`reference/`](reference/)。

## 已知边界

- 采集依赖平台前端的 DOM 结构；平台大改版时需要按 `content/*.js` 里的选择器微调（这正是漂移检测存在的意义）。
- 二维码签到、拍照签到只做提醒，不做识别（与桌面版一致）。
- 需要至少一个平台标签页处于打开状态（这是"读登录态页面"路线的天然约束，也是它零密钥、更稳的原因）。
