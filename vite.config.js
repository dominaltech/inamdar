import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
let escpos = null
try {
  escpos = require('./electron/escposPrinter.cjs')
} catch (e) {
  console.warn('[Vite Print API] escposPrinter module not loaded:', e.message)
}

function printApiPlugin() {
  return {
    name: 'pos-print-api',
    configureServer(server) {
      server.middlewares.use('/api/print', (req, res, next) => {
        if (req.method === 'POST') {
          let body = ''
          req.on('data', chunk => { body += chunk })
          req.on('end', () => {
            try {
              const payload = JSON.parse(body)
              if (!escpos) {
                res.statusCode = 500
                res.setHeader('Content-Type', 'application/json')
                res.end(JSON.stringify({ success: false, error: 'ESC/POS engine not available' }))
                return
              }

              let buf = null
              if (payload.printType === 'BILL') {
                buf = escpos.buildEscPosBill(payload.data || {})
              } else if (payload.printType === 'KOT') {
                buf = escpos.generateKotEscPos(payload.data || {}, payload.stationLabel || payload.station, payload.items || payload.data?.items)
              } else if (payload.printType === 'CANCEL_KOT') {
                buf = escpos.generateCancelKotEscPos(payload.data || {})
              }

              if (buf) {
                const printRes = escpos.sendRawBytesToPrinter('EPSON TM-T82 ReceiptSA4 (1)', buf)
                res.setHeader('Content-Type', 'application/json')
                res.end(JSON.stringify({ success: printRes.success, error: printRes.error }))
                return
              }

              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify({ success: false, error: 'Unknown printType' }))
            } catch (err) {
              res.statusCode = 500
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify({ success: false, error: err.message }))
            }
          })
        } else {
          next()
        }
      })
    }
  }
}

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react(), printApiPlugin()],
})
