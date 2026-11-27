import { useState } from 'react'
import { useLoaderData } from 'react-router'
import { ServerCrash, ShieldCheck, Table2, Workflow } from 'lucide-react'
import { Banner, Button, Card, Pill, Segmented } from '@/components/ui/primitives'
import { PageHeader } from '@/components/ui/PageHeader'
import { api, errorText } from '@/lib/api'
import { cn } from '@/lib/cn'
import { num } from '@/lib/format'
import { FAMILY_LABEL, FLOW_TYPES } from '@/mocks/assets'
import { usePlantConfig } from '@/stores/plantConfig'
import { useToast } from '@/stores/toast'
import { useProduction } from '@/stores/production'
import type { PlantData } from '@/features/pengaturan/loaders'
import { CATALOG, NUM_FIELDS, numFieldsFor, type EquipData, type EquipKind, type GroupData, type NumKey, type PipeData } from './editor/catalog'
import { toConfig } from './editor/initial'
import { Inspector } from './editor/Inspector'
import { PlantEditor } from './editor/PlantEditor'

const COLS: NumKey[] = [
  'capacity_l',
  'process_speed_lph',
  'speed_packph',
  'input_flow_lph',
  'output_flow_lph',
  'holding_time_limit_hours',
  'cip_duration_minutes',
]

function useAssetRows() {
  const nodes = usePlantConfig((s) => s.nodes)
  const specs = usePlantConfig((s) => s.specs)
  const groupName = Object.fromEntries(nodes.filter((n) => n.type === 'egroup').map((g) => [g.id, (g.data as GroupData).label]))
  const rows = nodes
    .filter((n) => n.type === 'equip')
    .map((n) => {
      const d = n.data as EquipData
      return { id: n.id, label: d.label, kind: d.kind as EquipKind, group: n.parentId ? groupName[n.parentId] : undefined }
    })
  return { rows, specs }
}

function AssetTable() {
  const { rows, specs } = useAssetRows()
  const edges = usePlantConfig((s) => s.edges)
  const downtimes = useProduction((s) => s.downtimes)
  const pipeDown = useProduction((s) => s.pipeDown)
  return (
    <div className="flex flex-col gap-5">
      <Card>
        <h2 className="mb-1 font-extrabold">Mesin & tangki ({rows.length})</h2>
        <p className="mb-3 text-xs text-muted">
          Angka dari master final mitra; ubahan di kanvas tersimpan ke server. “Belum diisi” = aset baru yang parameternya belum diisi. “—” = tidak berlaku
          untuk jenis aset ini. Geser tabel ke samping di layar kecil.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] border-separate border-spacing-y-1.5 text-left text-[13px]">
            <thead className="text-xs text-muted">
              <tr>
                <th className="px-3 py-1 font-bold">Kode</th>
                <th className="px-3 py-1 font-bold">Jenis</th>
                <th className="px-3 py-1 font-bold">Grup</th>
                <th className="px-3 py-1 font-bold">Status</th>
                <th className="px-3 py-1 font-bold">Bisa memproses</th>
                {COLS.map((k) => (
                  <th key={k} className="px-3 py-1 font-bold whitespace-nowrap">
                    {NUM_FIELDS[k].label} <span className="font-medium">({NUM_FIELDS[k].unit})</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const spec = specs[r.id]
                const applies = numFieldsFor(r.kind)
                const down = downtimes[r.id]
                return (
                  <tr key={r.id} className="bg-bg [&>td]:px-3 [&>td]:py-2 [&>td:first-child]:rounded-l-xl [&>td:last-child]:rounded-r-xl">
                    <td className="font-extrabold">{r.label}</td>
                    <td className="whitespace-nowrap">{CATALOG[r.kind].label}</td>
                    <td className="whitespace-nowrap">{r.group ?? '—'}</td>
                    <td className="whitespace-nowrap">
                      {r.kind === 'header' ? '—' : down ? <Pill tone="danger">Berhenti · {down.reason}</Pill> : <Pill tone="ok">Jalan</Pill>}
                    </td>
                    <td className="whitespace-nowrap">
                      {spec?.compatible_product_family.length ? spec.compatible_product_family.map((f) => FAMILY_LABEL[f]).join(', ') : 'Semua'}
                    </td>
                    {COLS.map((k) => (
                      <td key={k} className={cn('whitespace-nowrap', applies.includes(k) && (spec?.[k] ?? null) === null && 'text-warn')}>
                        {!applies.includes(k) ? '—' : (spec?.[k] ?? null) === null ? 'Belum diisi' : num(spec![k]!)}
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>
      <Card>
        <h2 className="mb-3 font-extrabold">Pipa ({edges.length})</h2>
        <ul className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
          {edges.map((e) => {
            const d = e.data as PipeData
            return (
              <li key={e.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-bg px-3 py-2 text-xs font-bold">
                {e.source} → {e.target}
                <Pill tone="brand" className="ml-auto">
                  {FLOW_TYPES[d.flow_type]}
                </Pill>
                <span className={cn(d.max_flow_lph === null ? 'text-warn' : 'text-muted')}>
                  {d.max_flow_lph === null ? 'aliran maks. belum diisi' : `${num(d.max_flow_lph)} L/jam`}
                </span>
                {pipeDown[e.id] && <Pill tone="danger">Berhenti</Pill>}
              </li>
            )
          })}
        </ul>
      </Card>
    </div>
  )
}

export function DataPabrikPage() {
  const { error } = useLoaderData() as PlantData
  const [view, setView] = useState<'kanvas' | 'tabel'>('kanvas')
  const [busy, setBusy] = useState(false)
  const checkRoutes = usePlantConfig((s) => s.checkRoutes)
  const base = usePlantConfig((s) => s.base)
  const load = usePlantConfig((s) => s.load)
  const push = useToast((s) => s.push)

  const save = async () => {
    const loose = checkRoutes()
    if (loose.length) return push(`Belum bisa disimpan: ${loose.length} mesin belum tersambung (${loose.join(', ')}).`, 'danger')
    if (!base) return
    setBusy(true)
    try {
      const { data, error } = await api.PUT('/api/plant-config', { body: toConfig(usePlantConfig.getState(), base) })
      if (!data) return push(`Belum tersimpan: ${errorText(error)}`, 'danger')
      load(data, true)
      push('Mesin & pipa tersimpan. Dipakai di susun jadwal berikutnya.')
    } catch {
      push(`Belum tersimpan: ${errorText(null)}`, 'danger')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Mesin & pipa"
        sub="Susun mesin dan pipa dengan seret dan lepas, lalu atur parameternya (kapasitas, aliran, CIP, produk). Angka awal dari master final mitra."
        actions={
          <>
            <Segmented
              label="Tampilan"
              value={view}
              onChange={setView}
              options={[
                { value: 'kanvas', label: 'Kanvas', icon: Workflow },
                { value: 'tabel', label: 'Tabel', icon: Table2 },
              ]}
            />
            <Button icon={ShieldCheck} disabled={!base || busy} onClick={save}>
              Validasi & simpan
            </Button>
          </>
        }
      />
      {error && (
        <Banner tone="danger" icon={ServerCrash} title="Master mesin belum termuat dari server">
          {error}. Yang tampil susunan bawaan tanpa angka dan belum bisa disimpan.
        </Banner>
      )}
      {view === 'kanvas' ? (
        <div className="grid gap-5 xl:grid-cols-[1fr_380px] xl:items-start">
          <Card className="min-w-0">
            <PlantEditor />
          </Card>
          <div className="xl:sticky xl:top-24 xl:max-h-[calc(100dvh-7rem)] xl:overflow-y-auto xl:rounded-card">
            <Inspector />
          </div>
        </div>
      ) : (
        <AssetTable />
      )}
    </div>
  )
}
