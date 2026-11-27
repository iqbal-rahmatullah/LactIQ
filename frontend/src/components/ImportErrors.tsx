import { TriangleAlert } from 'lucide-react'
import { Card, CardTitle } from '@/components/ui/primitives'
import type { RowError } from '@/lib/api'

/** Layar "File tidak sesuai template": import semua-atau-tidak, jadi tidak ada baris yang tersimpan. */
export function ImportErrors({ rows }: { rows: RowError[] }) {
  return (
    <Card>
      <CardTitle icon={TriangleAlert} title="File tidak sesuai template" sub="Tidak ada baris yang disimpan. Perbaiki baris ini di Excel, lalu unggah ulang." />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] text-left text-sm">
          <thead className="text-[11px] tracking-wide text-muted uppercase">
            <tr>
              {['Baris', 'Kolom', 'Alasan'].map((h) => (
                <th key={h} className="px-3 py-2 font-bold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-line">
                <td className="px-3 py-2 font-bold">{r.baris || '—'}</td>
                <td className="px-3 py-2">{r.kolom}</td>
                <td className="px-3 py-2 text-danger">{r.alasan}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
