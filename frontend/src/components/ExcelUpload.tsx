import { useRef, type ReactNode } from 'react'
import { CircleCheck, CircleX, Download, FileSpreadsheet, Upload } from 'lucide-react'
import { cn } from '@/lib/cn'
import { Card, Pill } from '@/components/ui/primitives'

interface ExcelUploadProps {
  drop: string
  /** Nama file di public/templates/ (dibuat oleh backend/scripts/make_excel_templates.py). */
  template: string
  file: string
  meta: string
  ok?: boolean
  status?: string
  /** Dummy (halaman yang belum tersambung backend): klik tanpa membaca file. */
  onPick?: () => void
  /** File .xlsx dipilih atau diseret; backend memproses utuh (semua baris lolos atau tidak ada yang disimpan). */
  onFile?: (file: File) => void
  action?: ReactNode
}

export function ExcelUpload({ drop, template, file, meta, ok = true, status, onPick, onFile, action }: ExcelUploadProps) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <Card className="grid gap-4 lg:grid-cols-[320px_1fr_auto] lg:items-center">
      <input
        ref={input}
        type="file"
        accept=".xlsx"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) onFile?.(f)
          e.target.value = ''
        }}
      />
      <button
        type="button"
        onClick={() => (onFile ? input.current?.click() : onPick?.())}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          const f = e.dataTransfer.files[0]
          if (f) onFile?.(f)
        }}
        className="flex h-32 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-3xl border-2 border-dashed border-[#9DBBFA] bg-brand-soft/60 text-center transition hover:bg-brand-soft"
      >
        <Upload className="size-6 text-brand" aria-hidden />
        <span className="text-sm font-bold">{drop}</span>
        <span className="text-xs text-muted">atau klik untuk memilih file .xlsx</span>
      </button>
      <div className={cn('flex min-w-0 items-center gap-4 rounded-3xl p-4 ring-1', ok ? 'bg-ok-soft ring-[#B7E4C3]' : 'bg-danger-soft ring-[#F6C7C9]')}>
        <span className={cn('grid size-12 shrink-0 place-items-center rounded-2xl text-white', ok ? 'bg-ok' : 'bg-danger')}>
          <FileSpreadsheet className="size-6" aria-hidden />
        </span>
        <div className="min-w-0">
          <div className="truncate font-extrabold">{file}</div>
          <div className="text-xs text-muted">{meta}</div>
          <Pill tone={ok ? 'ok' : 'danger'} icon={ok ? CircleCheck : CircleX} className="mt-1.5 bg-white">
            {status ?? (ok ? 'Terbaca semua' : 'Ada baris yang perlu diperbaiki')}
          </Pill>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 lg:flex-col lg:items-end">
        <a
          href={`/templates/${template}`}
          download
          className="inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-[13px] font-bold text-brand transition hover:bg-brand-soft"
        >
          <Download className="size-4" aria-hidden />
          Unduh contoh template
        </a>
        {action}
      </div>
    </Card>
  )
}
