const { app, BrowserWindow } = require('electron');
const fs = require('fs');

app.disableHardwareAcceleration();

const { generateBillHtml, testBill } = (() => {
  // Read generateBillHtml from test-perfect-bill.cjs
  const content = fs.readFileSync('scripts/test-perfect-bill.cjs', 'utf-8');
  // eval the function and object
  return {
    generateBillHtml: new Function('data', content.substring(content.indexOf('function generateBillHtml(data) {') + 33, content.indexOf('app.whenReady()') - 3)),
    testBill: {
      billNo: '101',
      tableNo: '4',
      employeeNo: '1',
      pax: 2,
      date: '24/11/2026',
      time: '04:24 PM',
      section: 'AC',
      items: [
        { name: 'Chicken Manchow Soup', qty: 1, rate: 130, amount: 130 },
        { name: 'Soft Drink', qty: 2, rate: 20, amount: 40 }
      ],
      totalItems: 2,
      totalQty: 3,
      totalAmount: 170
    }
  };
})();

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    show: false,
    width: 380,
    height: 700
  });

  const html = generateBillHtml(testBill);
  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  await new Promise(r => setTimeout(r, 200));

  const bounds = await win.webContents.executeJavaScript(`
    const el = document.getElementById('receipt-root');
    const rect = el.getBoundingClientRect();
    ({
      top: rect.top,
      bottom: rect.bottom,
      left: rect.left,
      height: rect.height,
      scrollHeight: document.body.scrollHeight,
      bodyHeight: document.body.offsetHeight
    });
  `);
  console.log('DOM Element Bounds in Window:', bounds);

  // Generate PDF to inspect actual Chromium print layout
  const pdfBuffer = await win.webContents.printToPDF({
    pageSize: {
      width: 78000,
      height: 110000
    },
    margins: {
      marginType: 'none'
    },
    printBackground: true
  });

  fs.writeFileSync('scripts/debug-output.pdf', pdfBuffer);
  console.log('Saved scripts/debug-output.pdf (' + pdfBuffer.length + ' bytes)');

  app.quit();
});

