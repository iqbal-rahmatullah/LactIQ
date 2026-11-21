import { Sparkles } from 'lucide-react'

/** Ringkasan otomatis sebuah usulan. Teks template sampai LLM (Ollama) di backend siap; angka tetap dari mesin penjadwal. */
export function AiSummary({ text, advice }: { text: string; advice?: string }) {
  return (
    <section className="rounded-2xl bg-violet-soft p-4 ring-1 ring-violet/20">
      <h3 className="mb-1.5 flex items-center gap-2 text-[13px] font-extrabold text-violet">
        <Sparkles className="size-4" aria-hidden /> Ringkasan otomatis
      </h3>
      <p className="text-[13px] leading-relaxed">{text}</p>
      {advice && <p className="mt-1.5 text-[13px] font-bold">Saran: {advice}</p>}
    </section>
  )
}
