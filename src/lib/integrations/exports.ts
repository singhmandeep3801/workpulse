import type { Client, MemberProfile, Milestone, Project, TimeEntry, TimeOff, Holiday, WorkItem, BillableCode, RateCard } from '@/types'
import { serializeToCsv } from '@/lib/domain/reporting'

/** Triggers a browser download of generated text content. */
export function downloadText(filename: string, content: string, mime = 'text/plain') {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// ---------- iCalendar (RFC 5545) ----------
const icsEscape = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
const icsDate = (iso: string) => iso.replace(/-/g, '')
const fold = (line: string) => {
  const out: string[] = []
  for (let i = 0; i < line.length; i += 73) out.push((i ? ' ' : '') + line.slice(i, i + 73))
  return out.join('\r\n')
}

export interface CalendarEvent {
  uid: string
  title: string
  start: string // YYYY-MM-DD (all-day)
  end?: string // inclusive YYYY-MM-DD
  description?: string
  category?: string
}

export function buildIcs(calendarName: string, events: CalendarEvent[]): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//WorkPulse//Command Centre//EN', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${icsEscape(calendarName)}`]
  for (const e of events) {
    const endExclusive = new Date(`${e.end ?? e.start}T00:00:00Z`)
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1)
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.uid}@workpulse`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${icsDate(e.start)}`,
      `DTEND;VALUE=DATE:${icsDate(endExclusive.toISOString().slice(0, 10))}`,
      fold(`SUMMARY:${icsEscape(e.title)}`),
      ...(e.description ? [fold(`DESCRIPTION:${icsEscape(e.description)}`)] : []),
      ...(e.category ? [`CATEGORIES:${icsEscape(e.category)}`] : []),
      'END:VEVENT'
    )
  }
  lines.push('END:VCALENDAR')
  return lines.join('\r\n')
}

export function calendarEvents(input: {
  projects: Project[]
  milestones: Milestone[]
  workItems: WorkItem[]
  timeOff: TimeOff[]
  holidays: Holiday[]
  members: MemberProfile[]
  memberId?: string
}): CalendarEvent[] {
  const projectName = new Map(input.projects.map((p) => [p.id, `${p.code} ${p.name}`]))
  const events: CalendarEvent[] = []
  for (const m of input.milestones) {
    events.push({ uid: `ms-${m.id}`, title: `Milestone: ${m.title}`, start: m.due_date, description: `${projectName.get(m.project_id) ?? ''} · ${m.status}`, category: 'Milestone' })
  }
  for (const h of input.holidays) events.push({ uid: `hol-${h.id}`, title: `Holiday: ${h.name}`, start: h.date, category: 'Holiday' })
  for (const t of input.timeOff) {
    if (t.status !== 'approved') continue
    if (input.memberId && t.user_id !== input.memberId) continue
    const who = input.members.find((m) => m.id === t.user_id)?.full_name ?? 'Team member'
    events.push({ uid: `pto-${t.id}`, title: `Time off: ${who}`, start: t.start_date, end: t.end_date, category: 'Time off' })
  }
  for (const w of input.workItems) {
    if (!w.due_date || w.status === 'completed') continue
    if (input.memberId && w.assignee_id !== input.memberId) continue
    events.push({ uid: `task-${w.id}`, title: `Due: ${w.title}`, start: w.due_date, description: projectName.get(w.project_id), category: 'Task' })
  }
  return events
}

// ---------- Accounting import files ----------
export interface BillableLine {
  client: string
  projectCode: string
  projectName: string
  member: string
  date: string
  hours: number
  rate: number
  amount: number
  notes: string
}

export function approvedBillableLines(input: {
  entries: TimeEntry[]
  projects: Project[]
  clients: Client[]
  members: MemberProfile[]
  billableCodes: BillableCode[]
  rateCards: RateCard[]
  from: string
  to: string
}): BillableLine[] {
  const lines: BillableLine[] = []
  for (const e of input.entries) {
    if (e.approval_status !== 'approved' || !e.billable || e.entry_date < input.from || e.entry_date > input.to) continue
    const p = input.projects.find((x) => x.id === e.project_id)
    if (!p || p.billing_model === 'non_billable') continue
    const m = input.members.find((x) => x.id === e.user_id)
    const code = e.billable_code_id ? input.billableCodes.find((b) => b.id === e.billable_code_id) : undefined
    const rate = Math.round((m?.default_bill_rate || p.default_bill_rate) * (code?.rate_multiplier ?? 1) * 100) / 100
    const hours = Math.round((e.duration_seconds / 3600) * 100) / 100
    lines.push({
      client: input.clients.find((c) => c.id === p.client_id)?.name ?? 'Unassigned client',
      projectCode: p.code, projectName: p.name, member: m?.full_name ?? 'Member', date: e.entry_date,
      hours, rate, amount: Math.round(hours * rate * 100) / 100, notes: e.notes ?? '',
    })
  }
  return lines.sort((a, b) => a.client.localeCompare(b.client) || a.date.localeCompare(b.date))
}

/** Xero "Import invoices" CSV: one draft invoice per client and period. */
export function xeroInvoiceCsv(lines: BillableLine[], opts: { invoicePrefix: string; issueDate: string; dueDate: string; accountCode: string; taxType: string }) {
  const clients = [...new Set(lines.map((l) => l.client))]
  const rows = lines.map((l) => [
    l.client, `${opts.invoicePrefix}-${String(clients.indexOf(l.client) + 1).padStart(3, '0')}`, opts.issueDate, opts.dueDate,
    `${l.projectCode} · ${l.member} · ${l.date}${l.notes ? ` · ${l.notes}` : ''}`, l.hours, l.rate, opts.accountCode, opts.taxType,
  ])
  return serializeToCsv(['*ContactName', '*InvoiceNumber', '*InvoiceDate', '*DueDate', '*Description', '*Quantity', '*UnitAmount', '*AccountCode', '*TaxType'], rows)
}

/** QuickBooks Online invoice import CSV. */
export function quickbooksInvoiceCsv(lines: BillableLine[], opts: { invoicePrefix: string; issueDate: string; dueDate: string; serviceItem: string }) {
  const clients = [...new Set(lines.map((l) => l.client))]
  const rows = lines.map((l) => [
    `${opts.invoicePrefix}-${String(clients.indexOf(l.client) + 1).padStart(3, '0')}`, l.client, opts.issueDate, opts.dueDate, opts.serviceItem,
    `${l.projectCode} · ${l.member} · ${l.date}${l.notes ? ` · ${l.notes}` : ''}`, l.hours, l.rate, l.amount,
  ])
  return serializeToCsv(['InvoiceNo', 'Customer', 'InvoiceDate', 'DueDate', 'Item(Product/Service)', 'ItemDescription', 'ItemQuantity', 'ItemRate', 'ItemAmount'], rows)
}
