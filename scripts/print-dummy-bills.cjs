const { app, BrowserWindow } = require('electron');
const path = require('path');

// Disable hardware acceleration for clean headless-style background rendering
app.disableHardwareAcceleration();

const dummyBills = [
  {
    billNo: '101',
    tableNo: '4',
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
  },
  {
    billNo: '102',
    tableNo: '12',
    employeeNo: '1',
    pax: 4,
    date: new Date().toLocaleDateString('en-GB'),
    time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }),
    section: 'AC',
    items: [
      { name: 'Chicken Manchow Soup', qty: 1, rate: 130, amount: 130 },
      { name: 'Chilli Basil Chicken', qty: 1, rate: 280, amount: 280 },
      { name: 'Gajar Ka Halwa', qty: 2, rate: 80, amount: 160 },
      { name: 'Mineral Water 1 Ltr', qty: 1, rate: 20, amount: 20 },
      { name: 'Soft Drink', qty: 2, rate: 20, amount: 40 }
    ],
    totalItems: 5,
    totalQty: 7,
    totalAmount: 630
  }
];

function generateBillHtml(data) {
  const itemRows = data.items.map(item => `
    <tr style="line-height: 1.3; font-weight: bold; color: #000000;">
      <td style="padding: 2px 0; word-break: break-word; font-weight: bold; color: #000000; font-size: 12px;">
        ${item.name}
      </td>
      <td style="text-align: right; vertical-align: top; font-weight: bold; color: #000000; font-size: 12px;">
        ${item.qty}
      </td>
      <td style="text-align: right; vertical-align: top; font-weight: bold; color: #000000; font-size: 12px;">
        ${item.rate}
      </td>
      <td style="text-align: right; vertical-align: top; font-weight: bold; color: #000000; font-size: 12px;">
        ${item.amount}
      </td>
    </tr>
  `).join('');

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        @page {
          size: 76mm auto;
          margin: 0mm;
        }
        * {
          box-sizing: border-box;
          margin: 0;
          padding: 0;
          color: #000000 !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        body {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, 'Consolas', monospace;
          background: #ffffff;
          width: 76mm;
          margin: 0;
          padding: 0;
        }
        .receipt {
          width: 76mm;
          padding: 1mm 2mm;
          box-sizing: border-box;
        }
      </style>
    </head>
    <body>
      <div id="receipt-root" class="receipt">
        <div style="text-align: center; font-size: 19px; font-weight: bold; letter-spacing: 1px;">
          INAMDAR
        </div>
        <div style="text-align: center; font-size: 13.5px; font-weight: bold;">
          Restaurant &amp; Takeaway
        </div>
        <div style="text-align: center; font-size: 11px; font-weight: bold; margin-top: 2px;">
          Square One Apartment's, Near Civil Chowk
        </div>
        <div style="text-align: center; font-size: 11px; font-weight: bold; margin-bottom: 4px;">
          In Front of Court, Solapur 413001
        </div>
        <div style="text-align: center; border-top: 1px dashed #000; border-bottom: 1px dashed #000; padding: 3px 0; margin: 4px 0; font-size: 12.5px; font-weight: bold;">
          ----- Cash Memo -----
        </div>

        <div style="display: flex; justify-content: space-between; font-size: 12px; font-weight: bold;">
          <span>Date : ${data.date}</span>
          <span style="font-size: 12.5px;">Bill No. : ${data.billNo}</span>
        </div>
        <div style="display: flex; justify-content: space-between; font-size: 12px; font-weight: bold; border-bottom: 1px dashed #000; padding-bottom: 3px; margin-bottom: 5px;">
          <span>T.No.: ${data.tableNo}</span>
          <span>Emp. No. : ${data.employeeNo}</span>
        </div>

        <table style="width: 100%; font-size: 12px; font-weight: bold; border-collapse: collapse; text-align: left; table-layout: fixed;">
          <thead>
            <tr style="border-bottom: 1px dashed #000; font-weight: bold;">
              <th style="padding: 3px 0; width: 48%; font-weight: bold;">Particulars</th>
              <th style="text-align: right; width: 14%; font-weight: bold;">Qty</th>
              <th style="text-align: right; width: 19%; font-weight: bold;">Rate</th>
              <th style="text-align: right; width: 19%; font-weight: bold;">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${itemRows}
          </tbody>
        </table>

        <div style="
          border-top: 1px dashed #000;
          border-bottom: 1px dashed #000;
          padding: 4px 0;
          margin: 5px 0;
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 12px;
          font-weight: bold;
        ">
          <span>
            ${data.totalItems}/${data.totalQty}/${data.pax}
          </span>
          <span style="font-size: 14.5px; font-weight: bold;">
            Total : ${data.totalAmount}
          </span>
        </div>

        <div style="display: flex; justify-content: space-between; font-size: 11px; font-weight: bold; margin-top: 3px;">
          <span>TIN.</span>
          <span>(${data.time})</span>
        </div>

        <div style="display: flex; justify-content: space-between; font-size: 11px; font-weight: bold; margin-top: 2px;">
          <span>E.&amp;O.E.</span>
          <span>Thank You</span>
          <span>Visit Again</span>
        </div>

        <div style="text-align: center; font-size: 11.5px; font-weight: bold; margin-top: 4px; letter-spacing: 0.5px;">
          TRY OUR JUICES
        </div>

        <div style="text-align: center; font-size: 12px; font-weight: bold; margin-top: 2px;">
          ${data.section}
        </div>
      </div>
    </body>
    </html>
  `;
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    show: false,
    width: 400,
    height: 800,
    webPreferences: {
      offscreen: false
    }
  });

  // Get printer name
  const printers = await win.webContents.getPrintersAsync();
  console.log('Available Printers:');
  printers.forEach(p => console.log(` - ${p.name} (default: ${p.isDefault}, status: ${p.status})`));

  const epson = printers.find(p => p.name.includes('EPSON') || p.name.includes('TM-T82')) || printers.find(p => p.isDefault);
  const printerName = epson ? epson.name : '';
  console.log(`\nTargeting printer: "${printerName}"\n`);

  for (let i = 0; i < dummyBills.length; i++) {
    const bill = dummyBills[i];
    console.log(`Rendering Bill #${bill.billNo} (Table ${bill.tableNo}, Total: Rs. ${bill.totalAmount})...`);

    const html = generateBillHtml(bill);
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);

    // Give DOM time to lay out and measure actual height
    await new Promise(r => setTimeout(r, 200));

    const measuredHeightPx = await win.webContents.executeJavaScript(`
      document.getElementById('receipt-root').offsetHeight || document.body.scrollHeight;
    `);

    // 1 px = 264.58 microns. Add 10mm cutter buffer
    const heightMicrons = Math.round((measuredHeightPx * 264.58) + 10000);
    console.log(`Measured height for Bill #${bill.billNo}: ${measuredHeightPx}px -> ${heightMicrons} microns (${(heightMicrons/1000).toFixed(1)}mm)`);

    const printResult = await new Promise((resolve) => {
      win.webContents.print({
        silent: true,
        printBackground: true,
        deviceName: printerName,
        pageSize: {
          width: 76000, // 7.6cm width
          height: heightMicrons
        },
        margins: {
          marginType: 'none'
        }
      }, (success, failureReason) => {
        resolve({ success, failureReason });
      });
    });

    console.log(`Print result for Bill #${bill.billNo}:`, printResult);

    // Pause between prints so the physical cutter completes and paper clears
    if (i < dummyBills.length - 1) {
      console.log('Waiting 3 seconds before printing second bill...');
      await new Promise(r => setTimeout(r, 3000));
    }
  }

  console.log('\nAll dummy bills dispatched to printer successfully!');
  setTimeout(() => {
    app.quit();
  }, 1000);
});

