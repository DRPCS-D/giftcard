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
}

export const TIENDAS: Record<Tienda, MarcaTienda> = {
  PATACHOCA: {
    nombre: 'Patachoca',
    logoBlanco: '/logo-blanco.png',
    logo: '/logo.png',
    web: 'www.patachoca.com.py',
    fondo: 'linear-gradient(135deg, #0093D7 0%, #0a6fa8 60%, #221F32 130%)',
    circulos: ['rgba(219,29,115,0.22)', 'rgba(237,166,51,0.22)'],
  },
  // Diseño provisorio hasta recibir el de Rock Sport.
  ROCKSPORT: {
    nombre: 'Rock Sport',
    logoBlanco: '',
    logo: '',
    web: '',
    fondo: 'linear-gradient(135deg, #111111 0%, #2b2b2b 60%, #7a0f14 130%)',
    circulos: ['rgba(215,25,32,0.28)', 'rgba(255,255,255,0.10)'],
  },
}

/** Las tarjetas emitidas antes de elegir tienda son de Patachoca. */
export function tiendaDe(valor: string | undefined): Tienda {
  return valor === 'ROCKSPORT' ? 'ROCKSPORT' : 'PATACHOCA'
}
