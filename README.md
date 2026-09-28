# MarketPilot 虚拟超市导购智能体

MarketPilot 是一个面向超市工作人员和顾客的双端智能导购系统。超市端负责“图片识别、自动分区、价格建议、确认入库”，客户端负责“对话推荐、图片找货、语音交互、虚拟导航”。项目使用现有 AI API，通过 Mock 模式保证没有密钥时也能开发和测试。

## 1. 当前可运行能力

- 超市端：上传图片 → Mock 识别 → 推荐货架 → 生成建议价 → 编辑并确认入库。
- 客户端：输入自然语言需求 → 解析类别与预算 → 推荐商品 → 虚拟地图生成路线。
- 后端：按 A/B/C/D 分模块的 FastAPI 服务和 Swagger 文档。
- 测试：每个角色拥有独立后端测试；两个前端拥有基础单元测试和类型检查。
- 协作：npm workspaces、环境变量模板、PR 模板和 GitHub Actions CI。

## 2. 系统流程

```text
超市端：图片 → 视觉识别(B) → 分区建议(B) → 价格建议(A) → 商品入库(A)
                                                               ↓
客户端：需求 → Agent解析(C) → 商品推荐(C) → 商品位置(A) → 地图导航(D)
```

首版采用虚拟地图节点，不依赖真实室内定位硬件。

## 3. 四人分工与开发入口

| 角色 | 负责模块 | 主要目录 | 独立测试 |
| --- | --- | --- | --- |
| A 平台与价格 | 数据库、商品、库存、分区、历史价、建议价、部署、集成 | `catalog/`、`pricing/`、`schemas.py` | `test_a_catalog_pricing.py` |
| B 视觉与超市端 | 图片识别、类别映射、自动分区、人工确认、超市端页面 | `vision/`、`placement/`、`apps/supermarket-web` | `test_b_vision_placement.py` |
| C Agent 与推荐 | 意图解析、Function Calling、推荐、图片找货、ASR/TTS | `agent/`、`recommendation/` | `test_c_agent_recommendation.py` |
| D 客户端与导航 | 顾客页面、推荐卡片、地图、货架高亮、路线和演示 | `apps/customer-web`、`navigation/` | `test_d_navigation.py` |

更细的任务、禁止越界项和完成标准见 [四人任务清单](docs/TEAM_TASKS.md)。接口改动前必须阅读 [API 契约](docs/API_CONTRACTS.md)。

### B/C/D 图片链路的强制边界

项目只调用一套多模态 AI，不训练模型，但“共用模型”不代表“共用业务职责”。每张图片只能识别一次：

```text
超市端图片：B识别 → B分区 → A定价/入库
客户端图片：D上传 → B识别 → C匹配在售商品 → D导航
```

| 阶段 | 所有者 | 输入 | 输出 | 明确禁止 |
| --- | --- | --- | --- | --- |
| AI HTTP 传输 | A 保持接口稳定，B/C 共用 | Prompt、工具或图片载荷 | 原始厂商响应 | 放入具体业务规则 |
| 视觉识别 | B | 原始图片 | `VisionResult` | 返回价格、库存、推荐或路线 |
| 图片找货 | C | `VisionResult` | 在售商品和推荐理由 | 再次上传或识别原图 |
| 客户端交互 | D | 图片文件及业务结果 | 页面和导航 | 在前端保存密钥、编写模型 Prompt |

共享代码位置：

```text
services/api/app/providers/ai/
├─ client.py           # 公共鉴权、HTTP、超时和错误转换
├─ vision_provider.py  # B：图片 → VisionResult
└─ llm_provider.py     # C：对话 → 工具调用决策
```

`VisionResult` 是 B 和 C 的交接合同。字段变化必须同时修改 Pydantic Schema、TypeScript 契约、B 的提供方测试和 C 的消费方测试。详细规则见 [四人任务清单](docs/TEAM_TASKS.md)。
### A：平台、数据与价格

A 维护公共后端基础，重点是把当前 `data.py` 的内存数据替换成 SQLite，同时保持接口不变。建议价应是可解释规则，模型只生成说明，不直接决定价格。A 还负责合并 `develop`、部署和最终集成。

个人验证：

```powershell
.\.venv\Scripts\python.exe -m pytest services/api/tests/test_a_catalog_pricing.py -q
```

### B：视觉、分区与超市端

B 负责超市端和客户端唯一的视觉入口：原始图片只能进入 B 的 `/api/vision/recognize`。B 输出中立的 `VisionResult`，并维护多模态 Provider、视觉 Prompt、图片校验、低置信度人工确认和超市端页面；不得输出推荐或路线。

个人验证：

```powershell
.\.venv\Scripts\python.exe -m pytest services/api/tests/test_b_vision_placement.py -q
npm run test -w @marketpilot/supermarket-web
npm run dev:supermarket
```

### C：Agent、推荐与语音

C 从文字或 B 的 `VisionResult` 开始工作，不接收原始图片。C 维护 `/api/recommendations/by-vision`、Agent、Function Calling、推荐和语音；不得重复视觉调用或直接访问数据库。

个人验证：

```powershell
.\.venv\Scripts\python.exe -m pytest services/api/tests/test_c_agent_recommendation.py -q
```

### D：客户端、地图与联调

D 负责顾客直接看到的完整体验。地图节点必须来自 `/api/navigation/map`，不可写死在 React 页面中。D 同时维护完整演示用例，组织四条功能线联调。

个人验证：

```powershell
.\.venv\Scripts\python.exe -m pytest services/api/tests/test_d_navigation.py -q
npm run test -w @marketpilot/customer-web
npm run dev:customer
```

## 4. 目录结构

```text
MarketPilot/
├─ apps/
│  ├─ supermarket-web/          # B：React 超市端，端口 5173
│  └─ customer-web/             # D：React 客户端，端口 5174
├─ packages/
│  └─ contracts/                # 公共 TypeScript 请求/响应类型
├─ services/api/
│  ├─ app/
│  │  ├─ providers/ai/         # 共用传输；B视觉/C对话 Provider
│  │  ├─ modules/catalog/       # A
│  │  ├─ modules/pricing/       # A
│  │  ├─ modules/vision/        # B
│  │  ├─ modules/placement/     # B
│  │  ├─ modules/agent/         # C
│  │  ├─ modules/recommendation/# C
│  │  └─ modules/navigation/    # D
│  └─ tests/                    # test_a/test_b/test_c/test_d
├─ docs/                        # 任务和接口契约
├─ scripts/                     # 初始化与全量测试
└─ .github/                     # CI 和 PR 模板
```

## 5. 第一次启动

环境要求：Python 3.11+、Node.js 20+、npm 10+。

```powershell
# 1. 克隆并进入仓库
# git clone <repository-url>
cd MarketPilot

# 2. 一键创建 Python 虚拟环境、安装前后端依赖
.\scripts\setup.ps1

# 3. 启动后端（终端 1）
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir services/api --reload --port 8000

# 4. 启动超市端（终端 2）
npm run dev:supermarket

# 5. 启动客户端（终端 3）
npm run dev:customer
```

访问地址：

- 超市端：http://localhost:5173
- 客户端：http://localhost:5174
- Swagger：http://localhost:8000/docs
- 健康检查：http://localhost:8000/health

## 6. 测试

每个人提交 PR 前先运行自己的独立验收：

```powershell
.\scripts\test-role.ps1 -Role A
.\scripts\test-role.ps1 -Role B
.\scripts\test-role.ps1 -Role C
.\scripts\test-role.ps1 -Role D
```

只运行自己的角色；看到 `ROLE X PASSED - safe to open a PR.` 才能提交。修改公共契约的人还必须运行全量检查。
运行全部检查：

```powershell
.\scripts\test.ps1
```

只运行后端测试：

```powershell
.\.venv\Scripts\python.exe -m pytest services/api/tests -q
```

只运行前端测试或构建：

```powershell
npm test
npm run typecheck
npm run build
```

GitHub 上每次向 `develop` 或 `main` 提交 PR 时会自动执行相同检查。

## 7. Mock 与真实 AI API

默认 `.env.example` 中 `MOCK_AI=true`，不需要任何密钥即可开发。接入真实服务时复制为 `.env`，填写对应变量并将 `MOCK_AI=false`。`.env` 已被 Git 忽略，严禁提交密钥。

```text
LLM_API_KEY=
LLM_BASE_URL=
LLM_MODEL=
VISION_API_KEY=
VISION_BASE_URL=
VISION_MODEL=
SPEECH_API_KEY=
MARKET_PRICE_API_KEY=
```

所有外部服务必须放在 provider/adapter 层；业务路由不得出现特定厂商 SDK 细节。真实 API 出错时应返回可理解的错误，并允许切回 Mock 或规则模式。

## 8. Git 协作

```text
main
└─ develop
   ├─ feature/a-platform-pricing
   ├─ feature/b-vision-supermarket
   ├─ feature/c-agent-recommend
   └─ feature/d-customer-navigation
```

1. `main` 只保存稳定、可演示版本。
2. 四个人从 `develop` 创建自己的功能分支，通过 PR 合回 `develop`。
3. 每人优先修改自己的目录；公共契约变化必须单独说明。
4. 修改接口时同步更新 `packages/contracts`、Pydantic Schema、API 文档和测试。
5. PR 必须通过 CI，写明测试方式；前端变化附截图。
6. 不提交 `.env`、数据库文件、模型密钥、虚拟环境或 `node_modules`。

## 9. 首版验收

- 上传蔬菜或水果图片能够返回类别、区域和建议价。
- 低置信度结果允许人工编辑，确认后成功入库。
- 顾客输入“推荐几种 20 元以内的绿叶蔬菜”能得到符合条件的结果。
- 推荐商品能够在虚拟地图中高亮，并生成从入口开始的路线。
- AI API 不可用时，Mock/规则路径仍可演示完整流程。
- A/B/C/D 独立测试、前端类型检查和构建全部通过。