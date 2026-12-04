# 商品配图与蓝色主题

2026-11-19：当前146种种子商品全部有本地配图。原有商品照片保留；120种扩充商品各有一张独立的AI写实示意图。生成使用内置 image_gen 工具，完整提示词见 `product-photo-prompts.json`。

## 资源位置

新增图片位于 `apps/customer-web/public/images/generated/`：

- `vegetables-atlas-v1.png`：20种叶菜、根茎和菌菇。
- `fruits-atlas-v1.png`：20种水果。
- `seafood-atlas-v1.png`：20种鱼和水产。
- `meat-atlas-v1.png`：20种肉禽、蛋和培根。
- `dairy-atlas-v1.png`：20种奶、酸奶、奶酪和奶油。
- `bakery-atlas-v1.png`：20种面包、蛋糕和饼干。

每张图是5列4行的照片图集，页面按商品的精确格位显示单张照片，不会把整张图集作为商品图。使用SVG视口与裁剪保持照片比例，同时避免重复下载120个小文件。卡片、商品详情和工作台共享映射。原文件保留，不进行栅格裁切或覆盖。

关联信息在 `services/api/app/fixtures/store.json` 的 `image`、`imageAtlas` 和 `imageSource` 字段。商品名称精确匹配优先于别名，避免基围虾等商品误取旧照片。用户上传的实物照片优先于所有默认配图；不修改商品价格、库存、货架及数据库历史记录。

配图为写实商品示意，不代表实际品牌、包装或精确品种鉴定。页面底部有AI配图说明。以后录入新商品时可以在工作台上传实拍照片。

## 蓝色主题

两端统一深蓝按钮、浅蓝背景、蓝灰文字和蓝色导航强调；警告保留橙色、错误保留红色，地图分区与食材保留自身颜色。主要配色：主色`#175fa8`、背景`#f2f7fd`、文字`#203b5c`。

## 验证

后端72项、前端19项、浏览器流程7项通过，双端类型检查及构建通过。测试检查所有146种商品的本地文件存在、120个图集格位互不混用、上传照片优先显示、图片URL可访问、详情与卡片一致、工作台缩略图、蓝色配色及390px手机布局。

预览：`artifacts/blue-customer-desktop.png`、`artifacts/blue-customer-mobile.png`、`artifacts/blue-supermarket.png`。
