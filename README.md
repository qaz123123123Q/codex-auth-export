# codex-auth-export —— 给 DSH 用的 Codex 免手机号登录 Skill

> 登录 Codex / ChatGPT 桌面应用时卡在「**电话号码是必填项**」？账号没有受支持的海外手机号（+86 不在列表里）？
> 这个 skill 教你的 AI 助手（DSH / Codex / 其它能读文件、跑 Node、看屏幕的 agent）把**你自己已登录 chatgpt.com 的网页会话**，在本地导出成 Codex 的 `auth.json`，重启应用就能用 ChatGPT 账号（Plus/Pro/Free 都行）登录。不经过短信验证码，不上传任何数据，不使用别人的账号。

实现思路来自开源项目 [zhishile/codex-auth-helper](https://github.com/zhishile/codex-auth-helper)（MIT，Chrome 扩展），这里是它的 **Node 复刻 + 一页 agent 操作手册**，不需要安装浏览器扩展，也不用手动填表。

## ⚠️ 先说清楚：不是永久登录，约 10 天要重导一次

- **导出后通常能用约 10 天**，截止时间 = 你账号 `access_token` 的到期时间（脚本摘要里的 `accessTokenExpires`，通常是导出后约 10 天）。**不是永久登录，也不是一劳永逸。**
- **到期后会怎样**：Codex 会先尝试用 `auth.json` 里的 `refresh_token` 自动续期；但那个 `refresh_token` 是网页的 `sessionToken`，不是真正的 OAuth refresh token，**大概率续期失败，于是弹回「登录 ChatGPT」要求重新登录**。
- **到期后怎么办**：只要浏览器里的 ChatGPT 还登录着，重新导出一次 `auth.json`、重启应用就能再用约 10 天。**这是"撑十来天、到期重导一次"的临时方案，不是永久免手机号。**
- 别人的账号也一样：每个人导出的是各自网页会话，各自有效期约 10 天；到期同样要重导。如果有人中途退出了 ChatGPT 网页、点了「退出所有设备」、改了密码或清了浏览器数据，会提前失效。
- OpenAI 以后若改了校验机制，这个方法也可能整体失效——不保证能用多久。
- 所以在把本技能发给别人时，**请把这段一起说清楚**，别让别人以为这是永久稳定的登录方式。

## 给别人的 DSH 用：怎么装、怎么用

装（任选一种）：

```powershell
# ① 直接把整个文件夹复制到 DSH 的技能目录
Copy-Item -Recurse . "$env:DSH_HOME\skills\codex-auth-export"
# ② 或按本机习惯：实体放 D:\ai\codex\skills\codex-auth-export，再在 DSH 和 Codex 的 skills 目录各建一个 junction 指过去
```

重启 DSH（让它重新扫描技能目录），然后把这句话丢给你的 DSH：

> 读一下 `codex-auth-export` 这个 skill，帮我解决 Codex 登录卡在手机号验证的问题。

你的 DSH 会照着 `SKILL.md` 做：在已登录 chatgpt.com 的浏览器里新开标签打开 `https://chatgpt.com/api/auth/session` → 复制整页会话 → 跑 `scripts/gen-auth-json.mjs … --write` 生成 `~/.codex/auth.json` → 重启 Codex 应用 → 验证登录成功。

## 文件

| 路径 | 作用 |
|---|---|
| `SKILL.md` | 给 agent 的完整操作手册（触发条件、步骤、验证、排错、风险） |
| `scripts/gen-auth-json.mjs` | 唯一的脚本：会话 JSON → `~/.codex/auth.json`，纯本地、零依赖、只打印摘要不打印 token |

脚本要求：Node.js ≥ 18。支持 Windows / macOS / Linux（输出到当前用户主目录的 `.codex/auth.json`）。

## 原理（一句话）

官方 OAuth 登录流程会卡手机号；但 Codex 本地登录状态其实就是 `~/.codex/auth.json`。这个脚本把浏览器网页会话里的 `accessToken`、`sessionToken`、账号 id 和套餐类型，拼成 Codex 认的 `auth_mode: "chatgpt"` 配置（`id_token` 是 `alg:none` 的合成 JWT），应用读到就认为已登录。

## ⚠️ 局限与风险（请先读完再决定用不用）

- **非官方方式**：不是真正的 OAuth 手机验证登录，OpenAI 随时可能改机制或判异常；仅供自用本人账号、学习交流，**不要**用于买卖/共享账号。
- **会过期（临时方案）**：`access_token` 通常只有约 10 天（脚本摘要会打印 `accessTokenExpires`）；到期后自动续期大概率失败、Codex 会要求重新登录，重新导出一次即可再用约 10 天。不要把它当成永久登录。
- **凭证等同密码**：`auth.json`、会话 JSON 都绝对不能发给别人或提交到 Git；用完清掉临时文件、清剪贴板。
- **保持网页登录**：别点「退出所有设备」、别清浏览器数据，否则要重新登录网页再导出。
- 想用 Plus 额度，`~/.codex/config.toml` 里不能留着指向第三方 API 的 `model_provider = "custom"`（详见 `SKILL.md` 第 4 步）。

## License

MIT。逻辑来源与致谢：[zhishile/codex-auth-helper](https://github.com/zhishile/codex-auth-helper)（MIT）。详见 `LICENSE`。
