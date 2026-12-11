const { execSync } = require('child_process');
const fs = require('fs');

const ps = `
$p = Get-PrintConfiguration -PrinterName 'EPSON TM-T82 ReceiptSA4 (1)'
[xml]$x = $p.PrintCapabilitiesXML
foreach ($f in $x.PrintCapabilities.Feature) {
    Write-Host "Feature:" $f.name
    foreach ($opt in $f.Option) {
        Write-Host "   Option:" $opt.name
    }
}
`;
fs.writeFileSync('scripts/parse-caps.ps1', ps);
console.log(execSync('powershell -ExecutionPolicy Bypass -File scripts/parse-caps.ps1').toString());
fs.unlinkSync('scripts/parse-caps.ps1');

