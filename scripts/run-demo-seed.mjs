// Builds and runs scripts/generate-demo-seed.ts (same esbuild setup as scripts/run-tests.mjs).
import { build } from 'esbuild'
import { spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

const outDir = path.resolve('node_modules/.cache/workpulse-tests')
mkdirSync(outDir, { recursive: true })
const outfile = path.join(outDir, 'generate-demo-seed.mjs')
await build({
  entryPoints: [path.resolve('scripts/generate-demo-seed.ts')],
  bundle: true, platform: 'node', format: 'esm', target: 'node20', outfile,
  alias: { '@': path.resolve('src') },
  external: ['@electric-sql/pglite', '@electric-sql/pglite/*'],
})
const res = spawnSync(process.execPath, [outfile], { stdio: 'inherit' })
process.exit(res.status ?? 1)
