const { execSync } = require('child_process');
const fs = require('fs');

const psScript = `
Add-Type -AssemblyName System.Drawing
$printer = New-Object System.Drawing.Printing.PrinterSettings
$printer.PrinterName = 'EPSON TM-T82 ReceiptSA4 (1)'
Write-Host "IsValid: " $printer.IsValid
Write-Host "Default PageSettings Margins: " $printer.DefaultPageSettings.Margins
Write-Host "Default PaperSize: " $printer.DefaultPageSettings.PaperSize.PaperName $printer.DefaultPageSettings.PaperSize.Width $printer.DefaultPageSettings.PaperSize.Height

Write-Host "Supported PaperSizes:"
foreach ($ps in $printer.PaperSizes) {
    Write-Host (" - " + $ps.PaperName + " (Width: " + $ps.Width + ", Height: " + $ps.Height + ", RawKind: " + $ps.RawKind + ")")
}
`;

fs.writeFileSync('scripts/temp-check.ps1', psScript);
const output = execSync('powershell -ExecutionPolicy Bypass -File scripts/temp-check.ps1').toString();
console.log(output);
fs.unlinkSync('scripts/temp-check.ps1');

