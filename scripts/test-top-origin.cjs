const { app, BrowserWindow } = require('electron');

app.disableHardwareAcceleration();

const testHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    @page {
      margin: 0mm !important;
    }
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    html, body {
      background: #ffffff;
      width: 78mm;
      margin: 0;
      padding: 0;
    }
    .top-bar {
      background: #000000;
      color: #ffffff;
      font-weight: bold;
      font-size: 14px;
      text-align: center;
      padding: 4px 0;
      width: 78mm;
    }
  </style>
</head>
<body>
  <div class="top-bar">--- TOP EDGE 0MM ---</div>
  <div style="padding: 10px 8px; font-size: 13px; font-weight: bold; color: #000;">
    <div>Line 1: Epson TM-T82 Top Margin Test</div>
    <div>Line 2: If top bar is near cut, origin is 0mm</div>
    <div>Line 3: Testing exact cutter position</div>
  </div>
  <div style="background: #000000; color: #ffffff; font-weight: bold; font-size: 14px; text-align: center; padding: 4px 0; width: 78mm;">
    --- BOTTOM EDGE ---
  </div>
</body>
</html>
`;

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    show: false,
    width: 380,
    height: 400
  });

  const printers = await win.webContents.getPrintersAsync();
  const epson = printers.find(p => p.name.includes('EPSON') || p.name.includes('TM-T82')) || printers.find(p => p.isDefault);
  const printerName = epson ? epson.name : '';

  console.log(`Printing top origin test to "${printerName}"...`);

  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(testHtml)}`);
  await new Promise(r => setTimeout(r, 150));

  const result = await new Promise((resolve) => {
    win.webContents.print({
      silent: true,
      printBackground: true,
      deviceName: printerName,
      pageSize: {
        width: 78000,
        height: 60000 // 60mm height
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

