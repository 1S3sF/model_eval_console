# EvalStudio 标准协议（自建视频 / 图片后端）

自建的文本 + 参考图生视频后端（或图片后端）只要实现下面两个接口，就能在「接入设置 → R2V · 视频生成模型 / 参考图生成模型」里选择“EvalStudio 标准协议（自建后端）”直接接入，不需要改平台代码。地址、字段名都可以在接口模板里改；下面是预设的默认写法。

## 1. 提交任务

`POST {base}/generate`

请求头：`Authorization: Bearer <API Key>`（未填密钥时为 `Bearer `，后端可忽略），`Content-Type: application/json`。

```json
{
  "model": "r2v-v1",
  "prompt": "图1中的女孩在海边奔跑，镜头缓慢跟随",
  "images": ["data:image/png;base64,iVBORw0..."],
  "duration": 5,
  "ratio": "16:9"
}
```

- `images`：参考图数组，按用户添加顺序，默认是 data URL（`data:<mime>;base64,<内容>`），最多 9 张；没有参考图时不发送该字段。
- `model`、`duration`、`ratio`：未填写时不发送。

响应：

```json
{ "task_id": "task-123" }
```

## 2. 查询任务

`GET {base}/tasks/{task_id}`，请求头同上。平台按设置的间隔（默认 10 秒）反复查询。

```json
{ "status": "running" }
{ "status": "succeeded", "result_url": "https://.../video.mp4" }
{ "status": "failed", "error": "参考图人脸检测失败" }
```

- `status`：`succeeded` 表示完成、`failed` 表示失败，其他任何值（如 `queued`、`running`）都视为进行中。
- `result_url`：平台在成功后立即下载该文件，保存到本机工作台目录的 `media/`。返回的 `Content-Type` 应为 `video/mp4`、`video/webm`、`video/quicktime` 或 `image/png`、`image/jpeg`、`image/webp`。视频上限 500MB，图片上限 30MB。
- 如果结果下载地址也需要鉴权，在模板里勾选“下载结果时带上请求头”。

## 同步后端

生成很快的后端（例如图片）可以不做任务队列：把“任务 ID 字段”留空，`/generate` 直接返回 `{"result_url": "..."}`，或返回 base64 内容并把“结果格式”改为 base64。

## 接入其他服务

模板占位符：`{{apiKey}}`、`{{model}}`、`{{prompt}}`、`{{images}}`（整个数组）、`{{...images}}`（展开到所在数组）、`{{image_1}}`…（第 N 张）、`{{duration}}`、`{{ratio}}`、`{{taskId}}`、`{{result}}`。字段路径写法：`a.b`、`a[0].b`、`a.*.b`（`*` 取第一个值）。

ComfyUI 和需要签名鉴权（如可灵官方 AK/SK 生成 JWT）的接口不能直接用静态模板接入，可以用一个小后端包装成本协议。
