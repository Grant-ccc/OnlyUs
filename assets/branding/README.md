# 在你身边 · 应用图标

首版图案是抱着酒红色爱心的小焦糖布丁，奶油色背景与手账界面呼应。它是本项目的原创应用标识，不是官方游戏素材或角色头像。

- `app-icon-source.png`：内置 imagegen 生成的透明原图，保持原样。
- `app-icon-foreground.png`：安卓 108dp 分层画布对应的高分辨率透明前景，实质图案保留在中心 64dp 圆形范围内。
- `app-icon.png`、`app-icon-round.png`：便于查看的 512px 方圆形和圆形导出。
- `app-icon-monochrome.svg`：主题图标的简化单色稿，对应安卓 `ic_launcher_monochrome.xml`。

`python scripts/export_app_icon.py` 使用 Pillow 重新导出五种安卓密度和网页图标，不会调用图片服务或修改原图。生成资源已提交，普通构建不需要 Pillow。原生 adaptive icon 由透明前景、奶油色背景和单色层组成，不将圆角预先烘焙到 adaptive 前景中。独立的旧版 PNG 则提供方圆形与圆形两套。

## 生成方式与完整提示词

2026-11-29，使用内置 imagegen 工具，透明背景；未使用 CLI 或项目的模型密钥。提示词如下：

> Use case: logo-brand. Create ONE production-ready square app-icon foreground illustration for a private cozy romantic companion app named 在你身边. No text anywhere. Subject: an extremely cute, very simple little caramel custard pudding character gently hugging a single deep warm wine-red heart close to its front. Pudding has a wide softly domed caramel top, pale creamy golden custard body, two tiny dark cocoa eyes, a tiny content smile and subtle peach cheeks; two little rounded arms curl around the heart. A quiet feeling of 'I am here with you'. A tiny wine-red ribbon detail may echo the heart but no extra objects, no plate, no utensils, no flowers. Elegant minimal Japanese stationery sticker style, chunky clean rounded silhouettes, delicate cocoa outlines, softly warm flat colors with only a little soft shading. Caramel brown, cream yellow, peach and predominantly RED burgundy #933E37, avoid purple. It must remain clearly readable at 48px. Composition: a single centered character, full silhouette visible, ample transparent space around it, no cropped extremities, no badge, no square or rounded-square frame, no UI mockup, no drop shadow outside silhouette. Genuine transparent background. 1024x1024 square illustration asset, not a presentation sheet. Original mascot, not an official game asset.

原图实际输出为 1254px 方形 RGBA。导出只做透明留白归一、密度缩放与平台背景合成；极低透明度残留不参与视觉边界计算。原图保留，之后可非破坏地替换与重导出。

官方适配依据：[Android Adaptive icons](https://developer.android.com/develop/ui/compose/system/icon_design_adaptive)。真实 vivo 启动器上的缓存、图标形状和主题效果仍需更新后确认。
