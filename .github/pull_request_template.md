## 负责角色
- [ ] A 平台与价格
- [ ] B 统一视觉与超市端
- [ ] C Agent 与推荐
- [ ] D 客户端与导航

## 改动说明

## 工作边界检查
- [ ] B 只把原始图片转换为 `VisionResult`
- [ ] C 图片相关功能只消费 `VisionResult`，没有重复识别图片
- [ ] D 只负责上传、展示和导航，没有在前端保存密钥或业务规则
- [ ] 本 PR 不涉及上述边界

## 接口或公共类型变化
- [ ] 无
- [ ] 有，已同步更新 Pydantic Schema、`packages/contracts`、提供方/消费方测试和 API 文档

## 验证
- [ ] 已运行 `./scripts/test-role.ps1 -Role <A|B|C|D>`
- [ ] 终端显示 `ROLE <角色> PASSED - safe to open a PR.`
- [ ] 公共改动已额外运行 `./scripts/test.ps1`
- [ ] 前端改动已附截图

## 测试输出或截图