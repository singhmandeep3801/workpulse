import { build } from 'esbuild'
import { spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

mkdirSync(path.resolve('node_modules/.cache/workpulse-tests'), { recursive: true })
const outFile = path.resolve('node_modules/.cache/workpulse-tests/workpulse.test.mjs')

await build({
  entryPoints: [path.resolve('tests/workpulse.test.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  outfile: outFile,
  alias: {
    '@': path.resolve('src'),
  },
})

const res = spawnSync(process.execPath, ['--test', outFile], { stdio: 'inherit' })
process.exit(res.status ?? 1)
