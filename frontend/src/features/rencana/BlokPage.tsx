import { useState } from 'react'
import { useLoaderData, useNavigate, useRevalidator } from 'react-router'
import {
  CalendarClock,
  CalendarRange,
  CircleCheck,
  Droplets,
  GanttChartSquare,
  Hourglass,
  Info,
  Milk,
  Package,
  PencilRuler,
  RefreshCw,
  ServerCrash,
  Sparkles,
  Upload,
} from 'lucide-react'
import { useSettings } from '@/app/settings'
import { Gantt } from '@/components/charts/Gantt'
import { LineChart } from '@/components/charts/LineChart'
import { Banner, Button, ButtonLink, Card, CardTitle, Kpi, Pill, Progress, Segmented } from '@/components/ui/primitives'
import { PageHeader } from '@/components/ui/PageHeader'
import { api, errorText, type Schedule } from '@/lib/api'
import { num, pct1 } from '@/lib/format'
import { WEEKS, weekRange } from '@/lib/weeks'
import { useClock } from '@/stores/clock'
import { useToast } from '@/stores/toast'
import { CampaignBoard } from './CampaignBoard'
import type { JadwalData } from './loaders'
import { clockAt, hourOf, liquidColor, liters, shortSku, toGantt } from './schedule'

const SOLVER: Record<string, string> = { OPTIMAL: 'optimal', FEASIBLE: 'layak', GREEDY: 'awal (greedy)', MANUAL: 'disusun manual' }

function MilkCard({ s, now }: { s: Schedule; now?: number }) {
  const top = Math.max(...s.kurva.map((p) => Math.max(p.siap_l, p.pakai_l)), 1)
  const step = 10 ** Math.floor(Math.log10(top / 4))
  const tick = Math.ceil(top / 4 / step) * step
  const days = Array.from({ length: 8 }, (_, i) => i * 24)
  return (
    <Card>
      <CardTitle icon={Milk} title="Susu siap vs dipakai" sub="Kumulatif sejak Minggu 06.00. Garis dipakai harus selalu di bawah garis siap." />
      <LineChart
        label="Susu siap di tangki simpan dan susu yang dipakai jadwal, kumulatif"
        series={[
          { label: 'Susu siap (sisa + truk)', color: 'var(--color-brand)', points: s.kurva.map((p) => [hourOf(s, p.jam), p.siap_l]) },
          { label: 'Dipakai jadwal', color: 'var(--color-warn-dot)', points: s.kurva.map((p) => [hourOf(s, p.jam), p.pakai_l]) },
        ]}
        x={[0, 168]}
        y={[0, tick * 4]}
        xTicks={days}
        yTicks={[0, tick, tick * 2, tick * 3, tick * 4]}
        xLabel={(h) => clockAt(s, h, h % 24 === 0)}
        yLabel={liters}
        now={now}
      />
    </Card>
  )
}

function SkuCard({ s }: { s: Schedule }) {
  const short = s.sku.filter((x) => x.terjadwal < x.target)
  const missing = short.reduce((a, x) => a + x.target - x.terjadwal, 0)
  return (
    <Card>
      <CardTitle
        icon={Package}
        title="Target vs terjadwal per SKU"
        sub={short.length ? `${short.length} SKU belum tertutup penuh · sisa ${num(missing)} pack dibawa ke minggu berikutnya` : 'Semua SKU tertutup penuh'}
      />
      <ul className="flex flex-col gap-3">
        {short.slice(0, 8).map((x) => (
          <li key={x.sku_id} className="grid gap-1.5 sm:grid-cols-[minmax(0,15rem)_1fr_10rem] sm:items-center sm:gap-4">
            <span className="min-w-0">
              <span className="block text-sm font-extrabold">{x.sku_id}</span>
              <span className="text-xs text-muted">{x.nama}</span>
            </span>
            <Progress value={x.terjadwal / x.target} />
            <span className="text-xs sm:text-right">
              <b>sisa {num(x.target - x.terjadwal)} pack</b>
              <span className="block text-muted">
                terjadwal {pct1(x.terjadwal / x.target)} dari {num(x.target)}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted">
        {s.sku.length - short.length} dari {s.sku.length} SKU sudah 100% terjadwal{short.length > 8 ? ` · ${short.length - 8} SKU lain kurang sedikit` : ''}.
      </p>
    </Card>
  )
}

function WeekSchedule({ data }: { data: JadwalData }) {
  const { minggu, bundle, targetsReady } = data
  const revalidator = useRevalidator()
  const push = useToast((s) => s.push)
  const clock = useClock((s) => s.iso)
  const blockDays = useSettings((s) => s.block_horizon_days)
  const maxSeconds = useSettings((s) => s.solver_max_seconds)
  const [pick, setPick] = useState<'usulan' | 'berlaku' | null>(null)
  const [blok, setBlok] = useState<'1' | '2'>('1')
  const [mode, setMode] = useState<'lihat' | 'atur'>('lihat')
  const [busy, setBusy] = useState<'susun' | 'setujui' | null>(null)
  const show = pick ?? (bundle?.usulan ? 'usulan' : 'berlaku')
  const s = (show === 'usulan' ? bundle?.usulan : bundle?.berlaku) ?? bundle?.usulan ?? bundle?.berlaku ?? null

  const solve = async () => {
    setBusy('susun')
    try {
      const { data: out, error } = await api.POST('/api/schedule/weeks/{week}/generate', {
        params: { path: { week: minggu }, query: { usulan: true, sekarang: clock } },
      })
      if (!out) return push(`Jadwal belum tersusun: ${errorText(error)}`, 'danger')
      setPick('usulan')
      await revalidator.revalidate()
      push(`Usulan V${out.run_id} tersusun dalam ${out.kampanye.length} kampanye. Periksa lalu setujui.`)
    } catch {
      push(`Jadwal belum tersusun: ${errorText(null)}`, 'danger')
    } finally {
      setBusy(null)
    }
  }
  const approve = async (id: number) => {
    setBusy('setujui')
    try {
      const { data: out, error } = await api.POST('/api/schedule/proposals/{run_id}/approve', { params: { path: { run_id: id } } })
      if (!out) return push(`Belum disetujui: ${errorText(error)}`, 'danger')
      setPick('berlaku')
      await revalidator.revalidate()
      push(`Jadwal V${out.run_id} berlaku untuk minggu ${minggu}.`)
    } catch {
      push(`Belum disetujui: ${errorText(null)}`, 'danger')
    } finally {
      setBusy(null)
    }
  }

  if (!targetsReady)
    return (
      <Banner
        tone="warn"
        icon={Upload}
        title={`Target minggu ${minggu} belum diunggah`}
        actions={<ButtonLink to={`/rencana/plan?minggu=${minggu}`}>Buka Plan mingguan</ButtonLink>}
      >
        Jadwal kampanye disusun dari target SKU mingguan. Unggah dulu file plan minggu ini.
      </Banner>
    )
  if (!s)
    return (
      <Card className="flex flex-col items-center gap-3 py-10 text-center">
        <CalendarClock className="size-10 text-brand" aria-hidden />
        <h2 className="text-lg font-extrabold">Belum ada jadwal minggu {minggu}</h2>
        <p className="max-w-lg text-sm text-muted">
          LactIQ menyusun kampanye per jalur (sterilizer → aseptic tank → filler) dari target SKU, jadwal truk, dan aturan mesin. Hasilnya usulan; jadwal baru
          berlaku setelah disetujui.
        </p>
        <Button icon={Sparkles} disabled={busy !== null} onClick={solve}>
          {busy === 'susun' ? `Menghitung… (maks. ±${maxSeconds} detik)` : 'Susun jadwal'}
        </Button>
      </Card>
    )

  const m = s.metrik
  const split = blockDays * 24
  const [from, to] = blok === '1' ? [0, split] : [split, 168]
  const now = hourOf(s, clock)
  const target = s.sku.reduce((a, x) => a + x.target, 0)
  const scheduled = s.sku.reduce((a, x) => a + x.terjadwal, 0)
  const both = bundle?.usulan && bundle?.berlaku

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {both ? (
          <Segmented
            label="Versi jadwal"
            value={show}
            onChange={setPick}
            options={[
              { value: 'usulan', label: `Usulan V${bundle.usulan!.id}`, icon: Sparkles },
              { value: 'berlaku', label: `Berlaku V${bundle.berlaku!.id}`, icon: CircleCheck },
            ]}
          />
        ) : (
          <Pill tone={s.status === 'berlaku' ? 'ok' : 'warn'}>{s.status === 'berlaku' ? `V${s.id} berlaku` : `V${s.id} menunggu persetujuan`}</Pill>
        )}
        <span className="text-xs text-muted">
          Penjadwal {SOLVER[m.status_solver] ?? m.status_solver}
          {m.detik ? ` · ${num(m.detik)} detik` : ''}
          {m.cakupan_greedy !== null && m.cakupan_greedy !== undefined ? ` · awal ${pct1(m.cakupan_greedy)} → ${pct1(m.cakupan_pack)}` : ''}
          {m.batas_atas !== null && m.batas_atas !== undefined ? ` · batas atas ${pct1(m.batas_atas)}` : ''}
        </span>
        <Button size="sm" variant="secondary" icon={RefreshCw} className="ml-auto" disabled={busy !== null} onClick={solve}>
          {busy === 'susun' ? `Menghitung… (±${maxSeconds} dtk)` : 'Susun ulang'}
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi
          icon={Package}
          label="Pack terjadwal"
          value={pct1(m.cakupan_pack)}
          sub={`${num(scheduled)} dari ${num(target)} pack`}
          tone={m.cakupan_pack >= 0.995 ? 'ok' : 'warn'}
        />
        <Kpi icon={Droplets} label="Kampanye" value={`${m.kampanye}`} sub={`= ${m.kampanye} kali CIP sterilizer & aseptic tank`} tone="idle" />
        <Kpi
          icon={Milk}
          label="Susu"
          value={m.susu_sisa_min_l === null || m.susu_sisa_min_l === undefined ? '—' : m.susu_sisa_min_l >= 0 ? 'Cukup' : 'Kurang'}
          sub={`${m.susu_sisa_min_l !== null && m.susu_sisa_min_l !== undefined ? `Stok terendah ${liters(m.susu_sisa_min_l)}` : 'Tanpa cek susu'}${m.susu_buang_l > 0 ? ` · terbuang ${liters(m.susu_buang_l)}` : ''}`}
          tone={m.susu_sisa_min_l !== null && m.susu_sisa_min_l !== undefined && m.susu_sisa_min_l < 0 ? 'danger' : 'ok'}
        />
        <Kpi icon={Hourglass} label="Ganti produk" value={`${num(m.ganti_jam)} jam`} sub={`Filler jalan ${num(m.filler_jalan_jam)} jam minggu ini`} />
      </div>

      <Card>
        <CardTitle
          icon={mode === 'lihat' ? GanttChartSquare : PencilRuler}
          title={mode === 'lihat' ? 'Kampanye per jalur' : 'Atur kampanye (seret)'}
          sub={
            mode === 'lihat'
              ? 'Satu blok = satu rasa. Full Cream bisa disambung Cokelat/Stroberi tanpa CIP; CIP hanya di akhir kampanye (maks 12 jam). Di filler: langkah awal, isi SKU, ganti produk.'
              : 'Geser kampanye ke jam lain di jalurnya. Setiap perubahan langsung diperiksa aturan; hasilnya draf sampai diusulkan.'
          }
          right={
            <div className="flex flex-wrap gap-2">
              <Segmented
                label="Blok"
                value={blok}
                onChange={setBlok}
                options={[
                  { value: '1', label: `Blok 1 · ${blockDays} hari` },
                  { value: '2', label: `Blok 2 · ${7 - blockDays} hari` },
                ]}
              />
              <Segmented
                label="Tampilan"
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'lihat', label: 'Lihat', icon: CalendarRange },
                  { value: 'atur', label: 'Atur (seret)', icon: PencilRuler },
                ]}
              />
            </div>
          }
        />
        <p className="mb-3 text-xs font-bold text-muted">
          {clockAt(s, from, true)} – {clockAt(s, to, true)}
        </p>
        {mode === 'lihat' ? (
          <>
            <Gantt
              groups={toGantt(s, shortSku)}
              start={from}
              end={to}
              step={6}
              axisLabel={(h) => clockAt(s, h)}
              now={now >= from && now <= to ? now : undefined}
              minWidth={(to - from) * 18}
              rowHeight={26}
            />
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] font-semibold text-muted">
              {Object.entries(s.nama_cairan).map(([id, name]) => (
                <li key={id} className="flex items-center gap-1.5">
                  <span className="size-3 rounded" style={{ background: liquidColor(id) }} />
                  {name}
                </li>
              ))}
              <li className="flex items-center gap-1.5">
                <span className="size-3 rounded bg-idle" />
                CIP
              </li>
              <li className="flex items-center gap-1.5">
                <span className="size-3 rounded bg-[repeating-linear-gradient(135deg,#CBD5E1_0_3px,#E2E8F0_3px_6px)]" />
                Langkah awal / ganti produk
              </li>
            </ul>
          </>
        ) : (
          <CampaignBoard key={s.id} s={s} from={from} to={to} onSaved={() => setPick('usulan')} />
        )}
      </Card>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <MilkCard s={s} now={now} />
        <SkuCard s={s} />
      </div>

      {s.catatan.length > 0 && (
        <Card>
          <CardTitle icon={Info} title="Catatan penjadwal" />
          <ul className="flex list-disc flex-col gap-1 pl-5 text-[13px]">
            {s.catatan.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </Card>
      )}

      {s.status === 'usulan' && (
        <div className="sticky bottom-24 z-30 lg:bottom-6 [&>div]:shadow-pop">
          <Banner
            tone={s.basi ? 'danger' : 'brand'}
            icon={Sparkles}
            title={`Usulan V${s.id} · ${pct1(m.cakupan_pack)} pack terjadwal · ${m.kampanye} kampanye`}
            actions={
              <Button icon={CircleCheck} disabled={busy !== null || s.basi} onClick={() => approve(s.id)}>
                {busy === 'setujui' ? 'Menyimpan…' : 'Setujui jadwal'}
              </Button>
            }
          >
            {s.basi
              ? 'Jadwal berlaku sudah berganti sejak usulan ini dibuat. Susun ulang dulu.'
              : 'Berlaku setelah disetujui. Jadwal yang sedang berjalan tidak berubah sebelum itu.'}
          </Banner>
        </div>
      )}
    </>
  )
}

export function BlokPage() {
  const data = useLoaderData() as JadwalData
  const navigate = useNavigate()
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Jadwal blok"
        sub={`Minggu ${data.minggu} · ${weekRange(data.minggu)} 2026 · kampanye per jalur dari plan mingguan, jadwal truk, dan master mesin`}
        actions={
          <Segmented
            label="Minggu"
            value={String(data.minggu)}
            onChange={(w) => navigate(`/rencana?minggu=${w}`)}
            options={WEEKS.map((w) => ({ value: w, label: `Minggu ${w}` }))}
          />
        }
      />
      {data.error && (
        <Banner tone="danger" icon={ServerCrash} title="Jadwal belum termuat dari server">
          {data.error}
        </Banner>
      )}
      <WeekSchedule key={data.minggu} data={data} />
    </div>
  )
}
