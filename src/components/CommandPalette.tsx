import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, CornerDownLeft, Search } from 'lucide-react'
import type { WorkPulseDatabase } from '@/types'
import { cn } from '@/lib/utils'

export interface PaletteCommand {
  id: string
  label: string
  hint?: string
  group: 'Navigate' | 'Actions' | 'Projects' | 'Tasks' | 'People' | 'Preferences'
  icon?: typeof Search
  run: () => void
}

type Data = Pick<WorkPulseDatabase, 'projects' | 'work_items' | 'members'>

/** Ctrl/Cmd+K command palette: navigation, quick actions and global search in one keyboard-first surface. */
export function CommandPalette({
  open,
  onOpenChange,
  commands,
  data,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  commands: PaletteCommand[]
  data: Data | undefined
}) {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [index, setIndex] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) {
      setQ('')
      setIndex(0)
    }
  }, [open])

  const results = useMemo(() => {
    const query = q.trim().toLowerCase()
    const match = (s: string) => !query || s.toLowerCase().includes(query)
    const list: PaletteCommand[] = commands.filter((c) => match(c.label) || match(c.hint ?? ''))
    if (query && data) {
      for (const p of data.projects) {
        if (match(p.name) || match(p.code)) {
          list.push({ id: `p-${p.id}`, label: `${p.code} · ${p.name}`, group: 'Projects', run: () => navigate(`/projects/${p.id}`) })
        }
      }
      for (const w of data.work_items.slice(0, 2000)) {
        if (match(w.title)) list.push({ id: `t-${w.id}`, label: w.title, group: 'Tasks', run: () => navigate(`/projects/${w.project_id}`) })
      }
      for (const m of data.members) {
        if (match(m.full_name) || match(m.job_title)) {
          list.push({ id: `m-${m.id}`, label: m.full_name, hint: m.job_title, group: 'People', run: () => navigate('/capacity') })
        }
      }
    }
    return list.slice(0, 40)
  }, [q, commands, data, navigate])

  useEffect(() => setIndex(0), [q])

  const runAt = (i: number) => {
    const cmd = results[i]
    if (!cmd) return
    onOpenChange(false)
    cmd.run()
  }

  if (!open) return null

  let lastGroup = ''
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/50 p-4 pt-[12vh] backdrop-blur-sm" onClick={() => onOpenChange(false)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="glass-strong w-full max-w-xl overflow-hidden rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[hsl(var(--glass-border))] px-4">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setIndex((i) => Math.min(results.length - 1, i + 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setIndex((i) => Math.max(0, i - 1))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                runAt(index)
              } else if (e.key === 'Escape') {
                onOpenChange(false)
              }
            }}
            placeholder="Search projects, tasks, people, or type a command…"
            aria-label="Command search"
            className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          <kbd className="rounded border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">Esc</kbd>
        </div>
        <div ref={listRef} className="max-h-[52vh] overflow-y-auto p-2" role="listbox">
          {results.length === 0 && <p className="p-4 text-center text-xs text-muted-foreground">No matches.</p>}
          {results.map((cmd, i) => {
            const header = cmd.group !== lastGroup ? cmd.group : null
            lastGroup = cmd.group
            const Icon = cmd.icon ?? ArrowRight
            return (
              <div key={cmd.id}>
                {header && <div className="kpi-label px-2 pb-1 pt-2">{header}</div>}
                <button
                  type="button"
                  role="option"
                  aria-selected={i === index}
                  onMouseEnter={() => setIndex(i)}
                  onClick={() => runAt(i)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm',
                    i === index ? 'bg-primary/15 text-foreground' : 'text-foreground/90 hover:bg-muted'
                  )}
                >
                  <Icon className={cn('h-4 w-4 shrink-0', i === index ? 'text-primary' : 'text-muted-foreground')} />
                  <span className="min-w-0 flex-1 truncate">{cmd.label}</span>
                  {cmd.hint && <span className="truncate text-xs text-muted-foreground">{cmd.hint}</span>}
                  {i === index && <CornerDownLeft className="h-3.5 w-3.5 text-muted-foreground" />}
                </button>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
