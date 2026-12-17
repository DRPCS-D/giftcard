/**
 * Marcas de Fidelity Group que emiten gift cards. Cada una tiene su propio
 * diseño de tarjeta; el panel es común. Los valores deben coincidir con
 * `TIENDAS` en apps-script/Code.gs.
 */
export type Tienda = 'PATACHOCA' | 'ROCKSPORT'

export interface MarcaTienda {
  nombre: string
  /** Logo en blanco para la tarjeta; sin logo se escribe el nombre. */
  logoBlanco: string
  /** Logo en color para el comprobante; sin logo se escribe el nombre. */
  logo: string
  web: string
  fondo: string
  circulos: [string, string]
  /** Color de los rótulos, el monto y el código en la tarjeta. */
  acento: string
  /** Franja diagonal de «peligro» en los bordes (identidad de Rock Sport). */
  franja: string
  logoAncho: number
}

const FRANJA_AMARILLA = 'repeating-linear-gradient(135deg, #FFE500 0 12px, #111111 12px 24px)'

export const TIENDAS: Record<Tienda, MarcaTienda> = {
  PATACHOCA: {
    nombre: 'Patachoca',
    logoBlanco: '/logo-blanco.png',
    logo: '/logo.png',
    web: 'www.patachoca.com.py',
    fondo: 'linear-gradient(135deg, #0093D7 0%, #0a6fa8 60%, #221F32 130%)',
    circulos: ['rgba(219,29,115,0.22)', 'rgba(237,166,51,0.22)'],
    acento: '#ffffff',
    franja: '',
    logoAncho: 232,
  },
  ROCKSPORT: {
    nombre: 'Rock Sport',
    logoBlanco: '/rocksport-amarillo.png',
    logo: '/rocksport-negro.png',
    web: '',
    fondo: '#131313',
    circulos: ['rgba(255,229,0,0.07)', 'rgba(255,229,0,0.05)'],
    acento: '#FFE500',
    franja: FRANJA_AMARILLA,
    logoAncho: 210,
  },
}

/** Las tarjetas emitidas antes de elegir tienda son de Patachoca. */
export function tiendaDe(valor: string | undefined): Tienda {
  return valor === 'ROCKSPORT' ? 'ROCKSPORT' : 'PATACHOCA'
}
