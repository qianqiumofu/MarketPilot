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

## 统一汇报版补充（2026-11-01）

当前唯一后端是根目录FastAPI。保留前述接口，新增：

| 接口 | 输入/输出与用途 |
| --- | --- |
| GET /api/categories | 返回 `{id,name}[]`，工作台类别选项 |
| PATCH /api/products/{id} | 部分更新商品，必填字段不接受null；商品名最长80字；价格和库存非负；货架必须属于分区；改价自动写history |
| POST /api/products/{id}/price-history | `{product_id,price,source}`；source为history/purchase/market |
| GET /api/shopper/config | 门店6区矩形、nodes、edges、locations、visionMode、aiConfigured；地图来自后端 |
| GET /api/shopper/products | category/query/minPrice/maxPrice/unit/sort/count；返回 `{products,total}`；默认过滤stock=0 |
| POST /api/shopper/chat | `{message,filters}`；filters为类别中文名、query、minPrice、maxPrice、count、unit、sort；返回reply/products/total/filters/keepResults/alternatives/fallback_hint |
| GET /api/shopper/route | from=起点ID、zone=目标区ID；返回points、distance、minutes、steps等 |
| GET /api/shopper/route-multi | from=起点ID、zones=逗号分隔目标区ID，最多6个，返回最短访问顺序及通道路径 |

`shopper` 是鲜逛展示适配层，读取同一商品库并调用同一规则/导航服务，不是另一套商品数据源。ShopperProduct字段为 `id,name,category,price,unit,stock,zoneId,zoneName,shelfId,icon,description`；price映射current_price，unit去掉“元/”，位置ID原样映射。

canonical `/api/agent/chat` 增加 needs_clarification、fallback_hint、degraded，conversation_id仍位于parsed_filters中。新展示端以filters传递会话条件，canonical端以内存保存会话。预算放宽响应同时提供原始filters和effective_filters，页面使用后者保留实际展示范围；不会把未说明的超预算商品当作符合原预算。

`GET /api/shopper/products?include_unavailable=true`供商品详情/库存刷新使用；推荐接口始终过滤缺货商品。列表返回未转换的原生单价；斤/公斤筛选按换算单价比较，页面显示时再换算并标注单位。

图片仍只能经 `/api/vision/recognize` 上传，再将完整VisionResult交给 `/api/recommendations/by-vision`。真实视觉服务出错返回503，不伪装Mock识别成功；人工确认路径仍可用。

生产构建由FastAPI提供：顾客端 `/`、工作台 `/admin/`。未匹配API返回JSON 404，不回退为首页。部署默认只监听127.0.0.1。
