# API 契约

后端启动后访问 `http://localhost:8000/docs` 查看可交互 Swagger 文档。所有业务接口统一以 `/api` 开头。

## A：商品与价格

- `GET /api/products?category_id=&max_price=`：查询商品。
- `POST /api/products`：确认商品入库。
- `GET /api/products/{id}/price-history`：查询历史价格。
- `POST /api/pricing/suggest`：根据历史、进货和市场价格生成建议价。
- `GET /api/zones`、`GET /api/shelves`：查询分区和货架。

## B：视觉与分区

- `POST /api/vision/recognize`：multipart 字段名为 `image`。
- `POST /api/placement/suggest`：请求 `{ "category_id": "fruit" }`。

视觉识别和货架分配必须保持为两个接口，便于分别替换模型和规则。

## C：Agent 与推荐

- `POST /api/recommendations`：结构化条件推荐。
- `POST /api/agent/chat`：自然语言对话入口。

Agent 通过推荐服务读取商品，不直接访问数据库。正式模型输出必须先校验为共享契约，再返回前端。

## D：地图与导航

- `GET /api/navigation/map`：获取分区及坐标。
- `POST /api/navigation/route`：请求起点与目标分区列表。

## 修改规则

1. 先更新 `packages/contracts/src/index.ts`。
2. 再更新后端 Pydantic Schema 和接口。
3. 补充或修改对应角色测试。
4. 在 PR 中明确标记“公共接口变化”。