import type { CSSProperties, Ref } from 'react'
import type { FormatoComprobante } from '@/lib/exportar'
import { fechaCorta, formatoGs, ocultarCodigo } from '@/lib/giftcard'
import { TIENDAS, tiendaDe } from '@/lib/tiendas'
import { FORMA_PAGO_LABEL, type GiftCard, type Sucursal } from '@/lib/tipos'

/**
 * Comprobante de pago. Usa solo estilos en línea (sin Tailwind ni tema) porque
 * su HTML se copia a la ventana de impresión y se convierte en imagen para el PDF.
 * Anchos: 302 px = rollo de 80 mm; 680 px = área útil de una hoja A4.
 */
export function Comprobante({
  gc,
  sucursal,
  formato,
  ref,
}: {
  gc: GiftCard
  sucursal: Sucursal | undefined
  formato: FormatoComprobante
  ref?: Ref<HTMLDivElement>
}) {
  const ticket = formato === 'ticket'
  const raya: CSSProperties = { borderTop: '1px dashed #000', margin: '10px 0' }
  const anulada = gc.estado === 'ANULADA'
  const marca = TIENDAS[tiendaDe(gc.tienda)]

  return (
    <div
      ref={ref}
      style={{
        width: ticket ? 302 : 680,
        boxSizing: 'border-box',
        padding: ticket ? '18px 16px' : 32,
        margin: '0 auto',
        background: '#fff',
        color: '#000',
        border: ticket ? 'none' : '1px solid #000',
        fontFamily: 'Arial, Helvetica, sans-serif',
        fontSize: ticket ? 12 : 14,
        lineHeight: 1.45,
      }}
    >
      <div style={{ textAlign: 'center' }}>
        {marca.logo ? (
          <img src={`${window.location.origin}${marca.logo}`} alt={marca.nombre} style={{ height: ticket ? 28 : 40 }} />
        ) : (
          <div style={{ fontSize: ticket ? 20 : 28, fontWeight: 'bold', textTransform: 'uppercase' }}>{marca.nombre}</div>
        )}
        {sucursal && (
          <div style={{ marginTop: 4 }}>
            Sucursal {sucursal.nombre}
            {sucursal.direccion && <div>{sucursal.direccion}</div>}
          </div>
        )}
        <div style={{ marginTop: 8, fontSize: ticket ? 14 : 18, fontWeight: 'bold' }}>COMPROBANTE DE PAGO</div>
        {anulada && <div style={{ fontSize: ticket ? 16 : 22, fontWeight: 'bold' }}>*** ANULADA ***</div>}
      </div>

      <div style={raya} />
      <Fila k="Fecha" v={fechaCorta(gc.fechaEmision)} />
      <Fila k="Atendido por" v={gc.creadoPor || '—'} />
      <Fila k="Cliente" v={gc.comprador} />
      {gc.telefonoComprador && <Fila k="Teléfono" v={gc.telefonoComprador} />}
      <Fila k="Destinatario" v={gc.destinatario} />

      <div style={raya} />
      <Fila k="Gift Card" v={ocultarCodigo(gc.codigo)} />
      <Fila k="Válida hasta" v={fechaCorta(gc.fechaVencimiento)} />
      <Fila k="Forma de pago" v={gc.formaPago ? FORMA_PAGO_LABEL[gc.formaPago] : '—'} />

      <div style={raya} />
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: ticket ? 16 : 22, fontWeight: 'bold' }}>
        <span>TOTAL</span>
        <span>{formatoGs(gc.monto)}</span>
      </div>
      <div style={raya} />

      {!ticket && (
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 48, margin: '56px 0 16px', textAlign: 'center' }}>
          <div style={{ flex: 1, borderTop: '1px solid #000', paddingTop: 4 }}>Firma del cliente</div>
          <div style={{ flex: 1, borderTop: '1px solid #000', paddingTop: 4 }}>Firma y sello</div>
        </div>
      )}

      <div style={{ textAlign: 'center', fontSize: ticket ? 10 : 12 }}>
        Documento no válido como factura.
        <br />
        {marca.web}
      </div>
    </div>
  )
}

function Fila({ k, v }: { k: string; v: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
      <span>{k}</span>
      <span style={{ textAlign: 'right', wordBreak: 'break-word' }}>{v}</span>
    </div>
  )
}
