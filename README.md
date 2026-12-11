# 序衡 EvalStudio

以模型聊天为首页的本地工作台，支持 Dify 训练集与评测集生成、评测报告看板和 Markdown 导出。训练数据使用金橙色，评测数据使用绿色。完整操作说明见 [使用指南](docs/user_guide.md)，网页右上角同步提供说明。

## 启动

需要 Node.js 22.18+。在项目目录运行：

```powershell
npm ci --ignore-scripts
npm run dev
```

打开 [本机工作台](http://127.0.0.1:3026)。生产模式先停止开发进程，再运行 `npm run build` 和 `npm run start`。已安装依赖时也可使用 `启动工作台.cmd`。

## 当前能力

| 功能 | 状态 |
| --- | --- |
| OpenAI 兼容聊天、连接测试、多轮历史、停止与重试 | 支持真实调用 |
| 训练 Dify：动态字段、单次与 CSV 批量生成 | 配置后支持真实调用 |
| 评测 Dify：独立连接与字段、单次与 CSV 批量生成 | 配置后支持真实调用 |
| 真实评测：被测模型推理、裁判模型打分、报告模型撰写、可设通过线 | 配置三个模型后支持真实调用 |
| Excel 评分表导出、外部平台人工评分导回 | 可用；未通过样本标红 |
| 一键全流程：训练 Dify → 评测 Dify → 推理、评分、报告 | 配置两个 Dify 与三个模型后支持真实调用 |
| 报告数据看板、章节配置、标签复核、MD 导出 | 可用，演示报告保留演示标识 |
| R2V：视频 / 参考图生成模型通用接入、参考图上传、试生成并保存到本机 | 配置后支持真实调用；素材集、训练集与人工评分开发中 |
| 飞书文档 | 配置预留，尚不发布文档 |
| 小猫、小狗、飘雪、周易算卦、木鱼与轻音乐 | 本地交互，不影响模型请求 |

导航默认收起，点击左上角菜单进入自动生成、数据集、评测集、报告和接入设置。聊天氛围位于右侧入口，点击打开可拖动的悬浮窗，收起时停止音乐，聊天区不再被上下挤占。首页接入模型窗口直接显示 URL、Model ID、API Key，无系统提示词配置。周易支持三钱六爻和梅花时间起卦，按规则展示本卦、动爻、变卦与原文，详见 [实现与来源](docs/iching.md)；音乐需主动播放，页面隐藏或离开聊天页即停止。支持暂停动效与系统减少动态效果偏好。

Dify 训练和评测连接独立保存于被 Git 忽略的服务端配置文件，也支持环境变量。读取应用字段后按实际 schema 渲染输入，下载对应 CSV 模板。文件上传字段暂不支持。真实生成校验结构、条数及重复题目，不自动填充演示样本，不自动重试付费请求。生成失败保留之前已完成的组。

被测、裁判、报告撰写三个模型连接在「接入设置」分别测试并保存到被 Git 忽略的 `.model-*.local.json`，密钥不回传浏览器。评测流程与 Excel 评分表的格式见 [接入文档](docs/integration.md#真实评测链路2026-12-11)。

本机配置与服务契约见 [接入文档](docs/integration.md)。仓库不包含本机密钥、生成数据或服务端配置文件。历史与结果保存在当前浏览器，聊天 API Key 仅保存在页面内存；刷新中断前端任务，不支持关页后台运行。

自动生成页顶部用标签切换「文本评测 Workflow」与「R2V 评测 Workflow」。R2V 的视频和参考图生成模型通过声明式接口模板接入，内置火山方舟 Seedance / Seedream、OpenAI 兼容 `/v1/videos` 网关与自建后端预设，连接保存在被 Git 忽略的 `.media-model-*.local.json`；上传和生成的图片、视频保存在被 Git 忽略的 `media/` 目录。自建后端按 [EvalStudio 标准协议](docs/media_model_protocol.md) 实现两个接口即可接入。

## 公网演示版部署

工作台的接口没有登录验证，公网部署只开放演示版。部署时设置环境变量 `NEXT_PUBLIC_EVALSTUDIO_PUBLIC_DEMO=1`，所有 `/api/*` 接口（Dify、模型配置、真实评测、聊天）在服务端统一返回 403，页面顶部显示演示版提示，只能浏览演示数据与演示聊天。该变量在构建时写入页面，修改后需要重新部署。真实使用请在本机运行。

以 Vercel 为例：在 Vercel 导入本仓库，框架选 Next.js，环境变量添加 `NEXT_PUBLIC_EVALSTUDIO_PUBLIC_DEMO=1` 后部署；之后推送到 `main` 会自动重新部署。

## Android

[下载 Android 测试包](https://github.com/1S3sF/model_eval_console/releases/download/v1.0.0/EvalStudio-1.0.0.apk)。客户端需要填写手机可访问的工作台服务地址，提供离线欢迎页；源码公开并不表示后端已部署。网页版更新由连接的服务提供，本次界面变更不修改原生包。构建与使用见 [Android 文档](docs/android.md)。

## 工程与验证

UI 位于 `src/components`，纯业务规则位于 `src/core`，编排与外部适配分别位于 `src/services`、`src/adapters`。使用 Next.js、React、Lucide、PapaParse，以及用于 Excel 评分表的 write-excel-file / read-excel-file；依赖版本锁定，无额外动画库。聊天氛围采用 CSS/SVG 与原生 Web Audio，音符本地合成，无外部音源和自动播放。

```powershell
npm test
npm run typecheck
npm run build
```

测试覆盖数据划分、动态字段、CSV、真实 HTTP 适配、标签复核、评分汇总、失败中断及存储恢复。验收记录见 [validation.md](docs/validation.md)。

## 许可证

[MIT](LICENSE)
