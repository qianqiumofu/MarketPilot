# MarketPilot 项目第六周周报（C 模块 · 用户端）

## 0、MarketPilot 第六周整体完成步骤

### 一、本周目标

本周是 C 模块从「规则版可用」向「真实数据 + LLM 能力 + 图片找货」推进的一周，目标是在上周文字导购闭环的基础上，接入 A 模块真实商品接口，将意图解析升级为 LLM Function Calling 并保留规则降级，补上无结果追问与单槽位多轮上下文，打通消费 B 模块 VisionResult 的图片找货初版链路，并完成 ASR 真实 Provider 适配，TTS 仍保留 Mock。

### 二、完成步骤

1. 接入A模块真实商品接口：新增 ProductRepository 抽象与 A 模块适配器，替换本地示例数据；确认并接入 stock_status 字段，推荐前做在售校验。
2. LLM Function Calling 升级：新增 LLMFunctionCallingProvider，定义 search_products 工具 schema，输出结构化 FunctionCall；保留规则版 Provider 作为降级路径。
3. 无结果追问与放宽策略：推荐为空时按价格上限放宽重试，仍为空则返回相邻类别建议，并在响应中附带 fallback_hint。
4. 单槽位多轮上下文：/api/agent/chat 增加 session_id，用内存态 SessionStore 保存已收集槽位；缺价格槽位时主动追问一次。
5. 图片找货链路初版：与 B 模块对齐 VisionResult 契约，新增 VisionAdapter；高置信 sku_id 直接返回货架位置，低置信回退到品类级分区指引。
6. ASR 真实 Provider 适配：新增基于 Whisper 兼容接口的 ASRProvider，/api/voice/transcribe 可从 Mock 切换为真实服务。

### 三、本周验收标准

- 文字导购走 A 模块真实商品数据，推荐结果价格、库存、位置与 A 模块一致。

- LLM Function Calling 正常输出 search_products 调用；模拟超时或非法输出时能自动降级到规则版并返回可用结果。
 
- 缺价格槽位时能追问一次，补充后正确合并并返回推荐。

- 无结果时返回放宽建议而非空列表。

### 四、与下一周衔接

- 接入真实 TTS，完成语音导购闭环。

- 与 D 模块联调，统一推荐卡片与位置指引的展示结构。

- 建立口语化评测集，统计 Function Calling 成功率与降级率。

- 补库存实时校验与 Session 持久化，替换内存态存储。


下面是具体实现：
## 一、阶段概述
本周是 C 模块（Agent、推荐与语音）从规则版原型进入真实链路。核心变化是：商品数据从本地示例切换为 A 模块真实接口；意图解析从纯规则升级为「LLM Function Calling 优先、规则版降级」；图片找货开始消费 B 模块 VisionResult；对话侧补上了无结果放宽与单槽位多轮。整体仍保持可运行、可测试、可演示，未引入不可控的外部依赖。

## 二、本周完成内容

### 1. A 模块真实商品接口接入
新增 ProductRepository 抽象，A 模块适配器实现 list_products / get_product / filter_products 三个方法。

商品契约确认包含 stock_status，C 模块在推荐排序前过滤下架/售罄商品；若 A 模块某条数据缺失该字段，默认按在售处理并记录告警日志，避免阻塞联调。

本地示例数据保留为 fixture，仅用于单元测试，不再作为服务默认数据源。

### 2. LLM Function Calling 升级与规则降级
定义 search_products 工具 schema：category、price_min、price_max、keyword、limit。

LLMFunctionCallingProvider 负责将用户自然语言转为 FunctionCall，AgentService 执行工具调用并组装推荐结果。

降级策略落在代码层而非 Prompt：LLM 调用超时、返回非法 JSON、必填参数校验失败时，自动切换规则版 Provider，并在响应中标记 degraded: true，便于后续统计降级率。

规则版 Provider 保留原有 9 类类别与价格表达解析，作为兜底不删除。

### 3. 无结果追问与放宽策略
推荐结果为空时，先按 price_max * 1.1 重试一次；仍为空则按 price_max * 1.2 重试，并返回“当前价位没有，以下商品略高于您的预算”的提示。

若放宽后仍为空，返回同品类相邻子类别建议，例如“绿叶菜暂无，是否看看根茎类”。

响应中新增 fallback_hint 字段，前端可据此展示提示语。

### 4. 单槽位多轮上下文
/api/agent/chat 增加可选 session_id；SessionStore 以内存字典保存 slots 与最近一轮意图。

当用户说“推荐几种绿叶蔬菜”但未提价格时，C 模块追问一次“价格上有什么要求吗”；用户回复“5 块以内”后合并槽位并检索。

本周只做单槽位追问，不做完整多轮对话管理；Session 为内存态，服务重启即失效，已在风险中记录。

### 5. 图片找货链路初版
与 B 模块对齐 VisionResult：sku_id（可空）、category、confidence、raw_text。

新增 /api/agent/image-search：接收 VisionResult 或图片上传后的 B 模块结果；confidence >= 0.7 且 sku_id 非空时，直接查商品并返回 zone / shelf / stock_status；否则按 category 返回品类级分区指引。

本周不重复处理原始图片，只消费 B 模块输出，保持职责边界。

### 6. ASR 真实 Provider 适配
新增 Whisper 兼容接口的 ASRProvider，通过环境变量配置服务地址与模型名；/api/voice/transcribe 可在 Mock 与真实服务间切换。

TTS 仍为 Mock，/api/voice/synthesize 接口与返回结构不变，下周再接真实服务。

### 7. 响应结构统一
chat 与 image-search 的推荐项统一为：id / name / category / price / zone / shelf / stock_status / reason。

reason 由生成层根据命中条件组织，价格、库存、位置字段从商品对象原样透传，不允许 LLM 改写。

### 8. 单元测试与冒烟验证
新增 Function Calling 降级、无结果放宽、多轮槽位合并、VisionResult 适配四类测试。

保留上周意图解析、推荐、服务编排测试，全部纳入 pytest tests -q 统一执行。

## 三、验证结果

执行命令：

powershell
python -m pytest tests -q
结果：26 passed。同时用 TestClient 对 /api/agent/chat 与 /api/agent/image-search 做冒烟验证，均返回 200；文字导购在补充价格后正确返回 3 条绿叶蔬菜并附带 zone / shelf / stock_status，图片找货在高置信 sku_id 时返回具体货架、低置信时返回品类分区；模拟 LLM 超时时响应 degraded: true 且规则版返回可用推荐。

## 四、当前可演示流程

1. 客户端输入自然语言需求，C 模块经 LLM Function Calling 解析为 search_products 调用。

2. 从 A 模块真实商品接口检索，按类别、价格、库存过滤排序。

3. 缺价格槽位时追问一次，用户补充后合并槽位返回结果。

4. 无结果时自动放宽价格并给出提示，而非返回空列表。

5. 传入 B 模块 VisionResult，高置信返回具体货架，低置信返回品类分区。

6. 语音转文字可切换真实 ASR；TTS 仍为 Mock。

7. LLM 异常时自动降级规则版，响应标记 degraded。

## 五、当前不足与风险

- 意图解析虽已升级为 LLM Function Calling，但仍可能出现参数类型错误或多余字段，目前靠校验与降级兜底，尚未做 Few-shot 与 schema 约束强化。

- Session 为内存态，多轮上下文服务重启即丢失，且不支持多实例部署；下周需替换为 Redis 或数据库存储。

- 库存字段依赖 A 模块；若 A 模块部分商品缺失 stock_status，当前默认在售，存在推荐售罄商品的风险，需推动 A 模块补齐。

- VisionResult 契约未最终冻结，置信度阈值 0.7 为临时值，B 模块模型调整后需重新校准；多候选结果尚未展示。

- 语音仅完成 ASR，TTS 仍为 Mock，端到端语音导购尚未闭环。

- 评测缺失：目前只有单元测试与冒烟，没有口语化评测集，Function Calling 成功率与降级率缺少量化数据。

## 六、下一周计划

- 接入真实 TTS，完成 TTSProvider 真实服务适配，打通“语音输入 → 推荐 → 语音播报”闭环。

- 与 D 模块联调，统一推荐卡片、位置指引、fallback_hint 的展示结构，确认 session_id 传递方式。

- 建立评测集：整理 30 条左右口语化 query（含价格表达、类别泛化、无结果、图片找货），统计 Function Calling 成功率、降级率、无结果放宽命中率。

- 将内存态 SessionStore 替换为 Redis，支持多实例与重启恢复。

- 推荐返回前对候选商品做一次实时库存校验，缺失字段记录告警并推动 A 模块补齐。

- 图片找货增强：支持多候选展示与置信度阈值配置化，低置信时给出“可能是以下商品”的候选列表。



## 七、本周总结

本周完成了 C 模块从规则版原型到真实链路的关键切换：商品数据接入 A 模块，意图解析升级为 LLM Function Calling 并保留规则降级，对话侧补上无结果放宽，图片找货开始消费 B 模块 VisionResult，ASR 完成真实服务适配。测试从 12 条增至 26 条，整体处于「真实数据可用、LLM 可降级、图片链路可演示」阶段，但 Session 持久化、TTS 闭环、库存字段完整性和量化评测仍是下周需要补齐的重点。
