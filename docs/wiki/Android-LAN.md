# 安卓局域网最小连接实验

[返回首页](Home.md) · [v0.1 范围与验收](Trial-Scope.md)

## 当前私人组网：EasyTier（2026-12-01）

2026-12-10 阶段确认：所有者决定初版方案落实前不租云服务器，后续手机开发测试沿用本页的 EasyTier＋电脑后端通路。现有正式 APK 已支持；新版 Only Us 原型仍是内存示例，需后续真实实现再验收。本次仅核对文档／脚本，没有重新测试当前手机是否在线，没有重启、重新配对或修改私有配置。

所有者改选 EasyTier，要求新增软件只装 D 盘并删除 Tailscale。旧客户端已通过官方 MSI 卸载（退出码 0），核对服务、进程和程序文件移除，旧 MSI 也已删除；私有诊断日志保留。D 盘受保护的空安装目录仍在，不代表软件仍安装。手机上的 Tailscale 需由所有者自行卸载。

电脑采用官方 **EasyTier 2.6.4** x86_64 便携版，位置 `D:\Apps\EasyTier\easytier-windows-x86_64`；安卓 arm64 官方 APK 在 `D:\Installers\EasyTier`。两个包均核对 GitHub release 提供的 SHA-256，不使用第三方重打包客户端。[官方发布](https://github.com/EasyTier/EasyTier/releases/tag/v2.6.4)

电脑使用 **no-TUN** 模式：EasyTier 将发往本节点虚拟地址的 TCP 访问转到本机回环，避免再安装 Windows 虚拟网卡。手账 HTTPS 服务只监听 `127.0.0.1:17404`，EasyTier TCP 白名单仅开放 17404，UDP 白名单只含不可供应用使用的 0 端口；不导出局域网、不开出口节点、不替其他网络转发、不修改系统 DNS、不自动映射路由器端口。网络名称／随机密钥和原有 HTTPS 指纹／设备凭据共同保留，不关闭加密或 TLS 检查。[官方 no-TUN 说明](https://easytier.cn/guide/network/no-root.html)

### 启动与配对

```powershell
# 首次：传入已验证可用的共享节点 URL；不填示例网络密钥
npm run setup:easytier -- tcp://你的共享节点:11010
npm run start:easytier
npm run test:easytier
# 当前用户登录电脑后启动；本机已注册此任务
npm run start:easytier -- -InstallLogonTask
```

- 共享节点可更换或多个并用；两端使用同一列表。当前电脑已连通两个国内社区节点。社区节点可中继，不能承诺永久可用或固定延迟；私聊仍通过端到端 TLS，不把组网共享节点当作聊天服务。
- `.local/easytier/network.json`、`pc.toml`、`phone.toml`、`手机组网说明.txt` 及 `手机连接配置.txt` 均为私人文件，已被 Git 忽略。重复运行保留网络身份，HTTPS 配对同地址且证书有效时复用；证书 365 天，过期／轮换仍需重新配对。
- 手机所需的配置副本在 `D:\Installers\EasyTier\手机配置`。只传到自己的手机，不发聊天或 GitHub。手机 EasyTier 选本地模式，无需账号；导入 `phone.toml`，或按私人说明填写名称／密钥／静态地址／初始节点，启动并由所有者允许 Android VPN 连接。官方 GUI 源码提供 TOML 导入入口。
- EasyTier 显示电脑 `bys-pc` 后，在「在你身边 → 设置 → 连接我的电脑」导入 `手机连接配置.txt`。已有 App 支持该 RFC1918 地址，不因本次电脑端接入而重打 APK。
- 已注册 `ByYourSide-EasyTier` 当前用户登录任务。电脑仍必须开机联网、不休眠，MySQL／Docker 需运行；未承诺电脑关机后继续提供服务。手机需保持 EasyTier VPN；其他 VPN 同时使用是否兼容由 Android 实际表现决定。

### 本轮验证与待验收

类型检查、17 项常规测试通过（5 项独立数据库用例未在常规命令中启用）。本机 EasyTier 启动、两个共享节点连接、HTTPS／MySQL 只读健康、缺失／错误凭据拒绝、错误证书指纹拒绝及恶意 Origin 拒绝均通过。使用第二个独立 no-TUN 节点经真实共享中继访问电脑虚拟地址，相同安全检查也通过；随后关闭临时节点。重复启动未增加服务进程，也未改变配对。

这只是**电脑上的双节点实测**，不是手机真机跨网验收。尚需手机安装／导入、读取原真实记录、切换流量及重新打开验证。旧 `.local/lan/` 配置和热点进程保留，本次检查发现其旧地址已不可达，未擅自改成其他网卡；当前使用新 EasyTier 配对。

### 历史方案

此前 Tailscale 已完成有限 `100.64.0.0/10` 地址适配，但 Windows Tunnel 驱动 Code 31，手机登录按钮也未成功，未完成组网；现已卸载并停用。相关旧命令仅留作历史兼容，不是当前使用流程。1052 APK 曾为地址适配构建，EasyTier 采用原本就允许的 RFC1918 地址。

## 方案与当前边界

采用 Capacitor 8 + 已有 React 界面生成安卓自用试验包，目标 SDK 为 Android 16 / API 36。界面资源内置在安装包；模型调用与 MySQL 继续留在电脑。

电脑保留原本的回环开发 API，同时另行启动只绑定指定私有 IPv4 地址的 HTTPS API，默认端口17402。手机粘贴电脑生成的一段配置，其中包含地址、独立访问凭据和证书 SHA-256 指纹。模型密钥不进入配置、手机或安装包。

安卓原生连接插件逐次检查已配对证书、有效期与标准主机名验证，不接受所有证书，不关闭 TLS 校验，不跟随 HTTP 重定向。后端所有读写（包括健康检查）先检查独立凭据，同时保留 Host/Origin 限制。配置接受 RFC1918 私有 IPv4 和 Tailscale 的 `100.64.0.0/10` 私人地址，仍拒绝任意公网地址、域名、HTTP 和重定向。

设备凭据保存在应用私有偏好中，不回传给网页代码，并排除系统云备份和设备迁移；不宣称已实现硬件密钥库加密。证书、私钥和配对配置保存在电脑的忽略目录 `.local/lan/`。这不是多人登录体系，不能作为公开服务部署。

当前已建立安卓工程、设置页、原生传输插件与构建工作流。电脑端真实 HTTPS、证书指纹拒绝、错误/缺少凭据拒绝、MySQL 保存读取及去重已通过。**安卓构建、Java 单元检查及真机安装结果分别记录，不把电脑端检查当成真机通过。** [首次构建记录](https://github.com/Grant-ccc/by-your-side/actions/runs/38768492348)已通过 Java 单元检查与 APK 编译。配对页面另经模拟安卓桥验证：无配置、无效配置、错误凭据、成功保存、重开读取及 TLS 失败提示均通过；这仍不等于真机运行通过。

## 电脑准备

保持原有 `.env.local` 数据库与 DeepSeek 配置；不要把真实值放入公开文档。

```sh
npm ci
npm run db:up
npm run db:migrate
npm run setup:lan
npm run dev:lan
```

若发现多个网络地址，按提示指定真正用于手机 Wi-Fi 的电脑地址：

```sh
npm run setup:lan -- --host 192.168.1.100
```

上述地址只是示例，不直接复制。不要选 Docker、虚拟网卡或 VPN 地址。自动发现与启动都不会修改 Windows 防火墙、网络类型或路由器。

生成的 `.local/lan/手机连接配置.txt` 含访问凭据，只在自用设备间传递，不发到聊天或 GitHub。重复设置会保留仍有效的同地址证书与凭据；更换地址、证书过期或显式 `--rotate` 会生成新配对，需重启电脑服务并在手机重新粘贴。证书初期有效30天。

## 手机安装与连接

**最新安装包：1044**，见[真实手账与交付记录](Journal-Release.md#1044-安装包交付)。新版正式界面已接真实存储，保留旧聊天、配对和导出。证书与 1028 相同，可直接覆盖固定签名版；本轮电脑网络改变导致旧配对地址失效，需重新导入当前本机配置。电脑端 HTTPS／数据库验证通过，手机互通和 vivo 效果仍待确认。

1. 从项目 Android 构建工作流取得试验 APK，传到自己的手机，按系统提示允许该次来源安装；无需开启 USB 调试或关闭系统安全功能。
2. 手机与电脑接入可互通的同一 Wi-Fi。打开应用 → 设置 → 连接我的电脑。
3. 完整粘贴电脑生成的连接配置，点“保存并连接”。配置保存后输入框清空；证书不匹配、凭据错误或服务不可达会显示原因。
4. 先验证连接和读取，再发送一条简短消息；关闭重开核对记录。只有发送与生成才可能发生模型费用，读取和连接测试不调用模型。

后续试用包改用本机保管的固定签名。GitHub Actions 构建未签名 release APK，签名在电脑完成，私钥和口令保存在被 Git 忽略的 `.local/android-signing/`。构建版本号随工作流运行次数增加。相同签名的新版本可覆盖升级，实际安装操作仍需 vivo 验证。[Android 签名说明](https://developer.android.com/studio/publish/app-signing)

从旧 debug 包换到首个固定签名包时，仍需先备好配对配置和未发送草稿，再卸载旧包、安装新版并重新配对。聊天历史保存在电脑数据库。

### 固定签名的构建与保管

```powershell
docker pull eclipse-temurin:21-jdk
npm run android:key
# 下载并解压 GitHub Actions 的 by-your-side-android-unsigned 制品后
npm run android:sign -- .local/android/替换为解压目录
```

`android:key` 只在不存在签名文件时生成，重复执行会核对并复用原密钥。任何文件缺失或证书不匹配时都会停止。请将整个 `.local/android-signing/` 私密备份，换电脑时恢复这一目录。`android:sign` 校验构建文件摘要、应用 ID、版本及最终 APK 的证书指纹，成品和收据写入 `.local/android/signed-版本号-提交/`。APK 签名与校验使用无网络的本机 Java 容器，密钥目录只读挂载。[apksigner 文档](https://developer.android.com/tools/apksigner)

2026-11-29 已产出同签名的 1020、1022、键盘修复版 1024、[日常陪伴版 1026](Daily-Companion.md#本轮交付记录)和图标版 1028。日常试用安装最新的 1028；日常后端仍须更新并执行新增迁移。若已装固定签名版，可直接覆盖安装，确认系统接受更新、配对保留、历史可读、TXT 导出可用。此次电脑检查已确认签名相同和版本递增，目标 vivo 上的更新操作与日常体验待完成。

## 桌面图标

2026-11-29，按所有者要求增加应用图标：小焦糖布丁抱酒红爱心，背景为奶油纸色。它是内置 imagegen 生成的原创应用标识，不是官方角色头像。原图、单色稿与完整生成提示词在仓库 `assets/branding/`，导出工具为 `scripts/export_app_icon.py`，运行需 Pillow；正常编译使用已提交的资源，不调用图片服务。

安卓提供标准和圆形旧版 PNG、五种密度的 108dp 透明前景、独立背景及主题单色层，主要图案控制在中心安全范围。网页也增加标签页和收藏图标。启动背景使用奶油色及同一图案。[Android 自适应图标要求](https://developer.android.com/develop/ui/compose/system/icon_design_adaptive)

构建通过与手机实际显示分开记录；不同启动器会按各自形状裁切，主题图标是否启用取决于手机设置和启动器支持，vivo 实际效果待更新验证。

图标源码 `bd03230` 的[安卓构建](https://github.com/Grant-ccc/by-your-side/actions/runs/46259964675)与[常规 CI](https://github.com/Grant-ccc/by-your-side/actions/runs/46259964658)均通过。本机核对五种密度尺寸、66dp 安全圆形范围、方圆形／圆形／主题预览，并在编译后的 APK 中比对全部 15 张 launcher PNG 的透明度与可见像素；网页 favicon 也已入包。固定签名成品为 `.local/android/signed-1028-bd03230/在你身边.apk`，证书与 1026 相同，APK SHA-256 为 `09476718f37ccd08588908da8e6292cb72bfb9d35a9c40aadaf0f1dd27c53558`。无需卸载上一固定签名版。

## 键盘与底部导航

2026-11-29，vivo 截图确认键盘弹出时底部导航被顶到输入区下方。本轮改为监听 Android 的 IME 可见状态：键盘打开时隐藏底部导航并移除底部安全区占位，输入栏留在可用视口底部；键盘收起后恢复导航和安全区。仅聚焦输入框不会隐藏导航，按系统返回键收起键盘后，即使输入框仍有焦点也会恢复。Activity 明确使用 `adjustResize`。

`node scripts/check-phone-ui.cjs` 已用模拟安卓桥检查两次键盘开合、返回键收起但保留焦点、草稿保留、输入区位置与安全区恢复；网页聊天和 TXT 导出回归通过。这些是模拟验证，更新 APK 后仍需在 vivo 上确认实际键盘表现。[Android 键盘可见状态](https://developer.android.com/develop/ui/views/layout/sw-keyboard)

[修复版 Android 构建](https://github.com/Grant-ccc/by-your-side/actions/runs/46250593268)和[常规 CI](https://github.com/Grant-ccc/by-your-side/actions/runs/46250593272)均通过。制品摘要核对后，本机签名得到版本 1024，证书与 1022 相同；APK SHA-256 为 `430ed292482a5e63ee36d91be84cdf0ed4f3da4d57b770a0ed997fd583f06b42`。成品留在 `.local/android/signed-1024-4d88569/`，无需卸载上一固定签名版。

## 网络不通如何排查

2026-11-30 安装 1044 后，所有者确认电脑已改连手机热点。核对发现保存的服务仍指向校园网地址，已备份旧配对、只停止核实的本项目手机服务，按当前实际热点 WLAN 重新生成配对并启动。`test:lan -- --health` 与携带有效凭据的真实手账读取均通过，无模型调用；手机需导入更新后的整段本机配置，1044 APK 无需重新构建。电脑自检不等于真机已连通，手机结果仍待确认。私有地址、证书与令牌不发布。

2026-11-29 试连准备：本项目原有 MySQL 容器处于停止状态，原数据卷仍存在。已恢复原容器，备份当前库，执行新增日常迁移并通过只读连接检查，未改连其他项目数据库或改写凭据。用户选择继续用当前校园 Wi-Fi，已按当前 WLAN 更新私有配对并启动手机 HTTPS 服务。电脑端 `npm run test:lan -- --health` 通过，AI 配置可用，检查无消息写入或模型调用；校园网设备互通与真机连接仍待手机验证。配对文件和地址不发布到 Wiki。

- 电脑的 `dev:lan` 终端必须保持运行；手机上的 `localhost` 指手机自己，不能填它来连接电脑。
- 先执行 `npm run test:lan -- --health`。它在电脑上验证 HTTPS、配对凭据和 MySQL，只读检查；手机能否访问以 App 的连接结果为准。需要检查真实读写和去重时，再执行 `npm run test:lan`。
- Windows 当前网络若为公共网络，不擅自改为专用或开放全部入站。使用自己信任、设备可互通的网络；需要放行时仅考虑当前地址、该 HTTPS 端口及本地子网的专用网络规则，不关闭防火墙。
- 校园网、访客 Wi-Fi 可能隔离设备。同名 Wi-Fi 不保证互通，可在可信的个人热点/家庭网络重新验证；不为绕过隔离部署公网穿透。
- 证书校验失败先核对手机时间与电脑当前连接配置，不通过“忽略证书错误”来修复。
- 配置变更和有待确认消息同时发生时的恢复体验仍属于 T05 后续整体验收；本轮不把异常恢复全部标为完成。

### 减少连接操作的后续方向

同日实际排查补充：校园网下手机 App 和浏览器均无法访问；电脑服务与数据库健康，Node 存在 Public TCP 入站允许规则，回程路由走 WLAN，手机邻居解析未完成。证据倾向设备互访受限，尚未确认具体校网策略。随后改用手机热点时发现旧服务和配对仍绑定原校园地址，已停止经核对的旧服务，按当前热点 WLAN 重建配对并启动，新地址的电脑端只读 HTTPS/MySQL 检查通过。手机须保存完整新版配置，热点真机结果仍待确认。切换网络不能只沿用旧绑定或修改地址文字，配对证书与服务监听也要同步更新。

现有 App 已保存设备配对，成功后无需每次复制；在地址、证书和凭据仍有效且电脑服务运行时，重新打开会读取已有配置。局域网方案仍依赖电脑开机及网络互通，地址变化或证书更新可能需要重新配对。

所有者已提出频繁连接过于繁琐。后续候选是固定 HTTPS 云端服务与一次设备授权，手机换 Wi-Fi 或流量时沿用同一地址。当前安装包只接受私有 IPv4 配对，尚不支持直接填写公网地址；云端还需配套服务访问与设备认证设计、部署和预算核对。此次不购买资源、不迁移私聊，也不把“云端持续推进”与“锁屏通知已可靠送达”混为一谈。

## 构建与验证

```sh
npm run check
npm test
npm run build
npm run test:lan
npm run android:sync
# 有 JDK 21、Android SDK 36 的环境中：
cd apps/web/android
# Windows 使用 gradlew.bat；Linux 使用 bash gradlew
```

GitHub Actions 的 `Android trial APK` 工作流执行前端构建、Capacitor 同步、Java 安全规则单元检查和未签名 release APK 构建，提供保留14天的构建制品，其中包含 APK、Google apksigner 工具和校验清单。本机签名后才得到可安装版本。工作流不读取本机 `.env.local`、签名密钥、配对文件或模型密钥。

本机目前未安装 JDK/Android SDK，先使用构建工作流；不因缺少本机 SDK 就虚构本机 APK 编译或设备测试通过。

## 验收状态

| 条目 | 状态 | 证据或下一动作 |
| --- | --- | --- |
| 方案与代码 | 已实现待真机验证 | HTTPS、配对指纹、凭据校验与安卓设置页 |
| 无凭据/错误凭据不能读写 | 电脑检查通过 | 接口测试与真实 HTTPS 检查 |
| 证书校验和消息持久化 | 电脑检查通过 | `test:lan`，不调用模型 |
| Java 检查与 APK 编译 | GitHub Actions 通过 | [修正版构建](https://github.com/Grant-ccc/by-your-side/actions/runs/38770819327)，制品摘要已核对 |
| 手机安装与打开 | 用户截图已确认 | 2026-10-16，目标安卓设备可打开聊天和设置页 |
| 手机连接、重开读取 | 连接未通过 | 配置已保存，提示无法连接；电脑同地址 HTTPS/MySQL 检查通过，需核对手机网络与可达性 |
| 最新回复重生成 | 已实现，待真机验收 | [试用版 T04](Trial-Scope.md#验收清单) |
| TXT 导出 | 已实现，待真机验收 | 安卓系统保存界面，见[导出与恢复](Development.md#导出聊天与演练恢复) |

T04 试用包基于 `1bfe272`。已核对 GitHub 制品摘要，本地 APK 的 SHA-256 为 `d40c677c3759c202f0a5b76cdee7d6f2cb774a906dfb1f58c1fb1a0757240f1a`。本次调试包的签名证书与之前的 `a2f63fc`、`cd79d9f` 试连包不同。若手机仍安装旧包，先备好电脑端的配对配置，再卸载旧版、安装新版并重新配对。聊天历史保存在电脑的 MySQL。[T04 安卓构建与安装包](https://github.com/Grant-ccc/by-your-side/actions/runs/42810045559)

官方参考：[Capacitor 安卓环境](https://capacitorjs.com/docs/getting-started/environment-setup)、[自定义原生插件](https://capacitorjs.com/docs/android/custom-code)、[Android TLS](https://developer.android.com/privacy-and-security/security-ssl)。

本轮交付修正版源码 `a2f63fc`；APK SHA-256 为 `e27d588140d2a75ea60ee9c3e8ece3e2452f3d9bc3d6bb44a3e4cdb33d40828d`。仅记录构建产物，不记录配对配置或私人聊天。

2026-10-16 真机反馈：安装和打开已确认；连接仍未通过，不能据此认定校园网隔离。电脑监听地址未变化，电脑端 HTTPS 与数据库检查通过，已有 Node 程序入站允许规则，本轮未更改防火墙。下一步核对手机 Wi-Fi 与局域网地址，再决定网络排查路径。未连接时不能把尚未读取到的模型状态显示成“缺少密钥”；页面已针对这一误导修正。截图还显示顶部内容与系统状态栏重叠，保留为真机布局待修项。

2026-11-09 恢复验证：电脑改连手机个人热点，更新了本地证书与配对配置。Docker Desktop 启动先后在 Inference manager、Secrets Engine 的临时 socket 处失败；经所有者明确授权，停止 Docker，将两个运行目录改名保留后重启，未恢复出厂设置、未删除数据库卷。Docker 引擎恢复响应，原有 MySQL 容器健康，`npm run test:lan` 的真实 HTTPS、访问凭据、证书拒绝与数据库读写去重检查通过，未调用模型。目标手机需重新粘贴当前配对文件；手机聊天与重开读取仍待验收。临时目录备份仅留在本机，不上传日志、凭据或数据。

2026-11-10：真机连接排查暂缓。已修改原生界面，使用 Capacitor 提供的安全区留白，移除与系统栏重复的网页装饰。模拟安卓桥检查了顶部和底部留白；是否适配目标设备的系统栏和键盘仍待真机验收。


### 当前客户端排障与 1052 适配包

源码 `bee41b4` 的[安卓 Java 单元检查与构建](https://github.com/Grant-ccc/by-your-side/actions/runs/46453380604)及[常规与 MySQL CI](https://github.com/Grant-ccc/by-your-side/actions/runs/46453380158)通过。17 项常规测试通过（真库项目在 CI 中另跑），覆盖 Tailscale 地址上下界、错误地址拒绝及该接口的凭据／来源校验。`scripts/start-tailscale.ps1` 已通过语法检查；自启动注册尚未执行。

1052 已核对制品摘要和原固定签名，可覆盖 1050；本地成品 `.local/android/signed-1052-bee41b4/在你身边.apk`，4,007,267 字节，SHA-256 `e209c716363bd9d71b4f81ab4cd5229e0c76667862dddecda4c9f65007b2eb61`。程序、连接提示及 Tailscale 地址支持已入包，配对凭据、密钥和私人配置未入包。

Windows 安装服务路径已核对为 `D:\Apps\Tailscale\tailscaled.exe`，原 C 盘程序已卸载。无登录窗口的排查先发现安装同步等待的 GUI，重开后后台日志进一步明确虚拟网卡创建失败（`CM_PROB_FAILED_ADD`／`0xC00002F0`），CLI 因而不能取得正常后台或登录入口。已使用官方 MSI 在 D 盘执行修复，未自动重启电脑、未删除其他 VPN 或改动其路由。本状态不等于账号已登录，尚未生成实际私人网络配对或通过手机跨网验收。旧热点配置及服务继续保留。


2026-12-01 排障续记：官方 MSI 的 D 盘修复返回成功，但 `Tailscale Tunnel` 仍为 Code 31／`CM_PROB_FAILED_ADD`。按精确设备 ID 仅重启该新增适配器后问题仍存在，未重置所有网络、未删除共享驱动、未触碰其他 VPN。已请用户保存工作后方便时正常重启电脑，再核对驱动；重启效果尚未验证，仍不能声称已登录或已跨网连通。原热点配置未替换，1052 同签名适配包已保留。
