const { execSync } = require('child_process');
const fs = require('fs');

/**
 * Builds ESC/POS byte buffer for Inamdar Restaurant Bills
 */
function buildEscPosBill(bill) {
  const bytes = [];

  function addBytes(...b) {
    bytes.push(...b);
  }

  function addText(str) {
    const buf = Buffer.from(str, 'ascii');
    for (const b of buf) bytes.push(b);
  }

  // Helper to pad columns: 48 columns total for 80mm roll (Font A)
  // Format: Particulars (28 cols left) + Qty (4 cols right) + Rate (7 cols right) + Amount (9 cols right) = 48 cols
  function formatLine(name, qty, rate, amount) {
    let nameStr = String(name || '');
    if (nameStr.length > 27) {
      nameStr = nameStr.substring(0, 27);
    }
    const nameCol = nameStr.padEnd(28, ' ');
    const qtyCol = String(qty).padStart(4, ' ');
    const rateCol = String(rate).padStart(7, ' ');
    const amtCol = String(amount).padStart(9, ' ');
    return nameCol + qtyCol + rateCol + amtCol + '\r\n';
  }

  // 1. Initialize printer
  addBytes(0x1B, 0x40); // ESC @

  // 2. Centered Restaurant Header
  addBytes(0x1B, 0x61, 0x01); // Center alignment

  // Double Height + Double Width for INAMDAR
  addBytes(0x1D, 0x21, 0x11); // GS ! 0x11
  addBytes(0x1B, 0x45, 0x01); // ESC E 1 (Bold ON)
  addText('INAMDAR\r\n');

  // Subtitle
  addBytes(0x1D, 0x21, 0x00); // Normal size
  addText('Restaurant & Takeaway\r\n');
  addBytes(0x1B, 0x45, 0x00); // Bold OFF
  addText("Square One Apartment's, Near Civil Chowk\r\n");
  addText('In Front of Court, Solapur 413001\r\n');
  addBytes(0x1B, 0x45, 0x01); // Bold ON
  addText('----- Cash Memo -----\r\n');
  addBytes(0x1B, 0x45, 0x00); // Bold OFF

  // 3. Meta Data (Left aligned, 48 cols)
  addBytes(0x1B, 0x61, 0x00); // Left alignment
  const dateStr = `Date : ${bill.date || '24/11/2026'}`;
  const billStr = `Bill No. : ${bill.billNo || '102'}`;
  addText(dateStr.padEnd(30, ' ') + billStr.padStart(18, ' ') + '\r\n');

  const tableStr = `T.No.: ${bill.tableNo || '12'}`;
  const empStr = `Emp. No. : ${bill.employeeNo || '1'}`;
  addText(tableStr.padEnd(30, ' ') + empStr.padStart(18, ' ') + '\r\n');

  addText('------------------------------------------------\r\n');
  addBytes(0x1B, 0x45, 0x01); // Bold ON
  addText('Particulars                  Qty   Rate   Amount\r\n');
  addBytes(0x1B, 0x45, 0x00); // Bold OFF
  addText('------------------------------------------------\r\n');

  // 4. Items
  for (const item of bill.items) {
    const amt = item.amount !== undefined ? item.amount : (item.qty * item.rate);
    addText(formatLine(item.name, item.qty, item.rate, amt));
  }

  addText('------------------------------------------------\r\n');

  // 5. Total Line
  const paxInfo = `${bill.totalItems || bill.items.length}/${bill.totalQty || bill.items.reduce((s, i) => s + i.qty, 0)}/${bill.pax || 4}Pax`;
  const totalAmt = `Total : ${bill.totalAmount}`;
  addBytes(0x1B, 0x45, 0x01); // Bold ON
  addText(paxInfo.padEnd(28, ' ') + totalAmt.padStart(20, ' ') + '\r\n');
  addBytes(0x1B, 0x45, 0x00); // Bold OFF
  addText('------------------------------------------------\r\n');

  // 6. Footer
  addBytes(0x1B, 0x61, 0x01); // Center alignment
  addText(`TIN. (${bill.time || '05:00 PM'})\r\n`);
  addText('E.&O.E.   Thank You   Visit Again\r\n');
  addBytes(0x1B, 0x45, 0x01); // Bold ON
  addText('TRY OUR JUICES\r\n');
  addText(`${bill.section || 'AC'}\r\n`);
  addBytes(0x1B, 0x45, 0x00); // Bold OFF

  // Feed 4 lines so footer passes cutter
  addText('\r\n\r\n\r\n\r\n');

  // Partial Cut
  addBytes(0x1D, 0x56, 0x42, 0x00);

  return Buffer.from(bytes);
}

// Dummy Bill #102 (5 items)
const bill102 = {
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
};

const escposBuffer = buildEscPosBill(bill102);

// PowerShell script using RawPrinterHelper to send bytes to printer
const psScript = `
$RawPrinterHelperCode = @"
using System;
using System.IO;
using System.Runtime.InteropServices;

public class RawPrinterHelper
{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
    public class DOCINFOA
    {
        [MarshalAs(UnmanagedType.LPStr)]
        public string pDocName;
        [MarshalAs(UnmanagedType.LPStr)]
        public string pOutputFile;
        [MarshalAs(UnmanagedType.LPStr)]
        public string pDataType;
    }

    [DllImport("winspool.Drv", EntryPoint = "OpenPrinterA", SetLastError = true, CharSet = CharSet.Ansi, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool OpenPrinter([MarshalAs(UnmanagedType.LPStr)] string szPrinter, out IntPtr hPrinter, IntPtr pd);

    [DllImport("winspool.Drv", EntryPoint = "ClosePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool ClosePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "StartDocPrinterA", SetLastError = true, CharSet = CharSet.Ansi, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool StartDocPrinter(IntPtr hPrinter, Int32 level, [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFOA di);

    [DllImport("winspool.Drv", EntryPoint = "EndDocPrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool EndDocPrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "StartPagePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool StartPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "EndPagePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool EndPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "WritePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, Int32 dwCount, out Int32 dwWritten);

    public static bool SendBytesToPrinter(string szPrinterName, byte[] bytes)
    {
        IntPtr hPrinter = new IntPtr(0);
        DOCINFOA di = new DOCINFOA();
        bool bSuccess = false;

        di.pDocName = "Inamdar ESCPOS Bill";
        di.pDataType = "RAW";

        if (OpenPrinter(szPrinterName.Normalize(), out hPrinter, IntPtr.Zero))
        {
            if (StartDocPrinter(hPrinter, 1, di))
            {
                if (StartPagePrinter(hPrinter))
                {
                    IntPtr pUnmanagedBytes = Marshal.AllocCoTaskMem(bytes.Length);
                    Marshal.Copy(bytes, 0, pUnmanagedBytes, bytes.Length);
                    int dwWritten = 0;
                    bSuccess = WritePrinter(hPrinter, pUnmanagedBytes, bytes.Length, out dwWritten);
                    Marshal.FreeCoTaskMem(pUnmanagedBytes);
                    EndPagePrinter(hPrinter);
                }
                EndDocPrinter(hPrinter);
            }
            ClosePrinter(hPrinter);
        }
        return bSuccess;
    }
}
"@

Add-Type -TypeDefinition $RawPrinterHelperCode

$base64 = "${escposBuffer.toString('base64')}"
$bytes = [System.Convert]::FromBase64String($base64)
$printerName = 'EPSON TM-T82 ReceiptSA4 (1)'

$result = [RawPrinterHelper]::SendBytesToPrinter($printerName, $bytes)
Write-Host "Printed Bill #102 successfully: $result"
`;

fs.writeFileSync('scripts/temp-escpos.ps1', psScript);
const output = execSync('powershell -ExecutionPolicy Bypass -File scripts/temp-escpos.ps1').toString();
console.log(output);
fs.unlinkSync('scripts/temp-escpos.ps1');

