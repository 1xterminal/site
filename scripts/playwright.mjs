import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

export async function launchBrowser() {
  return chromium.launch({ channel: 'chrome', headless: true })
}

export async function withPreviewServer(run, port = 4191) {
  const origin = `http://127.0.0.1:${port}`
  const child = spawn(process.execPath, [join(process.cwd(), 'node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    stdio: 'ignore',
  })
  try {
    const deadline = Date.now() + 10_000
    while (Date.now() < deadline) {
      try {
        const response = await fetch(origin)
        if (response.ok) break
      } catch {}
      await new Promise(resolve => setTimeout(resolve, 150))
    }
    return await run(origin)
  } finally {
    child.kill()
  }
}
