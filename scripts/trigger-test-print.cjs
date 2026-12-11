const escpos = require('../electron/escposPrinter.cjs');

const targetPrinter = 'EPSON TM-T82 ReceiptSA4 (1)';
console.log('Sending print test to:', targetPrinter);

const dummyBill = {
  billNo: 'TEST-999',
  tableNo: 'T-1',
  empNo: '1',
  time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }),
  date: new Date().toLocaleDateString('en-GB'),
  items: [
    { name: 'Chicken Biryani', qty: 1, rate: 220, amount: 220 },
    { name: 'Cold Drink 500ml', qty: 2, rate: 20, amount: 40 }
  ],
  total: 260
};

const buf = escpos.buildEscPosBill(dummyBill);
console.log('Generated ESC/POS buffer length:', buf.length);

const result = escpos.sendRawBytesToPrinter(targetPrinter, buf);
console.log('Print Result:', JSON.stringify(result));
