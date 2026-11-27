import { useState, type ReactNode } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, Check, Group, Link2, MousePointer2, Pencil, Plus, Split, Trash2, TriangleAlert, Ungroup, X } from 'lucide-react'
import type { Edge, Node } from '@xyflow/react'
import { useShallow } from 'zustand/react/shallow'
import { Button, Card, ChoiceChips, MachineImg, Pill } from '@/components/ui/primitives'
import { DownControl } from '@/features/produksi/DownControl'
import { cn } from '@/lib/cn'
import { FAMILIES, FAMILY_LABEL, FLOW_TYPES, PACK_SIZES, SKUS, type Family, type FlowType } from '@/mocks/assets'
import { usePlantConfig } from '@/stores/plantConfig'
import { useToast } from '@/stores/toast'
import {
  CATALOG,
  kindOfFlow,
  NUM_FIELDS,
  numFieldsFor,
  PIPE_LABEL,
  type EquipData,
  type EquipKind,
  type GroupData,
  type NumKey,
  type PipeData,
} from './catalog'

const FAMILY_COLOR: Record<Family, string> = { 'Raw Milk': '#94A3B8', UHT: '#2A78D6', ESL: '#0E7490', 'UHT Skim': '#1BAF7A' }
const NUM_INPUT =
  'w-full min-w-0 bg-transparent text-[15px] font-extrabold outline-none placeholder:text-sm placeholder:font-semibold placeholder:text-warn [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none'
const toNum = (v: string) => (v === '' ? null : Math.max(0, Number(v)))
const toggleIn = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

function Section({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-extrabold tracking-wide text-muted uppercase">{title}</h3>
        {right}
      </div>
      {children}
    </section>
  )
}

function NumBox({
  label,
  unit,
  help,
  value,
  onFocus,
  onChange,
}: {
  label: string
  unit: string
  help?: string
  value: number | null
  onFocus: () => void
  onChange: (v: number | null) => void
}) {
  return (
    <label
      className={cn(
        'flex flex-col gap-1 rounded-2xl bg-white p-3 ring-1 transition focus-within:ring-2 focus-within:ring-brand',
        value === null ? 'ring-warn-dot/60' : 'ring-line',
      )}
      title={help}
    >
      <span className="text-[11px] font-bold text-muted">{label}</span>
      <span className="flex items-baseline gap-1">
        <input
          type="number"
          inputMode="decimal"
          min={0}
          value={value ?? ''}
          placeholder="Belum diisi"
          onFocus={onFocus}
          onChange={(e) => onChange(toNum(e.target.value))}
          className={NUM_INPUT}
        />
        <span className="shrink-0 text-[11px] font-bold text-muted">{unit}</span>
      </span>
    </label>
  )
}

function Toggle({
  on,
  onClick,
  children,
  color,
  warn,
  title,
}: {
  on: boolean
  onClick: () => void
  children: ReactNode
  color?: string
  warn?: boolean
  title?: string
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      title={title}
      className={cn(
        'inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ring-1 transition',
        on ? 'bg-ink text-white ring-ink' : 'bg-white text-ink ring-line hover:ring-brand/40',
        warn && on && 'bg-warn-soft text-warn ring-warn-dot',
      )}
    >
      {color && <span className="size-2.5 rounded-full" style={{ background: color }} />}
      {children}
      {on && <Check className="size-3.5" aria-hidden />}
    </button>
  )
}

function NameInput({ value, onFocus, onChange, label }: { value: string; onFocus: () => void; onChange: (v: string) => void; label: string }) {
  return (
    <label className="group flex items-center gap-1.5 rounded-lg px-1 ring-1 ring-transparent transition focus-within:ring-brand hover:ring-line">
      <span className="sr-only">{label}</span>
      <input
        value={value}
        onFocus={onFocus}
        onChange={(e) => onChange(e.target.value)}
        className="w-full min-w-0 bg-transparent text-lg font-extrabold outline-none"
      />
      <Pencil className="size-3.5 shrink-0 text-muted group-hover:text-brand" aria-hidden />
    </label>
  )
}

const nodeName = (nodes: Node[], id: string) => {
  const n = nodes.find((x) => x.id === id)
  return n?.type === 'egroup' ? `Grup ${(n.data as GroupData).label}` : id
}

/** Daftar pipa masuk/keluar sebuah node (mesin, header, atau grup). */
function Connections({ id, edges, nodes }: { id: string; edges: Edge[]; nodes: Node[] }) {
  const inbound = edges.filter((e) => e.target === id)
  const outbound = edges.filter((e) => e.source === id)
  const select = usePlantConfig((s) => s.select)
  const row = (e: Edge, other: string, Icon: typeof Link2) => (
    <li key={e.id}>
      <button
        type="button"
        onClick={() => select(other)}
        className="flex w-full cursor-pointer items-center gap-2 rounded-xl bg-bg px-3 py-2 text-left text-xs font-bold hover:ring-1 hover:ring-brand/40"
      >
        <Icon className="size-3.5 shrink-0 text-brand" aria-hidden />
        {nodeName(nodes, other)}
        <Pill tone="brand" className="ml-auto">
          {FLOW_TYPES[(e.data as PipeData).flow_type]}
        </Pill>
      </button>
    </li>
  )
  if (!inbound.length && !outbound.length)
    return <p className="rounded-xl bg-warn-soft px-3 py-2 text-xs font-semibold text-warn">Belum tersambung. Tarik dari titik biru ke mesin lain.</p>
  return (
    <div className="flex flex-col gap-3">
      {inbound.length > 0 && (
        <Section title={`Masuk dari (${inbound.length})`}>
          <ul className="flex flex-col gap-1.5">{inbound.map((e) => row(e, e.source, ArrowDownToLine))}</ul>
        </Section>
      )}
      {outbound.length > 0 && (
        <Section title={`Keluar ke (${outbound.length})`}>
          <ul className="flex flex-col gap-1.5">{outbound.map((e) => row(e, e.target, ArrowUpFromLine))}</ul>
        </Section>
      )}
    </div>
  )
}

function AssetForm({ id, kind }: { id: string; kind: EquipKind }) {
  const spec = usePlantConfig((s) => s.specs[id])
  const edges = usePlantConfig((s) => s.edges)
  const atIds = usePlantConfig((s) =>
    s.nodes
      .filter((n) => (n.data as EquipData | undefined)?.kind === 'aseptic')
      .map((n) => n.id)
      .join(','),
  )
  const updateSpec = usePlantConfig((s) => s.updateSpec)
  const snapshot = usePlantConfig((s) => s.snapshot)
  if (!spec) return null
  const fields = numFieldsFor(kind)
  const filled = fields.filter((k) => (spec[k] ?? null) !== null).length
  const edit = (patch: Parameters<typeof updateSpec>[1]) => {
    snapshot()
    updateSpec(id, patch)
  }
  const families = spec.compatible_product_family
  const at = spec.source_aseptic_tank_id
  const atLinked = !at || edges.some((e) => (e.source === at && e.target === id) || (e.source === id && e.target === at))

  return (
    <div className="flex flex-col gap-5">
      {kind !== 'header' && (
        <Section title="Bisa memproses">
          <div className="flex flex-wrap gap-1.5">
            {FAMILIES.map((f) => (
              <Toggle key={f} on={families.includes(f)} color={FAMILY_COLOR[f]} onClick={() => edit({ compatible_product_family: toggleIn(families, f) })}>
                {FAMILY_LABEL[f]}
              </Toggle>
            ))}
          </div>
          <p className="text-[11px] text-muted">
            {families.length ? 'Produk lain tidak akan dijadwalkan lewat aset ini.' : 'Kosong = tidak dibatasi (semua produk boleh lewat).'}
          </p>
        </Section>
      )}

      <Section
        title={kind === 'header' ? 'Batas header' : 'Kapasitas & waktu'}
        right={
          <Pill tone={filled === fields.length ? 'ok' : 'warn'}>
            {filled}/{fields.length} terisi
          </Pill>
        }
      >
        <div className="grid grid-cols-2 gap-2">
          {fields.map((k: NumKey) => (
            <NumBox key={k} {...NUM_FIELDS[k]} value={spec[k] ?? null} onFocus={snapshot} onChange={(v) => updateSpec(id, { [k]: v })} />
          ))}
        </div>
        {filled < fields.length && <p className="text-[11px] text-muted">Parameter yang wajib untuk jenis aset ini harus terisi sebelum disimpan.</p>}
      </Section>

      {kind === 'filler' && (
        <>
          <Section title="Produk yang boleh diisi">
            {(['ESL', 'UHT', 'UHT Skim'] as const).map((fam) => (
              <div key={fam} className="flex flex-wrap items-center gap-1.5">
                <span className="w-16 text-[11px] font-bold text-muted">{FAMILY_LABEL[fam]}</span>
                {SKUS.filter((s) => s.family === fam).map((s) => {
                  const off = families.length > 0 && !families.includes(fam)
                  return (
                    <Toggle
                      key={s.id}
                      on={spec.allowed_sku_ids?.includes(s.id) ?? false}
                      color={s.color}
                      warn={off}
                      title={off ? `Lini ini belum ditandai bisa memproses ${fam}` : s.name}
                      onClick={() => edit({ allowed_sku_ids: toggleIn(spec.allowed_sku_ids ?? [], s.id) })}
                    >
                      {s.flavour}
                    </Toggle>
                  )
                })}
              </div>
            ))}
          </Section>

          <Section title="Ukuran kemasan">
            <div className="flex flex-wrap items-end gap-2">
              {PACK_SIZES.map((p) => {
                const on = spec.pack_size_codes?.includes(p.code) ?? false
                return (
                  <button
                    key={p.code}
                    type="button"
                    aria-pressed={on}
                    onClick={() => edit({ pack_size_codes: toggleIn(spec.pack_size_codes ?? [], p.code) })}
                    className={cn(
                      'flex w-14 cursor-pointer flex-col items-center gap-1 rounded-xl p-1.5 ring-1 transition',
                      on ? 'bg-brand-soft ring-brand' : 'bg-white ring-line hover:ring-brand/40',
                    )}
                    title={p.code}
                  >
                    <span
                      className={cn('relative w-7 rounded-t-[3px] rounded-b-md border-2', on ? 'border-brand bg-white' : 'border-slate-300 bg-bg')}
                      style={{ height: 14 + (p.ml / 1000) * 30 }}
                    >
                      <span className={cn('absolute inset-x-0 bottom-0 h-1/2 rounded-b-[4px]', on ? 'bg-brand/70' : 'bg-slate-300/60')} />
                    </span>
                    <span className="text-[10px] font-extrabold whitespace-nowrap">{p.label}</span>
                  </button>
                )
              })}
            </div>
          </Section>

          <Section title="Ambil produk dari aseptic tank">
            <div className="flex flex-wrap gap-1.5">
              {atIds
                .split(',')
                .filter(Boolean)
                .map((a) => (
                  <Toggle key={a} on={at === a} onClick={() => edit({ source_aseptic_tank_id: at === a ? undefined : a })}>
                    {a}
                  </Toggle>
                ))}
            </div>
            {!atLinked && (
              <p className="flex items-center gap-1.5 rounded-xl bg-warn-soft px-3 py-2 text-[11px] font-semibold text-warn">
                <TriangleAlert className="size-3.5 shrink-0" aria-hidden /> Belum ada pipa dari {at} ke {id}. Sambungkan di kanvas.
              </p>
            )}
            <p className="text-[11px] text-muted">Filling line yang berbagi aseptic tank harus mengisi produk yang sama pada waktu yang sama.</p>
          </Section>
        </>
      )}
    </div>
  )
}

function Tips() {
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <MousePointer2 className="size-5 text-brand" aria-hidden />
        <h2 className="font-extrabold">Cara mengubah data pabrik</h2>
      </div>
      <ol className="list-decimal space-y-2 pl-5 text-[13px] leading-relaxed">
        <li>
          <b>Tambah mesin atau header:</b> seret dari palet ke kanvas. Di HP, ketuk untuk menaruh di tengah.
        </li>
        <li>
          <b>Ubah parameter:</b> klik mesin, header, grup, atau pipa.
        </li>
        <li>
          <b>Sambung pipa:</b> arahkan kursor ke mesin, lalu tarik dari titik biru ke mesin lain.
        </li>
        <li>
          <b>Buat grup:</b> tahan Shift sambil klik beberapa mesin (atau Shift + seret kotak), lalu klik <b>Kelompokkan</b>.
        </li>
        <li>
          <b>Header</b> adalah titik percabangan pipa (bukan mesin). Pipa ke grup = ke semua anggotanya lewat header.
        </li>
      </ol>
    </Card>
  )
}

function PipePanel({ edge, onRemove }: { edge: Edge; onRemove: () => void }) {
  const updateEdge = usePlantConfig((s) => s.updateEdge)
  const snapshot = usePlantConfig((s) => s.snapshot)
  const nodes = usePlantConfig((s) => s.nodes)
  const d = edge.data as PipeData
  return (
    <Card className="flex flex-col gap-5">
      <div className="flex items-start gap-3">
        <span className="grid h-14 w-16 shrink-0 place-items-center rounded-2xl bg-casing">
          <span className="h-2 w-10 rounded-full bg-brand" />
        </span>
        <div>
          <h2 className="text-lg leading-tight font-extrabold">
            {nodeName(nodes, edge.source)} → {nodeName(nodes, edge.target)}
          </h2>
          <p className="text-xs text-muted">Warna pipa: {PIPE_LABEL[d.kind]}</p>
        </div>
      </div>
      <Section title="Status pipa">
        <DownControl id={edge.id} isPipe />
      </Section>
      <Section title="Jenis aliran">
        <ChoiceChips
          label="Jenis aliran"
          options={Object.values(FLOW_TYPES)}
          value={FLOW_TYPES[d.flow_type]}
          onChange={(v) => {
            snapshot()
            const flow_type = (Object.keys(FLOW_TYPES) as FlowType[]).find((k) => FLOW_TYPES[k] === v) ?? 'main_milk'
            updateEdge(edge.id, { flow_type, kind: kindOfFlow(flow_type) })
          }}
        />
      </Section>
      <Section title="Batas aliran">
        <NumBox
          label="Aliran maks. lewat pipa ini"
          unit="L/jam"
          value={d.max_flow_lph}
          onFocus={snapshot}
          onChange={(max_flow_lph) => updateEdge(edge.id, { max_flow_lph })}
        />
      </Section>
      <Button variant="secondary" icon={Trash2} onClick={onRemove}>
        Hapus pipa
      </Button>
    </Card>
  )
}

function GroupPanel({ group, onRemove }: { group: Node; onRemove: () => void }) {
  const nodes = usePlantConfig((s) => s.nodes)
  const edges = usePlantConfig((s) => s.edges)
  const updateNode = usePlantConfig((s) => s.updateNode)
  const snapshot = usePlantConfig((s) => s.snapshot)
  const select = usePlantConfig((s) => s.select)
  const addToGroup = usePlantConfig((s) => s.addToGroup)
  const addNewToGroup = usePlantConfig((s) => s.addNewToGroup)
  const removeFromGroup = usePlantConfig((s) => s.removeFromGroup)
  const ungroup = usePlantConfig((s) => s.ungroup)
  const push = useToast((s) => s.push)
  const d = group.data as GroupData
  const members = nodes.filter((n) => n.parentId === group.id)
  const kind = members[0] ? (members[0].data as EquipData).kind : undefined
  const candidates = nodes.filter((n) => n.type === 'equip' && !n.parentId && (n.data as EquipData).kind === kind)
  return (
    <Card className="flex flex-col gap-5">
      <div className="flex items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-lab-soft text-lab">
          <Group className="size-6" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <NameInput label="Nama grup" value={d.label} onFocus={snapshot} onChange={(label) => updateNode(group.id, { label })} />
          <p className="px-1 text-xs text-muted">
            Grup · {members.length} anggota{kind ? ` · ${CATALOG[kind].label}` : ''}
          </p>
        </div>
      </div>

      <Section title={`Anggota (${members.length})`}>
        <ul className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
          {members.map((m) => {
            const md = m.data as EquipData
            const file = CATALOG[md.kind].file(md.level)
            return (
              <li key={m.id} className="group/m relative">
                <button
                  type="button"
                  onClick={() => select(m.id)}
                  className="flex w-full cursor-pointer flex-col items-center gap-0.5 rounded-xl bg-bg p-1.5 ring-1 ring-transparent transition hover:ring-brand/40"
                  title="Buka parameter anggota"
                >
                  {file && <MachineImg file={file} alt="" className="h-8 w-8" />}
                  <span className="text-[10px] font-extrabold">{md.label}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    removeFromGroup(m.id)
                    push(`${m.id} dikeluarkan dari grup. Bisa diurungkan.`, 'info')
                  }}
                  aria-label={`Keluarkan ${m.id} dari grup`}
                  className="absolute -top-1.5 -right-1.5 grid size-5 cursor-pointer place-items-center rounded-full bg-white text-muted shadow-card ring-1 ring-line hover:bg-danger hover:text-white"
                >
                  <X className="size-3" />
                </button>
              </li>
            )
          })}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="soft"
            icon={Plus}
            disabled={!kind}
            onClick={() => {
              const id = addNewToGroup(group.id)
              if (id) push(`${id} ditambahkan ke grup ${d.label}.`)
            }}
          >
            Tambah {kind ? CATALOG[kind].label.toLowerCase() : 'anggota'} baru
          </Button>
          {candidates.length > 0 && (
            <select
              aria-label="Masukkan mesin yang sudah ada"
              value=""
              onChange={(e) => {
                addToGroup(group.id, e.target.value)
                push(`${e.target.value} dimasukkan ke grup ${d.label}.`)
              }}
              className="h-9 cursor-pointer rounded-full bg-white px-3 text-xs font-bold ring-1 ring-line"
            >
              <option value="">Masukkan yang sudah ada…</option>
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.id}
                </option>
              ))}
            </select>
          )}
        </div>
        <p className="text-[11px] text-muted">Klik anggota untuk mengubah parameternya. Anggota satu grup sejenis supaya bisa dilayani header yang sama.</p>
      </Section>

      <Section title="Pipa grup (berlaku untuk semua anggota)">
        <Connections id={group.id} edges={edges} nodes={nodes} />
      </Section>

      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          icon={Ungroup}
          onClick={() => {
            ungroup(group.id)
            push(`Grup ${d.label} dibubarkan. Pipa grup dipecah ke tiap anggota.`, 'info')
          }}
        >
          Bubarkan
        </Button>
        <Button variant="secondary" icon={Trash2} onClick={onRemove}>
          Hapus + anggota
        </Button>
      </div>
    </Card>
  )
}

function MultiPanel({ picked }: { picked: Node[] }) {
  const createGroup = usePlantConfig((s) => s.createGroup)
  const deleteSelected = usePlantConfig((s) => s.deleteSelected)
  const push = useToast((s) => s.push)
  const [name, setName] = useState('Grup baru')
  const groupable = picked.filter((n) => n.type === 'equip' && !n.parentId && (n.data as EquipData).kind !== 'header')
  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-extrabold">{picked.length} dipilih</h2>
        <p className="text-[13px] text-muted">{picked.map((n) => n.id).join(', ')}</p>
      </div>
      <label className="flex flex-col gap-1 rounded-2xl bg-white p-3 ring-1 ring-line focus-within:ring-2 focus-within:ring-brand">
        <span className="text-[11px] font-bold text-muted">Nama grup</span>
        <input value={name} onChange={(e) => setName(e.target.value)} className="text-[15px] font-extrabold outline-none" />
      </label>
      <Button
        icon={Group}
        disabled={groupable.length < 2 || !name.trim()}
        onClick={() => {
          const id = createGroup(name.trim())
          if (id) push(`Grup ${name.trim()} dibuat dengan ${groupable.length} anggota.`)
        }}
      >
        Kelompokkan {groupable.length} mesin
      </Button>
      {groupable.length < picked.length && <p className="text-[11px] text-muted">Header dan mesin yang sudah bergrup tidak ikut dikelompokkan.</p>}
      <Button
        variant="secondary"
        icon={Trash2}
        onClick={() => {
          const n = deleteSelected()
          if (n) push(`${n} komponen dihapus. Bisa diurungkan.`, 'info')
        }}
      >
        Hapus semua yang dipilih
      </Button>
    </Card>
  )
}

export function Inspector() {
  const picked = usePlantConfig(useShallow((s) => s.nodes.filter((n) => n.selected && n.type !== 'stage')))
  const edge = usePlantConfig((s) => s.edges.find((e) => e.selected))
  const nodes = usePlantConfig((s) => s.nodes)
  const edges = usePlantConfig((s) => s.edges)
  const updateNode = usePlantConfig((s) => s.updateNode)
  const snapshot = usePlantConfig((s) => s.snapshot)
  const select = usePlantConfig((s) => s.select)
  const deleteSelected = usePlantConfig((s) => s.deleteSelected)
  const push = useToast((s) => s.push)
  const remove = () => {
    const n = deleteSelected()
    if (n) push('Dihapus. Bisa diurungkan.', 'info')
  }

  if (picked.length > 1) return <MultiPanel picked={picked} />
  const node = picked[0]
  if (!node && edge) return <PipePanel edge={edge} onRemove={remove} />
  if (!node) return <Tips />
  if (node.type === 'egroup') return <GroupPanel group={node} onRemove={remove} />

  const d = node.data as EquipData
  const info = CATALOG[d.kind]
  const file = info.file(d.level)
  const header = d.kind === 'header'
  const parent = node.parentId ? nodes.find((n) => n.id === node.parentId) : undefined
  return (
    <Card className="flex flex-col gap-5">
      <div className="flex items-start gap-3">
        {header ? (
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-bg">
            <Split className="size-6 text-[#5B6B8C]" aria-hidden />
          </span>
        ) : (
          file && <MachineImg file={file} alt="" className="h-14 w-20 shrink-0" />
        )}
        <div className="min-w-0 flex-1">
          <NameInput label="Kode" value={d.label} onFocus={snapshot} onChange={(label) => updateNode(node.id, { label })} />
          <p className="px-1 text-xs text-muted">
            {info.label} · {info.type}
          </p>
          {parent && (
            <button type="button" onClick={() => select(parent.id)} className="mt-1 ml-1 cursor-pointer">
              <Pill tone="lab" icon={Group}>
                Anggota grup {(parent.data as GroupData).label}
              </Pill>
            </button>
          )}
        </div>
      </div>
      {header ? (
        <p className="rounded-2xl bg-bg p-3 text-[13px] leading-relaxed">
          <b>Header = titik percabangan pipa</b>, bukan mesin. Kalau satu rute lewat header ini, semua pipa header ikut terpakai. Jumlah aliran bersamaan
          dibatasi di bawah.
        </p>
      ) : (
        <Section title="Status mesin">
          <DownControl id={node.id} isPipe={false} />
        </Section>
      )}
      <AssetForm id={node.id} kind={d.kind} />
      <Section title="Sambungan">
        <Connections id={node.id} edges={edges} nodes={nodes} />
        {parent && <p className="text-[11px] text-muted">Plus semua pipa grup {(parent.data as GroupData).label}.</p>}
      </Section>
      <Button variant="secondary" icon={Trash2} onClick={remove}>
        Hapus {header ? 'header' : 'mesin'}
      </Button>
    </Card>
  )
}
