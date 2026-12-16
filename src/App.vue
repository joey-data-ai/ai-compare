<script setup>
import { ref, reactive, computed, onUnmounted } from 'vue'
import { marked } from 'marked'
import { PROVIDERS, streamChat, estimateCost, getProviderSettings, saveProviderSettings, getUsageTotal, addUsage } from './providers.js'

const input = ref('')
const sending = ref('')           // '' | 'searching' | 'chatting'（区分搜索中还是答题中）
const webEnabled = ref(false)     // 联网开关
const showSettings = ref(false)
const expanded = ref(null)        // 当前放大查看的面板对象
const abortCtrl = ref(null)       // 全局 AbortController

// ---------- 三个回答面板 ----------
const columns = reactive(
  PROVIDERS.map((p) => ({
    ...p,
    answer: '',
    status: 'idle',        // idle | streaming | done | error | stopped
    history: [],
    elapsed: 0,            // 耗时（秒）
    usage: null,           // { prompt_tokens, completion_tokens }
    cost: 0,               // 估算费用（元）
    startTime: 0,
    currentModel: p.model
  }))
)

// ---------- 裁判面板 ----------
const judge = reactive({
  answer: '',
  status: 'idle',
  elapsed: 0,
  usage: null,
  cost: 0,
  startTime: 0,
  history: []   // 裁判自己的多轮记忆：每轮 user input + assistant 综合结果
})

// ---------- 设置表单 ----------
const settingsForm = reactive({})
// 累计消耗 token（响应式，跨会话）
const usageTotal = reactive(getUsageTotal())
// 真实账户余额（只有 DeepSeek 能公开拉到）
const balance = reactive({})

function openSettings() {
  const saved = getProviderSettings()
  Object.keys(settingsForm).forEach((k) => delete settingsForm[k])
  PROVIDERS.forEach((p) => {
    settingsForm[p.id] = saved[p.id]
      ? { think: false, ...saved[p.id] }
      : { apiKey: '', model: '', think: false }
  })
  showSettings.value = true
}
function saveSettings() {
  saveProviderSettings(JSON.parse(JSON.stringify(settingsForm)))
  Object.assign(savedSettings, JSON.parse(JSON.stringify(settingsForm)))
  showSettings.value = false
}

// ---------- 计时器（流式时实时刷新耗时） ----------
let ticker = null
function startTicker() {
  stopTicker()
  ticker = setInterval(() => {
    columns.forEach((c) => {
      if (c.status === 'streaming') c.elapsed = ((Date.now() - c.startTime) / 1000).toFixed(1)
    })
    if (judge.status === 'streaming') judge.elapsed = ((Date.now() - judge.startTime) / 1000).toFixed(1)
  }, 200)
}
function stopTicker() { if (ticker) { clearInterval(ticker); ticker = null } }
onUnmounted(stopTicker)

// ---------- 拉取真实账户余额（DeepSeek 公开接口） ----------
async function fetchBalance() {
  const s = getProviderSettings()
  const key = s.deepseek?.apiKey
  if (!key) return
  try {
    const resp = await fetch('/ds-api/user/balance', {
      headers: { Authorization: `Bearer ${key}` }
    })
    if (!resp.ok) return
    const data = await resp.json()
    balance.deepseek = data?.balance_infos?.[0]?.total_balance || null
  } catch { /* 网络失败静默 */ }
}

// ---------- 发送 / 停止 ----------
async function send() {
  const q = input.value.trim()
  if (!q || sending.value) return

  sending.value = 'chatting'
  abortCtrl.value = new AbortController()

  // 顺手拉一次 DeepSeek 真实余额（异步，不阻塞提问）
  fetchBalance()

  columns.forEach((c) => {
    c.answer = ''
    c.status = 'streaming'
    // 不再清空 history，多轮追问保留上下文
    c.elapsed = 0; c.usage = null; c.cost = 0; c.startTime = Date.now()
  })
  judge.answer = ''; judge.status = 'idle'; judge.usage = null; judge.cost = 0
  startTicker()

  await Promise.all(
    columns.map(async (col) => {
      col.history.push({ role: 'user', content: q })
      try {
        const { text, usage } = await streamChat(col, col.history, {
          signal: abortCtrl.value.signal,
          enableWeb: webEnabled.value,   // 联网开关：各家用自己的内置搜索
          onDelta: (d) => { col.answer += d },
          onUsage: (u) => {
            col.usage = u
            col.cost = estimateCost(col, u)
            const t = (u.prompt_tokens || 0) + (u.completion_tokens || 0)
            usageTotal[col.id] = addUsage(col.id, t)
          }
        })
        col.history.push({ role: 'assistant', content: text })
        col.status = 'done'
      } catch (e) {
        col.status = e.name === 'AbortError' ? 'stopped' : 'error'
        if (col.status === 'error') col.answer = `⚠️ ${e.message}`
      } finally {
        col.elapsed = ((Date.now() - col.startTime) / 1000).toFixed(1)
      }
    })
  )

  sending.value = ''
  stopTicker()

  // 三家答完 → 自动生成裁判报告
  const done = columns.filter((c) => c.status === 'done')
  if (done.length >= 2) {
    genReport()
  }
}

function stopAll() {
  if (abortCtrl.value) abortCtrl.value.abort()
}

// ---------- 生成裁判报告 ----------
async function genReport() {
  const done = columns.filter((c) => c.status === 'done')
  if (done.length < 2) { alert('至少两家正常回答才能生成对比报告'); return }
  sending.value = 'judging'
  abortCtrl.value = new AbortController()
  judge.status = 'streaming'; judge.answer = ''; judge.startTime = Date.now()
  startTicker()

  // 本轮的用户问题（最后一个 user message）
  const allUserMsgs = done[0].history.filter((m) => m.role === 'user')
  const recentQ = allUserMsgs[allUserMsgs.length - 1]?.content || ''

  // 构造本轮输入：用户最新问题 + 三家最新答案
  const thisRoundInput =
    `【用户最新问题】${recentQ}\n\n` +
    done.map((c) => `【${c.name} 的回答】\n${c.answer}`).join('\n\n') +
    `\n\n请你做两件事：\n` +
    `1.【最终答案】这是主体部分。综合以上三家的精华，取长补短，给出一个可以直接使用的最佳答案。不要罗列各家观点，要像一个真正的专家那样直接给出整合后的、最优的、可执行的回答。\n` +
    `2.【差异小结】在最终答案的最后，用简短的一段（不超过 5 行）说明三家回答在思路或侧重点上有什么不同，帮用户了解各家特点。\n` +
    `⚠️ 重要：请使用与「用户最新问题」相同的语言回答。如果用户用英文提问，就用英文；用中文提问就用中文。`

  // 把本轮输入追加到裁判的 history（它之前已经有 N 轮记忆）
  judge.history.push({ role: 'user', content: thisRoundInput })

  const judgeProvider = columns.find((c) => c.id === 'deepseek') || done[0]
  try {
    // 用裁判完整的 history 调用，它就能记得之前所有轮次
    const { text, usage } = await streamChat(judgeProvider, judge.history, {
      signal: abortCtrl.value.signal,
      onDelta: (d) => { judge.answer += d },
      onUsage: (u) => { judge.usage = u; judge.cost = estimateCost(judgeProvider, u) }
    })
    // 本轮综合结果也写进 history，下一轮裁判就记得
    judge.history.push({ role: 'assistant', content: text })
    judge.status = 'done'
  } catch (e) {
    // 出错时把刚 push 的 user message 撤回来，避免污染 history
    judge.history.pop()
    judge.status = e.name === 'AbortError' ? 'stopped' : 'error'
    if (judge.status === 'error') judge.answer = `⚠️ ${e.message}`
  } finally {
    judge.elapsed = ((Date.now() - judge.startTime) / 1000).toFixed(1)
    sending.value = false
    stopTicker()
  }
}

function resetAll() {
  stopAll()
  columns.forEach((c) => { c.answer = ''; c.status = 'idle'; c.history = []; c.usage = null; c.cost = 0; c.elapsed = 0 })
  judge.answer = ''; judge.status = 'idle'; judge.usage = null; judge.cost = 0; judge.elapsed = 0
  judge.history = []   // 新会话时裁判也清空记忆
  input.value = ''
}

// ---------- 面板放大 ----------
function openExpand(panel) { expanded.value = panel }
function closeExpand() { expanded.value = null }

// ---------- 模型切换 ----------
function onModelChange(col) {
  const s = getProviderSettings()
  s[col.id] = { ...s[col.id], model: col.currentModel }
  saveProviderSettings(s)
}

// ---------- token / 额度 展示 ----------
// 本次 token 数
function thisTokens(usage) {
  if (!usage) return 0
  return (usage.prompt_tokens || 0) + (usage.completion_tokens || 0)
}
// 剩余额度比例（0-100），没有填总额度就返回 null
const savedSettings = reactive(getProviderSettings())
function remainPercent(providerId) {
  const quota = Number(savedSettings[providerId]?.quota)
  const used = usageTotal[providerId] || 0
  if (!quota || quota <= 0) return null
  return Math.max(0, Math.min(100, (1 - used / quota) * 100))
}

const renderMd = (text) => marked.parse(text || '')
const statusLabel = (s) => ({ idle: '等待', streaming: '生成中…', done: '完成', error: '出错', stopped: '已停止' }[s])
</script>

<template>
  <div class="page">
    <!-- 顶栏 -->
    <header class="topbar">
      <div class="logo-wrap">
        <div class="logo">⚡ AI 并排</div>
        <div class="slogan">所有答案尽在一页</div>
      </div>
      <div class="actions">
        <button @click="resetAll">新会话</button>
        <button class="primary" @click="openSettings">设置 API Key</button>
      </div>
    </header>

    <!-- 输入栏 -->
    <div class="composer">
      <button class="web-toggle" :class="{ on: webEnabled }" @click="webEnabled = !webEnabled" title="开启后先联网搜索，三家都基于最新资料回答">
        🌐 {{ webEnabled ? '联网中' : '联网' }}
      </button>
      <textarea v-model="input" rows="1"
        :placeholder="webEnabled ? '输入问题，先联网搜索，再三家 AI 同时作答…' : '输入你的问题，回车发送，三家 AI 同时作答…'"
        @keydown.enter.exact.prevent="send"></textarea>
      <button v-if="!sending" class="send" :disabled="!input.trim()" @click="send">发送 ⏎</button>
      <button v-else class="stop" @click="stopAll">⏹ {{ sending === 'searching' ? '停止搜索' : '停止所有' }}</button>
    </div>

    <!-- 主体：左裁判（大） + 右三回答（小） -->
    <div class="layout">
      <!-- 裁判面板（左，大） -->
      <div class="panel judge-panel">
        <div class="panel-head">
          <span class="dot" style="background:#8b7bff"></span>
          <span class="panel-name">🧠 综合答案 · 三家精华</span>
          <span class="meta">{{ statusLabel(judge.status) }}</span>
          <span class="meta" v-if="judge.elapsed">⏱ {{ judge.elapsed }}s</span>
          <button class="icon-btn" @click="openExpand(judge)">⤢</button>
        </div>
        <div class="usage-bar" v-if="judge.usage">
          <span class="usage-text">本次 <b>{{ thisTokens(judge.usage) }}</b> tok · ¥{{ judge.cost.toFixed(4) }}</span>
        </div>
        <div class="panel-body">
          <div v-if="judge.answer" class="md" v-html="renderMd(judge.answer)"></div>
          <div v-else class="placeholder">
            三家回答完成后，自动综合各家精华<br>给出一个可以直接用的最佳答案，末尾附简短差异小结
          </div>
        </div>
      </div>

      <!-- 三个回答面板（右，小） -->
      <div class="answer-col">
        <div v-for="col in columns" :key="col.id" class="panel answer-panel">
          <div class="panel-head">
            <span class="dot" :style="{ background: col.color }"></span>
            <span class="panel-name">{{ col.name }}</span>
            <select class="model-select" :value="col.currentModel" @change="onModelChange(col)">
              <option v-for="m in col.models.length ? col.models : [col.currentModel]" :key="m" :value="m">{{ m }}</option>
            </select>
            <span class="meta" :class="'st-' + col.status">{{ statusLabel(col.status) }}</span>
            <span class="meta" v-if="col.elapsed">⏱ {{ col.elapsed }}s</span>
            <button class="icon-btn" @click="openExpand(col)">⤢</button>
          </div>
          <div class="usage-bar">
            <span class="usage-text">本次 <b>{{ thisTokens(col.usage) }}</b> tok · ¥{{ col.cost ? col.cost.toFixed(4) : '0' }}</span>
            <!-- DeepSeek：真实账户余额（接口拉取） -->
            <span class="remain" v-if="col.id === 'deepseek' && balance.deepseek !== null && balance.deepseek !== undefined">
              余额 <b>¥{{ Number(balance.deepseek).toFixed(2) }}</b>
            </span>
            <!-- 其他家：手填总额度估算的剩余比例 -->
            <span class="remain" v-else-if="remainPercent(col.id) !== null">
              剩余 {{ Math.round(remainPercent(col.id)) }}%
              <span class="bar-track sm"><span class="bar-fill" :style="{ width: remainPercent(col.id) + '%', background: col.color }"></span></span>
            </span>
          </div>
          <div class="panel-body">
            <div v-if="col.answer" class="md" v-html="renderMd(col.answer)"></div>
            <div v-else class="placeholder">{{ col.status === 'error' ? '' : '等待提问…' }}</div>
          </div>
        </div>
      </div>
    </div>

    <!-- 放大弹窗 -->
    <div v-if="expanded" class="modal-mask" @click.self="closeExpand">
      <div class="expand-modal">
        <div class="expand-head">
          <span class="panel-name">{{ expanded.name || '🧠 裁判 · 对比报告' }}</span>
          <button class="icon-btn" @click="closeExpand">✕</button>
        </div>
        <div class="expand-body">
          <div class="md" v-html="renderMd(expanded.answer)"></div>
        </div>
      </div>
    </div>

    <!-- 设置弹窗 -->
    <div v-if="showSettings" class="modal-mask" @click.self="showSettings = false">
      <div class="modal">
        <h3>配置 API Key（仅保存在你本机浏览器）</h3>
        <div v-for="p in PROVIDERS" :key="p.id" class="field">
          <label>{{ p.name }}</label>
          <input type="password" placeholder="API Key" v-model="settingsForm[p.id].apiKey" />
          <input v-if="p.modelEditable" type="text"
            :placeholder="'模型 / 接入点（默认 ' + p.model + '）'"
            v-model="settingsForm[p.id].model" />
          <label v-if="p.id === 'hunyuan'" class="switch-row">
            <input type="checkbox" v-model="settingsForm[p.id].think" />
            开启深度思考（默认关，开启后更慢但推理更深）
          </label>
          <div class="hint">{{ p.keyHint }}</div>
        </div>
        <div class="modal-actions">
          <button @click="showSettings = false">取消</button>
          <button class="primary" @click="saveSettings">保存</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
:root {
  --bg: #f3f6fd; --bg-2: #eaeffa;
  --panel: rgba(255,255,255,0.88); --panel-2: #ffffff;
  --border: rgba(40,80,160,0.12); --border-glow: rgba(56,150,255,0.45);
  --text: #1c2740; --muted: #6b7a99;
  --cyan: #0891d6; --violet: #6d5ce0;
  --grad: linear-gradient(135deg,#2fb6f6 0%,#7c6bf0 100%);
}
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  background: var(--bg); color: var(--text);
  font-family: -apple-system,"PingFang SC",system-ui,sans-serif;
}
html, body, #app { height: 100%; overflow: hidden; }

.page {
  height: 100vh; display: flex; flex-direction: column;
  padding: 28px 40px; gap: 18px;
}

/* 顶栏 */
.topbar { display: flex; justify-content: space-between; align-items: center; flex: none; }
.logo-wrap { display: flex; align-items: baseline; gap: 12px; }
.logo { font-size: 20px; font-weight: 800; background: var(--grad); -webkit-background-clip: text; background-clip: text; color: transparent; }
.slogan { font-size: 13px; color: var(--muted); letter-spacing: 0.5px; }
.actions button { margin-left: 8px; padding: 7px 14px; border: 1px solid var(--border); background: var(--panel); color: var(--text); border-radius: 8px; cursor: pointer; font-size: 13px; }
.actions .primary { background: var(--grad); border: none; color: #fff; font-weight: 700; }

/* 输入栏 */
.composer { display: flex; gap: 8px; flex: none; }
.composer textarea {
  flex: 1; padding: 10px 14px; border: 1px solid var(--border); border-radius: 10px;
  background: var(--panel); color: var(--text); font-size: 14px; resize: none; outline: none; font-family: inherit;
}
.composer textarea:focus { border-color: var(--border-glow); }
.composer .send, .composer .stop {
  padding: 0 22px; border: none; border-radius: 10px; font-weight: 700; font-size: 14px; cursor: pointer; color: #fff;
}
.composer .send { background: var(--grad); }
.composer .send:disabled { opacity: .4; cursor: not-allowed; }
.composer .stop { background: #e8463a; }

/* 联网开关按钮 */
.web-toggle {
  flex: none; padding: 0 16px; border: 1px solid var(--border); border-radius: 10px;
  background: var(--panel); color: var(--muted); cursor: pointer; font-size: 13px; font-weight: 600;
  transition: all .2s; white-space: nowrap;
}
.web-toggle.on {
  background: rgba(8,145,214,0.1); border-color: var(--cyan); color: var(--cyan);
}

/* 主体布局：左裁判大 + 右三小 */
.layout {
  flex: 1; display: grid; grid-template-columns: 1.3fr 1fr; gap: 20px;
  min-height: 0; overflow: hidden;
}

/* 通用面板 */
.panel {
  background: var(--panel); border: 1px solid var(--border); border-radius: 14px;
  display: flex; flex-direction: column; min-height: 0; overflow: hidden;
  box-shadow: 0 4px 20px rgba(40,80,160,0.06);
}
.panel-head {
  display: flex; align-items: center; gap: 8px; padding: 10px 12px;
  border-bottom: 1px solid var(--border); flex: none; flex-wrap: wrap;
}
.dot { width: 9px; height: 9px; border-radius: 50%; flex: none; }
.panel-name { font-weight: 700; font-size: 14px; white-space: nowrap; }
.meta { font-size: 11px; color: var(--muted); font-family: ui-monospace,monospace; }
.meta.st-error { color: #e8463a; }
.meta.st-streaming { color: var(--cyan); }
.icon-btn {
  margin-left: auto; border: none; background: transparent; cursor: pointer;
  font-size: 14px; color: var(--muted); padding: 2px 6px; border-radius: 6px;
}
.icon-btn:hover { background: rgba(56,150,255,0.1); color: var(--cyan); }

/* token / 额度 bar */
.usage-bar { display: flex; align-items: center; gap: 12px; padding: 6px 14px; flex: none; border-bottom: 1px solid var(--border); }
.bar-track { flex: 1; height: 5px; background: rgba(40,80,160,0.08); border-radius: 3px; overflow: hidden; }
.bar-track.sm { flex: none; width: 60px; height: 4px; display: inline-block; vertical-align: middle; }
.bar-fill { height: 100%; border-radius: 3px; transition: width .3s; display: block; }
.usage-text { font-size: 11px; color: var(--muted); font-family: ui-monospace,monospace; white-space: nowrap; }
.usage-text b { color: var(--text); }
.remain { font-size: 11px; color: var(--muted); font-family: ui-monospace,monospace; display: inline-flex; align-items: center; gap: 6px; }

/* 面板正文（独立滚动） */
.panel-body { flex: 1; overflow-y: auto; padding: 12px; font-size: 13px; line-height: 1.7; }
.placeholder { color: var(--muted); font-size: 13px; text-align: center; padding: 30px 10px; line-height: 1.8; }

/* 裁判面板特殊 */
.judge-panel { border-color: var(--border-glow); }
.judge-action { padding: 10px 12px; border-top: 1px solid var(--border); flex: none; text-align: center; }
.gen-btn {
  padding: 8px 20px; border: 1.5px solid var(--violet); background: #fff; color: var(--violet);
  border-radius: 999px; font-weight: 700; cursor: pointer; font-size: 13px;
}
.gen-btn:disabled { opacity: .5; cursor: not-allowed; }

/* 右侧回答列 */
.answer-col { display: grid; grid-template-rows: repeat(3, 1fr); gap: 12px; min-height: 0; }

/* 模型选择器 */
.model-select {
  font-size: 11px; padding: 2px 6px; border: 1px solid var(--border); border-radius: 6px;
  background: #fff; color: var(--text); outline: none; max-width: 130px;
}

/* 放大弹窗 */
.modal-mask { position: fixed; inset: 0; background: rgba(20,30,60,0.4); backdrop-filter: blur(4px); display: flex; align-items: center; justify-content: center; z-index: 100; }
.expand-modal { background: #fff; border-radius: 14px; width: 90vw; height: 85vh; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 0 40px rgba(56,150,255,0.2); }
.expand-head { display: flex; align-items: center; justify-content: space-between; padding: 14px 20px; border-bottom: 1px solid var(--border); flex: none; }
.expand-body { flex: 1; overflow-y: auto; padding: 20px; font-size: 14px; line-height: 1.8; }

/* 设置弹窗 */
.modal { background: #fff; border-radius: 14px; padding: 22px; width: 460px; max-width: 92vw; max-height: 90vh; overflow-y: auto; }
.modal h3 { margin-bottom: 14px; font-size: 16px; }
.field { margin-bottom: 12px; }
.field label { display: block; font-weight: 600; font-size: 13px; margin-bottom: 4px; }
.field input { width: 100%; padding: 8px 10px; margin-top: 4px; border: 1px solid var(--border); border-radius: 8px; font-size: 13px; outline: none; }
.field input:focus { border-color: var(--border-glow); }
.hint { font-size: 11px; color: var(--muted); margin-top: 3px; }
.switch-row { display: flex; align-items: center; gap: 8px; margin-top: 8px; font-size: 13px; color: var(--text); cursor: pointer; }
.switch-row input { width: 16px; height: 16px; cursor: pointer; }
.modal-actions { text-align: right; margin-top: 16px; }
.modal-actions button { margin-left: 8px; padding: 7px 16px; border: 1px solid var(--border); background: #fff; border-radius: 8px; cursor: pointer; font-size: 13px; }
.modal-actions .primary { background: var(--grad); border: none; color: #fff; font-weight: 700; }

/* markdown */
.md pre { background: #f1f5fd; border: 1px solid var(--border); color: #24344f; padding: 10px; border-radius: 8px; overflow-x: auto; }
.md code { background: rgba(8,145,214,0.1); color: var(--cyan); padding: 2px 5px; border-radius: 4px; }
.md pre code { background: none; padding: 0; color: inherit; }
.md a { color: var(--cyan); }
.md h1, .md h2, .md h3 { margin: 10px 0 6px; }
.md p { margin: 6px 0; }
.md ul, .md ol { margin: 6px 0; padding-left: 20px; }
</style>
