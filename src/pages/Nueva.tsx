import { Gift, Loader2, Receipt } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ErrorBox } from '@/components/ui/estado'
import { Field, Input, Select, Textarea } from '@/components/ui/field'
import { Modal } from '@/components/ui/modal'
import { ComprobantePanel } from '@/components/giftcards/ComprobantePanel'
import { TarjetaAcciones } from '@/components/giftcards/TarjetaAcciones'
import { useAuth } from '@/hooks/useAuth'
import { crearGiftCard } from '@/hooks/useGiftCards'
import { useSucursales } from '@/hooks/useSucursales'
import { FORM_VACIO, LIMITES, MENSAJE_DEFECTO, MONTO_MINIMO, MONTO_PASO, hoyISO, validarGiftCard, type DatosGiftCard } from '@/lib/giftcard'
import { sincronizar } from '@/lib/tablas'
import { TIENDAS, tiendaDe } from '@/lib/tiendas'
import { FORMA_PAGO_LABEL, type FormaPago, type GiftCard } from '@/lib/tipos'

export default function Nueva() {
  const { puedeGestionar, esAdmin, usuario, sucursales } = useAuth()
  const { data: listaSucursales } = useSucursales()
  const propia = listaSucursales.find((s) => s.id === sucursales[0])
  // El gerente genera solo para la tienda de su sucursal; el admin elige.
  const tiendaFija = !esAdmin && propia ? tiendaDe(propia.tienda) : null
  const navigate = useNavigate()
  const [datos, setDatos] = useState<DatosGiftCard>(FORM_VACIO)
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [creada, setCreada] = useState<GiftCard | null>(null)
  const [verComprobante, setVerComprobante] = useState(false)

  useEffect(() => {
    if (!puedeGestionar) navigate('/', { replace: true })
  }, [puedeGestionar, navigate])

  if (!puedeGestionar) return null

  const set = (campo: keyof DatosGiftCard) => (e: { target: { value: string } }) =>
    setDatos((d) => ({ ...d, [campo]: e.target.value }))

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (enviando) return
    const conTienda = tiendaFija ? { ...datos, tienda: tiendaFija } : datos
    const problema = validarGiftCard(conTienda)
    if (problema) {
      setError(problema)
      return
    }
    setError(null)
    setEnviando(true)
    const r = await crearGiftCard(conTienda)
    setEnviando(false)
    if (r.error || !('codigo' in r) || !r.codigo) {
      setError(r.error ?? 'No se pudo crear la gift card.')
      return
    }
    void sincronizar()
    if (datos.email.trim()) {
      if (r.emailEnviado) toast.success(`Gift card creada y enviada a ${datos.email.trim()}.`)
      else toast.warning(`Gift card creada, pero el email no salió: ${r.emailError ?? 'error desconocido'}. Podés reenviarlo desde Tarjetas.`)
    } else {
      toast.success('Gift card creada.')
    }
    setCreada({
      id: r.id,
      tienda: tiendaDe(conTienda.tienda),
      codigo: r.codigo,
      comprador: datos.comprador.trim(),
      telefonoComprador: datos.telefonoComprador.trim(),
      destinatario: datos.destinatario.trim(),
      email: datos.email.trim(),
      telefono: datos.telefono.trim(),
      monto: Number(datos.monto),
      mensaje: datos.mensaje.trim() || MENSAJE_DEFECTO,
      notas: datos.notas.trim(),
      fechaEmision: hoyISO(),
      fechaVencimiento: datos.fechaVencimiento,
      estado: 'ACTIVA',
      fechaUso: '',
      canjeadoPor: '',
      sucursalCanje: '',
      // Mismo criterio que el servidor: usuario y sucursal de la sesión.
      creadoPor: usuario ?? '',
      sucursalId: propia && tiendaDe(propia.tienda) === tiendaDe(conTienda.tienda) ? propia.id : '',
      fechaAnulacion: '',
      anuladoPor: '',
      motivoAnulacion: '',
      formaPago: datos.formaPago as FormaPago,
    })
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-5">
        <h1 className="text-lg font-semibold text-foreground">Nueva gift card</h1>
        <p className="text-sm text-muted-foreground">Se genera el código y, si cargás un email, se envía al instante.</p>
      </div>

      <form onSubmit={onSubmit} className="space-y-4 rounded-lg border border-border bg-card p-5 shadow-xs">
        {esAdmin ? (
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-foreground">Tienda *</legend>
            <div className="grid grid-cols-2 gap-2">
              {Object.entries(TIENDAS).map(([valor, marca]) => (
                <label
                  key={valor}
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-input px-3 py-2.5 text-sm font-medium has-checked:border-primary has-checked:bg-primary/10 has-checked:text-primary"
                >
                  <input type="radio" name="tienda" value={valor} checked={datos.tienda === valor} onChange={set('tienda')} required className="accent-primary" />
                  {marca.nombre}
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <p className="rounded-md bg-primary/10 px-3 py-2.5 text-sm font-medium text-primary">
            Tienda: {tiendaFija ? TIENDAS[tiendaFija].nombre : 'cargando tu sucursal…'}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Comprador *">
            <Input value={datos.comprador} onChange={set('comprador')} maxLength={LIMITES.comprador} required autoFocus />
          </Field>
          <Field label="Teléfono del comprador *">
            <Input type="tel" value={datos.telefonoComprador} onChange={set('telefonoComprador')} maxLength={25} placeholder="0981 123 456" autoComplete="off" required />
          </Field>
        </div>

        <Field label="Destinatario *">
          <Input value={datos.destinatario} onChange={set('destinatario')} maxLength={LIMITES.destinatario} required />
        </Field>

        <Field label="Mensaje" hint={`Se imprime tal cual en la tarjeta. Si lo dejás vacío, dirá «${MENSAJE_DEFECTO}».`}>
          <Input value={datos.mensaje} onChange={set('mensaje')} maxLength={LIMITES.mensaje} placeholder="Con cariño de…" />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Email del destinatario" hint="Opcional. Si se carga, se envía la tarjeta.">
            <Input type="email" value={datos.email} onChange={set('email')} autoComplete="off" />
          </Field>
          <Field label="WhatsApp del destinatario *" hint="Para compartir la tarjeta.">
            <Input type="tel" value={datos.telefono} onChange={set('telefono')} placeholder="0981 123 456" autoComplete="off" required />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Monto (Gs) *">
            <Input
              type="number"
              inputMode="numeric"
              min={MONTO_MINIMO}
              step={MONTO_PASO}
              value={datos.monto}
              onChange={set('monto')}
              required
            />
          </Field>
          <Field label="Válida hasta *">
            <Input type="date" min={hoyISO()} value={datos.fechaVencimiento} onChange={set('fechaVencimiento')} required />
          </Field>
        </div>

        <Field label="Forma de pago *">
          <Select value={datos.formaPago} onChange={set('formaPago')} required>
            <option value="">Elegir…</option>
            {Object.entries(FORMA_PAGO_LABEL).map(([valor, etiqueta]) => (
              <option key={valor} value={valor}>
                {etiqueta}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Notas internas" hint="Solo las ve el personal; no se imprimen en la tarjeta.">
          <Textarea value={datos.notas} onChange={set('notas')} maxLength={LIMITES.notas} rows={2} />
        </Field>

        {error && <ErrorBox mensaje={error} />}

        <Button type="submit" size="lg" className="w-full" disabled={enviando}>
          {enviando ? (
            <>
              <Loader2 className="animate-spin" /> Creando…
            </>
          ) : (
            <>
              <Gift /> Crear gift card
            </>
          )}
        </Button>
      </form>

      <Modal
        abierto={creada !== null}
        titulo={verComprobante ? 'Comprobante de pago' : 'Gift card creada'}
        descripcion={creada ? `Código ${creada.codigo}` : undefined}
        ancho="max-w-3xl"
        onCerrar={() => {
          setCreada(null)
          setVerComprobante(false)
          setDatos(FORM_VACIO)
        }}
      >
        {creada &&
          (verComprobante ? (
            <ComprobantePanel gc={creada} onVolver={() => setVerComprobante(false)} />
          ) : (
            <div className="space-y-4">
              <TarjetaAcciones gc={creada} puedeReenviar={false} />
              <Button size="sm" onClick={() => setVerComprobante(true)}>
                <Receipt /> Comprobante de pago
              </Button>
            </div>
          ))}
      </Modal>
    </div>
  )
}
