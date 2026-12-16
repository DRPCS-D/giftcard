import { ALTO_TARJETA, ANCHO_TARJETA } from '@/components/giftcards/TarjetaVisual'

const OPCIONES = { pixelRatio: 3, cacheBust: true } as const

function descargar(url: string, nombre: string) {
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  document.body.appendChild(a)
  a.click()
  a.remove()
}

export async function descargarPng(nodo: HTMLElement, codigo: string): Promise<void> {
  const { toPng } = await import('html-to-image')
  const url = await toPng(nodo, OPCIONES)
  descargar(url, `giftcard-${codigo}.png`)
}

export async function descargarPdf(nodo: HTMLElement, codigo: string): Promise<void> {
  const [{ toJpeg }, { jsPDF }] = await Promise.all([import('html-to-image'), import('jspdf')])
  // JPEG en vez de PNG: el degradado de la tarjeta pesaba ~8 MB sin comprimir.
  const img = await toJpeg(nodo, { ...OPCIONES, pixelRatio: 2, quality: 0.95 })
  // Hoja A4 horizontal con la tarjeta centrada arriba.
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const ancho = 200
  const alto = (ancho * ALTO_TARJETA) / ANCHO_TARJETA
  pdf.addImage(img, 'JPEG', (297 - ancho) / 2, 20, ancho, alto)
  pdf.save(`giftcard-${codigo}.pdf`)
}

export type FormatoComprobante = 'ticket' | 'a4'

const MM_POR_PX = 25.4 / 96

/** PDF del comprobante: rollo de 80 mm (alto según contenido) u hoja A4. */
export async function descargarComprobantePdf(nodo: HTMLElement, formato: FormatoComprobante, codigo: string): Promise<void> {
  const [{ toJpeg }, { jsPDF }] = await Promise.all([import('html-to-image'), import('jspdf')])
  const img = await toJpeg(nodo, { ...OPCIONES, quality: 0.95, backgroundColor: '#ffffff' })
  const ancho = nodo.offsetWidth * MM_POR_PX
  const alto = nodo.offsetHeight * MM_POR_PX
  const pdf =
    formato === 'ticket'
      ? new jsPDF({ orientation: alto >= 80 ? 'portrait' : 'landscape', unit: 'mm', format: [80, alto] })
      : new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  pdf.addImage(img, 'JPEG', (pdf.internal.pageSize.getWidth() - ancho) / 2, formato === 'ticket' ? 0 : 15, ancho, alto)
  pdf.save(`comprobante-${codigo}.pdf`)
}

/**
 * Imprime solo el comprobante desde un iframe oculto. El nodo usa estilos en
 * línea, así que su HTML se ve igual fuera de la app.
 */
export async function imprimirComprobante(nodo: HTMLElement, formato: FormatoComprobante): Promise<void> {
  const marco = document.createElement('iframe')
  marco.style.cssText = 'position:fixed;width:0;height:0;border:0;'
  document.body.appendChild(marco)
  const doc = marco.contentDocument
  const ventana = marco.contentWindow
  if (!doc || !ventana) {
    marco.remove()
    throw new Error('No se pudo abrir la vista de impresión.')
  }
  // El margen extra del alto evita que el redondeo empuje una segunda hoja.
  const pagina =
    formato === 'ticket'
      ? `size: 80mm ${Math.ceil(nodo.offsetHeight * MM_POR_PX) + 4}mm; margin: 0;`
      : 'size: A4; margin: 15mm;'
  doc.open()
  doc.write(`<!doctype html><title>Comprobante</title><style>@page { ${pagina} } body { margin: 0; }</style>${nodo.outerHTML}`)
  doc.close()
  await Promise.all(
    Array.from(doc.images).map((i) => (i.complete ? null : new Promise((listo) => (i.onload = i.onerror = listo)))),
  )
  ventana.onafterprint = () => marco.remove()
  ventana.focus()
  ventana.print()
}

/**
 * Comparte la tarjeta como imagen con el menú nativo del celular (WhatsApp
 * incluido). Devuelve false si el navegador no puede compartir archivos y
 * hay que usar el enlace wa.me.
 */
export async function compartirImagen(nodo: HTMLElement, codigo: string, texto: string): Promise<boolean> {
  const { toBlob } = await import('html-to-image')
  const blob = await toBlob(nodo, OPCIONES)
  if (!blob) return false
  const archivo = new File([blob], `giftcard-${codigo}.png`, { type: 'image/png' })
  if (!navigator.canShare?.({ files: [archivo] })) return false
  try {
    await navigator.share({ files: [archivo], text: texto })
  } catch (e) {
    // Cerrar el menú de compartir no es un error.
    if (!(e instanceof DOMException && e.name === 'AbortError')) throw e
  }
  return true
}
