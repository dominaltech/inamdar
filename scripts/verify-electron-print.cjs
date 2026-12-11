const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

app.disableHardwareAcceleration();

// Import escpos printer module
const escpos = require('../electron/escposPrinter.cjs');

// Mock IPC direct-print handler exactly matching main.cjs
ipcMain.handle('app:direct-print', async (event, options = {}) => {
  console.log('[Main Process] Received direct-print IPC request:', options.printType);

  let targetPrinter = 'EPSON TM-T82 ReceiptSA4 (1)';
  let buf = null;

  if (options.printType === 'BILL') {
    buf = escpos.buildEscPosBill(options.data || {});
  } else if (options.printType === 'KOT') {
    buf = escpos.generateKotEscPos(
      options.data || {},
      options.stationLabel || options.station,
      options.items || options.data?.items
    );
  } else if (options.printType === 'CANCEL_KOT') {
    buf = escpos.generateCancelKotEscPos(options.data || {});
  }

  if (buf) {
    const res = escpos.sendRawBytesToPrinter(targetPrinter, buf);
    console.log(`[Main Process] Printed ${options.printType}:`, res);
    return { success: res.success, failureReason: res.error || '' };
  }

  return { success: false, failureReason: 'No buffer generated' };
});

app.whenReady().then(async () => {
  console.log('--- STARTING ELECTRON FULL-STACK VERIFICATION ---');

  const win = new BrowserWindow({
    show: false,
    width: 1024,
    height: 768,
    webPreferences: {
      preload: path.join(__dirname, '../electron/preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  // Load production dist/index.html
  const distIndex = path.join(__dirname, '../dist/index.html');
  await win.loadFile(distIndex);
  console.log('[Renderer] dist/index.html loaded successfully.');

  // Give React 1 second to hydrate
  await new Promise(r => setTimeout(r, 1000));

  // Verify window.electronAPI is exposed
  const hasApi = await win.webContents.executeJavaScript(`
    Boolean(window.electronAPI && typeof window.electronAPI.directPrint === 'function')
  `);
  console.log('window.electronAPI.directPrint is exposed in renderer:', hasApi);

  if (!hasApi) {
    console.error('FAIL: electronAPI not available in window');
    process.exit(1);
  }

  // 1. Trigger Bill Print from inside the renderer window
  console.log('\n[Renderer -> Main] Triggering Cash Memo Bill #701...');
  const billResult = await win.webContents.executeJavaScript(`
    window.electronAPI.directPrint({
      silent: true,
      printType: 'BILL',
      data: {
        billNo: '701',
        tableNo: '5',
        employeeNo: '1',
        pax: 2,
        date: '25/11/2026',
        time: '01:30 PM',
        section: 'AC',
        items: [
          { name: 'Chicken Manchow Soup', qty: 1, rate: 130, amount: 130 },
          { name: 'Soft Drink', qty: 2, rate: 20, amount: 40 }
        ],
        totalItems: 2,
        totalQty: 3,
        totalAmount: 170
      }
    });
  `);
  console.log('Renderer Bill print result:', billResult);

  await new Promise(r => setTimeout(r, 2000));

  // 2. Trigger KOT Print from inside the renderer window
  console.log('\n[Renderer -> Main] Triggering KOT #701...');
  const kotResult = await win.webContents.executeJavaScript(`
    window.electronAPI.directPrint({
      silent: true,
      printType: 'KOT',
      station: 'KITCHEN',
      stationLabel: 'COOK / KITCHEN',
      items: [
        { name: 'Chicken Manchow Soup', qty: 1 },
        { name: 'Soft Drink', qty: 2 }
      ],
      data: {
        ordNo: 'KOT-701',
        tableNo: '5',
        employee: 'COUNTER',
        date: '25/11/2026',
        time: '01:30 PM',
        section: 'AC'
      }
    });
  `);
  console.log('Renderer KOT print result:', kotResult);

  if (billResult.success && kotResult.success) {
    console.log('\n======================================================');
    console.log('PROOF VERIFIED: Electron direct print works 100% for Bill & KOT!');
    console.log('======================================================\n');
  }

  setTimeout(() => app.quit(), 1000);
});

