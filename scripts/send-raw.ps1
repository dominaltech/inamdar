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

$bytes = [System.Collections.Generic.List[byte]]::new()

function Add-Bytes([byte[]]$b) {
    foreach ($byte in $b) { $bytes.Add($byte) }
}
function Add-Text([string]$str) {
    $enc = [System.Text.Encoding]::GetEncoding("ASCII")
    foreach ($b in $enc.GetBytes($str)) { $bytes.Add($b) }
}

# 1. Initialize printer
Add-Bytes @(0x1B, 0x40)

# 2. Centered Header
Add-Bytes @(0x1B, 0x61, 0x01) # Center alignment

# Double height + Double width for INAMDAR
Add-Bytes @(0x1D, 0x21, 0x11) # GS ! 0x11 (Double Height + Width)
Add-Bytes @(0x1B, 0x45, 0x01) # ESC E 1 (Bold ON)
Add-Text "INAMDAR`r`n"

# Normal size for subtitle
Add-Bytes @(0x1D, 0x21, 0x00) # GS ! 0x00
Add-Bytes @(0x1B, 0x45, 0x01) # Bold ON
Add-Text "Restaurant & Takeaway`r`n"
Add-Bytes @(0x1B, 0x45, 0x00) # Bold OFF
Add-Text "Square One Apartment's, Near Civil Chowk`r`n"
Add-Text "In Front of Court, Solapur 413001`r`n"
Add-Bytes @(0x1B, 0x45, 0x01) # Bold ON
Add-Text "----- Cash Memo -----`r`n"
Add-Bytes @(0x1B, 0x45, 0x00) # Bold OFF

# 3. Left-aligned info
Add-Bytes @(0x1B, 0x61, 0x00) # Left alignment
Add-Text "Date : 24/11/2026                 Bill No. : 101`r`n"
Add-Text "T.No.: 4                          Emp. No. : 1`r`n"
Add-Text "------------------------------------------------`r`n"
Add-Bytes @(0x1B, 0x45, 0x01) # Bold ON
Add-Text "Particulars               Qty    Rate     Amount`r`n"
Add-Bytes @(0x1B, 0x45, 0x00) # Bold OFF
Add-Text "------------------------------------------------`r`n"

# Items (48 cols layout)
Add-Text "Chicken Manchow Soup        1     130        130`r`n"
Add-Text "Soft Drink                  2      20         40`r`n"
Add-Text "------------------------------------------------`r`n"

# Total Line
Add-Bytes @(0x1B, 0x45, 0x01) # Bold ON
Add-Text "2/3/2Pax                             Total : 170`r`n"
Add-Bytes @(0x1B, 0x45, 0x00) # Bold OFF
Add-Text "------------------------------------------------`r`n"

# Footer
Add-Bytes @(0x1B, 0x61, 0x01) # Center alignment
Add-Text "TIN. (04:55 PM)`r`n"
Add-Text "E.&O.E.   Thank You   Visit Again`r`n"
Add-Bytes @(0x1B, 0x45, 0x01) # Bold ON
Add-Text "TRY OUR JUICES`r`n"
Add-Text "AC`r`n"
Add-Bytes @(0x1B, 0x45, 0x00) # Bold OFF

# Feed 4 lines to clear cutter
Add-Text "`r`n`r`n`r`n`r`n"

# Partial Cut (GS V 66 0)
Add-Bytes @(0x1D, 0x56, 0x42, 0x00)

$printerName = 'EPSON TM-T82 ReceiptSA4 (1)'
$result = [RawPrinterHelper]::SendBytesToPrinter($printerName, $bytes.ToArray())
Write-Host "SendBytesToPrinter Result: $result"

