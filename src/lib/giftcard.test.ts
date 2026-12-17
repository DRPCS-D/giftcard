import { describe, expect, it } from 'vitest'
import {
  FORM_VACIO,
  codigoValido,
  fechaCorta,
  formatearCodigo,
  formatoGs,
  ocultarCodigo,
  telefonoWhatsApp,
  validarGiftCard,
} from './giftcard'

describe('formatearCodigo', () => {
  it('da forma a los códigos de las dos tiendas', () => {
    expect(formatearCodigo('patab12cd34e')).toBe('PAT-AB12-CD34')
    expect(formatearCodigo('PAT-AB12-CD34')).toBe('PAT-AB12-CD34')
    expect(formatearCodigo('pchab12cd34')).toBe('PCH-AB12-CD34')
    expect(formatearCodigo('rsab12cd34e')).toBe('RS-AB12-CD34')
    expect(formatearCodigo('RS-AB12-CD34')).toBe('RS-AB12-CD34')
  })
  it('formatea de forma incremental', () => {
    expect(formatearCodigo('')).toBe('')
    expect(formatearCodigo('r')).toBe('R')
    expect(formatearCodigo('rs')).toBe('RS')
    expect(formatearCodigo('pat')).toBe('PAT')
    expect(formatearCodigo('patab')).toBe('PAT-AB')
    expect(formatearCodigo('rsab12')).toBe('RS-AB12-')
    expect(formatearCodigo('rsab12c')).toBe('RS-AB12-C')
  })
})

describe('codigoValido', () => {
  it('valida el formato completo', () => {
    expect(codigoValido('PAT-AB12-CD34')).toBe(true)
    expect(codigoValido('RS-AB12-CD34')).toBe(true)
    expect(codigoValido('PCH-AB12-CD34')).toBe(true)
    expect(codigoValido('PAT-AB12-CD3')).toBe(false)
    expect(codigoValido('pat-ab12-cd34')).toBe(false)
  })
})

describe('ocultarCodigo', () => {
  it('tapa el último bloque', () => {
    expect(ocultarCodigo('PAT-AB12-CD34')).toBe('PAT-AB12-****')
  })
})

describe('formatoGs', () => {
  it('usa punto como separador de miles', () => {
    expect(formatoGs(150000)).toBe('150.000 Gs')
  })
})

describe('fechaCorta', () => {
  it('convierte yyyy-MM-dd a dd/mm/yyyy', () => {
    expect(fechaCorta('2026-03-14')).toBe('14/03/2026')
    expect(fechaCorta('')).toBe('—')
  })
})

describe('telefonoWhatsApp', () => {
  it('normaliza números paraguayos', () => {
    expect(telefonoWhatsApp('0984 105 482')).toBe('595984105482')
    expect(telefonoWhatsApp('+595 984 105 482')).toBe('595984105482')
  })
})

describe('validarGiftCard', () => {
  const ok = { ...FORM_VACIO, tienda: 'ROCKSPORT', comprador: 'Ana', destinatario: 'Luis', monto: '150000', telefonoComprador: '0981 111 222', telefono: '0981 333 444', fechaVencimiento: '2999-01-01', formaPago: 'EFECTIVO' }
  it('acepta datos correctos', () => expect(validarGiftCard(ok)).toBeNull())
  it('rechaza monto bajo', () => expect(validarGiftCard({ ...ok, monto: '149000' })).toMatch(/monto/i))
  it('rechaza email inválido', () => expect(validarGiftCard({ ...ok, email: 'x' })).toMatch(/email/i))
  it('rechaza teléfono del comprador inválido', () => expect(validarGiftCard({ ...ok, telefonoComprador: 'abc' })).toMatch(/comprador/))
  it('exige los dos teléfonos', () => {
    expect(validarGiftCard({ ...ok, telefonoComprador: '' })).toMatch(/comprador/)
    expect(validarGiftCard({ ...ok, telefono: '' })).toMatch(/destinatario/)
  })
  it('exige la tienda', () => expect(validarGiftCard({ ...ok, tienda: '' })).toMatch(/tienda/))
  it('exige forma de pago', () => expect(validarGiftCard({ ...ok, formaPago: '' })).toMatch(/forma de pago/))
  it('rechaza vencimiento pasado', () => expect(validarGiftCard({ ...ok, fechaVencimiento: '2000-01-01' })).toMatch(/anterior/))
})
