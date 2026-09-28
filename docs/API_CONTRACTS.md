# API 契约与跨角色调用

后端启动后访问 `http://localhost:8000/docs` 查看 Swagger。所有业务接口以 `/api` 开头。

## 固定图片调用链

```text
D 上传原始图片
  → POST /api/vision/recognize          B：只做图片识别
  → POST /api/recommendations/by-vision C：只做商品匹配与推荐
  → POST /api/navigation/route          D：只做路线生成与展示
```

B 返回的标准结果：

```json
{
  "product_name": "鲈鱼",
  "category_id": "fish",
  "confidence": 0.92,
  "alternatives": [],
  "provider": "mock"
}
```

`VisionResult` 禁止包含价格、库存、货架、推荐理由和路线。这些数据必须从对应业务服务查询。

## A：商品与价格

- `GET /api/products?category_id=&max_price=`：查询商品。
- `POST /api/products`：确认商品入库。
- `GET /api/products/{id}/price-history`：历史价格。
- `POST /api/pricing/suggest`：建议价。
- `GET /api/zones`、`GET /api/shelves`：分区与货架。

## B：视觉与分区

- `POST /api/vision/recognize`：multipart 字段 `image`，支持 JPEG/PNG/WebP，最大 8MB。
- `POST /api/placement/suggest`：根据 `category_id` 推荐分区和货架。

同一个视觉接口同时服务超市端和客户端，其他成员不得再创建第二个图片识别接口。

## C：Agent 与推荐

- `POST /api/recommendations`：结构化条件推荐。
- `POST /api/recommendations/by-vision`：接收 B 的 `VisionResult`，不接收图片。
- `POST /api/agent/chat`：自然语言对话入口。

`/recommendations/by-vision` 示例：

```json
{
  "vision": {
    "product_name": "鲈鱼",
    "category_id": "fish",
    "confidence": 0.92,
    "alternatives": [],
    "provider": "mock"
  },
  "max_price": 30,
  "limit": 5
}
```

## D：地图与导航

- `GET /api/navigation/map`：分区坐标。
- `POST /api/navigation/route`：起点和目标区域列表。

## 公共契约修改顺序

1. 提议并说明使用方。
2. 更新 Pydantic Schema 和 `packages/contracts/src/index.ts`。
3. 更新生产接口。
4. 同时更新提供方测试和消费方测试。
5. 更新本文档并在 PR 标记公共接口变化。