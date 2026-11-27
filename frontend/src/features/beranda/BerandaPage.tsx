import { useLoaderData } from 'react-router'
import { ArrowRight, Factory, Hourglass, Milk, Package, Repeat, ServerCrash, Target, Timer, Truck, Upload, type LucideIcon } from 'lucide-react'
import { Banner, ButtonLink, Card, CardTitle, Kpi, Pill, Progress } from '@/components/ui/primitives'
import { PageHeader } from '@/components/ui/PageHeader'
import { TruckStatusPill } from '@/features/penerimaan/truckStatus'
import { CIP_COLOR, liquidColor, liters } from '@/features/rencana/schedule'
import type { Schedule, Trip } from '@/lib/api'
import { jamWib, num, pct1 } from '@/lib/format'
import { weekRange } from '@/lib/weeks'
import { clockLabel, useClock } from '@/stores/clock'
import type { BerandaData } from './loaders'

const HOUR = 3_600_000
const ARRIVED: Trip['status'][] = ['datang', 'lab', 'bongkar', 'selesai']

/** Keadaan satu jalur pada jam `t`: kampanye berjalan, CIP, atau kosong, plus kampanye berikutnya. */
function pathNow(s: Schedule, path: string, t: number) {
  const camps = s.kampanye.filter((c) => c.path_id === path)
  const cur = camps.find((c) => Date.parse(c.mulai) <= t && t < Date.parse(c.selesai))
  const cip = camps.find((c) => Date.parse(c.selesai) <= t && t < Date.parse(c.cip_selesai))
  const next = camps.find((c) => Date.parse(c.mulai) > t)
  return { cur, cip, next }
}

function PathRow({ s, path, t, day0 }: { s: Schedule; path: Schedule['jalur'][number]; t: number; day0: number }) {
  const { cur, cip, next } = pathNow(s, path.path_id, t)
  const name = (c: { cairan: string }) => s.nama_cairan[c.cairan] ?? c.cairan
  const filling = cur?.slots.filter((x) => x.jenis === 'isi' && Date.parse(x.mulai) <= t && t < Date.parse(x.selesai)) ?? []
  const changing = cur?.slots.find((x) => x.jenis !== 'isi' && Date.parse(x.mulai) <= t && t < Date.parse(x.selesai))
  const [tone, label] = cur
    ? filling.length
      ? (['ok', 'Jalan'] as const)
      : (['warn', changing?.jenis === 'ganti' ? 'Ganti produk' : 'Langkah awal'] as const)
    : cip
      ? (['idle', 'CIP'] as const)
      : (['idle', 'Kosong'] as const)
  const raw = (iso: string) => ((Date.parse(iso) - day0) / (24 * HOUR)) * 100
  const x = (iso: string) => Math.min(100, Math.max(0, raw(iso)))
  const blocks = s.kampanye
    .filter((c) => c.path_id === path.path_id && Date.parse(c.cip_selesai) > day0 && Date.parse(c.mulai) < day0 + 24 * HOUR)
    .flatMap((c) => [
      {
        key: c.kode,
        a: x(c.mulai),
        b: x(c.selesai),
        color: liquidColor(c.cairan),
        // kampanye yang terpotong di tepi linimasa tidak diberi label supaya tidak terpotong
        label: raw(c.mulai) >= 0 && raw(c.selesai) <= 100 ? `${c.kode.split('-')[1]} · ${name(c)}` : '',
      },
      { key: `${c.kode}-cip`, a: x(c.selesai), b: x(c.cip_selesai), color: CIP_COLOR, label: 'CIP' },
    ])
  return (
    <li className="grid gap-2 border-b border-line py-3 last:border-0 sm:grid-cols-[8.5rem_1fr] sm:gap-4">
      <div>
        <div className="text-sm font-extrabold">{path.path_id}</div>
        <div className="text-[11px] leading-snug text-muted">
          {path.sterilizer} → {path.aseptic_tank}
          <br />
          {path.fillers.join(' · ')}
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex flex-wrap items-start gap-2">
          <Pill tone={tone}>{label}</Pill>
          <span className="min-w-0 flex-1 text-[13px]">
            {cur ? (
              <>
                <b>{name(cur)}</b> {filling.map((f) => `· ${f.filler} ${f.sku_id}`).join(' ')} · selesai {jamWib(cur.selesai)}
              </>
            ) : cip ? (
              <b>CIP sterilizer & aseptic tank sampai {jamWib(cip.cip_selesai)}</b>
            ) : (
              <b>Tidak ada kampanye berjalan</b>
            )}
            <span className="block text-xs text-muted">
              {next ? `Berikutnya ${jamWib(next.mulai)}: ${next.kode} ${name(next)}` : 'Tidak ada kampanye lagi minggu ini'}
            </span>
          </span>
        </div>
        <div className="relative h-6 overflow-hidden rounded-md bg-idle-soft" aria-hidden>
          {blocks.map((b) => (
            <span
              key={b.key}
              className="absolute inset-y-0 flex items-center justify-center overflow-hidden px-1 text-[10px] font-bold whitespace-nowrap text-white"
              style={{ left: `${b.a}%`, width: `${Math.max(0.4, b.b - b.a)}%`, background: b.color }}
              title={b.label}
            >
              {b.b - b.a > 9 ? b.label : ''}
            </span>
          ))}
          <span className="absolute inset-y-0 z-10 w-0.5 bg-danger" style={{ left: `${x(new Date(t).toISOString())}%` }} />
        </div>
      </div>
    </li>
  )
}

function Attention({ icon: Icon, title, text, to, link }: { icon: LucideIcon; title: string; text: string; to: string; link: string }) {
  return (
    <li className="flex gap-3 rounded-2xl bg-bg p-3.5">
      <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-warn-soft text-warn">
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 text-[13px]">
        <b className="block">{title}</b>
        <span className="text-xs text-muted">{text}</span>
        <span className="mt-1 block">
          <ButtonLink to={to} size="sm" variant="ghost" icon={ArrowRight} className="-ml-3 h-7">
            {link}
          </ButtonLink>
        </span>
      </span>
    </li>
  )
}

export function BerandaPage() {
  const { minggu, schedule: s, targets, cek, nextReady, trips, error } = useLoaderData() as BerandaData
  const clock = useClock((st) => st.iso)
  const t = Date.parse(clock)
  const target = targets.reduce((a, x) => a + x.final_packs, 0)
  const short = s?.sku.filter((x) => x.terjadwal < x.target) ?? []
  const sisa = short.reduce((a, x) => a + x.target - x.terjadwal, 0)
  const cover = s
    ? s.sku.reduce((a, x) => a + x.terjadwal, 0) /
      Math.max(
        1,
        s.sku.reduce((a, x) => a + x.target, 0),
      )
    : null
  const arrived = trips.filter((x) => ARRIVED.includes(x.status))
  const unloaded = trips.reduce((a, x) => a + (x.received_volume_l ?? 0), 0)
  const late = trips.filter((x) => x.status === 'telat')
  const lateMin = (x: Trip) => (x.tiba.jam ? Math.round((Date.parse(x.tiba.jam) - Date.parse(x.eta_delivery_note)) / 60_000) : 0)
  const day0 = s ? Date.parse(s.mulai) + Math.floor((t - Date.parse(s.mulai)) / (24 * HOUR)) * 24 * HOUR : t
  const shown = [...arrived.slice(-4), ...trips.filter((x) => !ARRIVED.includes(x.status) && x.status !== 'ditolak' && x.status !== 'tidak_datang').slice(0, 2)]
  const nextStart = s ? Date.parse(s.selesai) : 0
  const attention: Parameters<typeof Attention>[0][] = [
    ...late.slice(0, 2).map((x) => ({
      icon: Timer,
      title: `Truk ${x.delivery_id} diperkirakan telat ${lateMin(x)} menit`,
      text: `Perkiraan tiba ${x.tiba.jam ? jamWib(x.tiba.jam) : '—'} (surat jalan ${jamWib(x.eta_delivery_note)}).`,
      to: '/penerimaan',
      link: 'Penerimaan',
    })),
    ...(cek && !cek.cukup
      ? [
          {
            icon: Milk,
            title: `Susu minggu ini kurang ${liters(-cek.selisih_l)}`,
            text: 'Pilih mundurkan, kurangi target, atau tambah truk.',
            to: '/rencana/kecukupan-susu',
            link: 'Kecukupan susu',
          },
        ]
      : []),
    ...(short.length
      ? [
          {
            icon: Package,
            title: `${short.length} SKU belum tertutup penuh minggu ini`,
            text: `Sisa ${num(sisa)} pack. Terbesar ${short[0].sku_id}, ${num(short[0].target - short[0].terjadwal)} pack.`,
            to: '/rencana',
            link: 'Jadwal blok',
          },
        ]
      : []),
    ...(!s
      ? [{ icon: Factory, title: 'Belum ada jadwal berlaku minggu ini', text: 'Susun dan setujui jadwal kampanye dulu.', to: '/rencana', link: 'Jadwal blok' }]
      : []),
    ...(!nextReady && (!s || nextStart - t < 3 * 24 * HOUR)
      ? [
          {
            icon: Upload,
            title: `Target minggu ${weekRange(minggu + 1)} belum diunggah`,
            text: 'Unggah paling lambat H-3 supaya jadwal minggu depan bisa disusun.',
            to: `/rencana/plan?minggu=${minggu + 1}`,
            link: 'Plan mingguan',
          },
        ]
      : []),
  ]

  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      <PageHeader title="Beranda" sub={`Kondisi hari ini & minggu ini · Minggu ke-${minggu} November (${weekRange(minggu)} 2026) · ${clockLabel(clock)}`} />
      {error && (
        <Banner tone="danger" icon={ServerCrash} title="Sebagian data belum termuat dari server">
          {error}
        </Banner>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <Kpi
          icon={Target}
          label="Target minggu ini"
          value={target ? `${num(target)} pack` : 'Belum diunggah'}
          sub={cover === null ? 'Belum ada jadwal berlaku' : `Jadwal LactIQ menutup ${pct1(cover)} · sisa ${num(sisa)} pack dibawa ke minggu depan`}
          tone="ok"
        />
        <Kpi
          icon={Milk}
          label="Susu minggu ini"
          value={cek ? (cek.cukup ? 'Cukup' : 'Kurang') : '—'}
          sub={
            cek
              ? `${cek.cukup ? 'Lebih' : 'Kurang'} ${liters(Math.abs(cek.selisih_l))} dari kebutuhan susu segar (tersedia ${liters(cek.tersedia_l)}, butuh ${liters(cek.kebutuhan_susu_l)})`
              : 'Target minggu ini belum diunggah'
          }
          tone={cek && !cek.cukup ? 'danger' : 'brand'}
        />
        <Kpi
          icon={Truck}
          label="Truk hari ini"
          value={`${arrived.length} dari ${trips.length} tiba`}
          sub={`${liters(unloaded)} sudah dibongkar${late.length ? ` · ${late.length} truk diperkirakan telat` : ''}`}
        />
        <Kpi
          icon={Repeat}
          label="Kampanye minggu ini"
          value={s ? `${s.metrik.kampanye} kampanye` : '—'}
          sub="Tiap kampanye ditutup CIP sterilizer & aseptic tank"
          tone="warn"
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <Card>
          <CardTitle
            icon={Factory}
            title={`Produksi sekarang · ${s?.jalur.length ?? 5} jalur`}
            sub={`Dari jadwal berlaku. Satu jalur = sterilizer → aseptic tank → filler. Garis merah = sekarang, ${jamWib(clock)}.`}
          />
          {s ? (
            <ul>
              {s.jalur.map((p) => (
                <PathRow key={p.path_id} s={s} path={p} t={t} day0={day0} />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Belum ada jadwal berlaku minggu ini.</p>
          )}
          {s && (
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] font-semibold text-muted">
              {Object.entries(s.nama_cairan).map(([id, nama]) => (
                <li key={id} className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-sm" style={{ background: liquidColor(id) }} />
                  {nama}
                </li>
              ))}
              <li className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-idle" />
                CIP
              </li>
            </ul>
          )}
        </Card>
        <Card className="flex h-fit flex-col gap-2">
          <CardTitle icon={Truck} title="Truk hari ini" sub={`${arrived.length} dari ${trips.length} truk sudah tiba`} />
          <ul className="flex flex-col gap-2">
            {shown.map((x) => (
              <li key={x.delivery_id} className="flex items-start gap-2.5 rounded-2xl bg-bg p-3">
                <Truck className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
                <span className="min-w-0 flex-1 text-[13px]">
                  <b className="block">
                    {x.delivery_id} · {x.farm_id} · {num(x.received_volume_l ?? x.planned_volume_l)} L
                  </b>
                  <span className="text-xs text-muted">
                    {x.tiba.jam ? `${x.tiba.asli ? 'Tiba' : 'Perkiraan tiba'} ${jamWib(x.tiba.jam)}` : `Surat jalan ${jamWib(x.eta_delivery_note)}`}
                    {x.lab_lolos.asli && x.lab_lolos.jam ? ` · lolos lab ${jamWib(x.lab_lolos.jam)}` : ''}
                    {x.timbang_keluar.asli && x.timbang_keluar.jam ? ` · selesai ${jamWib(x.timbang_keluar.jam)}` : ''}
                  </span>
                </span>
                <TruckStatusPill status={x.status} />
              </li>
            ))}
          </ul>
          <ButtonLink to="/penerimaan" size="sm" variant="secondary" icon={ArrowRight}>
            Semua truk di Penerimaan
          </ButtonLink>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <Card>
          <CardTitle icon={Package} title="Sisa dibawa ke minggu depan" sub="Target minggu ini yang belum masuk jadwal berlaku." />
          {s ? (
            short.length ? (
              <ul className="flex flex-col gap-3">
                {short.slice(0, 6).map((x) => (
                  <li key={x.sku_id} className="grid gap-1.5 sm:grid-cols-[minmax(0,13rem)_1fr_10rem] sm:items-center sm:gap-4">
                    <span className="min-w-0">
                      <b className="block text-sm">{x.sku_id}</b>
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
            ) : (
              <p className="text-sm text-muted">Semua SKU minggu ini sudah masuk jadwal.</p>
            )
          ) : (
            <p className="text-sm text-muted">Belum ada jadwal berlaku.</p>
          )}
          {s && short.length > 0 && (
            <p className="mt-3 text-xs text-muted">
              {s.sku.length - short.length} SKU lain sudah 100% terjadwal · total sisa {num(sisa)} pack ({pct1(sisa / Math.max(1, target))} dari {num(target)}).
            </p>
          )}
        </Card>
        <Card className="flex h-fit flex-col gap-2">
          <CardTitle icon={Hourglass} title="Perlu perhatian" sub="Dicek otomatis dari aturan, bukan tebakan." />
          {attention.length ? (
            <ul className="flex flex-col gap-2">
              {attention.map((a) => (
                <Attention key={a.title} {...a} />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Tidak ada yang perlu ditindaklanjuti sekarang.</p>
          )}
        </Card>
      </div>
    </div>
  )
}
