<script setup>
import { ref, reactive } from 'vue'
import { marked } from 'marked'
import { PROVIDERS, streamChat, getProviderSettings, saveProviderSettings } from './providers.js'

const input = ref('')
const sending = ref(false)
const showSettings = ref(false)
const showReport = ref(false)
const report = ref('')
const reportLoading = ref(false)

// 每家一列的运行时状态
const columns = reactive(
  PROVIDERS.map((p) => ({
    ...p,
    answer: '',
    status: 'idle', // idle | streaming | done | error
    history: []    // 该家自己的多轮上下文
  }))
)

// 设置表单（Key + model）
const settingsForm = reactive({})
function openSettings() {
  Object.assign(settingsForm, getProviderSettings())
  showSettings.value = true
}
function saveSettings() {
  saveProviderSettings(JSON.parse(JSON.stringify(settingsForm)))
  showSettings.value = true
  showSettings.value = false
}

async function send() {
  const q = input.value.trim()
  if (!q || sending.value) return
  sending.value = true
  showReport.value = false
  report.value = ''

  // 每家并发发问，互不阻塞
  await Promise.all(
    columns.map(async (col) => {
      col.status = 'streaming'
      col.answer = ''
      col.history.push({ role: 'user', content: q })
      try {
        await streamChat(col, col.history, (delta) => {
          col.answer += delta
        })
        col.history.push({ role: 'assistant', content: col.answer })
        col.status = 'done'
      } catch (e) {
        col.status = 'error'
        col.answer = `⚠️ ${e.message}`
      }
    })
  )
  sending.value = false
}

// 一键生成 AI 对比报告：把三家答案喂给 DeepSeek 当评委
async function genReport() {
  const done = columns.filter((c) => c.status === 'done')
  if (done.length < 2) {
    alert('至少要有两家正常回答，才能生成对比报告')
    return
  }
  reportLoading.value = true
  showReport.value = true
  report.value = ''

  const q = columns[0].history.filter((m) => m.role === 'user').pop()?.content || ''
  const expertInput =
    `用户的问题是：「${q}」\n\n` +
    done.map((c) => `【${c.name} 的回答】\n${c.answer}`).join('\n\n') +
    `\n\n请你作为中立评委，对比以上 ${done.length} 家 AI 的回答，用简洁的中文输出四段：\n` +
    `1. 【共识】几家都认可的点\n2. 【分歧】各家立场分别不同在哪\n3. 【独家】只有某一家提到的有价值信息（注明哪家）\n4. 【采信建议】这种问题该优先信哪家、为什么`

  const judge = columns.find((c) => c.id === 'deepseek') || done[0]
  try {
    await streamChat(judge, [{ role: 'user', content: expertInput }], (delta) => {
      report.value += delta
    })
  } catch (e) {
    report.value = `⚠️ 生成失败：${e.message}`
  }
  reportLoading.value = false
}

function resetAll() {
  columns.forEach((c) => {
    c.answer = ''
    c.status = 'idle'
    c.history = []
  })
  input.value = ''
  showReport.value = false
  report.value = ''
}

const renderMd = (text) => marked.parse(text || '')
</script>

<template>
  <div class="page">
    <header class="topbar">
      <div class="logo">⚡ AI 并排</div>
      <div class="actions">
        <button @click="resetAll">新会话</button>
        <button class="primary" @click="openSettings">设置 API Key</button>
      </div>
    </header>

    <div class="composer">
      <textarea
        v-model="input"
        placeholder="输入你的问题，回车发送，三家 AI 同时作答…"
        @keydown.enter.exact.prevent="send"
        rows="2"
      ></textarea>
      <button class="send" :disabled="sending || !input.trim()" @click="send">
        {{ sending ? '作答中…' : '发送 ⏎' }}
      </button>
    </div>

    <div class="cols">
      <div v-for="col in columns" :key="col.id" class="col">
        <div class="col-head">
          <span class="dot" :style="{ background: col.color }"></span>
          <span class="col-name">{{ col.name }}</span>
          <span class="col-meta">
            {{ col.status === 'streaming' ? '生成中…' : col.answer.length + ' 字' }}
          </span>
        </div>
        <div class="col-body">
          <div v-if="col.answer" class="md" v-html="renderMd(col.answer)"></div>
          <div v-else class="placeholder">
            {{ col.status === 'error' ? '' : '等待提问…' }}
          </div>
        </div>
      </div>
    </div>

    <div class="report-bar">
      <button class="gen" :disabled="sending" @click="genReport">
        ✨ 一键生成 AI 对比报告
      </button>
    </div>

    <div v-if="showReport" class="report">
      <div class="report-title">
        📋 对比报告 <span class="badge">评委：DeepSeek</span>
      </div>
      <div v-if="reportLoading && !report" class="placeholder">评委正在阅读三份答案…</div>
      <div v-if="report" class="md" v-html="renderMd(report)"></div>
    </div>

    <!-- 设置弹窗 -->
    <div v-if="showSettings" class="modal-mask" @click.self="showSettings = false">
      <div class="modal">
        <h3>配置 API Key（仅保存在你本机浏览器）</h3>
        <div v-for="p in PROVIDERS" :key="p.id" class="field">
          <label>{{ p.name }}</label>
          <input
            type="password"
            placeholder="API Key"
            v-model="settingsForm[p.id].apiKey"
          />
          <input
            v-if="p.modelEditable"
            type="text"
            :placeholder="'模型 / 接入点（默认 ' + p.model + '）'"
            v-model="settingsForm[p.id].model"
          />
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
  --bg: #f3f6fd;
  --bg-2: #eaeffa;
  --panel: rgba(255, 255, 255, 0.85);
  --panel-2: rgba(255, 255, 255, 0.95);
  --border: rgba(40, 80, 160, 0.12);
  --border-glow: rgba(56, 150, 255, 0.45);
  --text: #1c2740;
  --muted: #6b7a99;
  --cyan: #0891d6;
  --violet: #6d5ce0;
  --green: #0aa968;
  --grad: linear-gradient(135deg, #2fb6f6 0%, #7c6bf0 100%);
}
* { box-sizing: border-box; }
body {
  margin: 0;
  background: var(--bg);
  background-image:
    radial-gradient(900px 500px at 15% -10%, rgba(56, 180, 255, 0.12), transparent),
    radial-gradient(900px 500px at 90% 0%, rgba(139, 123, 255, 0.12), transparent),
    linear-gradient(180deg, var(--bg), var(--bg-2));
  background-attachment: fixed;
  color: var(--text);
  font-family: -apple-system, "PingFang SC", system-ui, sans-serif;
}
.page { max-width: 1240px; margin: 0 auto; padding: 24px 20px 60px; }

.topbar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; }
.logo {
  font-size: 22px; font-weight: 800; letter-spacing: .5px;
  background: var(--grad); -webkit-background-clip: text; background-clip: text; color: transparent;
  filter: drop-shadow(0 0 12px rgba(56, 225, 255, 0.35));
}
.actions button, .modal-actions button {
  margin-left: 10px; padding: 9px 16px; border: 1px solid var(--border);
  background: var(--panel); color: var(--text); border-radius: 10px; cursor: pointer;
  font-size: 14px; backdrop-filter: blur(8px); transition: .2s;
}
.actions button:hover { border-color: var(--border-glow); box-shadow: 0 0 14px rgba(56, 225, 255, 0.25); }
.actions .primary, .modal-actions .primary {
  background: var(--grad); border: none; color: #fff; font-weight: 700;
  box-shadow: 0 4px 16px rgba(47, 182, 246, 0.4);
}

.composer { display: flex; gap: 10px; margin-bottom: 18px; }
.composer textarea {
  flex: 1; padding: 14px 16px; border: 1px solid var(--border); border-radius: 14px;
  background: var(--panel-2); color: var(--text); font-size: 15px; resize: vertical;
  font-family: inherit; backdrop-filter: blur(10px); outline: none; transition: .2s;
}
.composer textarea:focus { border-color: var(--border-glow); box-shadow: 0 0 20px rgba(56, 225, 255, 0.3); }
.composer textarea::placeholder { color: var(--muted); }
.composer .send {
  padding: 0 28px; border: none; border-radius: 14px; background: var(--grad);
  color: #fff; font-weight: 800; font-size: 15px; cursor: pointer;
  box-shadow: 0 6px 20px rgba(124, 107, 240, 0.35); transition: .2s;
}
.composer .send:hover { transform: translateY(-1px); }
.composer .send:disabled { opacity: .45; cursor: not-allowed; box-shadow: none; transform: none; }

.cols { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
.col {
  background: var(--panel); border: 1px solid var(--border); border-radius: 16px;
  padding: 16px; min-height: 220px; backdrop-filter: blur(12px);
  box-shadow: 0 4px 20px rgba(40, 80, 160, 0.08);
}
.col-head { display: flex; align-items: center; gap: 9px; margin-bottom: 10px; padding-bottom: 10px; border-bottom: 1px solid var(--border); }
.dot { width: 11px; height: 11px; border-radius: 50%; box-shadow: 0 0 10px currentColor; }
.col-name { font-weight: 700; font-size: 15px; }
.col-meta { margin-left: auto; font-size: 12px; color: var(--muted); font-family: ui-monospace, monospace; }
.col-body { font-size: 14px; line-height: 1.75; color: #33415e; }
.placeholder { color: var(--muted); font-size: 14px; }

.report-bar { margin: 20px 0; text-align: center; }
.gen {
  padding: 12px 26px; border: 1px solid var(--border-glow); background: var(--panel-2);
  color: var(--cyan); border-radius: 999px; font-weight: 700; cursor: pointer; font-size: 14px;
  box-shadow: 0 0 18px rgba(56, 225, 255, 0.25); backdrop-filter: blur(8px); transition: .2s;
}
.gen:hover { box-shadow: 0 0 26px rgba(56, 225, 255, 0.5); }
.gen:disabled { opacity: .5; cursor: not-allowed; }
.report {
  border: 1px solid var(--border-glow); border-radius: 16px; padding: 18px 22px;
  background: var(--panel-2); backdrop-filter: blur(12px);
  box-shadow: 0 0 30px rgba(56, 225, 255, 0.15);
}
.report-title { font-weight: 800; font-size: 16px; margin-bottom: 12px; color: var(--cyan); }
.badge { font-size: 12px; background: rgba(56, 225, 255, 0.15); color: var(--cyan); padding: 3px 12px; border-radius: 999px; margin-left: 8px; }

.modal-mask {
  position: fixed; inset: 0; background: rgba(20, 30, 60, 0.35); backdrop-filter: blur(4px);
  display: flex; align-items: center; justify-content: center; z-index: 100;
}
.modal {
  background: var(--panel-2); border: 1px solid var(--border-glow); border-radius: 16px;
  padding: 26px; width: 480px; max-width: 92vw; backdrop-filter: blur(16px);
  box-shadow: 0 0 40px rgba(56, 225, 255, 0.2);
}
.modal h3 { margin-top: 0; color: var(--text); }
.field { margin-bottom: 16px; }
.field label { display: block; font-weight: 600; font-size: 14px; margin-bottom: 4px; color: var(--text); }
.field input {
  width: 100%; padding: 10px 12px; margin-top: 6px; border: 1px solid var(--border);
  border-radius: 10px; font-size: 14px; background: var(--bg-2); color: var(--text); outline: none;
}
.field input:focus { border-color: var(--border-glow); box-shadow: 0 0 12px rgba(56, 225, 255, 0.25); }
.hint { font-size: 12px; color: var(--muted); margin-top: 4px; }
.modal-actions { text-align: right; margin-top: 20px; }

.md :first-child { margin-top: 0; }
.md pre { background: #f1f5fd; border: 1px solid var(--border); color: #24344f; padding: 12px; border-radius: 10px; overflow-x: auto; }
.md code { background: rgba(8, 145, 214, 0.1); color: var(--cyan); padding: 2px 6px; border-radius: 5px; }
.md pre code { background: none; padding: 0; color: inherit; }
.md a { color: var(--cyan); }

@media (max-width: 800px) {
  .cols { grid-template-columns: 1fr; }
}
</style>
