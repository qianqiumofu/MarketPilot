# MarketPilot · 鲜逛

MarketPilot 是一个超市导购演示系统。顾客可以找商品、查看货架和规划取货路线，店员可以维护商品、库存与货架布局。两端共享 SQLite 商品库。

## 启动

首次运行请安装 Python 3.11 或更新版本，以及带 npm 的 Node.js（22.12+ 的 22 版或 24 版）。在 Windows 解压或克隆项目后，双击 **启动系统.bat** 打开顾客端，或双击 **启动超市工作台.bat** 打开管理界面。首次准备依赖需要联网。保持启动窗口开启，结束时双击 **停止系统.bat** 或在启动窗口按 Ctrl+C。

- 顾客端：http://127.0.0.1:8000/
- 工作台：http://127.0.0.1:8000/admin/
- API 文档：http://127.0.0.1:8000/docs

端口占用时，以启动窗口显示的地址为准。使用方式、权限配置、故障排查和录屏脚本见 [功能介绍与演示指南](docs/DEMO_GUIDE.md)。

## 开发和检查

```powershell
.\scripts\setup.ps1
.\scripts\start-demo.ps1 -Build
.\.venv\Scripts\python.exe -m pytest services/api/tests tests/test_launcher.py -q
npm test
npm run build
```

API 请求格式见 [接口文档](docs/API_CONTRACTS.md)。演示商品价格、库存、地图与图片用于展示。
