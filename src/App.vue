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
* { box-sizing: border-box; }
body { margin: 0; }
.page {
  max-width: 1200px;
  margin: 0 auto;
  padding: 20px;
  font-family: -apple-system, "PingFang SC", system-ui, sans-serif;
  color: #1a1a1a;
}
.topbar {
  display: flex; justify-content: space-between; align-items: center;
  margin-bottom: 16px;
}
.logo { font-size: 20px; font-weight: 700; }
.actions button, .modal-actions button {
  margin-left: 8px; padding: 8px 14px; border: 1px solid #ddd;
  background: #fff; border-radius: 8px; cursor: pointer; font-size: 14px;
}
.actions .primary, .modal-actions .primary { background: #0FDC78; border-color: #0FDC78; color: #004D26; font-weight: 600; }

.composer {
  display: flex; gap: 8px; margin-bottom: 16px;
}
.composer textarea {
  flex: 1; padding: 12px; border: 1px solid #ddd; border-radius: 10px;
  font-size: 15px; resize: vertical; font-family: inherit;
}
.composer .send {
  padding: 0 24px; border: none; border-radius: 10px; background: #0FDC78;
  color: #004D26; font-weight: 700; font-size: 15px; cursor: pointer;
}
.composer .send:disabled { opacity: .5; cursor: not-allowed; }

.cols { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
.col {
  background: #f7f7f8; border: 1px solid #eee; border-radius: 12px; padding: 14px;
  min-height: 200px;
}
.col-head { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.dot { width: 10px; height: 10px; border-radius: 50%; }
.col-name { font-weight: 600; font-size: 15px; }
.col-meta { margin-left: auto; font-size: 12px; color: #888; }
.col-body { font-size: 14px; line-height: 1.7; }
.placeholder { color: #aaa; font-size: 14px; }

.report-bar { margin: 16px 0; text-align: center; }
.gen {
  padding: 10px 22px; border: 1.5px solid #0FDC78; background: #fff;
  color: #004D26; border-radius: 999px; font-weight: 600; cursor: pointer; font-size: 14px;
}
.report {
  border: 1.5px solid #0FDC78; border-radius: 12px; padding: 16px 20px; background: #fff;
}
.report-title { font-weight: 700; font-size: 16px; margin-bottom: 10px; }
.badge { font-size: 12px; background: #E5FFF2; color: #004D26; padding: 2px 10px; border-radius: 999px; margin-left: 8px; }

.modal-mask {
  position: fixed; inset: 0; background: rgba(0,0,0,.4);
  display: flex; align-items: center; justify-content: center; z-index: 100;
}
.modal {
  background: #fff; border-radius: 14px; padding: 24px; width: 480px; max-width: 92vw;
}
.modal h3 { margin-top: 0; }
.field { margin-bottom: 14px; }
.field label { display: block; font-weight: 600; font-size: 14px; margin-bottom: 4px; }
.field input {
  width: 100%; padding: 8px 10px; margin-top: 6px; border: 1px solid #ddd;
  border-radius: 8px; font-size: 14px;
}
.hint { font-size: 12px; color: #999; margin-top: 3px; }
.modal-actions { text-align: right; margin-top: 18px; }

.md :first-child { margin-top: 0; }
.md pre { background: #222; color: #eee; padding: 10px; border-radius: 8px; overflow-x: auto; }
.md code { background: #eee; padding: 2px 5px; border-radius: 4px; }
.md pre code { background: none; padding: 0; }

@media (max-width: 800px) {
  .cols { grid-template-columns: 1fr; }
}
</style>
