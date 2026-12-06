# 交互原型

## Only Us V1.0 本地静态稿

[`only-us-v1/`](only-us-v1/README.md) 为当前 PRD 的独立静态设计预览。目前已迁移 Chat 与设置六个状态，并完成消息菜单定位与导出精简；不连接真实数据，Feed／记忆／计划尚未迁移。可直接打开 `only-us-v1/index.html`，或按目录说明启动仅本机可访问的预览服务。

## 历史原型

`legacy/` 保留最初的无构建 HTML 原型，含源码、独立 HTML、预览图与使用说明。它使用示例数据，不表示真实 AI、通知或 Only Us V1.0 能力已经实现。

从仓库根目录执行：

```sh
python prototypes/legacy/打包原型.py
npm run test:prototype
```

检查使用本机 Edge（可通过 `CHROME_PATH` 指定浏览器），截图和测试备份输出至被忽略的 `.local/screenshots/legacy-prototype/`。直接打开 `legacy/在你身边-原型.html` 可离线体验。

现有 React 交互参考页仍在 `apps/web/src/reference-flow/`。后续新增 V1.0 原型应使用独立命名目录，并依据 [PRD V1.0](../docs/wiki/Only_Us_PRD_V1.0.md)及已确认细则设计，避免覆盖旧版参考。
