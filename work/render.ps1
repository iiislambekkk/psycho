param([string]$name='Проект_16')
$ErrorActionPreference="Stop"
$word=New-Object -ComObject Word.Application
$word.Visible=$false
$word.DisplayAlerts=0
try {
$file=Join-Path (Get-Location) $name
$doc=$word.Documents.Open("$file.docx",$false,$true)
$doc.ExportAsFixedFormat("$file.pdf",17)
$doc.Close(0)
}finally{$word.Quit()}
