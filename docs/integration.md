# 真实服务接入契约

## 当前实现边界

### 训练与评测接入隔离

`/api/dify_config?purpose=training|evaluation` 区分两类配置；用途参数非法时拒绝。两者分别读取/保存 `.dify-training.local.json`、`.dify-evaluation.local.json`，并分别回退到DIFY_TRAINING_*、DIFY_EVALUATION_*。没有评测配置不会借用训练密钥。schema版本指纹包含用途，即便同URL和Key，也不能直接套用另一用途的表单或CSV。

生成请求仍复用 `/api/training` 的分批HTTP合同，使用 `config.purpose='evaluation'`、`trainRatio=0` 和动态inputs。服务端按用途选择凭据和schema；评测提示词要求reference_answer，解析同时兼容answer。产物trainingSamples为空、evaluationSamples非空、evaluationSource.kind='dify'；reducer仅写入evaluationSets。导出字段为id、question、reference_answer、category、is_demo=false。历史训练记录及演示评测记录兼容。

客户端网关完整生成并去重后，与运行开始时工作空间训练问题做标准化精确匹配，重复则不保存评测产物。真实产物不能进入演示评分管线（演示网关会拒绝 `isDemo=false` 的数据集）。没有后台持久任务、语义去重或飞书发布。

### 真实评测链路（2026-12-11）

三个模型连接按用途独立保存：`target` 被测模型（方舟部署端点）、`judge` 裁判模型、`writer` 报告撰写模型，均为 OpenAI 兼容 Chat Completions。

- `GET /api/model_config?purpose=target|judge|writer`：返回 `{name, baseUrl, modelId, configured}`，不含密钥。
- `POST /api/model_config?purpose=…`：body `{name, baseUrl, modelId, apiKey}`。服务端先实际调用一次模型，成功后才写入 `.model-<purpose>.local.json`（Git 忽略）。`apiKey` 为空且地址不变时沿用已保存的密钥。
- `POST /api/evaluation`，按 `stage` 区分：
  - `{stage:'infer', question}` → 被测模型，消息只有用户问题，不注入系统提示词 → `{answer}`。
  - `{stage:'score', question, referenceAnswer, answer}` → 裁判模型，要求只返回 JSON → `{scores:{accuracy,completeness,relevance}, feedback, autoTags}`。分数必须为 0–100，格式不符直接报错，不自动重试。
  - `{stage:'report', facts, sections}` → 报告模型 → `{conclusion, recommendations, customContent, writer}`。`facts` 只含汇总指标、标签分布和最多 20 条未通过样本摘要；`sections` 为启用的自定义章节，模型必须为每个章节返回正文。
- 前端按评测集选择网关：`isDemo=false` 走 `createLiveEvaluationGateway`，推理和打分各以 3 个并发逐条请求，失败即整体中止、不生成报告。
- 通过线随评测请求提交（默认 80），保存在 `EvaluationReport.passThreshold`。历史报告不受之后改动影响；低于通过线的样本在网页、MD 和 Excel 中标红或标为未通过。
- Excel 评分表（`write-excel-file` / `read-excel-file`）：前 12 列为评测事实与当前分数，后 6 列「人工准确性 / 人工完整性 / 人工相关性 / 人工综合得分 / 人工评语 / 人工标签」留给外部平台。导回时只读这 6 列，按样本 ID 匹配：填了人工综合得分则记为 `externalScore`，优先于三维平均；三个维度必须一起填，只填部分会报错；全空的行保留原分数。导入后指标按报告通过线重算，结论需点「按配置生成报告」重新撰写。

### 动态Dify字段合同

- `GET /api/dify_config`：服务端读取当前应用 `/info` 与 `/parameters`，返回应用名、模式、API URL、规范化字段、版本指纹，不返回Key。
- `POST /api/dify_config`：接受 `{baseUrl,apiKey}`，验证元数据成功后原子保存到本机 `.dify-training.local.json`，失败不替换旧配置。只允许同源，Key不经过浏览器持久化；临时写入文件也被gitignore覆盖。该本机服务仍不适用于无认证公网部署。
- `DatasetConfig.dify`：`{revision,inputs,instructionField,countField,outputField}`。inputs仅允许字符串、有限数字、布尔值；服务端按当前schema复核必填、选项、数值范围及长度，拒绝额外变量和不支持字段。版本指纹包含连接身份、模式及字段定义，密钥仅用于计算哈希，不回传。
- 单次、批量表单来自同一字段定义，CSV按实际变量名生成；自动控制数量的字段由 `$samples` 总数替代。解析所有行后才发起批量调用。新应用、新字段或新选项使旧版本失效，防止旧CSV错配。
- 生成要求和JSON约束只附加到用户选择的文本字段，不改变其他人物、动作、形态等字段。原有历史role/site/number请求仅在同名三字段应用中兼容重试，新增界面不依赖这些固定变量。
- Completion使用 `/completion-messages` 的answer；Workflow使用 `/workflows/run`，必须succeeded并按outputField取训练JSON字符串/数组。输出仍走原有数量、结构及去重校验，不接受任意图片或文件结果。

官方合同参考：[获取应用参数](https://docs.dify.ai/zh/api-reference/applications/get-app-parameters)、[运行工作流](https://docs.dify.ai/en/api-reference/workflow-runs/run-workflow)。本次复用已有fetch适配层和PapaParse，没有增加依赖。

### Dify训练集真实调用

已增加 `POST /api/training`，仅接受同源请求，服务器从环境变量读取Dify凭据，调用文本生成应用 `/completion-messages`。UI采用 `RunRequest.source='dify'` 选择训练生成网关；演示网关保持独立，真实训练数据不能进入演示评分。API输入为 `config`、`count`（1–10）、`offset` 和已生成问题 `excluded[]`。完整配置必须为训练专用（trainRatio=1）、10–100条、合法角色和校园/职场/生活场景。每批返回结构校验后的 `samples[]` 与 `messageId`，不返回凭据。

数据集 `isDemo=false`、`source={kind:'dify',messageIds:[]}`，全部放入trainingSamples。只在完整数量及跨批去重通过后发布dataset事件；JSONL不含演示字段。真实生成可以付费，因此不自动重试。每请求90秒超时；未来若需更大规模，应增加持久任务与人工质量审核。此接口不接管独立评测集、真实评分、报告编写或飞书发布。

已比较官方 [Dify Node SDK](https://github.com/langgenius/dify/tree/main/sdks/nodejs-client)（MIT）与标准fetch；本次仅单一文本生成调用，沿用现有fetch适配器以避免额外依赖。

结果导航拆分为 `/results/datasets`、`/results/evaluation` 和 `/reports`。`/results` 兼容显示报告页面，报告详情路径不变。报告数据看板读取选中报告的指标和标签，不新增评分来源；自定义章节、导出MD及飞书配置与原有合同一致，飞书仍未实现远端发布。

精简后的网页只设聊天、自动生成、查看结果、接入设置四个入口。页面收敛不改变服务调用边界：聊天可以真实调用，其余流程仍为演示；保存地址不代表已连接。`/dashboard` 改为自动生成页，`/results` 汇总产物，`/reports` 为结果页兼容入口，报告详情链接保持可用。

数据、评测与报告流程仍由 `src/adapters/demo-gateway.ts` 实现演示网关，`src/services/run-workflow.ts` 编排运行；没有服务端持久任务执行器。**真实聊天已实现 `POST /api/chat`**，由本机后端直接转发 OpenAI 兼容请求，与演示评测网关分离。接入设置中的 Dify 与评测模型地址仍只是配置档案。

不要仅填写评测配置地址就移除演示标识。聊天密钥由用户在聊天页输入，短暂保留在当前页面内存，仅随本站请求转发到指定模型，不写入会话或本地存储。未来 Dify / 评测凭据应由服务端配置，不向前端下发。

## 已实现：真实聊天接口

接入窗口的「测试连接」复用 `POST /api/chat`，发送一条用户测试消息，使用与真实聊天完全相同的URL解析、Model ID及Bearer Key传递、响应解析、错误处理和超时机制。测试不添加系统消息，不创建聊天会话，不保存回复内容。测试期间配置不可修改，关闭窗口中止请求；成功标记仅适用于当前窗口测试的配置，不写入localStorage。保存与验证分离，未测试配置不显示连接成功。Dify与报告模型的资料保存不经过此测试，也不代表已真实连接。

`POST /api/chat`，JSON请求为 `{ model: { name, baseUrl, modelId }, apiKey?, messages: [{ role, content }] }`。角色支持 system/user/assistant，最后一条必须是用户消息；最多40条，每条最多8,000字符，总请求最多128KB。网页只发送用户和助手对话，不注入系统提示词，也忽略旧会话中保存的提示词。直接调用接口时仍允许显式 system 消息。返回 `{ reply: string }`，错误返回 `{ error: string }`。

- 首页直接显示聊天，点击“接入模型”打开地址窗口；模型标识和密钥默认折叠。`modelId` 可省略或为空，此时上游请求不包含 `model` 字段，由已绑定模型的服务决定使用哪个模型。需要标识或鉴权的服务须展开补充设置填写。
- Base URL 自动补 `/chat/completions`，完整地址不重复补路径；支持 HTTP/HTTPS、可选 Bearer Key、纯文本及文本内容块响应。不实现 Responses API、工具调用、视觉输入、Azure特有鉴权或流式SSE。
- 请求超时60秒，支持取消；错误码401/403/404/429保留为可读状态，服务端不回显上游错误正文以避免泄露密钥。禁止携带密钥跟随重定向。
- 本机服务只绑定127.0.0.1；接口校验同源 Origin，不开放CORS。当前不是可公开部署的多用户模型代理；若以后开放公网，需要另行设计登录、凭据、端点许可与请求限额。
- 未提供真实供应商地址或密钥时，仅可验证本地协议模拟服务，不能据此宣称已联调用户的训练模型。

## 新增预留合同

- `RunRequest.kind='batch'`：包含 `configs[]` 与 `filename`，最多50组；每组产物带 `generation.mode/batchId/filename/row`，任务事件按组更新。
- `WorkspaceState.evaluationSets`：使用统一样本集合类型保存纯评测数据，`trainRatio=0`、训练样本为空。`evaluationSource` 记录 knowledge/benchmark/rewrite、来源名称/ID、要求和可选来源数据集ID。真实知识库/基准/改写通过独立 Dify 工具适配，不能把登记的名称当作已读取内容。
- `WorkspaceState.reportSettings`：章节列表与飞书目标（`writer` 字段仅用于演示报告的显示）。真实报告的 `document.mode='live'`，`writer` 为撰写时的服务端模型公开信息，`customContent` 保存自定义章节正文。Markdown 与网页共用章节选择和顺序，不开放正文编辑器。
- 飞书窗口仅保存目标链接，无授权、API发布或写入。真实接入需明确发布权限、目标类型与文档写入映射。

## 调用路径

```text
网页 → 本站后端 → Dify 数据生成工作流
网页 → 本站后端 → 火山方舟已部署模型（直接调用）
网页 → 本站后端 → 裁判模型（样本评分）/ 报告撰写模型（直接调用）
```

火山方舟训练不在该编排中。Dify 也不代理本方案的模型推理调用。

## 最小网关接口

### 评分标签合同

`scoreSamples` 返回的每条 `ScoredSample` 可增加 `autoTags: [{ label, reason }]`。例如：

```json
{"id":"sample-1","autoTags":[{"label":"回答不完整","reason":"遗漏了退款时限"}]}
```

这是评分结果中的新增字段示例；完整结果仍需包含问题、参考答案、模型回答、分数及评分说明。通过样本 `id` 与评测集对应。Dify 适配器未来将真实输出映射到该合同，本次没有新增 Dify HTTP 调用或服务端标签存储接口。

每条最多20个标签，标签1–30字，自动标签必须附非空依据。字段可省略以兼容原有评分服务。`manualTags` 为网页人工复核专用，自动评分接口不得返回该字段，格式不合法会停止报告生成。人工标签存在时（包括空数组）覆盖自动标签；恢复自动标签时删除人工覆盖，自动标签及依据始终保留。

标签复核保存在当前浏览器，与报告关联，不修改数值评分。报告显示标签计数及占全部样本的比例，多标签总占比可能超过100%。MD导出始终附带标签统计和复核明细，即使样本正文章节被关闭。整批评分完成后才开放报告内复核，暂未实现评分过程的增量结果推送。

以源码类型为准：

| 方法 | 输入 | 输出 / 事件 |
|---|---|---|
| `generateDataset` | `DatasetConfig`：主题、要求、数量、训练比例 | 训练样本与独立评测样本组成的 `Dataset` |
| `inferSamples` | 选定数据集、模型配置、进度回调 | 按 `sampleId` 关联的 `Prediction[]`；每批更新已完成数量 |
| `scoreSamples` | 数据集、模型回答、进度回调 | 与评测集逐条对应的 `ScoredSample[]`，包含三个维度评分、说明和 `scoreSource` |
| `writeReport` | 任务 ID、数据集、模型配置、完整评分结果、通过线、报告设置 | 带数据来源、模型快照、指标、结论、建议及 `document` 的 `EvaluationReport` |

`executeWorkflow` 对外发出 `stage`、`progress`、`dataset`、`report` 事件。生成数据后立即保存产物；模型推理或评分失败时不调用下游报告。评分返回集合与评测集不匹配时中止。

## 后续实现步骤

1. **确认 API 合同**：拿到 Dify 已发布工作流的实际变量和输出结构；确认方舟模型基础地址、Endpoint、鉴权、消息协议、调用限制与错误结构。工作流标识只是档案，不预设它能替代 Dify 应用 API Key。
2. **增加本站服务端适配层**：密钥放在服务端环境变量；前端只提交非敏感配置/任务引用。服务端分别实现 Dify 数据生成、直接模型调用、Dify 判分与报告整理，映射到稳定的领域类型。不要在 `core` 中导入 SDK。
3. **明确真实评分规则**：当前三维指标与80分阈值是演示约定，真实评分应确定评判模型、提示词和标准。指标继续由样本结果计算，文字报告不能覆盖或虚构统计数值。
4. **增加持久任务和产物存储**：当前前端定时器与 localStorage 不能支持关页后持续运行或多人协作。真实长任务应保存在服务端并返回任务 ID，网页订阅/查询进度；数据库和部署方案届时根据运行环境确定。
5. **切换模式与验证**：用固定小规模真实数据验证生成、无交叉划分、样本 ID 对齐、API 失败、限流、部分结果、重连与报告追溯，再显式新增真实模式。真实产物使用独立类型/标识，不能沿用当前 `isDemo: true`。

第 2、3、5 步的模型推理、裁判评分和报告撰写已按「真实评测链路」实现，一键全流程见下节；服务端持久任务、自动重试、后台续跑和跨浏览器同步仍未实现。

### 真实一键全流程

`RunRequest` 新增 `{kind:'pipeline', source:'dify', config, evaluationConfig, model, passThreshold}`：`config` 为训练集配置（`trainRatio=1`），`evaluationConfig` 为评测集配置（`purpose='evaluation'`、`trainRatio=0`），两者共用主题和生成要求，各带对应 Dify 应用的 `dify` 表单。总数按比例拆分（`splitPipelineCount`，训练数四舍五入）。`executeWorkflow` 依次生成训练集、评测集，评测题与本次训练题标准化后重复即中止且不保存评测集，然后进入真实评测链路。不带 `source` 的旧 `pipeline` 请求仍走演示网关，供历史记录重跑。

## R2V 媒体模型接入壳子

视频生成模型和参考图生成模型使用同一套声明式模板接入（`src/core/media-template.ts`、`src/core/media-request.ts`），覆盖三类常见接口：异步任务（提交 → 任务 ID → 查询 → 结果链接，如火山方舟、阿里百炼）、同步接口（直接返回结果）、OpenAI 兼容 `/v1/videos` 网关。预设见 `src/core/media-presets.ts`，只是起点，使用前按模型官方文档核对字段。自建后端协议见 [media_model_protocol.md](media_model_protocol.md)。

| 接口 | 作用 |
| --- | --- |
| `GET/POST /api/media_model_config?purpose=video\|image` | 读取（不含密钥）/ 校验并保存连接；保存不调用模型 |
| `POST /api/media_generation?purpose=…` | `action`：`preview` 渲染请求（密钥打码、长内容截断，不调用模型）；`submit` 提交；`poll` 查询一次，完成即下载 |
| `POST /api/media_files` | 上传参考图（PNG / JPEG / WebP，≤10MB，同源校验） |
| `GET /api/media_files/{id}` | 读取本机保存的图片或视频 |

- 连接保存在 `.media-model-{video|image}.local.json`（权限 0600、原子写入），API Key 留空且提交地址不变时沿用旧密钥。
- 媒体文件保存在 `media/<uuid>.<扩展名>`，编号经正则校验，不能读取目录外文件。
- 本机图片默认以 data URL 或纯 base64 发送；只接受公网链接的接口需要先有对象存储（尚未实现）。
- 结果链接通常 24 小时失效，任务成功后立即下载。查询由页面驱动，关闭页面后停止查询（模型侧任务继续）。

## 公网演示版开关

`NEXT_PUBLIC_EVALSTUDIO_PUBLIC_DEMO=1` 时，`src/proxy.ts` 对 `/api/:path*` 一律返回 403（`{error}`，不缓存），判断逻辑在 `src/core/public-demo.ts`。所有真实调用都经由 `/api` 路由处理器，项目没有 Server Function，因此这一处拦截覆盖全部服务端入口；新增服务端入口时必须保持在 `/api` 下或自行检查开关。前端只在外壳显示提示，各功能通过接口的 403 错误文案说明不可用。该变量在 `next build` 时内联，修改后需重新构建。

## Dify 官方参考

[Run Workflow](https://docs.dify.ai/en/api-reference/workflow-runs/run-workflow) 使用 `POST /workflows/run`，输入包括实际工作流变量 `inputs`、`response_mode` 与用户标识 `user`。支持 blocking 和 streaming；streaming 返回 SSE，适合展示长流程进度。任务 ID 与运行 ID用途不同，后续服务端需分别保留，并按实际安装的 Dify 版本核对事件合同。

评分/报告可以在一个工作流内完成，也可以分开部署；通过适配器满足上述分阶段接口，页面不绑定 Dify 特定节点。真实生成时还需独立验证训练集与评测集内容去重及业务有效性，演示 ID 去重不能替代业务数据质量检查。
