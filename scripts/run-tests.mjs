import { build } from 'esbuild'
import { spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

const outDir = path.resolve('node_modules/.cache/workpulse-tests')
mkdirSync(outDir, { recursive: true })

// workpulse.test.ts: local engine and domain logic. database.test.ts: Supabase migrations and RLS (PGlite).
const suites = ['workpulse.test.ts', 'database.test.ts']
const outFiles = []

for (const suite of suites) {
  const outfile = path.join(outDir, suite.replace(/\.ts$/, '.mjs'))
  await build({
    entryPoints: [path.resolve('tests', suite)],
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    outfile,
    alias: {
      '@': path.resolve('src'),
    },
    // PGlite loads its WebAssembly and data files relative to its own package, so it is not bundled.
    external: ['@electric-sql/pglite', '@electric-sql/pglite/*'],
  })
  outFiles.push(outfile)
}

const res = spawnSync(process.execPath, ['--test', ...outFiles], { stdio: 'inherit' })
process.exit(res.status ?? 1)
