import { useState } from 'react'
import { useLoaderData, useNavigate, useRevalidator } from 'react-router'
import { ArrowRight, CalendarDays, History, Milk, ShieldQuestion, Split, TableProperties, TriangleAlert } from 'lucide-react'
import { Banner, Button, ButtonLink, Card, CardTitle, Pill, Segmented } from '@/components/ui/primitives'
import { PageHeader } from '@/components/ui/PageHeader'
import { ExcelUpload } from '@/components/ExcelUpload'
import { ImportErrors } from '@/components/ImportErrors'
import { api, errorText, type RowError } from '@/lib/api'
import { liter, num, pack } from '@/lib/format'
import { WEEKS, weekRange as range } from '@/lib/weeks'
import { clockLabel } from '@/stores/clock'
import { useMilkAlert } from '@/stores/milkAlert'
import { useToast } from '@/stores/toast'
import type { PlanData } from './loaders'
import { MilkSummary } from './MilkSummary'

const MARKET: Record<string, string> = { EXP: 'Ekspor', LOCAL: 'Lokal' }

interface Upload {
  file: string
  ok: boolean
  meta: string
  errors: RowError[]
}

export function PlanMingguanPage() {
  const { minggu, targets, cek, error } = useLoaderData() as PlanData
  const { revalidate } = useRevalidator()
  const navigate = useNavigate()
  const push = useToast((s) => s.push)
  const [upload, setUpload] = useState<Upload | null>(null)
  const cut = (t: (typeof targets)[number]) => t.final_packs - t.mundur_packs - t.target_packs
  const changed = targets.filter((t) => cut(t) !== 0 || t.mundur_packs > 0).length
  const m = cek?.mundur_dari

  async function send(file: File) {
    const res = await api
      .POST('/api/weekly-targets/import', {
        body: { file: '' },
        bodySerializer: () => {
          const fd = new FormData()
          fd.append('file', file)
          return fd
        },
      })
      .catch(() => null)
    if (res?.data) {
      const d = res.data
      setUpload({
        file: file.name,
        ok: true,
        meta: `Minggu ${d.minggu} · ${num(d.jumlah_sku)} SKU · ${pack(d.total_pack)} · ${liter(d.total_volume_l)}`,
        errors: [],
      })
      push(`Target minggu ${d.minggu} tersimpan. Susu langsung dicek.`, 'ok')
      void useMilkAlert.getState().refresh()
      if (d.minggu === minggu) revalidate()
      else navigate(`?minggu=${d.minggu}`)
      return
    }
    const err = res?.error
    setUpload({ file: file.name, ok: false, meta: errorText(err), errors: err && 'baris' in err ? err.baris : [] })
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Plan mingguan"
        sub={`Minggu ${minggu} · ${range(minggu)} 2026 · target SKU dari Excel (kolom sama dengan file mitra), lalu cek susu cukup`}
        actions={
          <>
            <div className="max-w-full overflow-x-auto">
              <Segmented
                label="Pilih minggu"
                value={String(minggu)}
                onChange={(v) => navigate(`?minggu=${v}`)}
                options={WEEKS.map((w) => ({ value: w, label: `Minggu ${w}` }))}
              />
            </div>
            <Button icon={Split} disabled={!targets.length} onClick={() => navigate(`/rencana?minggu=${minggu}`)}>
              Pecah ke blok 3 hari
            </Button>
          </>
        }
      />
      <ExcelUpload
        template="template-plan-mingguan.xlsx"
        drop="Seret file Excel target SKU mingguan ke sini"
        file={upload?.file ?? 'Belum ada file diunggah'}
        meta={upload?.meta ?? (targets.length ? `Minggu ${minggu} · ${num(targets.length)} SKU tersimpan` : `Minggu ${minggu} belum punya target`)}
        ok={upload?.ok ?? true}
        status={
          upload
            ? upload.ok
              ? 'Tersimpan semua'
              : upload.errors.length
                ? `${upload.errors.length} masalah di file`
                : 'Tidak tersimpan'
            : 'Satu file = satu minggu'
        }
        onFile={send}
      />
      {upload && !upload.ok && upload.errors.length > 0 && <ImportErrors rows={upload.errors} />}
      {error && (
        <Card className="flex items-start gap-3 bg-danger-soft text-danger">
          <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
          <p className="text-sm font-semibold">Plan belum bisa dimuat: {error}. Pastikan backend LactIQ berjalan.</p>
        </Card>
      )}
      {!error && !targets.length && (
        <Card className="flex items-center gap-3">
          <CalendarDays className="size-5 shrink-0 text-brand" aria-hidden />
          <p className="text-sm font-semibold">
            Belum ada target untuk minggu {minggu} ({range(minggu)}). Unggah Excel target SKU minggu ini.
          </p>
        </Card>
      )}

      {m && (
        <Banner
          tone="warn"
          icon={History}
          title={`Termasuk ${pack(m.packs)} hasil mundur dari minggu ${m.minggu}`}
          actions={
            <ButtonLink to={`/rencana/kecukupan-susu?minggu=${m.minggu}`} variant="secondary" size="sm" icon={ArrowRight}>
              Asal: minggu {m.minggu}
            </ButtonLink>
          }
        >
          Keputusan PPIC {m.diputuskan ? clockLabel(m.diputuskan) : ''}
          {m.penyebab ? ` · penyebab: ${m.penyebab}` : ''}. Target asli tetap terlihat; tambahannya ada di kolom oranye.
        </Banner>
      )}

      {cek && (
        <Card>
          <CardTitle
            icon={Milk}
            title="Cek susu cukup"
            sub="Sisa minggu lalu + susu sudah diterima + susu akan datang − kebutuhan (Minggu 06.00 – Minggu berikutnya 06.00)."
          />
          <MilkSummary
            cek={cek}
            action={
              <ButtonLink
                to={`/rencana/kecukupan-susu?minggu=${minggu}`}
                size="sm"
                variant={cek.cukup ? 'secondary' : 'danger'}
                icon={cek.cukup ? ArrowRight : ShieldQuestion}
              >
                {cek.cukup ? 'Lihat neraca' : 'Lihat & atasi'}
              </ButtonLink>
            }
          />
        </Card>
      )}

      {targets.length > 0 && (
        <Card>
          <CardTitle
            icon={TableProperties}
            title="Target minggu ini per SKU"
            sub="Target = file yang diunggah. Final = target setelah dikurangi + hasil mundur dari minggu sebelumnya."
            right={changed ? <Pill tone="violet">{changed} SKU berubah</Pill> : <Pill tone="ok">{targets.length} SKU</Pill>}
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-separate border-spacing-y-1.5 text-left text-[13px]">
              <thead className="text-xs text-muted">
                <tr>
                  {['SKU', 'Kemasan', 'Pasar', 'Target (pack)', m ? `+ Mundur dari minggu ${m.minggu}` : '+ Mundur', 'Final (pack)', 'Susu segar'].map((h) => (
                    <th key={h} className="px-3 py-1 font-bold whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {targets.map((t) => {
                  const diff = cut(t)
                  return (
                    <tr key={t.proposal_id} className="bg-bg [&>td]:px-3 [&>td]:py-2.5 [&>td:first-child]:rounded-l-xl [&>td:last-child]:rounded-r-xl">
                      <td>
                        <div className="font-extrabold">{t.product_name}</div>
                        <div className="text-xs text-muted">{t.sku_id}</div>
                      </td>
                      <td className="whitespace-nowrap">{num(t.pack_size_ml)} ml</td>
                      <td>{MARKET[t.market] ?? t.market}</td>
                      <td className="font-bold">{num(t.target_packs)}</td>
                      <td>
                        {t.mundur_packs > 0 ? (
                          <Pill tone="warn" icon={History}>
                            +{num(t.mundur_packs)}
                          </Pill>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      <td className="font-bold">
                        {num(t.final_packs)}
                        {diff !== 0 && (
                          <Pill tone="danger" className="ml-1.5">
                            {diff > 0 ? '+' : '−'}
                            {num(Math.abs(diff))} dikurangi
                          </Pill>
                        )}
                      </td>
                      <td className="whitespace-nowrap">{liter(t.susu_l)}</td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr className="text-[13px] font-extrabold [&>td]:px-3 [&>td]:py-2">
                  <td colSpan={3}>Total</td>
                  <td>{num(targets.reduce((a, t) => a + t.target_packs, 0))}</td>
                  <td className="text-warn">{m ? `+${num(m.packs)}` : '—'}</td>
                  <td>{num(targets.reduce((a, t) => a + t.final_packs, 0))}</td>
                  <td>{liter(targets.reduce((a, t) => a + t.susu_l, 0))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}
