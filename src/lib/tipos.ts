/**
 * Tipos del dominio. Se escriben a mano (no hay esquema que generar: el
 * backend es Apps Script sobre Google Sheets, no una base tipada).
 */

/** Coincide con lo que devuelve `normalizarRol_` en apps-script/Code.gs. */
export type Rol = 'admin' | 'gerente' | 'cajero'

export const ROL_LABEL: Record<Rol, string> = {
  admin: 'Admin',
  gerente: 'Gerente',
  cajero: 'Cajero',
}

export type EstadoGiftCard = 'ACTIVA' | 'USADA' | 'VENCIDA' | 'ANULADA'

export const ESTADOS_GIFTCARD: EstadoGiftCard[] = ['ACTIVA', 'USADA', 'VENCIDA', 'ANULADA']

export const ESTADO_LABEL: Record<EstadoGiftCard, string> = {
  ACTIVA: 'Activa',
  USADA: 'Usada',
  VENCIDA: 'Vencida',
  ANULADA: 'Anulada',
}

import type { Tienda } from './tiendas'

export type FormaPago = 'EFECTIVO' | 'DEBITO' | 'CREDITO' | 'TRANSFERENCIA' | 'QR'

/** Coincide con `FORMAS_PAGO` en apps-script/Code.gs. */
export const FORMA_PAGO_LABEL: Record<FormaPago, string> = {
  EFECTIVO: 'Efectivo',
  DEBITO: 'Tarjeta de débito',
  CREDITO: 'Tarjeta de crédito',
  TRANSFERENCIA: 'Transferencia',
  QR: 'Pago con QR',
}

export interface GiftCard {
  id: string
  tienda: Tienda
  codigo: string
  comprador: string
  /** Vacío si no se cargó. */
  telefonoComprador: string
  destinatario: string
  email: string
  telefono: string
  monto: number
  mensaje: string
  notas: string
  /** 'yyyy-MM-dd' */
  fechaEmision: string
  /** 'yyyy-MM-dd' */
  fechaVencimiento: string
  estado: EstadoGiftCard
  /** 'yyyy-MM-dd HH:mm' */
  fechaUso: string
  canjeadoPor: string
  sucursalCanje: string
  creadoPor: string
  /** Id de sucursal que la emitió. */
  sucursalId: string
  fechaAnulacion: string
  anuladoPor: string
  motivoAnulacion: string
  /** Vacío en tarjetas emitidas antes de registrar la forma de pago. */
  formaPago: FormaPago | ''
}

/** Resultado de consultar un código en caja (`verificarGiftCard`). */
export interface ResultadoVerificacion {
  encontrada: boolean
  tienda?: Tienda
  /** Motivo por el que la sucursal del usuario no puede canjearla ('' si puede). */
  bloqueo?: string
  estado?: EstadoGiftCard
  codigo?: string
  comprador?: string
  destinatario?: string
  monto?: number
  fechaVencimiento?: string
  fechaUso?: string
  canjeadoPor?: string
  sucursalCanje?: string
}

export interface Sucursal {
  id: string
  nombre: string
  direccion: string
  activo: boolean
  tienda: Tienda
}

export interface UsuarioApp {
  /** Nombre de acceso (login). */
  usuario: string
  /** Nombre completo, opcional. */
  nombre: string
  rol: Rol
  activo: boolean
  /** Ids de sucursal: uno para gerente y cajero, ninguno para admin. */
  sucursales: string[]
}
