import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Check, Info, Pencil, Plus, RotateCcw, Split, TableProperties, Trash2, Wand2 } from 'lucide-react'
import { Button, Card, CardTitle, Pill, Segmented } from '@/components/ui/primitives'
import { PageHeader } from '@/components/ui/PageHeader'
import { ExcelUpload } from '@/components/ExcelUpload'
import { cn } from '@/lib/cn'
import { num } from '@/lib/format'
import { SKUS } from '@/mocks/assets'
import { PLAN_ERR, PLAN_OK, type PlanRow } from '@/mocks/plan'
import { useToast } from '@/stores/toast'
import { fillersFor, packsFor, problemOf, suggestSku, WEEK_DAYS } from './planRules'

const SELECT = 'h-9 w-full cursor-pointer rounded-xl bg-white px-2 text-[13px] font-semibold ring-1 ring-line outline-none focus:ring-2 focus:ring-brand'
const withCurrent = (opts: string[], cur: string) => (opts.includes(cur) ? opts : [cur, ...opts])

function Fillers({ list }: { list: string[] }) {
  return (
    <span className="flex flex-wrap gap-1">
      {list.map((f) => (
        <span key={f} className="rounded-md bg-white px-1.5 py-0.5 text-[11px] font-bold ring-1 ring-line">
          {f}
        </span>
      ))}
    </span>
  )
}

function EditRow({ r, onChange, onDone }: { r: PlanRow; onChange: (p: Partial<PlanRow>) => void; onDone: () => void }) {
  const problem = problemOf(r)
  return (
    <tr className="bg-brand-soft [&>td]:px-2 [&>td]:py-2 [&>td:first-child]:rounded-l-xl [&>td:last-child]:rounded-r-xl">
      <td className="font-bold text-muted">{r.row}</td>
      <td>
        <select
          aria-label="SKU"
          value={r.sku}
          onChange={(e) =>
            onChange({ sku: e.target.value, pack: packsFor(e.target.value).includes(r.pack) ? r.pack : (packsFor(e.target.value)[0] ?? r.pack) })
          }
          className={SELECT}
        >
          {withCurrent(
            SKUS.map((s) => s.name),
            r.sku,
          ).map((n) => (
            <option key={n} value={n}>
              {SKUS.some((s) => s.name === n) ? n : `Tidak dikenal: ${n}`}
            </option>
          ))}
        </select>
      </td>
      <td>
        <select aria-label="Kemasan" value={r.pack} onChange={(e) => onChange({ pack: e.target.value })} className={SELECT}>
          {withCurrent(packsFor(r.sku), r.pack).map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </td>
      <td>
        <input
          aria-label="Target pack"
          type="number"
          min={0}
          step={1000}
          value={r.target ?? ''}
          placeholder="Isi target"
          onChange={(e) => onChange({ target: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) })}
          className={cn(SELECT, 'cursor-text px-3 font-extrabold', r.target === null && 'ring-danger')}
        />
      </td>
      <td>
        <span className="flex gap-1" role="radiogroup" aria-label="Prioritas">
          {([1, 2, 3] as const).map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={r.priority === p}
              onClick={() => onChange({ priority: p })}
              className={cn(
                'size-8 cursor-pointer rounded-lg text-xs font-extrabold ring-1',
                r.priority === p ? 'bg-brand text-white ring-brand' : 'bg-white ring-line',
              )}
            >
              {p}
            </button>
          ))}
        </span>
      </td>
      <td>
        <select
          aria-label="Batas"
          value={r.due}
          onChange={(e) => onChange({ due: e.target.value })}
          className={cn(SELECT, !WEEK_DAYS.includes(r.due) && 'ring-danger')}
        >
          {withCurrent(WEEK_DAYS, r.due).map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </td>
      <td>{problem ? <span className="text-xs font-bold text-danger">{problem}</span> : <Fillers list={fillersFor(r.sku, r.pack)} />}</td>
      <td>
        <Button size="sm" icon={Check} onClick={onDone}>
          Selesai
        </Button>
      </td>
    </tr>
  )
}

export function PlanMingguanPage() {
  const [sample, setSample] = useState<'ok' | 'error'>('ok')
  const [rows, setRows] = useState<PlanRow[]>(PLAN_OK)
  const [edited, setEdited] = useState<Set<number>>(new Set())
  const [editing, setEditing] = useState<number | null>(null)
  const navigate = useNavigate()
  const push = useToast((s) => s.push)
  const bad = rows.filter((r) => problemOf(r)).length
  const total = rows.reduce((a, r) => a + (r.target ?? 0), 0)

  const load = (s: 'ok' | 'error') => {
    setSample(s)
    setRows(s === 'ok' ? PLAN_OK : PLAN_ERR)
    setEdited(new Set())
    setEditing(null)
  }
  const change = (row: number, patch: Partial<PlanRow>) => {
    setRows((rs) => rs.map((r) => (r.row === row ? { ...r, ...patch } : r)))
    setEdited((e) => new Set(e).add(row))
  }
  const remove = (row: number) => {
    setRows((rs) => rs.filter((r) => r.row !== row))
    setEdited((e) => new Set(e).add(row))
    push(`Baris ${row} dihapus.`, 'info')
  }
  const add = () => {
    const row = Math.max(1, ...rows.map((r) => r.row)) + 1
    setRows((rs) => [...rs, { row, sku: SKUS[3].name, pack: '1 L', target: null, priority: 2, due: WEEK_DAYS[4] }])
    setEdited((e) => new Set(e).add(row))
    setEditing(row)
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Plan mingguan"
        sub="Minggu 9–15 Nov 2026 · diunggah dari Excel, bisa diperbaiki langsung di tabel"
        actions={
          <>
            <Segmented
              label="Contoh file"
              value={sample}
              onChange={load}
              options={[
                { value: 'ok', label: 'File sesuai template' },
                { value: 'error', label: 'File bermasalah', tone: 'danger' },
              ]}
            />
            <Button icon={Split} disabled={bad > 0 || editing !== null} onClick={() => navigate('/rencana')}>
              Pecah ke blok 3 hari
            </Button>
          </>
        }
      />
      <ExcelUpload
        template="template-plan-mingguan.xlsx"
        drop="Seret file Excel plan mingguan ke sini"
        file={sample === 'ok' ? 'Plan_Mingguan_W46.xlsx' : 'Plan_Mingguan_W46_rev.xlsx'}
        meta={`${sample === 'ok' ? 'Diunggah 07.10' : 'Diunggah 07.12'} · ${rows.length} baris · total ${num(total)} pack${edited.size ? ` · ${edited.size} diubah di LactIQ` : ''}`}
        ok={bad === 0}
        status={bad ? `${bad} baris perlu diperbaiki` : edited.size ? 'Siap · sudah diperbaiki' : 'Terbaca semua'}
        onPick={() => load(sample === 'ok' ? 'error' : 'ok')}
      />
      <Card>
        <CardTitle
          icon={TableProperties}
          title="Target minggu ini per SKU"
          sub="Klik ikon pensil untuk mengubah. Filler yang boleh dihitung otomatis dari dedikasi lini."
          right={
            <span className="flex flex-wrap items-center gap-2">
              <Pill tone={bad ? 'danger' : 'ok'}>{bad ? `${bad} baris bermasalah` : `${rows.length} baris siap`}</Pill>
              <Button size="sm" variant="ghost" icon={RotateCcw} disabled={!edited.size} onClick={() => load(sample)}>
                Kembalikan isi file
              </Button>
            </span>
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1040px] table-fixed border-separate border-spacing-y-1.5 text-left text-[13px]">
            <colgroup>
              {[96, 190, 110, 150, 130, 150, undefined, 110].map((w, i) => (
                <col key={i} style={w ? { width: w } : undefined} />
              ))}
            </colgroup>
            <thead className="text-xs text-muted">
              <tr>
                {['Baris', 'SKU', 'Kemasan', 'Target (pack)', 'Prioritas', 'Batas', 'Filler yang boleh', ''].map((h) => (
                  <th key={h} className="px-3 py-1 font-bold whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                if (editing === r.row) return <EditRow key={r.row} r={r} onChange={(p) => change(r.row, p)} onDone={() => setEditing(null)} />
                const problem = problemOf(r)
                const fix = problem?.startsWith('SKU') ? suggestSku(r.sku) : undefined
                return (
                  <tr
                    key={r.row}
                    className={cn(
                      '[&>td]:px-3 [&>td]:py-2.5 [&>td:first-child]:rounded-l-xl [&>td:last-child]:rounded-r-xl',
                      problem ? 'bg-danger-soft' : 'bg-bg',
                    )}
                  >
                    <td className="font-bold whitespace-nowrap text-muted">
                      {r.row}
                      {edited.has(r.row) && (
                        <Pill tone="violet" className="ml-1.5">
                          diubah
                        </Pill>
                      )}
                    </td>
                    <td className="font-extrabold">{r.sku}</td>
                    <td className="whitespace-nowrap">{r.pack}</td>
                    <td className={cn('font-bold', r.target === null && 'text-danger')}>{r.target === null ? '(kosong)' : num(r.target)}</td>
                    <td>
                      <Pill tone={r.priority === 1 ? 'brand' : 'idle'}>{r.priority}</Pill>
                    </td>
                    <td className={cn('whitespace-nowrap', !WEEK_DAYS.includes(r.due) && 'font-bold text-danger')}>{r.due}</td>
                    <td>
                      {problem ? (
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-danger">{problem}</span>
                          {fix && (
                            <Button size="sm" variant="soft" icon={Wand2} onClick={() => change(r.row, { sku: fix })}>
                              Ganti jadi {fix}
                            </Button>
                          )}
                        </span>
                      ) : (
                        <Fillers list={fillersFor(r.sku, r.pack)} />
                      )}
                    </td>
                    <td>
                      <span className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setEditing(r.row)}
                          aria-label={`Ubah baris ${r.row}`}
                          className="grid size-8 cursor-pointer place-items-center rounded-lg bg-white text-muted ring-1 ring-line hover:text-brand"
                        >
                          <Pencil className="size-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => remove(r.row)}
                          aria-label={`Hapus baris ${r.row}`}
                          className="grid size-8 cursor-pointer place-items-center rounded-lg bg-white text-muted ring-1 ring-line hover:text-danger"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button variant="secondary" icon={Plus} onClick={add}>
            Tambah SKU
          </Button>
          {bad > 0 && (
            <p className="flex flex-1 items-start gap-2 rounded-2xl bg-bg p-3 text-[13px]">
              <Info className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
              Plan belum bisa dipecah ke blok 3 hari sampai semua baris benar. Perbaiki di tabel ini atau unggah ulang file.
            </p>
          )}
        </div>
      </Card>
    </div>
  )
}
