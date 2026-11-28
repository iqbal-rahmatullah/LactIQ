import { useState } from 'react'
import { useLoaderData, useRevalidator } from 'react-router'
import { Pencil, Plus, Save, TriangleAlert, Truck as TruckIcon } from 'lucide-react'
import { Button, Card, CardTitle, MachineImg, Segmented } from '@/components/ui/primitives'
import { PageHeader } from '@/components/ui/PageHeader'
import { api, errorText } from '@/lib/api'
import { useToast } from '@/stores/toast'
import type { TankerData } from './loaders'

const FARMS = ['FARM-01', 'FARM-02', 'FARM-03'] as const
type Farm = (typeof FARMS)[number]
const input = 'w-full rounded-xl bg-white px-3 py-2 text-sm font-bold ring-1 ring-line outline-none focus:ring-2 focus:ring-brand'

export function TrukPage() {
  const { tankers, error } = useLoaderData() as TankerData
  const { revalidate } = useRevalidator()
  const push = useToast((s) => s.push)
  const [farm, setFarm] = useState<Farm>('FARM-01')
  const [edit, setEdit] = useState<{ id: string; plate: string } | null>(null)
  const [draft, setDraft] = useState({ tanker_id: '', plate_no: '' })
  const rows = tankers.filter((t) => t.farm_id === farm)

  const done = async (res: { error?: unknown } | null, ok: string) => {
    if (!res || res.error) return push(errorText(res?.error), 'danger')
    push(ok, 'ok')
    void revalidate()
  }
  const add = async () => {
    const res = await api.POST('/api/tankers', { body: { ...draft, farm_id: farm } }).catch(() => null)
    await done(res, `${draft.tanker_id} ditambahkan ke ${farm}.`)
    if (res && !res.error) setDraft({ tanker_id: '', plate_no: '' })
  }
  const save = async () => {
    if (!edit) return
    const res = await api.PATCH('/api/tankers/{tanker_id}', { params: { path: { tanker_id: edit.id } }, body: { plate_no: edit.plate } }).catch(() => null)
    await done(res, `Plat ${edit.id} diperbarui.`)
    if (res && !res.error) setEdit(null)
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Master truk" sub="Truk tangki tiap farm (tanker dan plat). Tanpa berat: volume susu selalu dari timbang masuk − timbang keluar." />
      {error && (
        <Card className="flex items-start gap-3 bg-danger-soft text-danger">
          <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
          <p className="text-sm font-semibold">Master truk belum bisa dimuat: {error}.</p>
        </Card>
      )}
      <Card>
        <CardTitle
          icon={TruckIcon}
          title={`Truk tangki ${farm}`}
          sub={`${rows.length} tanker`}
          right={
            <div className="max-w-full overflow-x-auto">
              <Segmented
                label="Pilih farm"
                value={farm}
                onChange={setFarm}
                options={FARMS.map((f) => ({ value: f, label: `${f} · ${tankers.filter((t) => t.farm_id === f).length}` }))}
              />
            </div>
          }
        />
        <div className="mb-4 flex flex-wrap items-end gap-2 rounded-2xl bg-bg p-3">
          <label className="min-w-[9rem] flex-1">
            <span className="text-[11px] font-bold text-muted uppercase">ID tanker</span>
            <input className={input} placeholder="TNK-073" value={draft.tanker_id} onChange={(e) => setDraft({ ...draft, tanker_id: e.target.value })} />
          </label>
          <label className="min-w-[9rem] flex-1">
            <span className="text-[11px] font-bold text-muted uppercase">Plat</span>
            <input className={input} placeholder="N 1234 AB" value={draft.plate_no} onChange={(e) => setDraft({ ...draft, plate_no: e.target.value })} />
          </label>
          <Button icon={Plus} disabled={!draft.tanker_id || !draft.plate_no} onClick={add}>
            Tambah ke {farm}
          </Button>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((t) => (
            <li key={t.tanker_id} className="flex items-center gap-3 rounded-2xl bg-bg p-3">
              <MachineImg file="truk.png" alt="" className="h-8 w-16 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-extrabold">{t.tanker_id}</span>
                {edit?.id === t.tanker_id ? (
                  <input
                    className={input}
                    aria-label={`Plat ${t.tanker_id}`}
                    value={edit.plate}
                    onChange={(e) => setEdit({ ...edit, plate: e.target.value })}
                  />
                ) : (
                  <span className="text-xs text-muted">{t.plate_no}</span>
                )}
              </span>
              {edit?.id === t.tanker_id ? (
                <Button size="sm" icon={Save} disabled={!edit.plate} onClick={save}>
                  Simpan
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="secondary"
                  icon={Pencil}
                  onClick={() => setEdit({ id: t.tanker_id, plate: t.plate_no })}
                  aria-label={`Ubah plat ${t.tanker_id}`}
                >
                  Ubah
                </Button>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
