# MarketPilot / 鲜逛 · 统一汇报版

一个共享 SQLite 商品库的双端超市导购系统。顾客端沿用鲜逛界面；超市工作台负责商品、库存和建议价格；所有业务统一由 FastAPI 提供。无需启动压缩包内的 Node 服务或独立 Python C 服务。

## 一键运行

在本项目根目录（包含 apps、services、scripts 的目录）打开 PowerShell：

```powershell
# 首次使用：准备 Python / Node 依赖
.\scripts\setup.ps1
# 构建双端并启动统一服务
.\scripts\start-demo.ps1 -Build
```

需要 Python 3.11+、Node.js 24（或22.12+的22版本）。已有依赖和构建时，直接运行 `.\scripts\start-demo.ps1`。

- 顾客端：[http://127.0.0.1:8000/](http://127.0.0.1:8000/)
- 超市工作台：[http://127.0.0.1:8000/admin/](http://127.0.0.1:8000/admin/)
- API 文档：[http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)

可用 `-Port 8010` 更改演示端口。停止服务按 Ctrl+C。修改前端后使用 `-Build` 更新生产资源。

## 已整合能力

- **统一商品库**：商品新增、修改、库存、类别、分区、货架和价格历史；SQLite 持久化，重启不覆盖已有价格与库存。
- **超市工作台**：图片预览和识别辅助、人工编辑、建议价、入库、搜索和库存维护；库存为0的商品退出推荐。
- **可解释价格**：历史/进货/参考行情按可用来源重新归一权重，无行情仍可计算；价格修改自动写入历史。行情由人员填写，不是在线行情采集。
- **顾客端**：多轮条件、总预算澄清、上下限及斤/公斤换算、缺预算追问、110%/120%预算放宽和明确提示、商品详情、可点击的缺货替代。
- **图片链路**：顾客上传→B唯一视觉入口→C按VisionResult查在售商品→确认→D导航；失败时可人工选择。
- **地图**：后端提供6区通道图；Dijkstra单点路线、最多6区域的最优访问顺序、购物清单、多起点重规划。目的地是区域入口，货架信息在商品详情显示。
- **统一部署**：一个FastAPI进程提供 `/`、`/admin/` 和 `/api/*`；原有API保留，鲜逛使用 `/api/shopper/*` 展示适配接口。

## 演示与验收

完整操作脚本见 [演示指南](docs/DEMO_GUIDE.md)，进度汇报见 [第七周汇报](docs/week7-report.md)。

```powershell
.\scripts\test.ps1
# 或分别运行
.\.venv\Scripts\python.exe -m pytest services/api/tests -q
npm test
npm run typecheck
npm run build
```

后端测试使用临时数据库，不修改演示库。首次启动会建立26个商品（含1个缺货商品）；已有数据库迁移会保留原有商品值并补充演示品类。

## AI模式与实际边界

默认 `MOCK_AI=true`，视觉识别使用文件名关键词（apple、lettuce、fish）而非图片内容。演示测试图为 `docs/demo-assets/lettuce.png`；这是文件名识别链路测试素材。

可选真实视觉：在根目录 `.env` 设置 `MOCK_AI=false`、`VISION_BASE_URL`、`VISION_API_KEY`、`VISION_MODEL`，BASE_URL填兼容chat/completions的前缀地址，重启后生效。密钥只由后端读取；模型失败返回503，页面保留人工确认。适配器经过模拟测试，未验证真实服务准确率。

文字导购仍为规则解析，未接入真实LLM Function Calling；真实ASR/TTS未整合。顾客会话和购物清单存浏览器，canonical Agent会话存服务内存；商品和价格历史才存SQLite。定位由顾客手动选择，不是实时室内定位。此版面向单进程、本机课堂演示，不含结算功能或多实例会话同步。

## 开发方式

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir services/api --reload --port 8000
npm run dev:customer
npm run dev:supermarket
```

顾客开发端口5174；工作台开发端口5173，路径 `/admin/`。Vite代理 `/api` 到8000。生产演示建议使用前述单进程方式。

## 分工与目录

- A：`services/api/app/data.py`、catalog、pricing、公共Schema、集成与部署。
- B：vision/placement、唯一多模态视觉Provider、超市工作台。
- C：agent/recommendation，共享规则服务与在售商品匹配。
- D：`apps/customer-web/src/freshwalk.*`、navigation、顾客端和课堂演示。

详见 [四人任务清单](docs/TEAM_TASKS.md) 和 [接口契约](docs/API_CONTRACTS.md)。旧压缩包、`review` 和 `docs/MarketPilot-main` 是核验/参考材料，不是当前启动入口。当前唯一主工程就是本根目录。
