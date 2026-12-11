import { useRef, useState } from 'react'
import { Download, Eye, EyeOff, FileText, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import type { MemberProfile, Project, ProjectDocument } from '@/types'
import { workpulseEngine } from '@/lib/backend/workpulseStore'
import { activeBackendMode, getSupabaseClient } from '@/lib/supabase'
import { EmptyNote, Panel } from '@/components/command/primitives'
import { Button } from '@/components/ui/button'

const LOCAL_LIMIT = 2 * 1024 * 1024 // the local demo keeps files in browser storage, so they stay small
const BUCKET = 'project-documents'
const fmtSize = (b: number) => (b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(1)} MB`)

/** Project files: Supabase Storage (private bucket, org-scoped paths) or, in the local demo, small inline files. */
export function ProjectDocuments({ project, member, documents, canEdit }: { project: Project; member: MemberProfile; documents: ProjectDocument[]; canEdit: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const cloud = activeBackendMode === 'supabase'
  const docs = documents.filter((d) => d.project_id === project.id).sort((a, b) => b.created_at.localeCompare(a.created_at))

  const upload = async (file: File) => {
    setBusy(true)
    try {
      if (cloud) {
        const sb = getSupabaseClient()!
        const path = `${project.org_id}/${project.id}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g, '_')}`
        const { error } = await sb.storage.from(BUCKET).upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: false })
        if (error) throw new Error(error.message)
        workpulseEngine.addDocument(member, { project_id: project.id, name: file.name, mime_type: file.type || 'application/octet-stream', size_bytes: file.size, storage_path: path, client_visible: false })
      } else {
        if (file.size > LOCAL_LIMIT) throw new Error('The local demo stores files in this browser, so they are limited to 2 MB. Connect Supabase for files up to 50 MB.')
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const r = new FileReader()
          r.onload = () => resolve(String(r.result))
          r.onerror = () => reject(new Error('Could not read the file.'))
          r.readAsDataURL(file)
        })
        workpulseEngine.addDocument(member, { project_id: project.id, name: file.name, mime_type: file.type || 'application/octet-stream', size_bytes: file.size, storage_path: dataUrl, client_visible: false })
      }
      toast.success(`Uploaded ${file.name}.`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  const open = async (d: ProjectDocument) => {
    if (d.storage_path.startsWith('data:')) {
      const a = document.createElement('a')
      a.href = d.storage_path
      a.download = d.name
      a.click()
      return
    }
    const sb = getSupabaseClient()
    if (!sb) return toast.error('File storage is not connected.')
    const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(d.storage_path, 60)
    if (error || !data) return toast.error(error?.message ?? 'Could not open file')
    window.open(data.signedUrl, '_blank', 'noopener')
  }

  const remove = async (d: ProjectDocument) => {
    try {
      workpulseEngine.deleteDocument(member, d.id)
      if (cloud && !d.storage_path.startsWith('data:')) await getSupabaseClient()?.storage.from(BUCKET).remove([d.storage_path])
      toast.success('Document deleted.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed')
    }
  }

  return (
    <Panel
      title="Documents"
      subtitle={cloud ? 'Private storage · signed links expire after 60 seconds' : 'Local demo storage · up to 2 MB per file'}
      action={canEdit ? (
        <>
          <input ref={input} type="file" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} aria-label="Choose a file to upload" />
          <Button size="sm" className="h-7 gap-1 text-xs" disabled={busy} onClick={() => input.current?.click()}><Upload className="h-3 w-3" /> {busy ? 'Uploading…' : 'Upload'}</Button>
        </>
      ) : undefined}
    >
      {docs.length === 0 ? <EmptyNote><FileText className="mx-auto mb-1 h-4 w-4" />No documents yet.</EmptyNote> : (
        <ul className="divide-y divide-[hsl(var(--glass-border))]">
          {docs.map((d) => (
            <li key={d.id} className="flex items-center gap-3 py-2 text-xs">
              <FileText className="h-4 w-4 shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{d.name}</div>
                <div className="text-[11px] text-muted-foreground">{fmtSize(d.size_bytes)} · {new Date(d.created_at).toLocaleDateString()}{d.client_visible ? ' · shared with client' : ''}</div>
              </div>
              <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={`Download ${d.name}`} onClick={() => open(d)}><Download className="h-3.5 w-3.5" /></Button>
              {canEdit && (
                <>
                  <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={d.client_visible ? 'Hide from client' : 'Share with client'} onClick={() => { try { workpulseEngine.updateDocument(member, d.id, { client_visible: !d.client_visible }) } catch (e) { toast.error((e as Error).message) } }}>
                    {d.client_visible ? <Eye className="h-3.5 w-3.5 text-emerald-400" /> : <EyeOff className="h-3.5 w-3.5" />}
                  </Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7 text-red-400" aria-label={`Delete ${d.name}`} onClick={() => remove(d)}><Trash2 className="h-3.5 w-3.5" /></Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
