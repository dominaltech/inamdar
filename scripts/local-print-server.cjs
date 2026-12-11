const http = require('http');
const escpos = require('../electron/escposPrinter.cjs');

const PORT = 18181;
const TARGET_PRINTER = 'EPSON TM-T82 ReceiptSA4 (1)';

const server = http.createServer((req, res) => {
  // CORS Headers allowing any origin (Live site, localhost, etc.)
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.url === '/status' && req.method === 'GET') {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ status: 'online', printer: TARGET_PRINTER }));
    return;
  }

  if (req.url === '/print' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const payload = JSON.parse(body);
        let buf = null;

        if (payload.printType === 'BILL') {
          buf = escpos.buildEscPosBill(payload.data || {});
        } else if (payload.printType === 'KOT') {
          buf = escpos.generateKotEscPos(
            payload.data || {},
            payload.stationLabel || payload.station,
            payload.items || payload.data?.items
          );
        } else if (payload.printType === 'CANCEL_KOT') {
          buf = escpos.generateCancelKotEscPos(payload.data || {});
        }

        if (buf) {
          const printer = payload.deviceName || TARGET_PRINTER;
          const printRes = escpos.sendRawBytesToPrinter(printer, buf);
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ success: printRes.success, error: printRes.error }));
          return;
        }

        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: false, error: 'Invalid print payload' }));
      } catch (err) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  res.statusCode = 404;
  res.end('Not Found');
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[Inamdar POS Print Bridge] Running on http://127.0.0.1:${PORT}`);
  console.log(`Targeting printer: "${TARGET_PRINTER}"`);
});

