# #9 身份与关系隔离：开工核对与实现记录

2026-12-11：所有者明确授权完成核对后直接实现，手机测试沿用 EasyTier，不租服务器、不开发 AI。目标 UX 为 `prototypes/only-us-v1/mobile.html`；正式代码落在 `apps/web`。

## Ready 核对

- #3 的一次性激活、内地／自管数据库方向与恢复取舍已确认；云资源采购不阻塞本地隔离实现。
- 边界：单次激活凭证 10 分钟；访问会话 15 分钟；刷新凭证 30 天，轮换与撤销；随机凭据仅服务端存摘要，客户端通过 HttpOnly cookie／原生私有凭据存储恢复。
- 服务端从会话决定用户与关系，不接受客户端 userId。每个资源查询／写入都校验关系。
- 旧版固定本地身份与新版分开监听／运行；新版不暴露旧 journal、AI、daily 路由，不能借会话回落到旧权限。
- 新版首次入口只做身份闭环；成功进入授权状态页，不用示例 Feed 冒充已接通业务。#10 再接完整导航与各模块。
- 两组合成关系覆盖激活并发、过期、轮换重放、撤销、列表／详情／消息写入与增量查询越权；真库与浏览器验证另记实际结果。
- 现用配对、prompt、服务及数据保持；新增迁移只在独立库运行。EasyTier 证书／Host 校验保留，测试运行与现用端口隔离；实际手机未运行不声称通过。

## 已实现的闭环

`only-us.html` 为新版 React 身份入口，沿用 Only Us 原字标、米白／酒红视觉；Android 新构建以此为启动页。#9 成功后显示授权／连接状态和退出操作，未以假 Feed／Plan 页面冒充后续功能。旧 `/` 与 `legacy.html` 保留，#10 再集成完整四 Tab。此次新增的激活状态页仍待所有者体验验收。

迁移 `011_device_identity.sql` 增加一次性凭据、设备会话和刷新记录。激活、并发消费及刷新使用数据库锁与事务；服务端只存 SHA-256 摘要。访问凭据 15 分钟、刷新会话绝对有效期 30 天；刷新凭据轮换，重放撤销该设备，其他设备不受影响。退出和本地运维撤销均立即对后续请求生效。

独立 API 仅开放 `/api/v1`：activate、refresh、session、logout 及用来验证归属的会话列表／创建、消息历史／写入。旧 journal／daily／AI 入口不会回退到固定身份。关系来自会话，客户端 userId 等额外字段被拒绝。消息写入没有启用旧 AI 队列或插话取消行为。头像等尚未实现资源统一不可用，后续资源仍必须各自验证权限，不能声称已完成 #40。

浏览器使用 HttpOnly／SameSite=Strict cookie，写入要求显式客户端头并校验来源；HTTPS 模式增加 Secure。回环 HTTP 仅为隔离开发使用，不放到公网。认证有有界限流，错误不打印凭据／SQL。失败保留激活输入，401 与服务故障分别反馈，访问凭据过期后查询／轮换恢复。

Android 会话 cookie 由原生网络层管理，AES-GCM＋Android Keystore 加密存储，不返回 JavaScript；系统备份维持关闭。新激活凭证可包含 EasyTier endpoint／证书指纹／传输凭据，原生单独保存新版连接资料，不覆盖旧配对或清除旧待发草稿。已有设备未导入新版资料时可沿用旧传输配置。TLS 指纹和主机名校验不放宽。Keystore 失效会清理不可解密会话并要求重新激活，不降级明文。

## 接口与运维

| 方法／路径 | 行为 |
| --- | --- |
| POST `/api/v1/auth/activate` | `{activation}` 一次性消费，成功只发 cookie，不在 JSON 返回会话密钥 |
| POST `/api/v1/auth/refresh` | `{}`＋原生／HttpOnly 刷新 cookie，轮换，重放撤销 |
| GET `/api/v1/session` | 返回当前主体／关系／设备标识，不能指定他人身份 |
| POST `/api/v1/logout` | 撤销当前设备并清 cookie，传输配对保留 |
| GET／POST `/api/v1/conversations` | 仅当前关系的列表／新增 |
| GET／POST `/api/v1/conversations/:id/messages` | 校验归属、请求去重、稳定序号分页；不调用 AI |

从仓库根目录配置**独立** `DB_HOST`／`DB_PORT`／`DB_NAME`／`DB_USER`／`DB_PASSWORD`。新实例默认只允许 `*_test` 或 `*_dev` 数据库；其他库需要显式 `ONLY_US_IDENTITY_APPROVED_DATABASE` 等于库名，且先另行批准迁移，不能默默使用现用 `.env.local`。

1. 对独立库运行 `npm run db:migrate`，不在现用库执行本轮迁移。
2. 首次 `npm run dev:identity -- --provision` 建立新主体／关系；之后用 `--issue <relationshipId>` 重发短期凭据。没有公开注册 API。激活凭据与关系 ID 写在 `.local/identity/`，不输出密钥、不上传。
3. `npm run dev:identity` 只监听回环 17411；前端用 `API_PORT=17411` 启动 Vite，打开 `/only-us.html`。本轮没有修改旧默认开发命令或启动现用 AI 后端。
4. 丢机恢复：本地运维 `--revoke-relationship <relationshipId>` 撤销该关系全部设备，然后 `--issue` 重新激活。该运维是私有命令，不要求公网服务器管理页。
5. 手机模式 `--easytier` 复用 `.local/easytier/` 的证书和传输配置；与 `--issue` 组合生成可一次导入的私有凭证。API 与旧服务共用配置端口，**不能同时占用**；实际切换须在受控测试窗口进行，端口占用时拒绝启动，不能自动杀旧服务。本轮没有进行该切换或重启旧服务。

部署测试 APK／更改启动页不会把现有正式数据迁入新版。迁移、配对使用和真机操作需按测试窗口记录；手机测试继续 EasyTier，不租服务器。

## 实际验证与边界

- 类型检查与生产构建通过；常规 46 项通过，9 项数据库测试不在常规命令中启用。首次受限进程无法运行合成 OpenSSL，放到可用子进程环境重跑后通过，未改测试断言。
- 独立 MySQL 8.4、回环 43319、无现用数据卷：`001`—`011` 及重复迁移通过；全部 9 项数据库回归通过，包括双关系越权读／写／增量、并发激活、过期、轮换／重放、仅撤销目标设备及 30 天到期。
- Edge 真实 API／独立 MySQL 闭环通过：无效／离线保留输入、激活、HttpOnly cookie、访问凭据丢失后刷新恢复、退出重开、320px 短屏；页面无脚本错误。截图在 `.local/screenshots/identity/` 并已目视核对。另覆盖组合激活凭证解析。
- 新增 Android PR 构建入口检查原生改动；Android 编译结果及真机验收另补，不以浏览器代替 Keystore／后台／EasyTier 真机验证。
- 未改变私人 prompt／世界书、现用数据库或配对；未购买、部署云端或调用模型。保留已有 `AI-Setup.md` 草稿，提交／Wiki 不混入。

状态：代码与本地闭环已实现，交付 Draft PR；#9 保持待评审／真机验收，不标整体验收完成。

## 2026-12-19 交付复核

源码 `ae4c65d` 的 [MySQL CI](https://github.com/Grant-ccc/OnlyUs/actions/runs/48759597812) 与 [Android CI](https://github.com/Grant-ccc/OnlyUs/actions/runs/48759597811) 均已通过。PR 构建的合并提交 `8c52f28` 与该源码树一致，归档摘要、固定签名、版本 1080、启动入口及 APK 摘要均通过核对。安装包仅保存在本机私有交付目录。该测试包与旧版共用应用 ID 和证书，覆盖安装会改变启动入口，因此真机测试仍需安排测试窗口，先保持旧版使用环境。当前未安装或切换 EasyTier 后端；#9 仍待真实手机验证。
