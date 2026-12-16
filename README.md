# 联系我
邮箱：946220481@qq.com 
小红书账号： @分享生活的小叔   https://www.xiaohongshu.com/user/profile/67be88a80000000004033814


# ⚡ AI 并排

**所有答案尽在一页。**

一次提问，DeepSeek / 豆包 / 混元三家同时作答，自动综合成一份最优答案。

纯本地运行，API Key 只存在你自己的电脑里，不经过任何第三方服务器。

![AI 并排截图](./public/screenshot.png)

## ✨ 适用场景

适合单个问题多项对比，免去来回切换窗口的麻烦，自动综合多个AI的答案供你参考。
例如：
1.旅游推荐：深圳哪里地方好玩
2.头脑风暴：小红书发帖应该选什么主题
3.写文章：帮我写一篇关于短剧的分析报告
... 

这种单次的问答， 需要综合多个AI的输出的，适合用这个工具，那种深度使用，比如需要AI工具做事情，或者需要长上下文，需要记忆等，这个工具并不适用。


## ✨ 和AI对战工具有何区别
AI对战，主要是对比裸AI的表现，要求输入绝对公平，比如联网，需要多个AI都联网，或者都不联网，通过控制变量法，对比哪个AI输出好，主要是测评AI模型。
AI并排，主要是综合多个AI的输出，给用户更高质量的回答，并不在意多个AI的输入是否公平，多个AI的输出都是为了补全裁判AI的视角，给用户更高质量，更综合全面的回答。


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
**签名问题**：  
我没有申请签名，所以大家要先mac里面做一个操作，绕过去签名：  
1.打开终端（command+空格键，输入'终端'两个字，然后点击打开）  
2.把命令复制进终端：xattr -cr /Applications/"AI 并排.app"   
3.注意，这里的/Applications/"AI 并排.app" 是你下载后的路径，不要弄错了。AI 和并排中间有空格，这个我后续去掉。  
3.回车执行。就可以了   

**Mac 用户**：
1. 打开 [Releases 页面](https://github.com/joey-data-ai/ai-compare/releases)
2. 下载 `AI并排-x.x.x-arm64.dmg`（M 系芯片）或 `AI并排-x.x.x.dmg`（Intel 芯片）
3. 打开 dmg → 把图标拖进「应用程序」文件夹
4. 🔓 **绕过未签名提示**（两种方法，任选）：

   **方法 1（推荐，最稳）**：打开「终端」，粘贴回车：
   ```bash
   xattr -cr /Applications/AI并排.app
   ```

   **方法 2（右键）**：右键点「AI并排.app」→ 选「打开」→ 弹窗里再点「打开」

   > 为什么要这样？因为本应用没有购买 Apple 开发者签名证书（$99/年），macOS 对互联网下载的未签名软件会拦截一次。执行完上面步骤后，以后直接双击就能打开。

**Windows 用户**：
1. 打开 [Releases 页面](https://github.com/joey-data-ai/ai-compare/releases)
2. 下载 `AI并排 Setup x.x.x.exe`
3. 双击安装
4. 🔓 **如果弹出蓝色 SmartScreen 窗口**（"Windows 已保护你的电脑"）：点 **「更多信息」** → 再点 **「仍要运行」**。这是因为本应用没有买 Windows 数字签名证书（$300/年），不是病毒，放心使用。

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
