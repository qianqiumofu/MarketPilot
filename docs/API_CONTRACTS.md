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

## 阶段1：运行期设置（2026-11-05）

| 接口 | 契约 |
| --- | --- |
| GET /api/settings/ai | 返回 `{source,mode,active_profile_id,profiles}`；source为env/database，mode为mock/profile；profile仅包含id/name/base_url/model/key_mask |
| POST /api/settings/ai/profiles | `{name,base_url,model,api_key}`；新增返回201及脱敏完整状态，不自动启用 |
| PATCH /api/settings/ai/profiles/{id} | 部分修改；api_key空串保留原值，显式null无效；返回脱敏完整状态 |
| POST /api/settings/ai/profiles/{id}/activate | 下一次图片识别使用该配置；返回脱敏完整状态 |
| POST /api/settings/ai/mock | 切回mock并清空启用ID；保留已存配置 |
| DELETE /api/settings/ai/profiles/{id} | 删除非启用配置；启用项409，不存在404；返回脱敏完整状态 |
| GET /api/settings/endpoints | 从OpenAPI生成`{method,path,summary,module}[]`，排除静态资源及兜底路由 |

新配置密钥不能为空；base_url仅接受无用户名、密码、查询串和fragment的HTTP(S)前缀。输入验证错误仅返回通用422消息，不回显密钥。SQLite app_settings保存运行期配置；env仍为无持久化模式时的默认来源。health.mock_ai与shopper/config的视觉模式随设置更新；文字导购模式详见阶段2。设置接口属于无鉴权的本机演示功能。


## 阶段2：模型文字导购（2026-11-05）

`POST /api/shopper/chat` 输入保持 `{message,filters}`。mock响应与原有规则完全一致。启用模型配置后，使用LLM的base_url/model/api_key调用兼容chat/completions的服务；工作台profile会同时设置LLM及视觉配置。每次请求附带当前在售商品摘要和当前条件，模型只输出 `{reply,filters}`；filters补丁字段省略保留、null清除，商品卡来自后端重新匹配，模型不能指定商品卡数据。既有明确价格、类别、预算澄清逻辑保留。

成功返回原有products/total/filters/effective_filters/keepResults/alternatives/fallback_hint等业务字段，以及 `mode:llm,degraded:false`。无有效筛选条件时可以只返回对话，keepResults=true。缺预算、缺货和放宽提示由规则服务提供。90秒总超时、HTTP错误、JSON解析错误、未知字段或非法筛选均回退完整规则结果，加 `mode:rule,degraded:true,degradation_hint`，reply前加回退说明；fallback_hint仍专用于预算放宽，不被服务故障覆盖。错误内容和凭据不回传。

工作台API清单展示已按用户要求移除，/api/settings/endpoints及/docs保留供开发者使用。canonical /api/agent/chat不变。


2026-11-05兼容性复核：文字请求时限改为90秒，接受标准JSON代码围栏后仍严格校验字段；图片网络等待改为90秒。单进程文字与图片共享一个在途请求名额，不自动重试；发生429、超时或取消后至少冷却30秒（429尊重更长的Retry-After秒数），期间直接走原有降级路径。此保护不控制其他应用对同一模型账号的调用。


## 阶段3+4：货架地图契约（2026-11-05）

- GET /api/shopper/config：zone增加kind（wall_cold/block/center_island/shelf_rows）和detail（width/height/entrance{x,y}）；增加shelves数组，元素与GET /api/shelves一致。
- Zone增加kind/detail_width/detail_height；Shelf保留id/zone_id/code/map_x/map_y并增加width/height/approach_x/approach_y。货架坐标以区内画布为基准，map_x/map_y为货架中心；approach为取货侧接近点。稳定ID和商品归属不变。
- GET /api/shopper/zone-detail?zone=vegetable-zone&shelves=shelf-v02,shelf-v03：返回zoneId/zoneName/kind/width/height/entrance/note、shelves和routes。shelves可省略，浏览布局而不指定目标；无效区域或跨区/不存在货架返回422。重复目标去重。
- shelves元素包含布局字段、target和products（id/name/category/price/unit/stock）。商品库存0仍展示并标明缺货；价格为原生计价单位。来源与在售商品列表相同，实时读取。
- routes元素为shelfId/shelfCode/points{x,y}[]/distance/steps；每条独立从本区入口到该货架接近点，不表示多个货架之间的最短访问顺序。区内正交通道避开货架外扩12画布单位的空间，距离按演示比例估算。
- 大地图route-multi的legs各自包含完整起点和终点，相邻段共享端点；flattened points继续省去相邻重复点。购物清单的大地图区域顺序仍为既有最优访问顺序。

布局的kind/尺寸以及货架坐标在SQLite兼容迁移；商品业务数据不覆盖。前端区域点击由直接导航改为查看区域货架图，导航仍可从商品卡或区内图发起。


## 商品陈列段与更细地图（2026-11-05）

Shelf增加name和sections（id/name/keywords）数组，元数据由fixture提供。每个既有货架有A/B/C三个段；商品按名称中最长匹配关键词归段，无匹配则归入A段。每段中心x作为商品锚点，取货侧由approach_y相对于货架中心确定。

ShopperProduct增加shelfCode/locationLabel/bayId/bayName。`GET /api/shopper/zone-detail`增加可选`product=商品ID`：校验商品属于当前区，自动把其货架加入目标；activeProductId回传选中商品。shelves.products增加location（shelfCode/locationLabel/bayId/bayName/x/y/approach{x,y}/side）。对应routes的终点为该商品陈列段取货侧，增加productId和locationLabel；其他货架或无product时保持原先整架接近点语义。不存在或跨区商品返回422。

这些字段表示演示陈列段，不代表实店精确格位或层高；商品业务表和已有位置ID没有更改。顾客前端可按商品名过滤区内列表并定位到段；两级地图支持缩放，默认100%显示完整区内图。

## 第八周契约补充
管理员操作方式见 [功能介绍与演示指南](DEMO_GUIDE.md)。

## 双版本整合补充（2026-11-19）

- `POST /api/catalog-images`：管理员令牌保护；multipart字段`image`，支持JPEG/PNG/WebP，最多8MB、2000万像素。真实解码后移除元数据、缩至最长1600像素并保存JPEG，201返回`{image_url}`。415表示格式不支持，413表示过大，422表示图片不可解码。
- `GET /api/catalog-images/{32位小写十六进制ID}.jpg`：读取已保存图片；不存在或文件名非法返回404。图片目录与当前SQLite数据库同级。
- 商品创建和修改继续使用已有`image_url`字段；上传接口不创建商品记录，表单确认保存后建立关联。
- `ShopperProduct`新增可选`image`：优先商品`image_url`，否则按fixture名称或别名取现有演示照片，没有照片时为null。
- `/api/pricing/suggest`新增可选`product_name`：未传`product_id`时按完整名称匹配既有商品，再读取历史价；若多个同名返回422并要求选择商品。编号优先。没有匹配及任何价格来源时仍返回422，不生成虚构行情。
- 浏览器语音在前端转成待确认文字，不额外调用旧Python Mock语音接口，也不自动保存商品或发送聊天。

## 商品写实配图（2026-11-19）

`ShopperProduct`新增可选`imageAtlas`：`{width,height,columns,rows,index}`，index从0开始按行排序。`image`为图集地址时由该字段限定显示格位；若用户已上传商品图片，`image`返回上传地址且`imageAtlas`为null。名称精确匹配优先于别名。工作台通过公开商品展示接口读取同一配图，无需额外图片库或外网图片服务。

## 自然对话（2026-11-19）

`POST /api/shopper/chat`增加可选`history`数组，最多20条，每条为`{role:user|assistant, content:非空字符串}`，单条最多4000字符。后端从最近消息向前保留最多24000字符，不接受system/tool角色；当前message单独传递，前端不在history重复附加本轮消息。模型`intent=chat`时返回`keepResults=true`，不改变原筛选和商品卡。模型成功返回`mode=llm, model, degraded=false`，失败保留规则结果并附`error_code`及安全的错误说明。旧请求无需history仍可使用。


### 工作台能力与货架

管理员 GET/PATCH `/api/settings/capabilities` 管理 chat、vision、pricing、placement、recommendations、navigation 六个布尔开关。默认开启，SQLite 持久化，下次请求生效。关闭返回 403，detail.code 为 capability_disabled。新旧 API 统一检查，对话需要 chat 和 recommendations；图片推荐需要 vision 和 recommendations。商品查询不受开关影响。

GET `/api/shopper/config` 提供公开开关与启用货架。GET `/api/shelves?include_inactive=true` 含停用项。

管理员 POST `/api/shelves` 新增，PUT `/api/shelves/{id}` 完整编辑 zone_id、code、name、map_x、map_y、width、height、approach_x、approach_y、active。保留已有分段，验证区域边界、通道和可达性；跨区移动事务同步商品分区。重启保留布局。

管理员 POST `/api/shelves/{id}/transfer` 请求 target_shelf_id，一次事务迁移全部商品。单商品使用原商品编辑接口。非空货架停用返回409；需迁走包括缺货商品在内的全部商品。停用货架不可用于入库、推荐上架或导航。

顾客点击商品导航时重新查询最新商品位置与布局，区域路线终点为最新取货点。

验证：services/api/tests/test_store_controls.py 和 tests/browser/store-controls.spec.cjs。


### 货架模型与统一编号（2026-12-01）

货架读写增加 `model`：auto（沿用分区样式）、standard、compact、long、cold、island、bakery。工作台提供六种模板，选择后设置尺寸并预览；保存后管理画布与顾客地图一致。旧客户端编辑时省略 model 会保留已有模型。导航按货架外接矩形保留安全距离。

自动编号遵循既有前缀 F / V / A / MEAT / DAIRY / BAKERY，并按已有最大序号加一；手动自定义编号保留。后端启动会将旧版自动编号 FRUIT-数字、VEGETABLE-数字、AQUATIC-数字统一到 F / V / A；编号冲突时顺延。迁移保留货架 ID、位置、模型及商品归属，重复启动不重复改名。
