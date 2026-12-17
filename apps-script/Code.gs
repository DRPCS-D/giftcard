/**
 * Gift Card Patachoca - Backend (Google Apps Script)
 *
 * Emite, envía y canjea gift cards. Los datos viven en Google Sheets y la
 * app (React, en Vercel) habla con este script por POST.
 *
 * Despliegue:
 *   Extensiones > Apps Script > pegar este archivo (y appsscript.json)
 *   > Implementar > Aplicación web
 *   > Ejecutar como: Yo | Quién tiene acceso: Cualquier usuario
 *
 * Primera vez: ejecuta la función `instalar` (botón Ejecutar en el editor, o
 * menú "Gift Card" de la hoja tras recargarla). Crea las pestañas y un admin
 * inicial (la contraseña aparece en el registro de ejecución, no queda guardada
 * en la hoja: solo su hash).
 * Funciona vinculado a un Sheet (Extensiones > Apps Script) o como proyecto
 * independiente (script.google.com): en ese caso crea el Sheet "Gift Card
 * Patachoca" en tu Drive y guarda su ID en la propiedad SPREADSHEET_ID.
 *
 * Pestañas (fila 1 = encabezados):
 *   "GiftCards":  id | codigo | comprador | destinatario | email | telefono | monto |
 *                 mensaje | notas | fechaEmision | fechaVencimiento | estado | fechaUso |
 *                 canjeadoPor | sucursalCanje | creadoPor | sucursalId | fechaAnulacion |
 *                 anuladoPor | motivoAnulacion | formaPago | telefonoComprador | tienda
 *   "Sucursales": id | nombre | direccion | activo
 *   "Usuarios":   usuario | password | rol | activo | sucursales | nombre
 *
 * Roles:
 *   admin    control total (usuarios, sucursales, todas las tarjetas).
 *   gerente  ve todas las tarjetas, emite, y anula/reenvía solo las de SU sucursal; también canjea.
 *   cajero   solo consulta y canjea.
 *
 * Seguridad: cada acción valida usuario y contraseña en el servidor (las
 * contraseñas se guardan con hash SHA-256 + sal), valida todos los datos,
 * toma usuario y sucursal de la sesión y canjea con bloqueo para que una
 * tarjeta no se pueda usar dos veces.
 */

var SHEET_GIFTCARDS = 'GiftCards';
var SHEET_SUCURSALES = 'Sucursales';
var SHEET_USUARIOS = 'Usuarios';

var MARCA = 'Gift Cards Fidelity Group';
// Deben coincidir con src/lib/tiendas.ts.
var TIENDAS = {
  PATACHOCA: {
    nombre: 'Patachoca', prefijo: 'PCH', logo: 'PATACHOCA', anchoLogo: 212, altoLogo: 22, acento: '#ffffff', franja: false,
    web: 'https://www.patachoca.com.py', whatsapp: 'https://wa.me/595984105482',
    pie: 'Tiendas Asunción y Ciudad del Este', color: '#0a6fa8', oscuro: '#221F32',
    degradado: '#0093D7 0%,#0a6fa8 60%,#221F32 130%', circulo1: '219,29,115', circulo2: '237,166,51'
  },
  ROCKSPORT: {
    nombre: 'Rock Sport', prefijo: 'RS', logo: 'ROCKSPORT', anchoLogo: 200, altoLogo: 30, acento: '#FFE500', franja: true,
    web: '', whatsapp: '', pie: 'Tiendas en Ciudad del Este', color: '#131313', oscuro: '#131313',
    degradado: '#131313 0%,#131313 100%', circulo1: '255,229,0', circulo2: '255,229,0',
    redes: [
      ['Facebook', 'https://www.facebook.com/RockSportPy/'],
      ['Instagram', 'https://www.instagram.com/rocksportpy/'],
      ['TikTok', 'https://www.tiktok.com/@rocksport.py']
    ]
  }
};
// public/logo-blanco.png incrustado: el email no depende de descargar el logo de otro sitio.
// public/rocksport-amarillo.png incrustado.
var LOGO_ROCKSPORT_BASE64 =
  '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' +
  '9+yPLvGqMgAAAABJRU5ErkJggg==';
var LOGO_BLANCO_BASE64 =
  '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';

// Índices de columnas (0-based).
var COL_GC = {
  id: 0, codigo: 1, comprador: 2, destinatario: 3, email: 4, telefono: 5, monto: 6,
  mensaje: 7, notas: 8, fechaEmision: 9, fechaVencimiento: 10, estado: 11, fechaUso: 12,
  canjeadoPor: 13, sucursalCanje: 14, creadoPor: 15, sucursalId: 16, fechaAnulacion: 17,
  anuladoPor: 18, motivoAnulacion: 19, formaPago: 20,
  telefonoComprador: 21, tienda: 22
};
var COL_SUC = { id: 0, nombre: 1, direccion: 2, activo: 3, tienda: 4 };
var COL_USR = { usuario: 0, password: 1, rol: 2, activo: 3, sucursales: 4, nombre: 5 };

var ESTADOS = ['ACTIVA', 'USADA', 'VENCIDA', 'ANULADA'];
var ROLES = ['admin', 'gerente', 'cajero'];
var FORMAS_PAGO = ['EFECTIVO', 'DEBITO', 'CREDITO', 'TRANSFERENCIA', 'QR'];

var MONTO_MINIMO = 150000;
var MONTO_MAXIMO = 100000000;
var MAX_INTENTOS = 10;
var VENTANA_INTENTOS_S = 900;

function doGet() {
  return jsonOut_({ ok: true, service: 'giftcard' });
}

function doPost(e) {
  var body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return jsonOut_({ ok: false, error: 'Solicitud inválida' });
  }

  try {
    switch (body.action) {
      case 'login':             return handleLogin_(body);
      case 'getRevisions':      return handleGetRevisions_(body);
      case 'listarGiftCards':   return handleListarGiftCards_(body);
      case 'crearGiftCard':     return handleCrearGiftCard_(body);
      case 'verificarGiftCard': return handleVerificarGiftCard_(body);
      case 'canjearGiftCard':   return handleCanjearGiftCard_(body);
      case 'anularGiftCard':    return handleAnularGiftCard_(body);
      case 'reenviarEmail':     return handleReenviarEmail_(body);
      case 'listSucursales':    return handleListSucursales_(body);
      case 'createSucursal':    return handleCreateSucursal_(body);
      case 'updateSucursal':    return handleUpdateSucursal_(body);
      case 'deleteSucursal':    return handleDeleteSucursal_(body);
      case 'listUsuarios':      return handleListUsuarios_(body);
      case 'createUsuario':     return handleCreateUsuario_(body);
      case 'updateUsuario':     return handleUpdateUsuario_(body);
      case 'deleteUsuario':     return handleDeleteUsuario_(body);
      case 'cambiarMiPassword': return handleCambiarMiPassword_(body);
      default:                  return jsonOut_({ ok: false, error: 'Acción desconocida' });
    }
  } catch (err) {
    // "codigo" deja que el frontend distinga una sesión caída de cualquier
    // otro error sin depender del texto del mensaje (ver requireAuth_).
    return jsonOut_({
      ok: false,
      error: err.message || ('Error del servidor: ' + err),
      codigo: err.codigo || ''
    });
  }
}

// ---------- Autenticación ----------

function handleLogin_(body) {
  var user = findUser_(body.usuario, body.password);
  if (!user) return jsonOut_({ ok: false, error: 'Usuario o contraseña incorrectos' });
  return jsonOut_({ ok: true, usuario: user.usuario, nombre: user.nombre, rol: user.rol, sucursales: user.sucursales });
}

/**
 * Valida credenciales y devuelve el usuario, o lanza error.
 * El error lleva codigo 'SESION' para que el frontend cierre la sesión en vez
 * de mostrar el error en cada pantalla (pasa si te desactivan, te renombran o
 * te cambian la contraseña mientras estabas dentro).
 */
function requireAuth_(body) {
  var user = findUser_(body.usuario, body.password);
  if (!user) {
    var e = new Error('Sesión no válida. Vuelve a iniciar sesión.');
    e.codigo = 'SESION';
    throw e;
  }
  return user;
}

/** Valida que el usuario tenga uno de los roles indicados, o lanza error. */
function requireRol_(body, roles) {
  var user = requireAuth_(body);
  if (roles.indexOf(user.rol) === -1) throw new Error('No autorizado para esta acción.');
  return user;
}

function requireAdmin_(body) {
  return requireRol_(body, ['admin']);
}

/** Admin o gerente: pueden emitir, anular y reenviar. */
function requireGestion_(body) {
  return requireRol_(body, ['admin', 'gerente']);
}

/**
 * Busca un usuario activo con usuario y contraseña coincidentes.
 * Devuelve { usuario, rol, activo, nombre, sucursales } o null.
 * Tras MAX_INTENTOS fallos seguidos para un mismo usuario, rechaza todo
 * intento de ese usuario durante VENTANA_INTENTOS_S segundos.
 */
function findUser_(usuario, password) {
  var nombre = String(usuario || '').trim();
  var pass = String(password || '');
  if (!nombre || !pass) return null;

  var cache = CacheService.getScriptCache();
  var claveCache = 'fallos_' + nombre.toUpperCase().slice(0, 100);
  var fallos = Number(cache.get(claveCache)) || 0;
  if (fallos >= MAX_INTENTOS) {
    throw new Error('Demasiados intentos fallidos. Espera unos minutos e intenta de nuevo.');
  }

  var sheet = getSheet_(SHEET_USUARIOS);
  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    var rowUsuario = String(rows[i][COL_USR.usuario]).trim();
    // El usuario no distingue mayúsculas/minúsculas; la contraseña sí.
    if (rowUsuario.toUpperCase() !== nombre.toUpperCase()) continue;
    if (!passwordCoincide_(sheet, i + 1, rows[i][COL_USR.password], pass)) break;
    if (!esActivo_(rows[i][COL_USR.activo])) return null;
    if (fallos) cache.remove(claveCache);
    return {
      usuario: rowUsuario,
      rol: normalizarRol_(rows[i][COL_USR.rol]),
      activo: true,
      nombre: String(rows[i][COL_USR.nombre] || '').trim(),
      sucursales: parseSucursales_(rows[i][COL_USR.sucursales])
    };
  }

  if (!fallos) cache.put(claveCache, '1', VENTANA_INTENTOS_S);
  else cache.put(claveCache, String(fallos + 1), VENTANA_INTENTOS_S);
  return null;
}

// ---------- Contraseñas (SHA-256 con sal) ----------

function sha256Hex_(texto) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, texto, Utilities.Charset.UTF_8);
  return bytes.map(function (b) {
    var h = (b < 0 ? b + 256 : b).toString(16);
    return h.length === 1 ? '0' + h : h;
  }).join('');
}

/** "h1$<sal>$<hash>" */
function hashPassword_(password) {
  var sal = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  return 'h1$' + sal + '$' + sha256Hex_(sal + password);
}

/**
 * Compara la contraseña con lo guardado. Si la celda aún tiene una contraseña
 * en texto plano (por ejemplo, escrita a mano en la hoja), la acepta una vez y
 * la reemplaza por su hash.
 */
function passwordCoincide_(sheet, fila, guardado, password) {
  var g = String(guardado);
  var partes = g.split('$');
  if (partes.length === 3 && partes[0] === 'h1') {
    return constanteIgual_(sha256Hex_(partes[1] + password), partes[2]);
  }
  if (!constanteIgual_(g, password)) return false;
  sheet.getRange(fila, COL_USR.password + 1).setValue(hashPassword_(password));
  return true;
}

/** Comparación sin salida temprana. */
function constanteIgual_(a, b) {
  if (a.length !== b.length) return false;
  var d = 0;
  for (var i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// ---------- Gift cards ----------

/** Admin y gerente ven todas las tarjetas (se canjean en cualquier sucursal). El cajero no lista. */
function handleListarGiftCards_(body) {
  var user = requireGestion_(body);
  var sheet = getSheet_(SHEET_GIFTCARDS);
  var rows = sheet.getDataRange().getValues();
  var hoy = hoyISO_();
  var giftcards = [];
  var cambios = [];

  for (var i = 1; i < rows.length; i++) {
    if (!String(rows[i][COL_GC.id]).trim()) continue;
    var gc = rowToGiftCard_(rows[i]);
    if (gc.estado === 'ACTIVA' && gc.fechaVencimiento && gc.fechaVencimiento < hoy) {
      gc.estado = 'VENCIDA';
      cambios.push(i + 1);
    }
    giftcards.push(gc);
  }

  // Persiste los vencimientos descubiertos (una sola escritura por fila, fuera del bucle de lectura).
  if (cambios.length) {
    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      cambios.forEach(function (fila) {
        var celda = sheet.getRange(fila, COL_GC.estado + 1);
        if (String(celda.getValue()).toUpperCase() === 'ACTIVA') celda.setValue('VENCIDA');
      });
      bumpRevision_('giftcards');
    } finally {
      lock.releaseLock();
    }
  }

  // Las filas se agregan en orden cronológico: la última es la más nueva.
  giftcards.reverse();
  return jsonOut_({ ok: true, giftcards: giftcards });
}

function handleCrearGiftCard_(body) {
  var user = requireGestion_(body);

  var tienda = String(body.tienda || '').trim().toUpperCase();
  var comprador = limpiar_(body.comprador, 30);
  var destinatario = limpiar_(body.destinatario, 30);
  var mensaje = limpiar_(body.mensaje, 50) || 'Con mucho cariño';
  var email = limpiar_(body.email, 120);
  var telefono = limpiar_(body.telefono, 25);
  var telefonoComprador = limpiar_(body.telefonoComprador, 25);
  var notas = limpiar_(body.notas, 50);
  var monto = Number(body.monto);
  var vencimiento = String(body.fechaVencimiento || '').trim();
  var formaPago = String(body.formaPago || '').trim().toUpperCase();

  if (!TIENDAS.hasOwnProperty(tienda)) throw new Error('Elegí para qué tienda es.');
  if (!comprador) throw new Error('Falta el nombre del comprador.');
  if (!destinatario) throw new Error('Falta el nombre del destinatario.');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('El email no es válido.');
  if (!telefonoComprador) throw new Error('Falta el teléfono del comprador.');
  if (!telefono) throw new Error('Falta el teléfono del destinatario.');
  if (!/^[0-9+()\s-]{6,25}$/.test(telefono)) throw new Error('El teléfono del destinatario no es válido.');
  if (!/^[0-9+()\s-]{6,25}$/.test(telefonoComprador)) throw new Error('El teléfono del comprador no es válido.');
  if (!isFinite(monto) || Math.floor(monto) !== monto || monto < MONTO_MINIMO || monto > MONTO_MAXIMO) {
    throw new Error('El monto debe ser un número entero entre ' + MONTO_MINIMO + ' y ' + MONTO_MAXIMO + ' Gs.');
  }
  if (!fechaIsoValida_(vencimiento)) throw new Error('La fecha de vencimiento no es válida.');
  if (vencimiento < hoyISO_()) throw new Error('La fecha de vencimiento no puede ser anterior a hoy.');
  if (FORMAS_PAGO.indexOf(formaPago) === -1) throw new Error('Elige la forma de pago.');

  // El gerente emite solo en su sucursal y para la tienda de ella. El admin emite para
  // cualquiera; queda con su sucursal solo si es de la misma tienda.
  var propia = user.sucursales.length ? filaPorId_(getSheet_(SHEET_SUCURSALES), COL_SUC.id, user.sucursales[0]) : null;
  var tiendaPropia = propia ? rowToSucursal_(propia.valores).tienda : '';
  if (user.rol === 'gerente' && tiendaPropia !== tienda) {
    throw new Error('Solo podés generar gift cards de la tienda de tu sucursal.');
  }
  var sucursalId = tiendaPropia === tienda ? user.sucursales[0] : '';

  var sheet = getSheet_(SHEET_GIFTCARDS);
  var id = Utilities.getUuid();
  var codigo;
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    codigo = generarCodigoUnico_(sheet, TIENDAS[tienda].prefijo);
    var fila = [];
    fila[COL_GC.id] = id;
    fila[COL_GC.codigo] = codigo;
    fila[COL_GC.comprador] = comprador;
    fila[COL_GC.destinatario] = destinatario;
    fila[COL_GC.email] = email;
    fila[COL_GC.telefono] = telefono;
    fila[COL_GC.monto] = String(monto);
    fila[COL_GC.mensaje] = mensaje;
    fila[COL_GC.notas] = notas;
    fila[COL_GC.fechaEmision] = hoyISO_();
    fila[COL_GC.fechaVencimiento] = vencimiento;
    fila[COL_GC.estado] = 'ACTIVA';
    fila[COL_GC.fechaUso] = '';
    fila[COL_GC.canjeadoPor] = '';
    fila[COL_GC.sucursalCanje] = '';
    fila[COL_GC.creadoPor] = user.usuario;
    fila[COL_GC.sucursalId] = sucursalId;
    fila[COL_GC.fechaAnulacion] = '';
    fila[COL_GC.anuladoPor] = '';
    fila[COL_GC.motivoAnulacion] = '';
    fila[COL_GC.formaPago] = formaPago;
    fila[COL_GC.telefonoComprador] = telefonoComprador;
    fila[COL_GC.tienda] = tienda;
    agregarFilaTexto_(sheet, fila);
    bumpRevision_('giftcards');
  } finally {
    lock.releaseLock();
  }

  // La tarjeta ya está guardada: si el email falla no se pierde ni se duplica,
  // se avisa y se puede reenviar desde la lista.
  var emailEnviado = false;
  var emailError = '';
  if (email) {
    try {
      enviarEmailGiftCard_({
        tienda: tienda, codigo: codigo, comprador: comprador, destinatario: destinatario, email: email,
        monto: monto, mensaje: mensaje, notas: notas, fechaVencimiento: vencimiento
      });
      emailEnviado = true;
    } catch (err) {
      emailError = err.message || String(err);
    }
  }
  return jsonOut_({ ok: true, id: id, codigo: codigo, emailEnviado: emailEnviado, emailError: emailError });
}

/** Consulta un código (todos los roles autenticados). */
function handleVerificarGiftCard_(body) {
  var user = requireAuth_(body);
  var encontrada = buscarPorCodigo_(getSheet_(SHEET_GIFTCARDS), body.codigo);
  if (!encontrada) return jsonOut_({ ok: true, encontrada: false });
  var gc = rowToGiftCard_(encontrada.valores);
  if (gc.estado === 'ACTIVA' && gc.fechaVencimiento < hoyISO_()) gc.estado = 'VENCIDA';
  return jsonOut_({
    ok: true,
    encontrada: true,
    estado: gc.estado,
    tienda: gc.tienda,
    bloqueo: bloqueoDeTienda_(user, gc),
    codigo: gc.codigo,
    comprador: gc.comprador,
    destinatario: gc.destinatario,
    monto: gc.monto,
    fechaVencimiento: gc.fechaVencimiento,
    fechaUso: gc.fechaUso,
    canjeadoPor: gc.canjeadoPor,
    sucursalCanje: gc.sucursalCanje
  });
}

/**
 * Canje atómico: con el bloqueo tomado se vuelve a leer la fila y solo se
 * marca USADA si sigue ACTIVA y vigente, así dos cajas no pueden canjear la
 * misma tarjeta a la vez.
 */
function handleCanjearGiftCard_(body) {
  var user = requireAuth_(body);
  var sheet = getSheet_(SHEET_GIFTCARDS);

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var encontrada = buscarPorCodigo_(sheet, body.codigo);
    if (!encontrada) throw new Error('Código no encontrado.');
    var gc = rowToGiftCard_(encontrada.valores);
    if (gc.estado === 'USADA') throw new Error('Esta gift card ya fue canjeada.');
    if (gc.estado === 'ANULADA') throw new Error('Esta gift card fue anulada.');
    if (gc.estado === 'VENCIDA' || gc.fechaVencimiento < hoyISO_()) throw new Error('Esta gift card está vencida.');

    var bloqueo = bloqueoDeTienda_(user, gc);
    if (bloqueo) throw new Error(bloqueo);

    var fila = encontrada.indice;
    sheet.getRange(fila, COL_GC.estado + 1).setValue('USADA');
    sheet.getRange(fila, COL_GC.fechaUso + 1).setValue(ahoraLocal_());
    sheet.getRange(fila, COL_GC.canjeadoPor + 1).setValue(user.usuario);
    sheet.getRange(fila, COL_GC.sucursalCanje + 1).setValue(nombreSucursal_(user.sucursales[0]));
    bumpRevision_('giftcards');
  } finally {
    lock.releaseLock();
  }
  return jsonOut_({ ok: true });
}

function handleAnularGiftCard_(body) {
  var user = requireGestion_(body);
  var motivo = limpiar_(body.motivo, 100);
  var sheet = getSheet_(SHEET_GIFTCARDS);

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var encontrada = filaPorId_(sheet, COL_GC.id, body.id);
    if (!encontrada) throw new Error('La gift card ya no existe.');
    var gc = rowToGiftCard_(encontrada.valores);
    requireSucursalDe_(user, gc);
    if (gc.estado !== 'ACTIVA') throw new Error('Solo se pueden anular tarjetas activas.');

    var fila = encontrada.indice;
    sheet.getRange(fila, COL_GC.estado + 1).setValue('ANULADA');
    sheet.getRange(fila, COL_GC.fechaAnulacion + 1).setValue(ahoraLocal_());
    sheet.getRange(fila, COL_GC.anuladoPor + 1).setValue(user.usuario);
    sheet.getRange(fila, COL_GC.motivoAnulacion + 1).setValue(motivo);
    bumpRevision_('giftcards');
  } finally {
    lock.releaseLock();
  }
  return jsonOut_({ ok: true });
}

function handleReenviarEmail_(body) {
  var user = requireGestion_(body);
  var encontrada = filaPorId_(getSheet_(SHEET_GIFTCARDS), COL_GC.id, body.id);
  if (!encontrada) throw new Error('La gift card ya no existe.');
  var gc = rowToGiftCard_(encontrada.valores);
  requireSucursalDe_(user, gc);
  if (!gc.email) throw new Error('La tarjeta no tiene email cargado.');
  if (gc.estado !== 'ACTIVA') throw new Error('Solo se reenvían tarjetas activas.');
  enviarEmailGiftCard_(gc);
  return jsonOut_({ ok: true });
}

/**
 * Cada tarjeta se canjea solo en sucursales de su tienda. Devuelve el motivo del
 * rechazo, o '' si puede. El admin puede canjear cualquiera.
 */
function bloqueoDeTienda_(user, gc) {
  if (user.rol === 'admin') return '';
  if (!user.sucursales.length) return 'Tu usuario no tiene una sucursal asignada.';
  var encontrada = filaPorId_(getSheet_(SHEET_SUCURSALES), COL_SUC.id, user.sucursales[0]);
  if (!encontrada) return 'Tu sucursal ya no existe.';
  if (rowToSucursal_(encontrada.valores).tienda === gc.tienda) return '';
  var nombre = TIENDAS[gc.tienda].nombre;
  return 'Esta gift card es de ' + nombre + ': solo se canjea en sucursales ' + nombre + '.';
}

/** El gerente solo opera sobre tarjetas de su sucursal. */
function requireSucursalDe_(user, gc) {
  if (user.rol === 'gerente' && user.sucursales.indexOf(gc.sucursalId) === -1) {
    throw new Error('Esta gift card pertenece a otra sucursal.');
  }
}

/** Código PCH-XXXX-XXXX o RS-XXXX-XXXX (según la tienda) sin caracteres ambiguos (I, O, 0, 1), con bytes de UUID v4 y sin repetir. */
function generarCodigoUnico_(sheet, prefijo) {
  var existentes = {};
  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) existentes[String(rows[i][COL_GC.codigo]).trim()] = true;

  for (var intento = 0; intento < 20; intento++) {
    var codigo = generarCodigo_(prefijo);
    if (!existentes[codigo]) return codigo;
  }
  throw new Error('No se pudo generar un código único. Intenta de nuevo.');
}

function generarCodigo_(prefijo) {
  var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 símbolos: 256 % 32 == 0, sin sesgo
  // Dos UUID v4 sin guiones; se descartan los nibbles fijos de versión/variante.
  var hex = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  var aleatorio = hex.slice(0, 12) + hex.slice(13, 16) + hex.slice(17, 32);
  var out = '';
  for (var i = 0; i < 8; i++) {
    out += chars.charAt(parseInt(aleatorio.substr(i * 2, 2), 16) % 32);
  }
  return prefijo + '-' + out.slice(0, 4) + '-' + out.slice(4);
}

function buscarPorCodigo_(sheet, codigo) {
  var buscado = String(codigo || '').trim().toUpperCase();
  if (!/^(PCH|RS|PAT)-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(buscado)) return null;
  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][COL_GC.codigo]).trim().toUpperCase() === buscado) {
      return { indice: i + 1, valores: rows[i] };
    }
  }
  return null;
}

function rowToGiftCard_(row) {
  return {
    id: String(row[COL_GC.id]).trim(),
    codigo: String(row[COL_GC.codigo]).trim(),
    comprador: String(row[COL_GC.comprador]),
    destinatario: String(row[COL_GC.destinatario]),
    email: String(row[COL_GC.email]),
    telefono: String(row[COL_GC.telefono]),
    monto: Number(row[COL_GC.monto]) || 0,
    mensaje: String(row[COL_GC.mensaje]),
    notas: String(row[COL_GC.notas]),
    fechaEmision: fechaTexto_(row[COL_GC.fechaEmision], 'yyyy-MM-dd'),
    fechaVencimiento: fechaTexto_(row[COL_GC.fechaVencimiento], 'yyyy-MM-dd'),
    estado: normalizarEstado_(row[COL_GC.estado]),
    fechaUso: fechaTexto_(row[COL_GC.fechaUso], 'yyyy-MM-dd HH:mm'),
    canjeadoPor: String(row[COL_GC.canjeadoPor]),
    sucursalCanje: String(row[COL_GC.sucursalCanje]),
    creadoPor: String(row[COL_GC.creadoPor]),
    sucursalId: String(row[COL_GC.sucursalId]).trim(),
    fechaAnulacion: fechaTexto_(row[COL_GC.fechaAnulacion], 'yyyy-MM-dd HH:mm'),
    anuladoPor: String(row[COL_GC.anuladoPor]),
    motivoAnulacion: String(row[COL_GC.motivoAnulacion]),
    // Las tarjetas anteriores a esta columna no la tienen.
    formaPago: String(row[COL_GC.formaPago] || ''),
    telefonoComprador: String(row[COL_GC.telefonoComprador] || ''),
    // Las tarjetas anteriores a elegir tienda son de Patachoca.
    tienda: String(row[COL_GC.tienda] || '') === 'ROCKSPORT' ? 'ROCKSPORT' : 'PATACHOCA'
  };
}

// ---------- Email ----------

function esc_(texto) {
  return String(texto === null || texto === undefined ? '' : texto)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function fechaCorta_(iso) {
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
  return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
}

function formatoGs_(n) {
  return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function descargarBlob_(url, nombre) {
  var resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (resp.getResponseCode() !== 200) return null;
  return resp.getBlob().setName(nombre);
}

function enviarEmailGiftCard_(gc) {
  var marca = TIENDAS[gc.tienda];
  var imagenes = {};
  var logo = marca.logo === 'ROCKSPORT' ? LOGO_ROCKSPORT_BASE64 : LOGO_BLANCO_BASE64;
  imagenes.logo = Utilities.newBlob(Utilities.base64Decode(logo), 'image/png', 'logo.png');
  var qr = null;
  try {
    qr = descargarBlob_('https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=4&data=' + encodeURIComponent(gc.codigo), 'qr.png');
  } catch (e) {}
  if (qr) imagenes.qr = qr;

  MailApp.sendEmail(
    gc.email,
    gc.comprador + ' te regaló una Gift Card ' + marca.nombre,
    'Tu Gift Card ' + marca.nombre + ': código ' + gc.codigo + ' por ' + formatoGs_(gc.monto) + ' Gs, válida hasta el ' + fechaCorta_(gc.fechaVencimiento) + '.',
    { htmlBody: htmlEmailGiftCard_(gc, !!qr), name: 'Gift Card ' + marca.nombre, inlineImages: imagenes }
  );
}

/**
 * Cuerpo del email. La tarjeta imita a TarjetaVisual.tsx de la app, armada con
 * tablas porque los clientes de correo no respetan flex ni posiciones absolutas.
 */
function htmlEmailGiftCard_(gc, conQr) {
  var marca = TIENDAS[gc.tienda];
  var titulos = "font-family:Poppins,'Trebuchet MS',Arial,sans-serif;";
  var rotulo = 'font-size:11px;letter-spacing:1px;text-transform:uppercase;opacity:.75;';
  var fondo = 'background-color:' + marca.color + ';' +
    'background-image:radial-gradient(circle at 100% 0%,rgba(255,255,255,.08) 110px,rgba(255,255,255,0) 111px),' +
    'radial-gradient(circle at 4% 104%,rgba(' + marca.circulo1 + ',.28) 100px,rgba(' + marca.circulo1 + ',0) 101px),' +
    'radial-gradient(circle at 66% 108%,rgba(' + marca.circulo2 + ',.2) 56px,rgba(' + marca.circulo2 + ',0) 57px),' +
    'linear-gradient(135deg,' + marca.degradado + ');';

  var franja = marca.franja
    ? '<tr><td height="10" style="height:10px;font-size:0;line-height:0;background-color:#FFE500;background-image:repeating-linear-gradient(135deg,#FFE500 0,#FFE500 12px,#111111 12px,#111111 24px)">&nbsp;</td></tr>'
    : '';

  var tarjeta =
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="' + fondo + 'border-radius:22px;overflow:hidden;color:#ffffff">' +
    franja +
    '<tr><td class="gc" style="padding:24px 26px 22px">' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>' +
  '<td style="vertical-align:middle"><img class="gc-logo" src="cid:logo" alt="' + marca.nombre + '" width="' + marca.anchoLogo + '" height="' + marca.altoLogo + '" style="display:block;color:#ffffff"></td>' +
        '<td align="right" style="vertical-align:middle">' +
          '<span style="' + titulos + 'display:inline-block;font-weight:600;font-size:11px;letter-spacing:2px;text-transform:uppercase;white-space:nowrap;background-color:rgba(255,255,255,.18);border-radius:999px;padding:5px 12px">Gift Card</span>' +
        '</td>' +
      '</tr></table>' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:20px"><tr>' +
        '<td style="vertical-align:top;padding-right:12px">' +
          '<div style="' + rotulo + '">Para</div>' +
          '<div style="' + titulos + 'font-weight:600;font-size:22px;line-height:1.2;word-break:break-word">' + esc_(gc.destinatario) + '</div>' +
          '<div style="margin-top:6px;font-size:14px;opacity:.9;word-break:break-word">' + esc_(gc.mensaje) + '</div>' +
          '<div class="gc-monto" style="' + titulos + 'margin-top:16px;font-weight:700;font-size:38px;line-height:1.1;color:' + marca.acento + '">' + formatoGs_(gc.monto) + ' Gs</div>' +
        '</td>' +
        (conQr
          ? '<td align="right" style="vertical-align:top;width:1%">' +
              '<div style="background-color:#ffffff;border-radius:14px;padding:7px;line-height:0;display:inline-block">' +
                '<img class="gc-qr" src="cid:qr" alt="Código QR" width="112" height="112" style="display:block">' +
              '</div>' +
            '</td>'
          : '') +
      '</tr></table>' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:28px"><tr>' +
        '<td style="vertical-align:bottom">' +
          '<div style="' + rotulo + '">Código</div>' +
          '<div class="gc-codigo" style="font-family:\'Courier New\',monospace;font-weight:700;font-size:21px;letter-spacing:2px;white-space:nowrap;color:' + marca.acento + '">' + esc_(gc.codigo) + '</div>' +
        '</td>' +
        '<td align="right" style="vertical-align:bottom;font-size:11px">' +
          '<div style="' + rotulo + '">Válida hasta</div>' +
          '<div style="font-weight:600;font-size:15px">' + esc_(fechaCorta_(gc.fechaVencimiento)) + '</div>' +
          '<div style="opacity:.75;margin-top:2px">Personal e intransferible</div>' +
        '</td>' +
      '</tr></table>' +
    '</td></tr>' + franja + '</table>';

  return '<style>@media (max-width:480px){' +
      '.gc{padding:18px 16px !important}' +
      '.gc-logo{width:150px !important;height:auto !important}' +
      '.gc-monto{font-size:27px !important}' +
      '.gc-qr{width:88px !important;height:88px !important}' +
      '.gc-codigo{font-size:16px !important;letter-spacing:1px !important}' +
    '}</style>' +
    '<div style="background:#f0f4f8;padding:24px 10px;font-family:Rubik,Arial,Helvetica,sans-serif">' +
    '<div style="max-width:600px;margin:0 auto">' +
      '<p style="margin:0 0 6px;font-size:18px;color:#221F32">¡Hola, <strong>' + esc_(gc.destinatario) + '</strong>!</p>' +
      '<p style="margin:0 0 18px;color:#555555;font-size:15px">' + esc_(gc.comprador) + ' te regaló una Gift Card ' + marca.nombre + '.</p>' +
      tarjeta +
      '<p style="margin:20px 0;color:#555555;font-size:14px;text-align:center">Canjeala en cualquier sucursal ' + marca.nombre + ' mostrando el código QR o el código.</p>' +
      '<div style="background:' + marca.oscuro + ';border-radius:14px;color:#cbd5e0;padding:16px 20px;text-align:center;font-size:12px;line-height:1.7">' +
        (marca.web
          ? '<a href="' + marca.web + '" style="color:#ffffff;text-decoration:none">' + marca.web.replace('https://', '') + '</a> · ' +
            '<a href="' + marca.whatsapp + '" style="color:#ffffff;text-decoration:none">WhatsApp</a><br>'
          : '') +
        (marca.redes || []).map(function (r) {
          return '<a href="' + r[1] + '" style="color:' + marca.acento + ';text-decoration:none">' + r[0] + '</a>';
        }).join(' · ') + (marca.redes ? '<br>' : '') +
        marca.pie +
      '</div>' +
    '</div></div>';
}

/**
 * Diagnóstico: escribe tu correo en `destino` y ejecuta esta función desde el
 * editor. El registro de ejecución muestra el cupo del día y si el envío falla.
 */
function probarEmail() {
  var destino = '';
  if (!destino) throw new Error('Escribe tu correo en la variable "destino" de probarEmail.');
  Logger.log('Envíos disponibles hoy: ' + MailApp.getRemainingDailyQuota());
  MailApp.sendEmail(destino, 'Prueba de correo - ' + MARCA, 'Si lees esto, el script puede enviar correos.', { name: MARCA });
  Logger.log('Correo de prueba enviado a ' + destino);
}

// ---------- Revisiones (caché del frontend) ----------
// Cada tabla lleva un contador que sube con cada alta, edición o baja; el
// frontend lo consulta para saber si tiene que volver a bajar los datos.
// Siempre se llama con el lock tomado. Editar el Sheet a mano NO lo
// incrementa: para eso está el botón "Actualizar" de la app.

function bumpRevision_(key) {
  var props = PropertiesService.getScriptProperties();
  var actual = Number(props.getProperty('rev_' + key)) || 0;
  props.setProperty('rev_' + key, String(actual + 1));
}

function handleGetRevisions_(body) {
  requireAuth_(body);
  var props = PropertiesService.getScriptProperties().getProperties();
  var revisiones = {};
  ['giftcards', 'sucursales', 'usuarios'].forEach(function (k) {
    revisiones[k] = Number(props['rev_' + k]) || 0;
  });
  return jsonOut_({ ok: true, revisiones: revisiones });
}

// ---------- Sucursales ----------

/** Todos los autenticados las leen: se necesitan para mostrar nombres. */
function handleListSucursales_(body) {
  requireAuth_(body);
  var rows = getSheet_(SHEET_SUCURSALES).getDataRange().getValues();
  var sucursales = [];
  for (var i = 1; i < rows.length; i++) {
    if (!String(rows[i][COL_SUC.id]).trim()) continue;
    sucursales.push(rowToSucursal_(rows[i]));
  }
  sucursales.sort(function (a, b) { return a.nombre.localeCompare(b.nombre); });
  return jsonOut_({ ok: true, sucursales: sucursales });
}

function handleCreateSucursal_(body) {
  requireAdmin_(body);
  var nombre = limpiar_(body.nombre, 60);
  var direccion = limpiar_(body.direccion, 150);
  if (!nombre) throw new Error('El nombre es obligatorio.');
  var tienda = String(body.tienda || '').trim().toUpperCase();
  if (!TIENDAS.hasOwnProperty(tienda)) throw new Error('Elegí la tienda de la sucursal.');

  var sheet = getSheet_(SHEET_SUCURSALES);
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (sucursalPorNombre_(sheet, nombre)) throw new Error('Ya existe una sucursal con ese nombre.');
    agregarFilaTexto_(sheet, [Utilities.getUuid().slice(0, 8), nombre, direccion, true, tienda]);
    bumpRevision_('sucursales');
  } finally {
    lock.releaseLock();
  }
  return jsonOut_({ ok: true });
}

function handleUpdateSucursal_(body) {
  requireAdmin_(body);
  var id = String(body.id || '').trim();
  var nombre = limpiar_(body.nombre, 60);
  var direccion = limpiar_(body.direccion, 150);
  var activo = body.activo !== false;
  if (!nombre) throw new Error('El nombre es obligatorio.');
  var tienda = String(body.tienda || '').trim().toUpperCase();
  if (!TIENDAS.hasOwnProperty(tienda)) throw new Error('Elegí la tienda de la sucursal.');

  var sheet = getSheet_(SHEET_SUCURSALES);
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var encontrada = filaPorId_(sheet, COL_SUC.id, id);
    if (!encontrada) throw new Error('La sucursal ya no existe.');
    var otra = sucursalPorNombre_(sheet, nombre);
    if (otra && otra !== encontrada.indice) throw new Error('Ya existe una sucursal con ese nombre.');
    sheet.getRange(encontrada.indice, COL_SUC.nombre + 1).setValue(nombre);
    sheet.getRange(encontrada.indice, COL_SUC.direccion + 1).setValue(direccion);
    sheet.getRange(encontrada.indice, COL_SUC.activo + 1).setValue(activo);
    sheet.getRange(encontrada.indice, COL_SUC.tienda + 1).setValue(tienda);
    bumpRevision_('sucursales');
  } finally {
    lock.releaseLock();
  }
  return jsonOut_({ ok: true });
}

/** Solo se borra si no tiene gift cards ni usuarios; si tiene, hay que desactivarla. */
function handleDeleteSucursal_(body) {
  requireAdmin_(body);
  var id = String(body.id || '').trim();
  var sheet = getSheet_(SHEET_SUCURSALES);

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var encontrada = filaPorId_(sheet, COL_SUC.id, id);
    if (!encontrada) throw new Error('La sucursal ya no existe.');

    var tarjetas = getSheet_(SHEET_GIFTCARDS).getDataRange().getValues();
    for (var i = 1; i < tarjetas.length; i++) {
      if (String(tarjetas[i][COL_GC.sucursalId]).trim() === id) {
        throw new Error('La sucursal tiene gift cards emitidas. Desactívala en lugar de borrarla.');
      }
    }
    var usuarios = getSheet_(SHEET_USUARIOS).getDataRange().getValues();
    for (var j = 1; j < usuarios.length; j++) {
      if (parseSucursales_(usuarios[j][COL_USR.sucursales]).indexOf(id) !== -1) {
        throw new Error('La sucursal tiene usuarios asignados. Desactívala en lugar de borrarla.');
      }
    }

    borrarFila_(sheet, encontrada.indice);
    bumpRevision_('sucursales');
  } finally {
    lock.releaseLock();
  }
  return jsonOut_({ ok: true });
}

/** Devuelve el índice (1-based) de la sucursal con ese nombre, o 0. */
function sucursalPorNombre_(sheet, nombre) {
  var buscado = String(nombre).trim().toUpperCase();
  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][COL_SUC.nombre]).trim().toUpperCase() === buscado) return i + 1;
  }
  return 0;
}

function nombreSucursal_(id) {
  if (!id) return '';
  var encontrada = filaPorId_(getSheet_(SHEET_SUCURSALES), COL_SUC.id, id);
  return encontrada ? String(encontrada.valores[COL_SUC.nombre]).trim() : '';
}

// ---------- Usuarios ----------

function handleListUsuarios_(body) {
  requireAdmin_(body);
  var rows = getSheet_(SHEET_USUARIOS).getDataRange().getValues();
  var usuarios = [];
  for (var i = 1; i < rows.length; i++) {
    var nombre = String(rows[i][COL_USR.usuario]).trim();
    if (!nombre) continue;
    usuarios.push({
      usuario: nombre,
      rol: normalizarRol_(rows[i][COL_USR.rol]),
      nombre: String(rows[i][COL_USR.nombre] || '').trim(),
      activo: esActivo_(rows[i][COL_USR.activo]),
      sucursales: parseSucursales_(rows[i][COL_USR.sucursales])
    });
  }
  return jsonOut_({ ok: true, usuarios: usuarios });
}

function handleCreateUsuario_(body) {
  requireAdmin_(body);
  var nombre = String(body.nuevoUsuario || '').trim().toUpperCase(); // nombres siempre en mayúsculas
  var password = String(body.nuevaPassword || '');
  var rol = normalizarRol_(body.rol);
  var activo = body.activo !== false;
  var nombreCompleto = limpiar_(body.nombre, 80);
  var sucursales = validarSucursalesDeRol_(rol, body.sucursales);

  if (!nombre) throw new Error('El nombre de usuario es obligatorio.');
  if (!/^[A-Z0-9._-]{2,30}$/.test(nombre)) throw new Error('El usuario solo puede llevar letras, números, punto, guion y guion bajo (2 a 30).');
  validarPassword_(password);

  var sheet = getSheet_(SHEET_USUARIOS);
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (usuarioExiste_(sheet, nombre)) throw new Error('Ya existe un usuario con ese nombre.');
    agregarFilaTexto_(sheet, [nombre, hashPassword_(password), rol, activo, sucursales.join(','), nombreCompleto]);
    bumpRevision_('usuarios');
  } finally {
    lock.releaseLock();
  }
  return jsonOut_({ ok: true });
}

function handleUpdateUsuario_(body) {
  requireAdmin_(body);
  var nombre = String(body.targetUsuario || '').trim();
  if (!nombre) throw new Error('Falta el usuario a editar.');
  var rol = normalizarRol_(body.rol);
  var activo = body.activo !== false;
  var nombreCompleto = limpiar_(body.nombre, 80);
  var nuevaPassword = String(body.nuevaPassword || '');
  var nuevoNombre = String(body.nuevoUsuario || '').trim().toUpperCase();
  var sucursales = validarSucursalesDeRol_(rol, body.sucursales);
  if (nuevaPassword) validarPassword_(nuevaPassword);
  if (nuevoNombre && !/^[A-Z0-9._-]{2,30}$/.test(nuevoNombre)) throw new Error('El usuario solo puede llevar letras, números, punto, guion y guion bajo (2 a 30).');

  var sheet = getSheet_(SHEET_USUARIOS);
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  var seRenombra;
  try {
    var encontrada = usuarioPorNombre_(sheet, nombre);
    if (!encontrada) throw new Error('El usuario ya no existe.');

    // Evita dejar el sistema sin ningún Admin activo.
    var eraAdminActivo = normalizarRol_(encontrada.valores[COL_USR.rol]) === 'admin' && esActivo_(encontrada.valores[COL_USR.activo]);
    if (eraAdminActivo && !(rol === 'admin' && activo) && contarAdminsActivos_(sheet) <= 1) {
      throw new Error('No puedes quitar el último Admin activo.');
    }

    // Renombrar es opcional: solo si viene un nombre distinto al actual.
    seRenombra = !!nuevoNombre && nuevoNombre !== nombre.toUpperCase();
    if (seRenombra && usuarioExiste_(sheet, nuevoNombre)) throw new Error('Ya existe un usuario con ese nombre.');

    var fila = encontrada.indice;
    if (seRenombra) {
      sheet.getRange(fila, COL_USR.usuario + 1).setValue(nuevoNombre);
      renombrarEnGiftCards_(String(encontrada.valores[COL_USR.usuario]).trim(), nuevoNombre);
    }
    sheet.getRange(fila, COL_USR.rol + 1).setValue(rol);
    sheet.getRange(fila, COL_USR.activo + 1).setValue(activo);
    sheet.getRange(fila, COL_USR.sucursales + 1).setValue(sucursales.join(','));
    sheet.getRange(fila, COL_USR.nombre + 1).setValue(nombreCompleto);
    if (nuevaPassword) sheet.getRange(fila, COL_USR.password + 1).setValue(hashPassword_(nuevaPassword));
    bumpRevision_('usuarios');
  } finally {
    lock.releaseLock();
  }
  return jsonOut_({ ok: true, usuario: seRenombra ? nuevoNombre : nombre.toUpperCase() });
}

/** Mantiene el historial (quién emitió, canjeó o anuló) al renombrar a un usuario. */
function renombrarEnGiftCards_(viejo, nuevo) {
  var sheet = getSheet_(SHEET_GIFTCARDS);
  var rows = sheet.getDataRange().getValues();
  var columnas = [COL_GC.creadoPor, COL_GC.canjeadoPor, COL_GC.anuladoPor];
  var tocado = false;
  for (var i = 1; i < rows.length; i++) {
    columnas.forEach(function (c) {
      if (String(rows[i][c]).trim().toUpperCase() === viejo.toUpperCase()) {
        sheet.getRange(i + 1, c + 1).setValue(nuevo);
        tocado = true;
      }
    });
  }
  if (tocado) bumpRevision_('giftcards');
}

function handleDeleteUsuario_(body) {
  var actual = requireAdmin_(body);
  var nombre = String(body.targetUsuario || '').trim();
  if (!nombre) throw new Error('Falta el usuario a borrar.');
  if (nombre.toUpperCase() === actual.usuario.toUpperCase()) throw new Error('No puedes borrarte a ti mismo.');

  var sheet = getSheet_(SHEET_USUARIOS);
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var encontrada = usuarioPorNombre_(sheet, nombre);
    if (!encontrada) throw new Error('El usuario ya no existe.');
    var esAdminActivo = normalizarRol_(encontrada.valores[COL_USR.rol]) === 'admin' && esActivo_(encontrada.valores[COL_USR.activo]);
    if (esAdminActivo && contarAdminsActivos_(sheet) <= 1) throw new Error('No puedes borrar el último Admin activo.');
    borrarFila_(sheet, encontrada.indice);
    bumpRevision_('usuarios');
  } finally {
    lock.releaseLock();
  }
  return jsonOut_({ ok: true });
}

/** Cualquier usuario autenticado cambia su propia contraseña. */
function handleCambiarMiPassword_(body) {
  var user = requireAuth_(body);
  var nuevaPassword = String(body.nuevaPassword || '');
  validarPassword_(nuevaPassword);

  var sheet = getSheet_(SHEET_USUARIOS);
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var encontrada = usuarioPorNombre_(sheet, user.usuario);
    if (!encontrada) throw new Error('El usuario ya no existe.');
    sheet.getRange(encontrada.indice, COL_USR.password + 1).setValue(hashPassword_(nuevaPassword));
  } finally {
    lock.releaseLock();
  }
  return jsonOut_({ ok: true });
}

function validarPassword_(password) {
  if (!password) throw new Error('La contraseña es obligatoria.');
  if (password.length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres.');
  if (password.length > 100) throw new Error('La contraseña es demasiado larga.');
}

/**
 * Normaliza las sucursales según el rol: el admin no lleva, gerente y cajero
 * exactamente una. Debe existir y estar activa.
 */
function validarSucursalesDeRol_(rol, valor) {
  if (rol === 'admin') return [];
  var lista = Array.isArray(valor) ? valor.map(function (s) { return String(s).trim(); }).filter(String) : parseSucursales_(valor);
  if (lista.length !== 1) throw new Error('Elige la sucursal del usuario.');
  var encontrada = filaPorId_(getSheet_(SHEET_SUCURSALES), COL_SUC.id, lista[0]);
  if (!encontrada) throw new Error('La sucursal no existe.');
  return lista;
}

// ---------- Instalación ----------

var ENCABEZADOS = {
  GiftCards: ['id', 'codigo', 'comprador', 'destinatario', 'email', 'telefono', 'monto', 'mensaje', 'notas',
              'fechaEmision', 'fechaVencimiento', 'estado', 'fechaUso', 'canjeadoPor', 'sucursalCanje',
              'creadoPor', 'sucursalId', 'fechaAnulacion', 'anuladoPor', 'motivoAnulacion', 'formaPago', 'telefonoComprador', 'tienda'],
  Sucursales: ['id', 'nombre', 'direccion', 'activo', 'tienda'],
  Usuarios: ['usuario', 'password', 'rol', 'activo', 'sucursales', 'nombre']
};

/** Agrega el menú "Gift Card" al abrir la hoja. */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Gift Card')
    .addItem('Instalar / reparar hoja', 'instalar')
    .addToUi();
}

/**
 * Crea las pestañas y encabezados que falten, con validaciones y formato, y
 * deja un admin inicial y una sucursal de ejemplo si no hay ninguno.
 * Es idempotente: se puede ejecutar varias veces sin pisar datos existentes.
 */
function instalar() {
  var ss = getSpreadsheet_(true);
  var creadas = [];

  Object.keys(ENCABEZADOS).forEach(function (nombre) {
    var sheet = ss.getSheetByName(nombre);
    if (!sheet) {
      // Reutiliza la hoja vacía por defecto en lugar de dejarla sobrando.
      var primera = ss.getSheets()[0];
      var vacia = ss.getSheets().length === 1 && primera.getLastRow() === 0 && primera.getName() !== nombre;
      sheet = vacia ? primera.setName(nombre) : ss.insertSheet(nombre);
      creadas.push(nombre);
    }
    var cols = ENCABEZADOS[nombre];
    sheet.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold').setBackground('#0093D7').setFontColor('#ffffff');
    sheet.setFrozenRows(1);
    // Todo como texto (menos las casillas "activo"): evita que Sheets convierta fechas o interprete fórmulas.
    for (var c = 0; c < cols.length; c++) {
      if (cols[c] === 'activo') continue;
      sheet.getRange(1, c + 1, sheet.getMaxRows(), 1).setNumberFormat('@');
    }
  });

  aplicarValidaciones_(ss);

  var mensaje = creadas.length ? 'Pestañas creadas: ' + creadas.join(', ') + '. ' : 'Las pestañas ya existían. ';

  var sucursales = ss.getSheetByName(SHEET_SUCURSALES);
  if (sucursales.getLastRow() < 2) {
    agregarFilaTexto_(sucursales, [Utilities.getUuid().slice(0, 8), 'Central', '', true, 'PATACHOCA']);
    mensaje += 'Sucursal de ejemplo "Central" creada. ';
  }

  var usuarios = ss.getSheetByName(SHEET_USUARIOS);
  if (contarAdminsActivos_(usuarios) === 0) {
    var password = Utilities.getUuid().replace(/-/g, '').slice(0, 10);
    agregarFilaTexto_(usuarios, ['ADMIN', hashPassword_(password), 'admin', true, '', 'Administrador']);
    mensaje += 'Admin inicial: usuario ADMIN, contraseña ' + password + ' (anótala: no queda guardada, solo su hash). Cámbiala al entrar. ';
  }

  mensaje += 'Hoja: ' + ss.getUrl();
  Logger.log(mensaje);
  try { ss.toast('Instalación terminada. Mira el registro de ejecución.', MARCA, 10); } catch (e) {}
  return mensaje;
}

/** Listas desplegables y casillas para que editar a mano la hoja no rompa valores. */
function aplicarValidaciones_(ss) {
  var lista = function (valores) {
    return SpreadsheetApp.newDataValidation().requireValueInList(valores, true).setAllowInvalid(false).build();
  };
  var casilla = SpreadsheetApp.newDataValidation().requireCheckbox().build();
  var filas = 1000;

  ss.getSheetByName(SHEET_GIFTCARDS).getRange(2, COL_GC.estado + 1, filas, 1).setDataValidation(lista(ESTADOS));
  ss.getSheetByName(SHEET_SUCURSALES).getRange(2, COL_SUC.activo + 1, filas, 1).setDataValidation(casilla);
  var usuarios = ss.getSheetByName(SHEET_USUARIOS);
  usuarios.getRange(2, COL_USR.rol + 1, filas, 1).setDataValidation(lista(ROLES));
  usuarios.getRange(2, COL_USR.activo + 1, filas, 1).setDataValidation(casilla);
}

// ---------- Helpers de hoja ----------

/**
 * Hoja de cálculo de datos. Si el script está vinculado a un Sheet se usa
 * ese; si es un proyecto independiente se usa la propiedad SPREADSHEET_ID.
 * Con `crear`, un proyecto independiente sin propiedad crea el Sheet.
 */
function getSpreadsheet_(crear) {
  var activa = SpreadsheetApp.getActiveSpreadsheet();
  if (activa) return activa;

  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('SPREADSHEET_ID');
  if (id) {
    try {
      return SpreadsheetApp.openById(id);
    } catch (e) {
      throw new Error('No se pudo abrir la hoja (SPREADSHEET_ID). Revisa el ID y los permisos.');
    }
  }
  if (!crear) {
    throw new Error('El backend no está configurado: ejecuta la función "instalar" una vez.');
  }
  var ss = SpreadsheetApp.create(MARCA);
  props.setProperty('SPREADSHEET_ID', ss.getId());
  Logger.log('Hoja creada: ' + ss.getUrl());
  return ss;
}

/**
 * Agrega una fila con formato de texto aplicado ANTES de escribir, para que
 * nada de lo que escriba un usuario ("=...", "+...") se evalúe como fórmula.
 * Llamar con el lock tomado.
 */
function agregarFilaTexto_(sheet, fila) {
  var n = fila.length;
  var destino = sheet.getLastRow() + 1;
  if (destino > sheet.getMaxRows()) sheet.insertRowAfter(sheet.getMaxRows());
  var rango = sheet.getRange(destino, 1, 1, n);
  // Las casillas de "activo" necesitan booleano real; el resto va como texto.
  rango.setNumberFormats([fila.map(function (v) { return typeof v === 'boolean' ? 'General' : '@'; })]);
  rango.setValues([fila.map(function (v) { return typeof v === 'boolean' ? v : String(v); })]);
}

/**
 * Borra una fila. Sheets no deja eliminar todas las filas no inmovilizadas de
 * una hoja (la fila 1 está fija): si solo queda una fila de datos, se agrega
 * una vacía antes de borrar.
 */
function borrarFila_(sheet, fila) {
  if (sheet.getMaxRows() - sheet.getFrozenRows() <= 1) sheet.insertRowAfter(sheet.getMaxRows());
  sheet.deleteRow(fila);
}

function getSheet_(name) {
  var sheet = getSpreadsheet_(false).getSheetByName(name);
  if (!sheet) throw new Error('No existe la pestaña "' + name + '" en la hoja de cálculo.');
  return sheet;
}

function rowToSucursal_(row) {
  return {
    id: String(row[COL_SUC.id]).trim(),
    nombre: String(row[COL_SUC.nombre]).trim(),
    direccion: String(row[COL_SUC.direccion]).trim(),
    activo: esActivo_(row[COL_SUC.activo]),
    // Las sucursales anteriores a esta columna son de Patachoca.
    tienda: String(row[COL_SUC.tienda] || '') === 'ROCKSPORT' ? 'ROCKSPORT' : 'PATACHOCA'
  };
}

/** Devuelve { indice (1-based), valores } de la fila cuyo valor en `col` es `id`, o null. */
function filaPorId_(sheet, col, id) {
  var buscado = String(id || '').trim();
  if (!buscado) return null;
  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][col]).trim() === buscado) {
      return { indice: i + 1, valores: rows[i] };
    }
  }
  return null;
}

function usuarioPorNombre_(sheet, nombre) {
  var buscado = String(nombre).trim().toUpperCase();
  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][COL_USR.usuario]).trim().toUpperCase() === buscado) {
      return { indice: i + 1, valores: rows[i] };
    }
  }
  return null;
}

function usuarioExiste_(sheet, nombre) {
  return !!usuarioPorNombre_(sheet, nombre);
}

function contarAdminsActivos_(sheet) {
  var rows = sheet.getDataRange().getValues();
  var total = 0;
  for (var i = 1; i < rows.length; i++) {
    if (normalizarRol_(rows[i][COL_USR.rol]) === 'admin' && esActivo_(rows[i][COL_USR.activo])) total++;
  }
  return total;
}

// ---------- Utilidades ----------

function tz_() { return Session.getScriptTimeZone(); }

/** 'yyyy-MM-dd' de hoy en la zona horaria del script. */
function hoyISO_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd'); }

function ahoraLocal_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH:mm'); }

/** Texto de fecha; si Sheets convirtió la celda a Date, se formatea en la zona del script. */
function fechaTexto_(valor, formato) {
  if (valor instanceof Date) return Utilities.formatDate(valor, tz_(), formato);
  return String(valor || '').trim();
}

/** ¿'yyyy-MM-dd' real (rechaza 2026-02-31)? */
function fechaIsoValida_(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  var p = s.split('-');
  var d = new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])));
  return d.toISOString().slice(0, 10) === s;
}

/** Texto recortado y sin saltos de línea ni caracteres de control. */
function limpiar_(valor, max) {
  return String(valor === null || valor === undefined ? '' : valor)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, max);
}

function normalizarEstado_(valor) {
  var e = String(valor || '').trim().toUpperCase();
  return ESTADOS.indexOf(e) === -1 ? 'ACTIVA' : e;
}

function normalizarRol_(valor) {
  var r = String(valor || '').trim().toLowerCase();
  return ROLES.indexOf(r) === -1 ? 'cajero' : r;
}

/** "a1, b2" → ['a1', 'b2'] */
function parseSucursales_(valor) {
  return String(valor || '').split(',').map(function (s) { return s.trim(); }).filter(String);
}

/** Acepta TRUE, SI, SÍ o X (casilla de verificación) como "activo". */
function esActivo_(valor) {
  if (valor === true) return true;
  if (valor === false) return false;
  var texto = String(valor).trim().toUpperCase().replace('Í', 'I');
  return texto === 'TRUE' || texto === 'SI' || texto === 'X' || texto === '1';
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
