const { execSync } = require('child_process');
const fs = require('fs');

const ps = `
$p = Get-PrintConfiguration -PrinterName 'EPSON TM-T82 ReceiptSA4 (1)'
[xml]$x = $p.PrintTicketXML
foreach ($f in $x.PrintTicket.Feature) {
    Write-Host "Feature:" $f.name "-> Option:" $f.Option.name
}
`;
fs.writeFileSync('scripts/parse-pt.ps1', ps);
console.log(execSync('powershell -ExecutionPolicy Bypass -File scripts/parse-pt.ps1').toString());
fs.unlinkSync('scripts/parse-pt.ps1');

