const { execSync } = require('child_process');
const fs = require('fs');

const ps = `
Add-Type -AssemblyName System.Drawing
$printer = New-Object System.Drawing.Printing.PrinterSettings
$printer.PrinterName = 'EPSON TM-T82 ReceiptSA4 (1)'
$page = $printer.DefaultPageSettings

Write-Host "HardMarginX (hundredths of inch):" $page.HardMarginX
Write-Host "HardMarginY (hundredths of inch):" $page.HardMarginY
Write-Host "PrintableArea:" $page.PrintableArea.X $page.PrintableArea.Y $page.PrintableArea.Width $page.PrintableArea.Height
Write-Host "Bounds:" $page.Bounds.X $page.Bounds.Y $page.Bounds.Width $page.Bounds.Height
Write-Host "Margins:" $page.Margins.Left $page.Margins.Right $page.Margins.Top $page.Margins.Bottom
`;

fs.writeFileSync('scripts/check-margins.ps1', ps);
console.log(execSync('powershell -ExecutionPolicy Bypass -File scripts/check-margins.ps1').toString());
fs.unlinkSync('scripts/check-margins.ps1');

