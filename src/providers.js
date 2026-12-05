// 可插拔 Provider 配置：新增一家模型，只需在这里加一个配置块，主逻辑零改动。
// 所有家都按 OpenAI Chat Completions 风格统一适配。

export const PROVIDERS = [
  {
    id: 'deepseek',
    name: 'DeepSeek',
    color: '#0AB861',            // 列头小圆点颜色
    proxyPath: '/ds-api',         // Vite 代理前缀（本地开发用）
    model: 'deepseek-chat',
    // 模型名可由用户在设置里覆盖（火山方舟需填接入点 endpoint id）
    modelEditable: true,
    keyHint: 'platform.deepseek.com 申请'
  },
  {
    id: 'doubao',
    name: '豆包（火山方舟）',
    color: '#4D6BFE',
    proxyPath: '/ark-api',
    model: 'ep-xxxxxxxxxxxx',    // 用户替换为自己的接入点 id
    modelEditable: true,
    keyHint: '火山方舟 console 申请，模型填接入点 ID'
  },
  {
    id: 'hunyuan',
    name: '混元（腾讯）',
    color: '#F5A623',
    proxyPath: '/hunyuan-api',
    model: 'hunyuan-turbos-latest',
    modelEditable: true,
    keyHint: '腾讯云 Hunyuan 申请'
  }
]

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

// 发起一次流式聊天补全，通过回调逐字返回内容。
// provider: PROVIDERS 中的一项
// messages: [{ role, content }]
// onDelta: 每收到一段增量文本就调用
// 返回完整文本
export async function streamChat(provider, messages, onDelta) {
  const settings = getProviderSettings()
  const s = settings[provider.id] || {}
  const apiKey = s.apiKey || ''
  const model = s.model || provider.model

  if (!apiKey) {
    throw new Error(`未配置 ${provider.name} 的 API Key，请先到「设置」填写`)
  }

  const base = provider.proxyPath // 走 Vite 代理，避免浏览器跨域
  const resp = await fetch(`${base}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages,
      stream: true
    })
  })

  if (!resp.ok) {
    const errText = await resp.text()
    throw new Error(`${provider.name} 请求失败 ${resp.status}: ${errText.slice(0, 200)}`)
  }

  const reader = resp.body.getReader()
  const decoder = new TextDecoder()
  let full = ''
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })

    // SSE 按行解析，每行 "data: {...}"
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
      } catch {
        // 半截 JSON，忽略
      }
    }
  }
  return full
}
