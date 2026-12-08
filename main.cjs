// Electron 主进程：创建窗口加载打包后的前端页面
const { app, BrowserWindow } = require('electron')
const path = require('path')

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    title: 'AI 并排 · 所有答案尽在一页',
    backgroundColor: '#f3f6fd',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false,
      allowRunningInsecureContent: true
    }
  })

  // 把渲染进程的控制台错误直接打到主进程终端（抓白屏原因）
  win.webContents.on('console-message', (e, level, message) => {
    console.log('[RENDERER]', message)
  })
  win.webContents.on('did-fail-load', (e, code, desc) => {
    console.log('[LOAD FAIL]', code, desc)
  })

  win.loadFile(path.join(__dirname, 'dist/index.html'))
    .then(() => console.log('[OK] 页面加载完成'))
    .catch(err => console.log('[LOAD ERR]', err))
}

app.whenReady().then(() => {
  console.log('[APP] 启动')
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
