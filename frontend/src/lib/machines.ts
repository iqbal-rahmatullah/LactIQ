import type { Machine } from '@/types/domain'

export function tankFile(kind: 'tangki' | 'aseptic', level = 0) {
  const step = level <= 0.05 ? 0 : level < 0.5 ? 35 : level < 0.8 ? 65 : 95
  return `${kind}-${step}.png`
}

export function machineFile(m: Machine, occupiedBay?: boolean) {
  switch (m.kind) {
    case 'bay':
      return occupiedBay ? 'bay.png' : 'bay-kosong.png'
    case 'degasser':
      return 'degasser.png'
    case 'thermizer':
      return 'thermizer.png'
    case 'separator':
      return 'separator.png'
    case 'sterilizer':
      return 'sterilizer.png'
    case 'filler':
      return 'filler.png'
    case 'aseptic':
      // isi AT tidak terukur: gambar terisi hanya penanda jalur sedang jalan
      return tankFile('aseptic', m.level ?? (m.status === 'jalan' ? 0.65 : 0))
    default:
      return tankFile('tangki', m.level)
  }
}
