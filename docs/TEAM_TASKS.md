# 四人任务清单与工作边界

原则：项目只使用一套外部多模态 AI，但共用的是连接能力，不是业务职责。任何图片都只由 B 的视觉服务识别一次；C 只能消费标准 `VisionResult`，不得再次上传图片给模型。

## 公共 AI 层归属

| 文件 | 所有者 | 可以做什么 | 禁止放入什么 |
| --- | --- | --- | --- |
| `providers/ai/client.py` | A 维护接口稳定性，B/C 共同使用 | 鉴权、HTTP、超时、重试、错误转换 | Prompt、货架规则、推荐规则 |
| `providers/ai/vision_provider.py` | B | 图片请求、视觉 Prompt、视觉 JSON 解析 | 价格、库存、推荐、路线 |
| `providers/ai/llm_provider.py` | C | 对话 Prompt、Function Calling、工具决策 | 原始图片处理、货架分配 |
| `packages/contracts`、`schemas.py` | A 审核 | 公共输入输出类型 | 未经讨论的临时字段 |

修改共享客户端时，B/C 必须通知对方；修改 `VisionResult` 时必须同步修改 B 测试、C 测试和 TypeScript 契约。

## A：平台、数据与价格

工作目录：

- `services/api/app/modules/catalog/`
- `services/api/app/modules/pricing/`
- `services/api/app/data.py`
- `services/api/app/schemas.py`
- `services/api/app/providers/ai/client.py` 的公共传输约束
- `services/api/tests/test_a_*`

任务：

1. 将内存数据替换为 SQLite，设计 Product、Category、Zone、Shelf、PriceRecord。
2. 完成商品、库存、分区、货架、历史价格接口。
3. 完善价格权重、行情缺失兜底和解释字段。
4. 维护公共 Schema 和数据库迁移，审核跨角色接口变化。
5. 维护部署、环境变量、`develop` 集成和稳定版本。

禁止越界：不写视觉 Prompt；不写 Agent Prompt；不把模型密钥放入代码。

本地验收：

```powershell
.\scripts\test-role.ps1 -Role A
```

看到 `ROLE A PASSED - safe to open a PR.` 后才能提交 PR。

## B：统一视觉、分区与超市端

工作目录：

- `services/api/app/providers/ai/vision_provider.py`
- `services/api/app/modules/vision/`
- `services/api/app/modules/placement/`
- `apps/supermarket-web/`
- `services/api/tests/test_b_*`

唯一输入边界：原始图片。唯一基础输出边界：`VisionResult`。

任务：

1. 负责超市端和客户端所有图片的格式检查、大小限制、压缩、缓存和识别。
2. 将 Mock Provider 替换为现有多模态 API；维护视觉 Prompt 和结构化 JSON 校验。
3. 输出商品名、类别、属性、置信度和候选类别，不输出价格、库存、推荐理由或路线。
4. 完善类别到超市分区/货架的映射和低置信度人工确认。
5. 完成超市端图片预览、识别状态、编辑、语音修改、建议价展示和确认入库。
6. 准备测试图片和识别评估报告。

禁止越界：不得在客户端模块重新实现视觉调用；不得根据图片直接生成商品推荐；不得访问对话上下文。

本地验收：

```powershell
.\scripts\test-role.ps1 -Role B
```

该命令会运行视觉/分区后端测试，以及超市端测试、类型检查和生产构建。

## C：Agent、推荐与语音

工作目录：

- `services/api/app/providers/ai/llm_provider.py`
- `services/api/app/modules/agent/`
- `services/api/app/modules/recommendation/`
- 后续 `services/api/app/modules/speech/`
- `services/api/tests/test_c_*`

C 的图片功能从 B 返回的 `VisionResult` 开始，不接收原始图片。

任务：

1. 把关键词解析升级为 LLM Function Calling，同时保留规则降级。
2. 定义搜索商品、筛选价格、获取库存和位置等工具。
3. 用 `/recommendations/by-vision` 将 B 的类别结果转换为实际在售商品推荐。
4. 完善多轮上下文、无结果追问、替代商品、排序和推荐理由。
5. 接入 ASR/TTS，并保证文字对话可独立运行。
6. 建立普通、模糊、无库存、预算冲突、低置信度视觉结果测试。

禁止越界：不得读取原始图片；不得复制 B 的视觉 Prompt；不得直接读写数据库；不得计算导航路线。

本地验收：

```powershell
.\scripts\test-role.ps1 -Role C
```

测试必须证明 C 可以使用构造的 `VisionResult` 推荐商品，而不依赖真实图片或 B 的在线服务。

## D：客户端、地图与联调

工作目录：

- `apps/customer-web/`
- `services/api/app/modules/navigation/`
- `services/api/tests/test_d_*`

客户端图片流程固定为：D 上传 → B `/vision/recognize` → C `/recommendations/by-vision` → D `/navigation/route`。

任务：

1. 完善聊天气泡、推荐卡片、图片上传、语音按钮、加载和错误状态。
2. 客户端只负责上传图片，不解析图片，也不直接调用外部模型。
3. 将推荐结果中的区域交给导航服务，完成地图高亮和多目标路线。
4. 地图数据必须来自 `/api/navigation/map`，不可写死在页面。
5. 完成移动端适配、端到端演示、录屏和答辩材料。

禁止越界：不得在 React 中存储 AI 密钥；不得在前端写视觉识别或推荐规则；不得绕过 C 直接从图片生成推荐。

本地验收：

```powershell
.\scripts\test-role.ps1 -Role D
```

该命令会运行导航后端测试，以及客户端测试、类型检查和生产构建。

## PR 前统一检查

1. 先运行个人角色命令并保存成功输出。
2. 如果修改公共契约，再运行 `./scripts/test.ps1`。
3. 接口变化同步更新 `docs/API_CONTRACTS.md`。
4. PR 描述勾选角色并粘贴测试结果；前端变化附截图。
5. GitHub CI 全绿后才能合并。