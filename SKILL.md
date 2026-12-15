---
name: codex-auth-export
description: >-
  当 Codex / ChatGPT 桌面应用（或 Codex CLI）登录卡在「电话号码是必填项」「auth.openai.com/add-phone」
  「无法向此电话号码发送短信」或没有受支持的海外手机号时使用。把用户已登录 chatgpt.com 的浏览器网页会话，
  在本机导出为 Codex 的 ~/.codex/auth.json（chatgpt 模式，含合成 id_token），重启应用即可用 ChatGPT 账号登录，
  全程不经过短信验证码。适用于能读写文件、运行 Node、并可通过截图/点击操作浏览器的 agent（如 DSH）。
  英文关键词：Codex login without phone verification, add-phone bypass, chatgpt auth.json export, codex-auth-helper.
---

# Codex 免手机号登录：从 ChatGPT 网页会话导出 auth.json

给 agent 的执行手册。目标：用户已经有一个**能正常登录 chatgpt.com 的账号**，但 Codex / ChatGPT 桌面应用在官方 OAuth 登录时强制要求绑定手机号（+86 不在列表里）。做法是把用户在浏览器里的那份网页登录会话，在本地改写成 Codex 能读的 `auth.json`。**不经过手机号、不使用任何人的共享账号、不上传任何数据。**

> 本技能是 [zhishile/codex-auth-helper](https://github.com/zhishile/codex-auth-helper)（MIT，Chrome 扩展）的 Node 复刻版：逻辑相同，只是不需要安装浏览器扩展。脚本见本目录 `scripts/gen-auth-json.mjs`。

> **⚠️ 动手前必须先向用户说清楚：这是临时方案，不是永久登录。** 导出后通常能用约 10 天（以脚本摘要打印的 `accessTokenExpires` 为准）。到期后 Codex 自动续期大概率失败、会弹回「登录 ChatGPT」要求重新登录；只要网页还登录着，重新导出一次即可再用约 10 天。不要把本技能说成「永久免手机号」「一次搞定永不过期」。

## 适用前提（先确认再动手）

- 用户（或帮他的 agent）**能操作一个已经登录 chatgpt.com 的浏览器窗口**，并且能在新标签页打开 `https://chatgpt.com/api/auth/session`。
- 本机装了 Node.js（>=18，脚本只用内置模块 `fs/path/os`）。
- 本机能找到 Codex 的配置目录：Windows `C:\Users\<用户名>\.codex\`，macOS/Linux `~/.codex/`。
- 用户同意承担「非官方登录方式」的风险（见文末「局限与风险」，**必须**向用户说明）。

## 操作步骤

### 1. 确认网页是已登录状态

打开（或切到）`https://chatgpt.com/`，确认头像/侧栏显示的是要用 Codex 的那个账号。记住它是否 Plus/Pro/Free（`auth.json` 会带上套餐类型，Free 也能登录，只是没有 Plus 额度）。

### 2. 取会话 JSON

**方式 A（手动，最稳）**：让用户或你自己在**同一个浏览器**里新开一个标签页，地址栏输入：

```
https://chatgpt.com/api/auth/session
```

页面会直接显示一整页 JSON，开头是 `{"WARNING_BANNER": ...`。等它加载完，`Ctrl+A` 全选、`Ctrl+C` 复制。

**方式 B（agent 用 CUA 操作可见浏览器）**：
1. 截图确认当前浏览器（如 ego）在已登录 chatgpt.com 的账号上；不要刷新已有的 `api/auth/session` 标签（会换发 token），直接**新开标签**访问上面的 URL。
2. 等页面显示 JSON（截图里能看到 `"WARNING_BANNER"`/`"accessToken"`）后，把窗口切到前台、发送 `Ctrl+A`、`Ctrl+C`。
3. 立刻用 `Get-Clipboard -Raw` 读出并写入临时文件，**不要把内容打印到终端、日志或对话里**。

**方式 C（原始扩展）**：若用户用的是标准 Chrome/Edge 且想照原项目做：下载 https://github.com/zhishile/codex-auth-helper ，打开 `chrome://extensions` 开开发者模式 →「加载已解压的扩展程序」→ 选 `extension` 文件夹；点扩展图标 →「生成并保存 auth.json」，把下载的 `auth.json` 放进 `~/.codex/`。本技能不需要这一步。

把剪贴板存为临时文件（PowerShell）：

```powershell
$c = Get-Clipboard -Raw
[IO.File]::WriteAllText("$env:TEMP\codex-session.json", $c, (New-Object System.Text.UTF8Encoding($false)))
node scripts/gen-auth-json.mjs "$env:TEMP\codex-session.json"
```

（把 `scripts/` 换成这个技能目录里的 `scripts/gen-auth-json.mjs` 的绝对路径；下面默认你已经 `cd` 到技能目录。）

脚本会只打印摘要，例如：

```json
{ "email": "user@example.com", "planType": "plus", "accountIdPresent": true,
  "expires": "2027-03-14T...", "hasSessionToken": true, "authProvider": "openai",
  "accessTokenExp": "2026-12-24T..." }
```

检查：`email` 是用户要用的账号、`accessToken`/`account.id` 存在。如果摘要里 `email` 不对，说明浏览器登录的不是目标账号，换账号重新登录后再取。**不要**把 `accessToken`、`sessionToken`、`id_token` 原文显示给用户或写进任何报告。

### 3. 生成并写入 auth.json

```powershell
node scripts/gen-auth-json.mjs "$env:TEMP\codex-session.json" --write
```

- 输出位置：`<用户主目录>/.codex/auth.json`（Windows 即 `C:\Users\<用户名>\.codex\auth.json`）。
- 已存在同名文件时，脚本会自动备份成 `auth.json.bak-<时间戳>` 再覆盖。
- 生成的结构（与上游扩展 `popup.js` 的 `generateCodexAuthJson()` 一致）：

```json
{
  "auth_mode": "chatgpt",
  "OPENAI_API_KEY": null,
  "tokens": {
    "id_token": "<header>.<payload>.synthetic",
    "access_token": "<session.accessToken>",
    "refresh_token": "<session.sessionToken 或 placeholder>",
    "account_id": "<session.account.id>"
  },
  "last_refresh": "<当前 UTC ISO 时间>"
}
```

`id_token` 是合成 JWT：头部 `{"alg":"none","typ":"JWT","cpa_synthetic":true}`，载荷含 `iat`、`exp`（取 `session.expires`）、`https://api.openai.com/auth` 下的 `chatgpt_account_id` / `chatgpt_plan_type` / `chatgpt_user_id` / `user_id`、以及 `email`，签名位固定为 `synthetic`。

### 4. 检查 `~/.codex/config.toml` 有没有把账号绕开

如果 `config.toml` 里有自定义模型提供方，例如：

```toml
model_provider = "custom"
model = "some-model"
[model_providers.custom]
...
```

Codex 会走那个 provider（第三方 API），**不会用 ChatGPT 账号**，界面可能也不显示账号。想用 ChatGPT 账号登录，需要先备份 `config.toml`，然后删掉/注释 `model_provider`、`model`、`model_catalog_json` 这几行和自定义 `[model_providers.xxx]` 块（或把 `model_provider` 改为 `openai` 并确认该 provider 配置没被改指向别的地址）。改完重启应用。

### 5. 重启应用并验证

- 先完全退出相关进程（Windows）：
  ```powershell
  Get-Process ChatGPT,codex -ErrorAction SilentlyContinue | Stop-Process -Force
  ```
  从脚本/终端启动 Electron 应用前先清环境变量，否则某些 Electron 应用会直接以 Node 模式秒退：
  ```powershell
  Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
  ```
  重新打开：Microsoft Store 版 Codex/ChatGPT 是
  ```powershell
  Start-Process "explorer.exe" "shell:AppsFolder\OpenAI.Codex_2p2nqsd0c76g0!App"
  ```
  其它安装方式：用开始菜单/桌面快捷方式打开 Codex。
- 验证成功的标志：
  - 窗口左下角显示用户名字/头像 + 套餐（如 `Plus`）；
  - 模型选择出现 GPT 系列（如 GPT-6.x / GPT-5.x Codex）；
  - 发一条很短的消息（如「你好，回复一个字：行」）能正常收到回复。
- 失败排查：
  - 仍显示「登录 ChatGPT」：确认 `~/.codex/auth.json` 路径正确；确认 `config.toml` 没有自定义 `model_provider`；退出所有 ChatGPT/Codex 进程重开。
  - 报 401/unauthorized：会话可能已过期或被退出，重新取一次会话。
  - CLI 可用 `codex login status` 查看状态（若装了 CLI）。

### 6. 清理现场

```powershell
Remove-Item "$env:TEMP\codex-session.json" -Force
Set-Clipboard -Value " "
```

关闭显示会话 JSON 的标签页；确认对话里、日志里、临时文件里都没有留下 token 或 auth.json 内容。

## 局限与风险（必须告诉用户）

- **这是非官方登录方式**：`id_token` 是空壳/合成签名，Codex 能认是因为它相信本地 `auth.json` 并用里面的 `access_token` 调后端。OpenAI 可能随时改机制或判定异常，风险自担。仅供学习、自用本人账号，不要用于买卖、共享、盗用他人账号。
- **有效期：约 10 天，到期会要求重新登录（临时方案，不是永久登录）**：`access_token` 是 JWT，通常只有约 10 天（看脚本摘要的 `accessTokenExpires`），比会话的 `expires` 早得多。到期时 Codex 会先尝试用 `refresh_token` 自动续期，但 `refresh_token` 填的是网页 `sessionToken`（没有则为 `placeholder`），不是真正的 OAuth refresh token，**大概率续期失败 → 应用弹回「登录 ChatGPT」要求重新登录**。这不是坏了：只要浏览器里的 ChatGPT 还登录着，**重新导出一次**（重复步骤 2–3、5）就能再用约 10 天。必须提前告诉用户这是「撑十来天、到期重导一次」的临时办法，不要把它宣传成永久稳定的登录方式。
- **别人的账号同样会过期**：每个人导出的是各自网页会话，各自有效期约 10 天；到期同样要重导。若中途退出网页登录、点了「退出所有设备」、改密码或清浏览器数据，会提前失效。OpenAI 若更改后端校验机制，方法可能整体失效，不保证能用多久。
- **保持网页登录**：别点 ChatGPT 的「退出所有设备」、别清浏览器 cookie/数据；否则凭证失效，需要重新登录网页再导出。
- **凭证等同密码**：`auth.json`、会话 JSON、`sessionToken`、`accessToken` 都绝对不能发给别人、提交到 Git、截图发群。泄露等于账号被登录。
- 本技能不修改系统代理、不安装任何第三方扩展；`scripts/gen-auth-json.mjs` 只读本地文件、只写 `~/.codex/auth.json`（+备份），不联网。

## 卸载 / 退出

删除 `~/.codex/auth.json`（或还原 `.bak-*` 备份）并重启应用即回到未登录状态；若想恢复原来的第三方模型配置，用你备份的 `config.toml` 覆盖回去。

## 上游与致谢

- 原项目：[zhishile/codex-auth-helper](https://github.com/zhishile/codex-auth-helper)（MIT，README 称约 22.8k stars，2026-12 查询）。它的 Chrome 扩展 `extension/popup/popup.js` → `generateCodexAuthJson()` 是这套转换逻辑的来源；本技能的脚本是独立编写的 Node 移植。
- 如果本技能帮到了你，请去给原项目点 star。
