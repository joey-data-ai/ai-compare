# ⚡ AI 并排

**所有答案尽在一页。**

一次提问，DeepSeek / 豆包 / 混元三家同时作答，自动综合成一份最优答案。

纯本地运行，API Key 只存在你自己的电脑里，不经过任何第三方服务器。

![AI 并排截图](./public/screenshot.png)

## ✨ 功能

- 🚀 **一次输入，三家同答**：DeepSeek / 豆包（火山方舟）/ 混元（腾讯 TokenHub）并发流式输出，边生成边看
- 🧠 **自动综合答案**：三家答完后，DeepSeek 自动当评委，把三家精华揉成一份可直接使用的最优答案，末尾附简短差异小结
- 🌐 **联网搜索**：输入框一键开启，三家各自调用内置联网能力，回答带最新资讯
- 💬 **多轮追问**：三家各自保留对话历史，追问时能接上上下文；裁判也有独立记忆，跨轮综合
- ⏱ **实时指标**：每个面板显示耗时、本次 token 数、估算费用；DeepSeek 还能拉取真实账户余额
- 🎛 **模型切换**：每家表头下拉切换模型（DeepSeek: chat/reasoner/flash；混元: hy4/flash/standard/turbo）
- 🧠 **深度思考开关**：混元 hy4 默认关思考（快），需要时可在设置里开启
- 🔍 **一键停止**：发送中随时中断三家所有请求
- 📐 **面板放大**：点 ⤢ 按钮全屏查看任意一家完整回答
- 🔒 **Key 本地存储**：不上传、不埋点、无统计，隐私安全

## 📥 怎么下载使用

### 方式一：桌面客户端（推荐，双击即用）

**Mac 用户**：
1. 打开 [Releases 页面](https://github.com/joey-data-ai/ai-compare/releases)
2. 下载 `AI 并排-x.x.x-arm64.dmg`（M 系芯片）或 `-x64.dmg`（Intel 芯片）
3. 打开 dmg → 把图标拖进「应用程序」文件夹
4. **第一次打开：右键点图标 → 选「打开」**（本应用未买 Apple 签名，直接双击会提示"无法验证开发者"，右键打开即可绕过，一次性操作）

**Windows 用户**：即将上线，敬请期待。

> 💡 桌面客户端和网页版的 API Key 配置是互相独立的（各存各的），第一次打开需要重新填一遍 Key。

### 方式二：网页版（适合开发者）

```bash
# 1. 安装 Node.js（v18+）
# 2. 拉代码并安装依赖
git clone https://github.com/joey-data-ai/ai-compare.git
cd ai-compare
npm install

# 3. 启动（内置代理自动解决跨域）
npm run dev

# 4. 浏览器打开 http://localhost:5173
#    点右上角「设置 API Key」填入各家 Key，保存即可
```

## 🔑 API Key 详细申请教程

> 三家都要自己申请 Key（都有免费额度或低价套餐）。API Key 只保存在你本机，任何人（包括本项目作者）都拿不到。

### 1️⃣ DeepSeek（最简单，5 分钟）

1. 打开 [platform.deepseek.com](https://platform.deepseek.com)，手机号注册
2. 左侧菜单 →「API Keys」→「创建 API Key」→ 复制 `sk-` 开头那串
3. 回 AI 并排 →「设置 API Key」→ DeepSeek 栏粘贴，模型留空（默认 `deepseek-chat`）

⚠️ 需要充值才能用（充 ¥10 够用一段时间）；开启联网时会自动切到 `deepseek-flash`，不用手动改。

### 2️⃣ 豆包（火山方舟）—— 坑最多，仔细看

1. 打开 [console.volcengine.com/ark](https://console.volcengine.com/ark)，注册 + 实名认证
2. 左侧「API Key 管理」→ 创建 API Key → 复制
3. 左侧「在线推理」→「创建接入点」→ 选模型 → 创建后得到一个**接入点 ID**（`ep-2026xxxxxxxx-xxxxx` 这种）
4. **关键一步**：点进接入点详情 →「默认参数」→ 把 `thinking.type` 从 `enabled` 改成 `disabled`（不关的话每次回答要先"思考"几十秒，很慢）
5. 回 AI 并排 →「设置 API Key」→ 豆包栏：
   - API Key：粘贴火山方舟的 Key
   - 模型 / 接入点：**填 `ep-xxx`（不是填模型名字！填模型名会 404）**

### 3️⃣ 混元（腾讯 TokenHub）—— 别走错门

1. 打开 [tokenhub.tencentmaas.com](https://tokenhub.tencentmaas.com)（**不是**旧的腾讯云混元页面），注册
2. 左侧「API Key 管理」→ 创建 API Key → 复制 `sk-` 开头那串
3. 左侧「插件管理」→ 找到「联网搜索」→ 点进去「开通」（免费额度一年）
4. 左侧「在线推理」→ 创建接入点 → 模型选 **`hy4`**（不要选 `hy4-flash`，flash 不支持联网搜索）
5. 回 AI 并排 →「设置 API Key」→ 混元栏：
   - API Key：粘贴 TokenHub 的 Key
   - 模型 / 接入点：填 `hy4`（或在表头下拉切换）
   - 「开启深度思考」：**不勾**（默认关 = 快；勾上会先"思考"再回答，慢但深）

⚠️ 旧版腾讯云混元 API（`api.hunyuan.cloud.tencent.com`）和 TokenHub（`tokenhub.tencentmaas.com`）是两套系统，Key 不通用。

### ✅ 配置完怎么验证

1. 输入框左边点「🌐 联网」按钮（变蓝）
2. 问一个时效性问题，比如「今天有什么 AI 新闻？」
3. 三家都能说出具体新闻 = 配置成功
4. 裁判面板会自动综合三家答案

## 🧩 新增一家模型

编辑 `src/providers.js`，照着现有格式加一个配置块即可，主逻辑不用改。欢迎提 PR 接入：Kimi / 通义千问 / 智谱 GLM / OpenAI / Claude…

## 📄 开源协议

本项目采用 **MIT License**，欢迎个人自由使用、修改、二次开发，多给 ⭐ 就是最大的支持。

## 🤝 贡献

欢迎提 Issue 反馈体验、提 PR 新增模型或功能。
