const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

/**
 * Native ESC/POS Thermal Printing Engine for Epson TM-T82
 * 48 columns (Font A), 80mm roll, 203 DPI
 */

function buildBytes(commands) {
  const bytes = [];
  function addBytes(...b) { bytes.push(...b); }
  function addText(str) {
    const buf = Buffer.from(str, 'ascii');
    for (const b of buf) bytes.push(b);
  }
  return { bytes, addBytes, addText };
}

function formatTableLine(name, qty, rate, amount) {
  let nameStr = String(name || '');
  if (nameStr.length > 23) {
    nameStr = nameStr.substring(0, 23);
  }
  const nameCol = nameStr.padEnd(24, ' ');
  const qtyCol = String(qty).padStart(4, ' ');
  const rateCol = String(rate).padStart(7, ' ');
  const amtCol = String(amount).padStart(9, ' ');
  return nameCol + qtyCol + rateCol + amtCol + '\r\n';
}

function generateBillEscPos(data) {
  const { bytes, addBytes, addText } = buildBytes();

  // 1. Initialize & Set Balanced Left/Right Margins (44 cols: 24 dots left margin, 528 dots width)
  addBytes(0x1B, 0x40); // ESC @
  addBytes(0x1D, 0x4C, 0x18, 0x00); // GS L 24 dots (~3mm left margin)
  addBytes(0x1D, 0x57, 0x10, 0x02); // GS W 528 dots printable width

  // 2. Centered Header
  addBytes(0x1B, 0x61, 0x01); // Center
  addBytes(0x1D, 0x21, 0x11); // Double width + double height
  addBytes(0x1B, 0x45, 0x01); // Bold ON
  addText('INAMDAR\r\n');

  addBytes(0x1D, 0x21, 0x00); // Normal size
  addBytes(0x1B, 0x45, 0x00); // Bold OFF
  addText('Restaurant & Takeaway\r\n');
  addText("Square One Apartment's,Near Civil Chowk\r\n");
  addText('In Front of Court,Solapur 413001\r\n');
  addText('-------------- Cash Memo --------------\r\n');

  // 3. Meta
  addBytes(0x1B, 0x61, 0x00); // Left
  const dateStr = `Date : ${data.date || new Date().toLocaleDateString('en-GB')}`;
  const billLabel = 'Bill No. : ';
  const billNumStr = String(data.billNo || '');
  const padLen = Math.max(1, 44 - dateStr.length - billLabel.length - billNumStr.length);
  addText(dateStr + ' '.repeat(padLen) + billLabel);
  addBytes(0x1D, 0x21, 0x01); // Double height for Bill No
  addText(billNumStr + '\r\n');
  addBytes(0x1D, 0x21, 0x00); // Normal

  const tableStr = `T.No.: ${data.tableNo || ''}`;
  const empStr = `Emp. No. : ${data.employeeNo || '1'}`;
  addText(tableStr.padEnd(26, ' ') + empStr.padStart(18, ' ') + '\r\n');

  addText('--------------------------------------------\r\n');
  addText('Particulars              Qty   Rate   Amount\r\n');
  addText('--------------------------------------------\r\n');

  // 4. Items
  const items = data.items || [];
  let computedItemsTotal = 0;
  for (const item of items) {
    const q = Number(item.qty) || 1;
    const r = Number(item.rate) || 0;
    const amt = (item.amount !== undefined && !isNaN(Number(item.amount)) && Number(item.amount) > 0)
      ? Number(item.amount)
      : (q * r);
    computedItemsTotal += amt;
    addText(formatTableLine(item.name, q, r, amt));
  }

  addText('--------------------------------------------\r\n');

  // 5. Total Line
  const totalItems = data.totalItems || items.length;
  const totalQty = data.totalQty || items.reduce((s, i) => s + (Number(i.qty) || 1), 0);
  const pax = data.pax || 2;
  const paxInfo = `${totalItems}/${totalQty}/${pax}`;

  // Bulletproof Total Calculation: Never zero when items have amounts!
  const rawTotal = Number(data.totalAmount ?? data.amount ?? data.netAmount ?? data.total);
  const finalTotal = (rawTotal > 0 && !isNaN(rawTotal)) ? rawTotal : computedItemsTotal;
  const totalValStr = String(Math.round(finalTotal));

  addText(paxInfo.padEnd(16, ' ') + 'Total : ');
  addBytes(0x1D, 0x21, 0x01); // Double height for Total amount
  addText(totalValStr.padStart(20, ' ') + '\r\n');
  addBytes(0x1D, 0x21, 0x00); // Normal
  addText('--------------------------------------------\r\n');

  // 6. Footer
  addBytes(0x1B, 0x61, 0x00); // Left
  const tinStr = 'TIN.';
  const timeStr = `(${data.time || new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })})`;
  addText(tinStr.padEnd(26, ' ') + timeStr.padStart(18, ' ') + '\r\n');

  addText('E.&O.E.'.padEnd(14, ' ') + 'Thank You'.padEnd(16, ' ') + 'Visit Again'.padStart(14, ' ') + '\r\n');

  addBytes(0x1B, 0x61, 0x01); // Center
  addText('TRY OUR JUICES\r\n');

  // Bottom Left: AC / GENERAL (exactly matching reference bill)
  addBytes(0x1B, 0x61, 0x00); // Left align
  addText(`${data.section || 'AC'}\r\n`);

  // Feed 4 lines & Cut
  addText('\r\n\r\n\r\n\r\n');
  addBytes(0x1D, 0x56, 0x42, 0x00); // Partial cut

  return Buffer.from(bytes);
}

function generateKotEscPos(data, stationLabel, items) {
  const { bytes, addBytes, addText } = buildBytes();

  // 1. Initialize & Set Balanced Left/Right Margins (24 dots left, 528 dots width = 44 cols)
  addBytes(0x1B, 0x40);
  addBytes(0x1D, 0x4C, 0x18, 0x00); // GS L 24 dots (~3mm left margin)
  addBytes(0x1D, 0x57, 0x10, 0x02); // GS W 528 dots printable width

  // 2. Meta Header Directly at Top (Station & Section header removed per client layout)
  addBytes(0x1B, 0x61, 0x00); // Left
  const tblStr = `T No. ${data.tableNo || ''}`;
  const empStr = `E: ${data.employee || 'COUNTER'}`;
  const srvStr = `T:SERVER`;

  addBytes(0x1D, 0x21, 0x01); // Double height for T No. and E:
  addText(tblStr.padEnd(10, ' ') + empStr.padEnd(16, ' '));
  addBytes(0x1D, 0x21, 0x00); // Normal for T:SERVER
  addText(srvStr.padStart(10, ' ') + '\r\n');

  const ordStr = `Ord No: ${data.ordNo || ''}`;
  const dtStr = `Dt:${data.date || ''}`;
  const tmLabel = 'Time:';
  const tmVal = `${data.time || ''}`;
  addText(ordStr.padEnd(13, ' ') + dtStr.padEnd(13, ' ') + tmLabel);
  addBytes(0x1D, 0x21, 0x01); // Double height for Time value
  addText(tmVal + '\r\n');
  addBytes(0x1D, 0x21, 0x00); // Normal

  // 3. Items (Double height, compact spacing)
  let totalQty = 0;
  addBytes(0x1D, 0x21, 0x01); // Double height
  for (const item of (items || [])) {
    const q = item.qty || 1;
    totalQty += q;
    addText(String(q).padEnd(3, ' ') + String(item.name || '') + '\r\n');
  }
  addBytes(0x1D, 0x21, 0x00); // Normal

  // 4. Compact Footer: Total Items on Left, Ord: <No> on Right (single line to save paper)
  const totalItemsLabel = `Total Items : ${(items || []).length}`;
  const ordFooterLabel = 'Ord: ';
  const ordNumStr = String(data.ordNo || '');
  const footerPad = Math.max(2, 44 - totalItemsLabel.length - ordFooterLabel.length - ordNumStr.length);
  addText(totalItemsLabel + ' '.repeat(footerPad) + ordFooterLabel);
  addBytes(0x1D, 0x21, 0x01); // Double height for Ord number
  addText(ordNumStr + '\r\n');
  addBytes(0x1D, 0x21, 0x00); // Normal

  // Minimal feed before cut so KOT paper stays compact
  addText('\r\n\r\n');
  addBytes(0x1D, 0x56, 0x42, 0x00); // Partial cut
  return Buffer.from(bytes);
}

function generateCancelKotEscPos(data) {
  const { bytes, addBytes, addText } = buildBytes();

  addBytes(0x1B, 0x40);
  addBytes(0x1D, 0x4C, 0x18, 0x00); // GS L 24 dots (~3mm left margin)
  addBytes(0x1D, 0x57, 0x10, 0x02); // GS W 528 dots printable width

  addBytes(0x1B, 0x61, 0x01); // Center
  addBytes(0x1D, 0x21, 0x11); // Double width + double height
  addBytes(0x1B, 0x45, 0x01); // Bold ON
  addText('*** CANCEL KOT ***\r\n');

  addBytes(0x1D, 0x21, 0x00);
  addText(`DEPARTMENT: ${data.department || 'KITCHEN'}\r\n`);
  addBytes(0x1B, 0x45, 0x00);

  addBytes(0x1B, 0x61, 0x00);
  const tStr = `T No. ${data.tableNo || ''}`;
  const empStr = `E: ${data.employee || 'COUNTER'}`;
  addText(tStr.padEnd(22, ' ') + empStr.padStart(22, ' ') + '\r\n');

  const ordStr = `Ord No: ${data.ordNo || ''}`;
  const dtStr = `Dt:${data.date || ''} Time:${data.time || ''}`;
  addText(ordStr.padEnd(20, ' ') + dtStr.padStart(24, ' ') + '\r\n');

  addText('--------------------------------------------\r\n');
  addBytes(0x1B, 0x45, 0x01);
  addText(`CANCELLED: Qty: ${data.cancelledItem?.qty || 1}  ${data.cancelledItem?.name || ''}\r\n`);
  addText(`REASON: ${data.cancelledItem?.reason || ''}\r\n`);
  addText(`AUTH BY: ${data.cancelledItem?.authorizedBy || ''}\r\n`);
  addBytes(0x1B, 0x45, 0x00);
  addText('--------------------------------------------\r\n');

  addBytes(0x1B, 0x61, 0x01);
  addBytes(0x1B, 0x45, 0x01);
  addText('*** DO NOT PREPARE ***\r\n');
  addBytes(0x1B, 0x45, 0x00);

  addText('\r\n\r\n\r\n\r\n');
  addBytes(0x1D, 0x56, 0x42, 0x00);

  return Buffer.from(bytes);
}

/**
 * Sends raw bytes directly to Windows Print Spooler
 */
function sendRawBytesToPrinter(printerName, buffer) {
  const base64 = buffer.toString('base64');
  const tempPs1 = path.join(os.tmpdir(), `inamdar_print_${Date.now()}_${Math.random().toString(36).substring(7)}.ps1`);

  const psCode = `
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

        di.pDocName = "Inamdar ESCPOS Receipt";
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

$base64 = "${base64}"
$bytes = [System.Convert]::FromBase64String($base64)
$targetPrinter = "${printerName || 'EPSON TM-T82 ReceiptSA4 (1)'}"

$result = [RawPrinterHelper]::SendBytesToPrinter($targetPrinter, $bytes)
Write-Host "RESULT:$result"
`;

  try {
    fs.writeFileSync(tempPs1, psCode);
    const out = execSync(`powershell -ExecutionPolicy Bypass -File "${tempPs1}"`, { timeout: 8000 }).toString();
    const success = out.includes('RESULT:True');
    return { success, output: out.trim() };
  } catch (err) {
    return { success: false, error: err.message };
  } finally {
    try {
      if (fs.existsSync(tempPs1)) fs.unlinkSync(tempPs1);
    } catch {}
  }
}

module.exports = {
  buildEscPosBill: generateBillEscPos,
  generateKotEscPos,
  generateCancelKotEscPos,
  sendRawBytesToPrinter
};

