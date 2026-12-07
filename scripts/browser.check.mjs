import { spawnSync } from 'node:child_process'
import { withPreviewServer } from './playwright.mjs'

const checks = [
  'scripts/crt-stage.check.mjs',
  'scripts/menu.check.mjs',
  'scripts/library.check.mjs',
  'scripts/background.check.mjs',
  'scripts/project-motion.check.mjs',
]

await withPreviewServer(origin => {
  for (const script of checks) {
    const result = spawnSync(process.execPath, [script, origin], { stdio: 'inherit' })
    if (result.status !== 0) process.exit(result.status ?? 1)
  }
})
