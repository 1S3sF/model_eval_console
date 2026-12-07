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
| 模型评分、一键全流程、报告模型撰写 | 演示适配器；不代表真实模型效果 |
| 报告数据看板、章节配置、标签复核、MD 导出 | 可用，保留报告的演示标识 |
| 飞书文档 | 配置预留，尚不发布文档 |
| 小猫、小狗、飘雪、八卦小签、木鱼与轻音乐 | 本地交互，不影响模型请求 |

导航默认收起，点击左上角菜单进入自动生成、数据集、评测集、报告和接入设置。首页接入模型窗口直接显示 URL、Model ID、API Key，无系统提示词配置。八卦抽签仅供娱乐；音乐需主动播放，页面隐藏或离开聊天页即停止。支持暂停动效与系统减少动态效果偏好。

Dify 训练和评测连接独立保存于被 Git 忽略的服务端配置文件，也支持环境变量。读取应用字段后按实际 schema 渲染输入，下载对应 CSV 模板。文件上传字段暂不支持。真实生成校验结构、条数及重复题目，不自动填充演示样本，不自动重试付费请求。生成失败保留之前已完成的组。

本机配置与服务契约见 [接入文档](docs/integration.md)。仓库不包含本机密钥、生成数据或服务端配置文件。历史与结果保存在当前浏览器，聊天 API Key 仅保存在页面内存；刷新中断前端任务，不支持关页后台运行。

## Android

[下载 Android 测试包](https://github.com/1S3sF/model_eval_console/releases/download/v1.0.0/EvalStudio-1.0.0.apk)。客户端需要填写手机可访问的工作台服务地址，提供离线欢迎页；源码公开并不表示后端已部署。网页版更新由连接的服务提供，本次界面变更不修改原生包。构建与使用见 [Android 文档](docs/android.md)。

## 工程与验证

UI 位于 `src/components`，纯业务规则位于 `src/core`，编排与外部适配分别位于 `src/services`、`src/adapters`。使用 Next.js、React、Lucide 与 PapaParse；依赖版本锁定，无额外动画库。聊天氛围采用 CSS/SVG 与原生 Web Audio，音符本地合成，无外部音源和自动播放。

```powershell
npm test
npm run typecheck
npm run build
```

测试覆盖数据划分、动态字段、CSV、真实 HTTP 适配、标签复核、评分汇总、失败中断及存储恢复。验收记录见 [validation.md](docs/validation.md)。
