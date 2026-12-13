$ErrorActionPreference="Stop"
$app=New-Object -ComObject PowerPoint.Application
$path=Join-Path (Get-Location) 'Делегирование'
$d=$app.Presentations.Open("$path.pptx",-1,0,0)
try{$d.SaveAs("$path.pdf",32)}finally{$d.Close()}
