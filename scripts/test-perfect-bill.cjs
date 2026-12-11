const { app, BrowserWindow } = require('electron');

app.disableHardwareAcceleration();

const testBill = {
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
};

function generateBillHtml(data) {
  const itemRows = data.items.map(item => `
    <tr style="line-height: 1.35; font-weight: bold; color: #000000; page-break-inside: avoid; break-inside: avoid;">
      <td style="padding: 2px 0; word-break: break-word; font-weight: bold; color: #000000; font-size: 12px;">
        ${item.name}
      </td>
      <td style="text-align: right; vertical-align: top; font-weight: bold; color: #000000; font-size: 12px; width: 35px;">
        ${item.qty}
      </td>
      <td style="text-align: right; vertical-align: top; font-weight: bold; color: #000000; font-size: 12px; width: 45px;">
        ${item.rate}
      </td>
      <td style="text-align: right; vertical-align: top; font-weight: bold; color: #000000; font-size: 12px; width: 50px;">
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
          margin: 0mm !important;
          size: 78mm auto;
        }
        * {
          box-sizing: border-box;
          margin: 0;
          padding: 0;
          color: #000000 !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        html, body {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, 'Consolas', monospace;
          background: #ffffff;
          margin: 0;
          padding: 0;
          width: 78mm;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
        }
        .receipt {
          width: 78mm;
          /* 7mm left padding completely clears the 4mm hardware unprintable margin */
          padding: 1mm 4mm 1mm 7mm;
          box-sizing: border-box;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
        }
      </style>
    </head>
    <body>
      <div id="receipt-root" class="receipt">
        <div style="text-align: center; font-size: 18px; font-weight: bold; letter-spacing: 0.5px;">
          INAMDAR
        </div>
        <div style="text-align: center; font-size: 13px; font-weight: bold;">
          Restaurant &amp; Takeaway
        </div>
        <div style="text-align: center; font-size: 11px; font-weight: bold; margin-top: 2px;">
          Square One Apartment's, Near Civil Chowk
        </div>
        <div style="text-align: center; font-size: 11px; font-weight: bold; margin-bottom: 3px;">
          In Front of Court, Solapur 413001
        </div>
        <div style="text-align: center; border-top: 1px dashed #000; border-bottom: 1px dashed #000; padding: 2px 0; margin: 3px 0; font-size: 12px; font-weight: bold;">
          ----- Cash Memo -----
        </div>

        <div style="display: flex; justify-content: space-between; font-size: 12px; font-weight: bold;">
          <span>Date : ${data.date}</span>
          <span>Bill No. : ${data.billNo}</span>
        </div>
        <div style="display: flex; justify-content: space-between; font-size: 12px; font-weight: bold; border-bottom: 1px dashed #000; padding-bottom: 2px; margin-bottom: 4px;">
          <span>T.No.: ${data.tableNo}</span>
          <span>Emp. No. : ${data.employeeNo}</span>
        </div>

        <table style="width: 100%; font-size: 12px; font-weight: bold; border-collapse: collapse; text-align: left; table-layout: fixed; page-break-inside: avoid; break-inside: avoid;">
          <thead>
            <tr style="border-bottom: 1px dashed #000; font-weight: bold;">
              <th style="padding: 2px 0; font-weight: bold;">Particulars</th>
              <th style="text-align: right; width: 35px; font-weight: bold;">Qty</th>
              <th style="text-align: right; width: 45px; font-weight: bold;">Rate</th>
              <th style="text-align: right; width: 50px; font-weight: bold;">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${itemRows}
          </tbody>
        </table>

        <div style="
          border-top: 1px dashed #000;
          border-bottom: 1px dashed #000;
          padding: 3px 0;
          margin: 4px 0;
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 12px;
          font-weight: bold;
          page-break-inside: avoid;
          break-inside: avoid;
        ">
          <span>
            ${data.totalItems}/${data.totalQty}/${data.pax}
          </span>
          <span style="font-size: 15px; font-weight: bold;">
            Total : ${data.totalAmount}
          </span>
        </div>

        <div style="display: flex; justify-content: space-between; font-size: 11px; font-weight: bold; margin-top: 2px;">
          <span>TIN.</span>
          <span>(${data.time})</span>
        </div>

        <div style="display: flex; justify-content: space-between; font-size: 11px; font-weight: bold; margin-top: 2px;">
          <span>E.&amp;O.E.</span>
          <span>Thank You</span>
          <span>Visit Again</span>
        </div>

        <div style="text-align: center; font-size: 11px; font-weight: bold; margin-top: 3px; letter-spacing: 0.5px;">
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
    width: 380,
    height: 700
  });

  const printers = await win.webContents.getPrintersAsync();
  const epson = printers.find(p => p.name.includes('EPSON') || p.name.includes('TM-T82')) || printers.find(p => p.isDefault);
  const printerName = epson ? epson.name : '';

  console.log(`Printing test bill to "${printerName}"...`);

  const html = generateBillHtml(testBill);
  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  await new Promise(r => setTimeout(r, 150));

  // 110mm height ensures the bill fits completely on 1 single page with ZERO multi-page breaks
  const heightMicrons = 110000;

  const result = await new Promise((resolve) => {
    win.webContents.print({
      silent: true,
      printBackground: true,
      deviceName: printerName,
      pageSize: {
        width: 78000,
        height: heightMicrons
      },
      margins: {
        marginType: 'none'
      }
    }, (success, failureReason) => {
      resolve({ success, failureReason });
    });
  });

  console.log('Print result:', result);
  setTimeout(() => app.quit(), 1000);
});
