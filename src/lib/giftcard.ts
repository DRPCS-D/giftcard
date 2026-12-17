/** Utilidades puras del dominio gift card (códigos, montos, validación). */

import { TIENDAS, tiendaDe } from './tiendas'

/** Prefijo del código por tienda (PAT: tarjetas de Patachoca ya emitidas). Debe coincidir con `TIENDAS` en apps-script/Code.gs. */
export const PREFIJOS_CODIGO = ['PCH', 'RS', 'PAT']
export const MONTO_MINIMO = 150000
export const MONTO_PASO = 1000
export const MENSAJE_DEFECTO = 'Con mucho cariño'

export const LIMITES = { comprador: 30, destinatario: 30, mensaje: 50, notas: 50 } as const

const RE_CODIGO = /^(PCH|RS|PAT)-[A-Z0-9]{4}-[A-Z0-9]{4}$/

/**
 * Da forma `PCH-XXXX-XXXX` o `RS-XXXX-XXXX` a lo que se va tipeando o
 * escaneando. Acepta el código con o sin guiones y en cualquier caja. Sin el
 * prefijo completo no lo adivina: podría ser de cualquiera de las dos tiendas.
 */
export function formatearCodigo(entrada: string): string {
  const limpio = entrada.toUpperCase().replace(/[^A-Z0-9]/g, '')
  const prefijo = PREFIJOS_CODIGO.find((p) => limpio.startsWith(p))
  if (!prefijo) return limpio.slice(0, 8)
  const cuerpo = limpio.slice(prefijo.length, prefijo.length + 8)
  if (cuerpo === '') return prefijo
  const a = cuerpo.slice(0, 4)
  const b = cuerpo.slice(4)
  if (b) return `${prefijo}-${a}-${b}`
  return a.length === 4 ? `${prefijo}-${a}-` : `${prefijo}-${a}`
}

export function codigoValido(codigo: string): boolean {
  return RE_CODIGO.test(codigo)
}

/**
 * Tapa el último bloque del código. El comprobante queda en caja o lo guarda el
 * comprador: con el código completo cualquiera que lo vea podría canjearlo.
 */
export function ocultarCodigo(codigo: string): string {
  return codigo.replace(/[A-Z0-9]{4}$/, '****')
}

/** 150000 → "150.000 Gs" (separador de miles de es-PY). */
export function formatoGs(monto: number): string {
  return `${new Intl.NumberFormat('es-PY').format(Math.round(monto))} Gs`
}

/** 'yyyy-MM-dd' de hoy en hora local (para el `min` del input date). */
export function hoyISO(): string {
  const f = new Date()
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`
}

/** 'yyyy-MM-dd' → 'dd/mm/yyyy'. */
export function fechaCorta(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '')
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '—'
}

/** 'yyyy-MM-dd HH:mm' → 'dd/mm/yyyy HH:mm'. */
export function fechaHoraCorta(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(iso ?? '')
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : fechaCorta(iso)
}

export interface DatosGiftCard {
  tienda: string
  comprador: string
  telefonoComprador: string
  destinatario: string
  mensaje: string
  email: string
  telefono: string
  monto: string
  fechaVencimiento: string
  notas: string
  formaPago: string
}

export const FORM_VACIO: DatosGiftCard = {
  tienda: '',
  comprador: '',
  telefonoComprador: '',
  destinatario: '',
  mensaje: '',
  email: '',
  telefono: '',
  monto: '',
  fechaVencimiento: '',
  notas: '',
  formaPago: '',
}

const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const RE_TELEFONO = /^[0-9+()\s-]{6,25}$/

/** Mensaje del primer problema del formulario, o null si está todo bien. */
export function validarGiftCard(d: DatosGiftCard): string | null {
  if (!d.tienda) return 'Elegí para qué tienda es.'
  if (!d.comprador.trim()) return 'Falta el nombre del comprador.'
  if (!d.destinatario.trim()) return 'Falta el nombre del destinatario.'
  if (!d.telefonoComprador.trim()) return 'Falta el teléfono del comprador.'
  if (!d.telefono.trim()) return 'Falta el teléfono del destinatario.'
  if (!RE_TELEFONO.test(d.telefono.trim())) return 'El teléfono del destinatario no es válido.'
  if (!RE_TELEFONO.test(d.telefonoComprador.trim())) return 'El teléfono del comprador no es válido.'
  if (d.email.trim() && !RE_EMAIL.test(d.email.trim())) return 'El email no es válido.'
  const monto = Number(d.monto)
  if (!Number.isInteger(monto) || monto < MONTO_MINIMO) return `El monto mínimo es ${formatoGs(MONTO_MINIMO)}.`
  if (!d.fechaVencimiento) return 'Falta la fecha de vencimiento.'
  if (d.fechaVencimiento < hoyISO()) return 'La fecha de vencimiento no puede ser anterior a hoy.'
  if (!d.formaPago) return 'Elegí la forma de pago.'
  return null
}

/** Teléfono para wa.me: solo dígitos; un 09xx paraguayo pasa a 5959xx. */
export function telefonoWhatsApp(telefono: string): string {
  const d = telefono.replace(/\D/g, '')
  if (d.startsWith('0')) return `595${d.slice(1)}`
  return d
}

export function textoCompartir(g: {
  tienda?: string
  destinatario: string
  comprador: string
  monto: number
  codigo: string
  fechaVencimiento: string
}): string {
  const marca = TIENDAS[tiendaDe(g.tienda)].nombre
  return [
    `🎁 ¡${g.destinatario}, ${g.comprador} te regaló una Gift Card ${marca}!`,
    `Valor: ${formatoGs(g.monto)}`,
    `Código: ${g.codigo}`,
    `Válida hasta el ${fechaCorta(g.fechaVencimiento)}.`,
    'Canjeala en cualquier sucursal Patachoca o Rock Sport.',
  ].join('\n')
}
