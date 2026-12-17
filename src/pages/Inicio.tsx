import { Ban, CheckCircle2, Clock, Gift, List, PlusCircle, ScanLine } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import { useGiftCards } from '@/hooks/useGiftCards'
import { formatoGs } from '@/lib/giftcard'
import { ROL_LABEL } from '@/lib/tipos'

function Tarjeta({ icono: Icono, titulo, valor, detalle }: { icono: typeof Gift; titulo: string; valor: string | number; detalle?: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4 shadow-xs">
      <div className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <Icono className="size-4 text-primary" /> {titulo}
      </div>
      <p className="text-2xl font-bold text-foreground">{valor}</p>
      {detalle && <p className="mt-0.5 text-xs text-muted-foreground">{detalle}</p>}
    </div>
  )
}

export default function Inicio() {
  const { nombre, rol, puedeGestionar } = useAuth()
  const { data, loading } = useGiftCards(puedeGestionar)

  const r = useMemo(() => {
    const por = { ACTIVA: 0, USADA: 0, VENCIDA: 0, ANULADA: 0 }
    let pendiente = 0
    let canjeado = 0
    for (const g of data) {
      por[g.estado]++
      if (g.estado === 'ACTIVA') pendiente += g.monto
      if (g.estado === 'USADA') canjeado += g.monto
    }
    return { por, pendiente, canjeado }
  }, [data])

  const modulos = [
    ...(puedeGestionar
      ? [
          { to: '/nueva', titulo: 'Nueva gift card', descripcion: 'Emitir una tarjeta para Patachoca o Rock Sport.', icono: PlusCircle },
          { to: '/tarjetas', titulo: 'Tarjetas', descripcion: 'Consultar, reenviar, anular y sacar comprobantes.', icono: List },
        ]
      : []),
    { to: '/canjear', titulo: 'Canjear', descripcion: 'Validar una tarjeta con el QR o el código.', icono: ScanLine },
  ]

  return (
    <div>
      <div className="mb-7">
        <h1 className="text-xl font-semibold text-foreground">Hola{nombre ? `, ${nombre}` : ''}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{rol ? ROL_LABEL[rol] : ''}</p>
      </div>

      <div className="mb-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {modulos.map(({ to, titulo, descripcion, icono: Icono }) => (
          <Link
            key={to}
            to={to}
            className="group rounded-lg border border-border bg-card p-5 shadow-xs transition-all hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="mb-3 flex size-9 items-center justify-center rounded-md bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
              <Icono className="size-4.5" />
            </span>
            <h2 className="text-sm font-semibold text-foreground">{titulo}</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{descripcion}</p>
          </Link>
        ))}
      </div>

      {puedeGestionar && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tarjeta icono={Gift} titulo="Activas" valor={loading ? '…' : r.por.ACTIVA} detalle={loading ? undefined : `${formatoGs(r.pendiente)} sin canjear`} />
          <Tarjeta icono={CheckCircle2} titulo="Usadas" valor={loading ? '…' : r.por.USADA} detalle={loading ? undefined : `${formatoGs(r.canjeado)} canjeados`} />
          <Tarjeta icono={Clock} titulo="Vencidas" valor={loading ? '…' : r.por.VENCIDA} />
          <Tarjeta icono={Ban} titulo="Anuladas" valor={loading ? '…' : r.por.ANULADA} />
        </div>
      )}
    </div>
  )
}
