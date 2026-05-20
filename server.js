// ============================================================
// FULLTECH PDF SERVICE
// Microservicio para generar cotizaciones en PDF
// Tecnología: Node.js + Express + Puppeteer
// ============================================================

const express = require('express');
const puppeteer = require('puppeteer');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

// ============================================================
// CONFIGURACIÓN
// ============================================================

const PORT = process.env.PORT || 3000;
const PUBLIC_BASE_URL = process.env.PUBLIC_BASE_URL || `http://localhost:${PORT}`;

const app = express();

// ============================================================
// MIDDLEWARES
// ============================================================

// Habilitar CORS para que n8n pueda llamar el servicio
app.use(cors());

// Permitir JSON grande hasta 10mb
app.use(express.json({ limit: '10mb' }));

// Servir archivos estáticos desde la carpeta public
app.use(express.static(path.join(__dirname, 'public')));

// ============================================================
// FUNCIONES AUXILIARES
// ============================================================

/**
 * Escapa caracteres HTML para prevenir inyección XSS
 */
function escapeHtml(text) {
  if (typeof text !== 'string') return '';
  return text
    .replace(/&/g, '&')
    .replace(/</g, '<')
    .replace(/>/g, '>')
    .replace(/"/g, '"')
    .replace(/'/g, '&#039;');
}

/**
 * Genera un nombre de archivo seguro a partir del número de cotización
 */
function sanitizeFilename(numeroCotizacion) {
  if (typeof numeroCotizacion !== 'string') return 'cotizacion.pdf';
  // Solo permitir letras, números, guiones y guiones bajos
  const safe = numeroCotizacion.replace(/[^a-zA-Z0-9\-_]/g, '_');
  return safe ? `${safe}.pdf` : 'cotizacion.pdf';
}

/**
 * Obtiene la fecha actual formateada en español (República Dominicana)
 */
function getCurrentDate() {
  const now = new Date();
  const options = {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'America/Santo_Domingo'
  };
  return now.toLocaleDateString('es-DO', options);
}

/**
 * Obtiene la fecha actual en formato ISO para el health check
 */
function getCurrentISO() {
  return new Date().toISOString();
}

/**
 * Formatea un número como moneda en pesos dominicanos
 */
function formatCurrency(amount) {
  if (amount === null || amount === undefined) amount = 0;
  return `RD$ ${Number(amount).toLocaleString('es-DO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

// ============================================================
// PLANTILLA HTML PARA LA COTIZACIÓN
// ============================================================

/**
 * Genera el HTML profesional para la cotización
 */
function generateCotizacionHTML(data) {
  const {
    numero_cotizacion,
    cliente,
    items,
    subtotal,
    descuento,
    total,
    observaciones,
    condiciones,
    valida_hasta
  } = data;

  const fechaActual = getCurrentDate();
  const validez = escapeHtml(valida_hasta || '7 días');

  // Datos del cliente escapados
  const nombreCliente = escapeHtml(cliente?.nombre || '');
  const telefonoCliente = escapeHtml(cliente?.telefono || '');
  const direccionCliente = escapeHtml(cliente?.direccion || '');
  const ciudadCliente = escapeHtml(cliente?.ciudad || '');
  const sectorCliente = escapeHtml(cliente?.sector || '');

  // Observaciones y condiciones escapadas
  const observacionesText = escapeHtml(observaciones || '');
  const condicionesText = escapeHtml(
    condiciones ||
    'Los sistemas de cámaras, DVR y cámaras cuentan con 1 año de garantía en equipos y 3 meses de garantía en el servicio de instalación. Las condiciones pueden variar según el producto o servicio cotizado. Cotización sujeta a disponibilidad, verificación técnica y condiciones del lugar de instalación.'
  );

  // Generar filas de la tabla de items
  let itemsRows = '';
  if (items && Array.isArray(items) && items.length > 0) {
    items.forEach((item, index) => {
      const desc = escapeHtml(item.descripcion || '');
      const cant = Number(item.cantidad) || 0;
      const pu = Number(item.precio_unitario) || 0;
      const tot = Number(item.total) || 0;
      itemsRows += `
        <tr>
          <td class="text-center">${index + 1}</td>
          <td>${desc}</td>
          <td class="text-center">${cant}</td>
          <td class="text-right">${formatCurrency(pu)}</td>
          <td class="text-right">${formatCurrency(tot)}</td>
        </tr>
      `;
    });
  } else {
    itemsRows = `
      <tr>
        <td colspan="5" class="text-center" style="padding: 20px; color: #999;">
          No se especificaron productos
        </td>
      </tr>
    `;
  }

  // Dirección completa del cliente
  let direccionCompleta = '';
  if (direccionCliente) direccionCompleta += direccionCliente;
  if (sectorCliente) direccionCompleta += direccionCompleta ? `, ${sectorCliente}` : sectorCliente;

  return `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Cotización ${escapeHtml(numero_cotizacion || '')}</title>
  <style>
    /* ============================================================
       ESTILOS GENERALES
       ============================================================ */
    @page {
      size: A4;
      margin: 0;
    }

    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      font-family: 'Segoe UI', 'Helvetica Neue', Arial, sans-serif;
      font-size: 11pt;
      line-height: 1.5;
      color: #2d2d2d;
      background: #ffffff;
    }

    .page {
      width: 210mm;
      min-height: 297mm;
      padding: 25mm 20mm 20mm 20mm;
      position: relative;
    }

    /* ============================================================
       ENCABEZADO
       ============================================================ */
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      padding-bottom: 15px;
      border-bottom: 3px solid #1a3a5c;
      margin-bottom: 25px;
    }

    .header-left {
      flex: 1;
    }

    .header-left h1 {
      font-size: 26pt;
      font-weight: 800;
      color: #1a3a5c;
      letter-spacing: 1px;
      margin-bottom: 2px;
    }

    .header-left .tagline {
      font-size: 10pt;
      color: #555;
      font-weight: 400;
      margin-bottom: 8px;
    }

    .header-left .info-line {
      font-size: 9pt;
      color: #666;
      line-height: 1.6;
    }

    .header-left .info-line strong {
      color: #333;
    }

    .header-left .registered {
      display: inline-block;
      margin-top: 4px;
      font-size: 8pt;
      color: #888;
      font-style: italic;
    }

    .header-right {
      text-align: right;
      min-width: 140px;
    }

    .header-right .title-box {
      background: #1a3a5c;
      color: #ffffff;
      padding: 8px 18px;
      font-size: 18pt;
      font-weight: 700;
      letter-spacing: 2px;
      display: inline-block;
    }

    /* ============================================================
       SECCIONES DE DATOS
       ============================================================ */
    .section-title {
      font-size: 10pt;
      font-weight: 700;
      color: #1a3a5c;
      text-transform: uppercase;
      letter-spacing: 1px;
      margin-bottom: 8px;
      padding-bottom: 3px;
      border-bottom: 1px solid #ddd;
    }

    .info-grid {
      display: flex;
      gap: 30px;
      margin-bottom: 20px;
    }

    .info-block {
      flex: 1;
    }

    .info-block table {
      width: 100%;
      border-collapse: collapse;
    }

    .info-block td {
      padding: 2px 0;
      font-size: 10pt;
      vertical-align: top;
    }

    .info-block td.label {
      font-weight: 600;
      color: #444;
      width: 90px;
      white-space: nowrap;
    }

    .info-block td.value {
      color: #2d2d2d;
    }

    /* ============================================================
       TABLA DE PRODUCTOS
       ============================================================ */
    .items-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 20px;
    }

    .items-table thead th {
      background: #1a3a5c;
      color: #ffffff;
      font-size: 9pt;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      padding: 8px 10px;
      text-align: left;
    }

    .items-table thead th.text-center {
      text-align: center;
    }

    .items-table thead th.text-right {
      text-align: right;
    }

    .items-table tbody td {
      padding: 8px 10px;
      font-size: 10pt;
      border-bottom: 1px solid #eee;
    }

    .items-table tbody td.text-center {
      text-align: center;
    }

    .items-table tbody td.text-right {
      text-align: right;
    }

    .items-table tbody tr:nth-child(even) {
      background: #f8f9fa;
    }

    .items-table tbody tr:last-child td {
      border-bottom: 2px solid #1a3a5c;
    }

    /* ============================================================
       TOTALES
       ============================================================ */
    .totals {
      margin-left: auto;
      width: 280px;
      margin-bottom: 20px;
    }

    .totals table {
      width: 100%;
      border-collapse: collapse;
    }

    .totals td {
      padding: 4px 10px;
      font-size: 10pt;
    }

    .totals td.label {
      text-align: right;
      font-weight: 500;
      color: #555;
      width: 50%;
    }

    .totals td.value {
      text-align: right;
      font-weight: 600;
      width: 50%;
    }

    .totals .total-row td {
      padding: 8px 10px;
      background: #1a3a5c;
      color: #ffffff;
      font-size: 12pt;
      font-weight: 700;
    }

    .totals .total-row td.label {
      color: #ffffff;
    }

    .totals .total-row td.value {
      font-size: 13pt;
    }

    .totals .discount-row td {
      color: #c0392b;
    }

    /* ============================================================
       OBSERVACIONES Y CONDICIONES
       ============================================================ */
    .notes-section {
      margin-bottom: 15px;
    }

    .notes-box {
      background: #f4f6f8;
      border-left: 4px solid #1a3a5c;
      padding: 10px 14px;
      font-size: 9.5pt;
      color: #444;
      line-height: 1.6;
      margin-bottom: 15px;
    }

    .conditions-box {
      background: #fafafa;
      border: 1px solid #e0e0e0;
      padding: 10px 14px;
      font-size: 9pt;
      color: #555;
      line-height: 1.6;
    }

    /* ============================================================
       PIE DE PÁGINA
       ============================================================ */
    .footer {
      position: absolute;
      bottom: 15mm;
      left: 20mm;
      right: 20mm;
      text-align: center;
      padding-top: 10px;
      border-top: 2px solid #1a3a5c;
    }

    .footer .company-name {
      font-size: 10pt;
      font-weight: 700;
      color: #1a3a5c;
      margin-bottom: 2px;
    }

    .footer .social {
      font-size: 8.5pt;
      color: #666;
      line-height: 1.5;
    }

    .footer .social a {
      color: #1a3a5c;
      text-decoration: none;
    }

    /* ============================================================
       UTILIDADES
       ============================================================ */
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .text-left { text-align: left; }
    .mt-10 { margin-top: 10px; }
    .mb-10 { margin-bottom: 10px; }
  </style>
</head>
<body>
  <div class="page">
    <!-- ==========================================================
         ENCABEZADO
         ========================================================== -->
    <div class="header">
      <div class="header-left">
        <h1>FULLTECH SRL</h1>
        <div class="tagline">Soluciones Tecnol&oacute;gicas | Seguridad | Instalaciones</div>
        <div class="info-line">
          <strong>Hig&uuml;ey, La Altagracia, Rep&uacute;blica Dominicana</strong><br>
          Tel&eacute;fono: <strong>829-534-4286</strong> &nbsp;|&nbsp; RNC: <strong>133080206</strong>
        </div>
        <div class="registered">Empresa registrada</div>
      </div>
      <div class="header-right">
        <div class="title-box">COTIZACI&Oacute;N</div>
      </div>
    </div>

    <!-- ==========================================================
         DATOS DE COTIZACIÓN Y CLIENTE
         ========================================================== -->
    <div class="info-grid">
      <div class="info-block">
        <div class="section-title">Datos de Cotizaci&oacute;n</div>
        <table>
          <tr>
            <td class="label">N&uacute;mero:</td>
            <td class="value"><strong>${escapeHtml(numero_cotizacion || '')}</strong></td>
          </tr>
          <tr>
            <td class="label">Fecha:</td>
            <td class="value">${fechaActual}</td>
          </tr>
          <tr>
            <td class="label">Validez:</td>
            <td class="value">${validez}</td>
          </tr>
        </table>
      </div>
      <div class="info-block">
        <div class="section-title">Datos del Cliente</div>
        <table>
          <tr>
            <td class="label">Nombre:</td>
            <td class="value"><strong>${nombreCliente}</strong></td>
          </tr>
          <tr>
            <td class="label">Tel&eacute;fono:</td>
            <td class="value">${telefonoCliente}</td>
          </tr>
          <tr>
            <td class="label">Direcci&oacute;n:</td>
            <td class="value">${direccionCompleta || '—'}</td>
          </tr>
          <tr>
            <td class="label">Ciudad:</td>
            <td class="value">${ciudadCliente || '—'}</td>
          </tr>
        </table>
      </div>
    </div>

    <!-- ==========================================================
         DETALLE DE PRODUCTOS
         ========================================================== -->
    <div class="section-title">Detalle de Productos / Servicios</div>
    <table class="items-table">
      <thead>
        <tr>
          <th style="width: 40px;" class="text-center">#</th>
          <th>Descripci&oacute;n</th>
          <th style="width: 60px;" class="text-center">Cant.</th>
          <th style="width: 110px;" class="text-right">Precio Unit.</th>
          <th style="width: 110px;" class="text-right">Total</th>
        </tr>
      </thead>
      <tbody>
        ${itemsRows}
      </tbody>
    </table>

    <!-- ==========================================================
         TOTALES
         ========================================================== -->
    <div class="totals">
      <table>
        <tr>
          <td class="label">Subtotal:</td>
          <td class="value">${formatCurrency(subtotal)}</td>
        </tr>
        ${descuento > 0 ? `
        <tr class="discount-row">
          <td class="label">Descuento:</td>
          <td class="value">- ${formatCurrency(descuento)}</td>
        </tr>
        ` : ''}
        <tr class="total-row">
          <td class="label">TOTAL:</td>
          <td class="value">${formatCurrency(total)}</td>
        </tr>
      </table>
    </div>

    <!-- ==========================================================
         OBSERVACIONES
         ========================================================== -->
    ${observacionesText ? `
    <div class="notes-section">
      <div class="section-title">Observaciones</div>
      <div class="notes-box">${observacionesText}</div>
    </div>
    ` : ''}

    <!-- ==========================================================
         CONDICIONES Y GARANTÍA
         ========================================================== -->
    <div class="notes-section">
      <div class="section-title">Condiciones y Garant&iacute;a</div>
      <div class="conditions-box">${condicionesText}</div>
    </div>

    <!-- ==========================================================
         PIE DE PÁGINA
         ========================================================== -->
    <div class="footer">
      <div class="company-name">FULLTECH SRL</div>
      <div class="social">
        Tecnolog&iacute;a, Seguridad e Instalaciones<br>
        Instagram: <strong>@fulltechsrl</strong> / <strong>@fulltech_srl</strong> &nbsp;|&nbsp;
        Facebook: <strong>Fulltech, SRL</strong>
      </div>
    </div>
  </div>
</body>
</html>
  `;
}

// ============================================================
// ENDPOINTS
// ============================================================

/**
 * GET /health
 * Endpoint de salud del servicio
 */
app.get('/health', (req, res) => {
  res.json({
    ok: true,
    service: 'fulltech-pdf-service',
    time: getCurrentISO()
  });
});

/**
 * POST /cotizacion
 * Endpoint para generar una cotización en PDF
 */
app.post('/cotizacion', async (req, res) => {
  let browser = null;

  try {
    const data = req.body;

    // ==========================================================
    // VALIDACIÓN DE DATOS MÍNIMOS
    // ==========================================================
    if (!data) {
      return res.status(400).json({
        ok: false,
        error: 'El cuerpo de la solicitud no puede estar vacío.'
      });
    }

    if (!data.numero_cotizacion || typeof data.numero_cotizacion !== 'string') {
      return res.status(400).json({
        ok: false,
        error: 'El campo "numero_cotizacion" es obligatorio y debe ser un texto.'
      });
    }

    if (!data.cliente || typeof data.cliente !== 'object') {
      return res.status(400).json({
        ok: false,
        error: 'El campo "cliente" es obligatorio y debe ser un objeto.'
      });
    }

    if (!data.cliente.nombre) {
      return res.status(400).json({
        ok: false,
        error: 'El campo "cliente.nombre" es obligatorio.'
      });
    }

    if (!data.items || !Array.isArray(data.items) || data.items.length === 0) {
      return res.status(400).json({
        ok: false,
        error: 'El campo "items" es obligatorio y debe ser un arreglo con al menos un producto.'
      });
    }

    if (data.total === undefined || data.total === null) {
      return res.status(400).json({
        ok: false,
        error: 'El campo "total" es obligatorio.'
      });
    }

    // ==========================================================
    // GENERAR HTML
    // ==========================================================
    const html = generateCotizacionHTML(data);

    // ==========================================================
    // GENERAR PDF CON PUPPETEER
    // ==========================================================
    const pdfFilename = sanitizeFilename(data.numero_cotizacion);
    const pdfDir = path.join(__dirname, 'public', 'pdfs');
    const pdfPath = path.join(pdfDir, pdfFilename);

    // Asegurar que el directorio existe
    if (!fs.existsSync(pdfDir)) {
      fs.mkdirSync(pdfDir, { recursive: true });
    }

    // Lanzar Puppeteer
    // Usar PUPPETEER_EXECUTABLE_PATH si está definido (útil en Docker),
    // de lo contrario usar puppeteer.executablePath() para obtener la ruta
    const launchOptions = {
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu'
      ]
    };

    if (process.env.PUPPETEER_EXECUTABLE_PATH) {
      launchOptions.executablePath = process.env.PUPPETEER_EXECUTABLE_PATH;
    } else {
      // Puppeteer 23+ requiere executablePath explícito en Windows
      try {
        const chromePath = puppeteer.executablePath();
        if (fs.existsSync(chromePath)) {
          launchOptions.executablePath = chromePath;
        } else {
          // Buscar en ubicaciones alternativas
          const possiblePaths = [
            // chrome-headless-shell (ya instalado)
            chromePath.replace('chrome-win64\\chrome.exe', 'chrome-headless-shell-win64\\chrome-headless-shell.exe'),
            // Chrome en Program Files
            'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
            'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
            // Chrome en User Local
            path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
            // Chromium
            'C:\\Program Files\\Chromium\\Application\\chrome.exe',
          ];
          for (const p of possiblePaths) {
            if (fs.existsSync(p)) {
              launchOptions.executablePath = p;
              break;
            }
          }
        }
      } catch (e) {
        // Si falla, Puppeteer usará su ruta por defecto
      }
    }

    browser = await puppeteer.launch(launchOptions);

    const page = await browser.newPage();

    // Configurar el contenido HTML
    await page.setContent(html, {
      waitUntil: 'networkidle0'
    });

    // Generar PDF en A4
    await page.pdf({
      path: pdfPath,
      format: 'A4',
      margin: {
        top: '0mm',
        bottom: '0mm',
        left: '0mm',
        right: '0mm'
      },
      printBackground: true,
      displayHeaderFooter: false
    });

    // Cerrar Puppeteer
    await browser.close();
    browser = null;

    // ==========================================================
    // RESPONDER CON LA URL DEL PDF
    // ==========================================================
    const pdfUrl = `${PUBLIC_BASE_URL}/pdfs/${pdfFilename}`;

    return res.json({
      ok: true,
      numero_cotizacion: data.numero_cotizacion,
      pdf_url: pdfUrl
    });

  } catch (error) {
    // Cerrar Puppeteer en caso de error
    if (browser) {
      try {
        await browser.close();
      } catch (e) {
        // Ignorar errores al cerrar
      }
    }

    console.error('Error al generar cotización:', error);

    return res.status(500).json({
      ok: false,
      error: 'Error interno al generar la cotización en PDF.',
      detalle: error.message
    });
  }
});

// ============================================================
// INICIAR SERVIDOR
// ============================================================

app.listen(PORT, () => {
  console.log('============================================');
  console.log('  FULLTECH PDF SERVICE');
  console.log('============================================');
  console.log(`  Puerto:       ${PORT}`);
  console.log(`  URL Base:     ${PUBLIC_BASE_URL}`);
  console.log(`  PDFs:         ${PUBLIC_BASE_URL}/pdfs/`);
  console.log(`  Health:       ${PUBLIC_BASE_URL}/health`);
  console.log(`  Cotización:   ${PUBLIC_BASE_URL}/cotizacion (POST)`);
  console.log('============================================');
});
