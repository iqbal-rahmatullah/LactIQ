import { ArrowRight, Droplets, Milk, Package, Shuffle } from 'lucide-react'
import { Card, CardTitle, Kpi, Pill } from '@/components/ui/primitives'
import type { ScheduleChange, ScheduleProposal } from '@/lib/api'
import { jamWib, num } from '@/lib/format'
import { AiSummary } from '@/features/assistant/AiSummary'

const KIND: Record<ScheduleChange['jenis'], [label: string, tone: 'brand' | 'warn' | 'danger' | 'ok' | 'violet']> = {
  dijeda: ['Dijeda sampai mesin jalan lagi', 'danger'],
  pindah_filler: ['Pindah filler', 'violet'],
  pindah_jalur: ['Pindah jalur', 'violet'],
  geser: ['Digeser', 'warn'],
  dimajukan: ['Dimajukan', 'ok'],
  ke_blok_berikutnya: ['Ke blok berikutnya', 'warn'],
  dikurangi: ['Dikurangi', 'danger'],
  belum_terjadwal: ['Belum terjadwal minggu ini', 'danger'],
}

const value = (kpi: Record<string, unknown>, key: string) => (typeof kpi[key] === 'number' ? (kpi[key] as number) : 0)

/** Isi usulan dari engine CP-SAT: semua angka dari backend, tidak ada perkiraan di frontend. */
export function ScheduleProposalBody({ p }: { p: ScheduleProposal }) {
  const before = p.kpi_lama
  const after = p.kpi_baru
  const dPack = value(after, 'pack') - value(before, 'pack')
  const count = p.perubahan.reduce<Record<string, number>>((a, c) => ({ ...a, [c.jenis]: (a[c.jenis] ?? 0) + 1 }), {})
  return (
    <div className="flex flex-col gap-5">
      <AiSummary text={p.ringkasan} advice="setujui kalau sesuai kondisi lapangan; jadwal berlaku tidak berubah sebelum itu." />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Kpi
          icon={Package}
          label="Pack minggu ini"
          value={`${dPack >= 0 ? '+' : '−'}${num(Math.abs(dPack))}`}
          sub={`${num(value(before, 'pack'))} → ${num(value(after, 'pack'))}`}
          tone={dPack >= 0 ? 'ok' : 'warn'}
        />
        <Kpi
          icon={Shuffle}
          label="Potongan berubah"
          value={`${p.perubahan.length}`}
          sub={
            Object.entries(count)
              .map(([k, n]) => `${n} ${KIND[k as ScheduleChange['jenis']]?.[0].toLowerCase() ?? k}`)
              .join(' · ') || 'tidak ada'
          }
        />
        <Kpi
          icon={Droplets}
          label="Kampanye (CIP)"
          value={`${value(before, 'kampanye')} → ${value(after, 'kampanye')}`}
          sub={`Jam CIP ${num(value(before, 'cip_jam_total'))} → ${num(value(after, 'cip_jam_total'))}`}
          tone="idle"
        />
        <Kpi
          icon={Milk}
          label="Susu terendah dari sekarang"
          value={`${num(value(after, 'susu_terendah_dari_sekarang_l'))} L`}
          sub={value(after, 'susu_terendah_dari_sekarang_l') >= 0 ? 'tidak pernah minus' : 'kurang'}
          tone={value(after, 'susu_terendah_dari_sekarang_l') >= 0 ? 'ok' : 'danger'}
        />
      </div>
      <Card className="min-w-0">
        <CardTitle icon={ArrowRight} title="Yang berubah" sub="Hanya potongan yang belum berjalan. Yang sedang jalan dijeda, bukan dipindah." />
        {p.perubahan.length === 0 ? (
          <p className="text-[13px] text-muted">Tidak ada potongan yang berubah.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-[13px]">
              <thead className="text-[11px] font-extrabold tracking-wide text-muted uppercase">
                <tr>
                  <th className="py-2 pr-3">Perubahan</th>
                  <th className="py-2 pr-3">SKU</th>
                  <th className="py-2 pr-3">Filler</th>
                  <th className="py-2 pr-3">Mulai</th>
                  <th className="py-2 text-right">Pack</th>
                </tr>
              </thead>
              <tbody>
                {p.perubahan.slice(0, 20).map((c) => (
                  <tr key={c.kunci} className="border-t border-line">
                    <td className="py-2 pr-3">
                      <Pill tone={KIND[c.jenis][1]}>{KIND[c.jenis][0]}</Pill>
                    </td>
                    <td className="py-2 pr-3 font-bold">{c.sku_id}</td>
                    <td className="py-2 pr-3">
                      {c.filler_baru && c.filler_baru !== c.filler_lama ? `${c.filler_lama} → ${c.filler_baru}` : (c.filler_lama ?? '—')}
                    </td>
                    <td className="py-2 pr-3">
                      {c.mulai_lama ? jamWib(c.mulai_lama) : '—'}
                      {c.mulai_baru && c.mulai_baru !== c.mulai_lama ? ` → ${jamWib(c.mulai_baru)}` : ''}
                      {c.geser_menit ? ` (${c.geser_menit > 0 ? '+' : ''}${c.geser_menit} mnt)` : ''}
                    </td>
                    <td className="py-2 text-right">{num(c.pack)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {p.perubahan.length > 20 && <p className="mt-2 text-xs text-muted">+{p.perubahan.length - 20} potongan lain.</p>}
          </div>
        )}
      </Card>
    </div>
  )
}
