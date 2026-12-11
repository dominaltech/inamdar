const { execSync } = require('child_process');
const fs = require('fs');

const ps = `
$printerName = 'EPSON TM-T82 ReceiptSA4 (1)'
$config = Get-PrintConfiguration -PrinterName $printerName
[xml]$ticket = $config.PrintTicketXML

# Find JobInputBin feature and change to User0000000259 (Document[NoFeed,Cut])
$bin = $ticket.PrintTicket.Feature | Where-Object { $_.name -eq 'psk:JobInputBin' }
if ($bin) {
    Write-Host "Old JobInputBin: " $bin.Option.name
    $bin.Option.name = 'ns0000:User0000000259'
    Write-Host "New JobInputBin: " $bin.Option.name
    
    $xmlString = $ticket.OuterXml
    Set-PrintConfiguration -PrinterName $printerName -PrintTicketXml $xmlString
    Write-Host "Set-PrintConfiguration succeeded!"
}
`;
fs.writeFileSync('scripts/set-nofeed.ps1', ps);
console.log(execSync('powershell -ExecutionPolicy Bypass -File scripts/set-nofeed.ps1').toString());
fs.unlinkSync('scripts/set-nofeed.ps1');

