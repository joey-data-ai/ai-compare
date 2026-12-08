// 可插拔 Provider 配置：新增一家模型，只需在这里加一个配置块，主逻辑零改动。
// 所有家都按 OpenAI Chat Completions 风格统一适配。

// 判断运行环境：Electron 打包后加载 file:// 协议，无 Vite 代理，需直连真实域名
// Vite dev server 时走 http://localhost，继续用 /xxx-api 代理路径解决浏览器 CORS
const IS_ELECTRON = window.location.protocol === 'file:'

// 各家用真实域名（仅 Electron 打包环境用）
const REAL_BASE = {
  deepseek: 'https://api.deepseek.com',
  doubao: 'https://ark.cn-beijing.volces.com',
  hunyuan: 'https://tokenhub.tencentmaas.com'
}

export const PROVIDERS = [
  {
    id: 'deepseek',
    name: 'DeepSeek',
    color: '#0AB861',
    proxyPath: '/ds-api',
    chatPath: '/v1/chat/completions',
    model: 'deepseek-chat',
    // 可选模型列表（用户可在表头切换）
    models: ['deepseek-chat', 'deepseek-reasoner', 'deepseek-flash'],
    modelEditable: true,
    keyHint: 'platform.deepseek.com 申请',
    // 每百万 token 单价（元），用于估算费用
    price: { input: 1, output: 2 }
  },
  {
    id: 'doubao',
    name: '豆包（火山方舟）',
    color: '#4D6BFE',
    proxyPath: '/ark-api',
    chatPath: '/api/v3/chat/completions',
    model: 'ep-xxxxxxxxxxxx',
    models: [], // 火山方舟用接入点 ID，用户自填
    modelEditable: true,
    keyHint: '火山方舟 console 申请，模型填接入点 ID (ep-xxx)',
    price: { input: 0.8, output: 2 }
  },
  {
    id: 'hunyuan',
    name: '混元（腾讯）',
    color: '#F5A623',
    proxyPath: '/hunyuan-api',
    chatPath: '/v1/chat/completions',
    model: 'hy4',
    models: ['hy4', 'hy4-flash', 'hy4-standard', 'hy4-turbo'],
    modelEditable: true,
    keyHint: '腾讯云 TokenHub 申请',
    price: { input: 0, output: 0 } // hy4-flash 免费
  }
]

// 根据环境拿到实际请求 base
export function getBase(provider) {
  return IS_ELECTRON ? REAL_BASE[provider.id] : provider.proxyPath
}

// 从 localStorage 读取某家的 apiKey / 自定义 model
export function getProviderSettings() {
  try {
    return JSON.parse(localStorage.getItem('aicompare-settings') || '{}')
  } catch {
    return {}
  }
}

export function saveProviderSettings(settings) {
  localStorage.setItem('aicompare-settings', JSON.stringify(settings))
}

// 累计消耗 token（跨会话持久化）
export function getUsageTotal() {
  try {
    return JSON.parse(localStorage.getItem('aicompare-usage') || '{}')
  } catch { return {} }
}
export function addUsage(providerId, tokens) {
  const all = getUsageTotal()
  all[providerId] = (all[providerId] || 0) + tokens
  localStorage.setItem('aicompare-usage', JSON.stringify(all))
  return all[providerId]
}

// 发起一次流式聊天补全。
// opts: { signal, onDelta, onUsage, enableWeb }  enableWeb=true 时各家开自己的内置联网
// 返回 { text, usage }
export async function streamChat(provider, messages, opts = {}) {
  const { signal, onDelta = () => {}, onUsage = () => {}, enableWeb = false } = opts
  const settings = getProviderSettings()
  const s = settings[provider.id] || {}
  const apiKey = s.apiKey || ''
  const model = s.model || provider.model

  if (!apiKey) {
    throw new Error(`未配置 ${provider.name} 的 API Key，请先到「设置」填写`)
  }

  // 联网开关：基于官方文档精确对接（不再猜参数）
  // DeepSeek: 切 deepseek-flash + tools 声明 deepseek_web_search
  // 豆包: 顶层加 web_search_options: {}（不是塞进 tools，这是官方坑）
  // 混元 TokenHub: 没有内置联网，保持裸答
  const body = {
    model,
    messages,
    stream: true,
    stream_options: { include_usage: true }
  }

  // 不管开不开联网，都注入当前系统时间（避免模型瞎编日期）
  // 这是官方文档建议的做法：强实时问题先给系统时间，别信模型自己搜的"今天"

  // 深度思考开关（设置弹窗里可控制，默认关 = 提速）
  // 只有混元 hy4 需要：它默认开启思考（返回 reasoning_content），关掉后直接出答案
  if (provider.id === 'hunyuan' && s.think !== true) {
    body.thinking = { type: 'disabled' }
  }

  const now = new Date()
  const timeStr = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日 ${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`
  const systemMsg = { role: 'system', content: `当前系统时间：${timeStr}（用户提问时以这个时间为准，不要凭训练数据猜日期）` }

  // 把系统时间插到 messages 最前面（如果已有 system 消息，追加而不是覆盖）
  const hasSystem = body.messages.some((m) => m.role === 'system')
  if (hasSystem) {
    // 已有 system，把时间注入到第一条 system 后面
    body.messages = body.messages.map((m, i) =>
      i === 0 && m.role === 'system'
        ? { ...m, content: m.content + '\n' + systemMsg.content }
        : m
    )
  } else {
    body.messages = [systemMsg, ...body.messages]
  }

  if (enableWeb) {
    if (provider.id === 'deepseek') {
      body.model = 'deepseek-flash'
      body.tools = [{ type: 'deepseek_web_search', name: 'deepseek_web_search' }]
    } else if (provider.id === 'doubao') {
      body.web_search_options = {}
    } else if (provider.id === 'hunyuan') {
      // TokenHub Chat API 联网（curl 实测验证）：必须带 search_source 才真的搜
      body.web_search_options = { enable: true, search_source: 'standard' }
    }
  }

  const base = getBase(provider)
  const resp = await fetch(`${base}${provider.chatPath}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    signal,
    body: JSON.stringify(body)
  })

  if (!resp.ok) {
    const errText = await resp.text()
    throw new Error(`${provider.name} 请求失败 ${resp.status}: ${errText.slice(0, 200)}`)
  }

  const reader = resp.body.getReader()
  const decoder = new TextDecoder()
  let full = ''
  let buffer = ''
  let usage = null

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })

    const lines = buffer.split('\n')
    buffer = lines.pop() || ''
    for (const line of lines) {
      const t = line.trim()
      if (!t.startsWith('data:')) continue
      const payload = t.slice(5).trim()
      if (payload === '[DONE]') continue
      try {
        const json = JSON.parse(payload)
        const delta = json.choices?.[0]?.delta?.content || ''
        if (delta) {
          full += delta
          onDelta(delta)
        }
        if (json.usage) {
          usage = json.usage
          onUsage(usage)
        }
      } catch {
        // 半截 JSON，忽略
      }
    }
  }
  return { text: full, usage }
}

// 估算费用（元）
export function estimateCost(provider, usage) {
  if (!usage || !provider.price) return 0
  const input = (usage.prompt_tokens || 0) / 1_000_000 * provider.price.input
  const output = (usage.completion_tokens || 0) / 1_000_000 * provider.price.output
  return input + output
}

// 联网搜索（博查 Bocha）
// 返回格式化的搜索结果文本，塞进用户问题前面，让三家都基于最新资料回答
export async function webSearch(query) {
  const settings = getProviderSettings()
  const bochaKey = settings.bocha?.apiKey || ''
  if (!bochaKey) {
    throw new Error('未配置博查搜索 API Key，请到「设置」填写（bochaai.com 免费申请）')
  }

  const resp = await fetch('/bocha-api/v1/web-search', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${bochaKey}`
    },
    body: JSON.stringify({
      query,
      freshness: 'noLimit',
      summary: true,
      count: 5
    })
  })

  if (!resp.ok) {
    const errText = await resp.text()
    throw new Error(`搜索失败 ${resp.status}: ${errText.slice(0, 200)}`)
  }

  const data = await resp.json()
  const results = data?.data?.webPages?.value || []

  if (results.length === 0) {
    return ''
  }

  // 拼成给模型看的资料
  const parts = results.slice(0, 5).map((item, i) => {
    return `【资料${i + 1}】${item.name}\n${item.summary || item.snippet || ''}\n来源: ${item.url}`
  })

  return `以下是最新网络资料，请结合资料回答用户问题（如资料与问题无关可忽略）：\n\n${parts.join('\n\n')}\n\n---\n用户问题：`
}
