const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const os = require('os');

app.disableHardwareAcceleration();

// Load the actual escposPrinter
const escpos = require('../electron/escposPrinter.cjs');

const testBill = {
  billNo: '555',
  tableNo: '3',
  employeeNo: '1',
  pax: 2,
  date: new Date().toLocaleDateString('en-GB'),
  time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }),
  section: 'AC',
  items: [
    { name: 'Chicken Manchow Soup', qty: 1, rate: 130, amount: 130 },
    { name: 'Soft Drink', qty: 2, rate: 20, amount: 40 }
  ],
  totalItems: 2,
  totalQty: 3,
  totalAmount: 170
};

const testKot = {
  ordNo: 'KOT-555',
  tableNo: '3',
  employee: 'COUNTER',
  date: new Date().toLocaleDateString('en-GB'),
  time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }),
  section: 'AC',
  items: [
    { name: 'Chicken Manchow Soup', qty: 1 },
    { name: 'Soft Drink', qty: 2 }
  ]
};

app.whenReady().then(async () => {
  console.log('Testing Electron Direct Print via IPC...');
  const win = new BrowserWindow({
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../electron/preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  const printers = await win.webContents.getPrintersAsync();
  console.log('Available printers in Electron:');
  printers.forEach(p => console.log(` - ${p.name} (default: ${p.isDefault})`));

  const epson = printers.find(p => p.name.includes('EPSON') || p.name.includes('TM-T82')) || printers.find(p => p.isDefault);
  const targetPrinter = epson ? epson.name : 'EPSON TM-T82 ReceiptSA4 (1)';
  console.log(`Targeting printer: "${targetPrinter}"\n`);

  // Test 1: Direct Bill ESC/POS Generation & Printing
  console.log('--- TEST 1: Printing Bill #555 ---');
  const billBuf = escpos.buildEscPosBill(testBill);
  const billRes = escpos.sendRawBytesToPrinter(targetPrinter, billBuf);
  console.log('Bill Print Result:', billRes);

  await new Promise(r => setTimeout(r, 2000));

  // Test 2: Direct KOT ESC/POS Generation & Printing
  console.log('\n--- TEST 2: Printing KOT-555 ---');
  const kotBuf = escpos.generateKotEscPos(testKot, 'COOK / KITCHEN', testKot.items);
  const kotRes = escpos.sendRawBytesToPrinter(targetPrinter, kotBuf);
  console.log('KOT Print Result:', kotRes);

  console.log('\nDirect Print tests completed!');
  setTimeout(() => app.quit(), 1000);
});

