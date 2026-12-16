import { ArrowLeft, FileText, Printer } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useSucursales } from '@/hooks/useSucursales'
import { descargarComprobantePdf, imprimirComprobante, type FormatoComprobante } from '@/lib/exportar'
import type { GiftCard } from '@/lib/tipos'
import { Comprobante } from './Comprobante'

const FORMATOS: { valor: FormatoComprobante; etiqueta: string }[] = [
  { valor: 'ticket', etiqueta: 'Ticket 80 mm' },
  { valor: 'a4', etiqueta: 'Hoja A4' },
]

/** Vista previa del comprobante de pago con sus acciones: formato, imprimir y PDF. */
export function ComprobantePanel({ gc, onVolver }: { gc: GiftCard; onVolver: () => void }) {
  const { data: sucursales } = useSucursales()
  const [formato, setFormato] = useState<FormatoComprobante>('ticket')
  const [ocupado, setOcupado] = useState(false)
  const nodo = useRef<HTMLDivElement>(null)

  async function correr(fn: (el: HTMLDivElement) => Promise<void>) {
    if (!nodo.current || ocupado) return
    setOcupado(true)
    try {
      await fn(nodo.current)
    } catch {
      toast.error('No se pudo generar el comprobante. Intenta de nuevo.')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={onVolver}>
          <ArrowLeft /> Ver tarjeta
        </Button>
        <div className="flex gap-1">
          {FORMATOS.map((f) => (
            <Button
              key={f.valor}
              size="sm"
              variant={formato === f.valor ? 'primary' : 'outline'}
              aria-pressed={formato === f.valor}
              onClick={() => setFormato(f.valor)}
            >
              {f.etiqueta}
            </Button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-md border border-border bg-neutral-200 p-3">
        <Comprobante ref={nodo} gc={gc} formato={formato} sucursal={sucursales.find((s) => s.id === gc.sucursalId)} />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={ocupado} onClick={() => correr((el) => imprimirComprobante(el, formato))}>
          <Printer /> Imprimir
        </Button>
        <Button variant="outline" size="sm" disabled={ocupado} onClick={() => correr((el) => descargarComprobantePdf(el, formato, gc.codigo))}>
          <FileText /> PDF
        </Button>
      </div>
    </div>
  )
}
