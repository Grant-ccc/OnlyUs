# 交互原型

## Only Us V1.0 本地原型

[`only-us-v1/`](only-us-v1/README.md) 为当前 PRD 的独立静态设计预览。目前包含 Feed 23、共同计划 9、记忆管理 11、Chat 与设置 18，共 61 个状态，覆盖精选、成长记录、日期、确认与主要异常示例；不连接真实数据，不代表全量原稿或产品功能已经完成。可直接打开 `only-us-v1/index.html`，或按目录说明启动仅本机可访问的预览服务。画板外可分组筛选及单独审阅。

2026-12-07 新增 `only-us-v1/play.html#feed` 交互入口，支持四项导航及 Feed、计划、记忆、Chat／设置的本页示例操作；日期、草稿保护、离线待发与异常状态可实际操作。仅内存，刷新重置，不连接正式应用、真实 AI、云端或系统通知。静态入口继续保留，详细范围及浏览器回归命令见目录说明。

## 历史原型

`legacy/` 保留最初的无构建 HTML 原型，含源码、独立 HTML、预览图与使用说明。它使用示例数据，不表示真实 AI、通知或 Only Us V1.0 能力已经实现。

从仓库根目录执行：

```sh
python prototypes/legacy/打包原型.py
npm run test:prototype
```

检查使用本机 Edge（可通过 `CHROME_PATH` 指定浏览器），截图和测试备份输出至被忽略的 `.local/screenshots/legacy-prototype/`。直接打开 `legacy/在你身边-原型.html` 可离线体验。

现有 React 交互参考页仍在 `apps/web/src/reference-flow/`。后续新增 V1.0 原型应使用独立命名目录，并依据 [PRD V1.0](../docs/wiki/Only_Us_PRD_V1.0.md)及已确认细则设计，避免覆盖旧版参考。
