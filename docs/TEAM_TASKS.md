# 四人任务清单

## A：平台、数据与价格

工作目录：`services/api/app/modules/catalog`、`pricing`、`data.py`、`schemas.py`、`services/api/tests/test_a_*`。

- 将当前内存数据替换为 SQLite 持久化；设计 Product、Category、Zone、Shelf、PriceRecord 表。
- 完成商品增删改查、库存确认、历史价格接口。
- 完善价格建议权重、缺失行情兜底和解释字段。
- 接入市场价格供应商时只修改 provider，不让密钥进入仓库。
- 维护 OpenAPI、数据库迁移、部署和最终合并。

完成标准：重启服务后数据仍存在；价格建议有测试；B/C/D 所需接口保持兼容。

## B：视觉、分区与超市端

工作目录：`services/api/app/modules/vision`、`placement`、`apps/supermarket-web`、`services/api/tests/test_b_*`。

- 将 Mock 视觉规则替换为现有多模态 API 适配器。
- 强制模型返回商品名、类别、置信度、候选类别的结构化 JSON。
- 完善类别到分区/货架映射和低置信度人工确认。
- 完善图片预览、识别进度、表单编辑、语音修改、确认入库页面。
- 准备不少于 20 张测试图片并统计准确率。

完成标准：无密钥可跑 Mock；有密钥可切真实模型；识别失败不阻塞人工入库；B 测试通过。

## C：Agent、推荐与语音

工作目录：`services/api/app/modules/agent`、`recommendation`、后续 `speech`、`services/api/tests/test_c_*`。

- 把当前关键词解析替换为 LLM Function Calling，但保留规则降级。
- 定义搜索商品、筛选价格、获取库存和获取位置等 Agent 工具。
- 完善多轮上下文、无结果追问、排序和推荐理由。
- 接入 ASR/TTS；浏览器语音识别可作为首版输入方案。
- 建立普通需求、模糊需求、无库存、预算冲突等对话测试集。

完成标准：Agent 不直接读数据库；工具参数可验证；模型不可用时规则路径仍能演示；C 测试通过。

## D：客户端、地图与联调

工作目录：`apps/customer-web`、`services/api/app/modules/navigation`、`services/api/tests/test_d_*`。

- 完善聊天气泡、推荐卡片、图片上传、语音按钮和加载/错误状态。
- 将当前网格地图扩展为清晰的超市平面图和货架高亮。
- 完成多目标路线规划、路线步骤和移动端适配。
- 编写端到端演示用例，组织联调、录屏和答辩材料。
- 验证从超市入库到顾客导航的完整数据一致性。

完成标准：地图数据不写死在页面；推荐结果可以一键导航；手机宽度可用；D 测试通过。