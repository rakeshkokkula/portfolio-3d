# Usage: powershell -File capture.ps1 -Shots 7,9,8 -Times night,morning -Prefix avatar
param([int[]]$Shots = @(1,2,3,4,5,6), [string[]]$Times = @('night','morning'), [string]$Prefix = 'shot', [string]$Extra = '')
$out = Join-Path $PSScriptRoot 'preview-shots'
New-Item -ItemType Directory -Force $out | Out-Null
$chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
foreach ($time in $Times) {
  foreach ($k in $Shots) {
    $f = Join-Path $out "$Prefix-$time-$k.png"
    Remove-Item $f -ErrorAction SilentlyContinue
    $url = "http://localhost:5188/?shot=$k&time=$time$Extra"
    & $chrome --headless=new --hide-scrollbars --window-size=1600,900 --virtual-time-budget=45000 "--user-data-dir=$env:TEMP\rkcap-$time-$k" "--screenshot=$f" $url 2>$null
    $i = 0; while (-not (Test-Path $f) -and $i -lt 120) { Start-Sleep 1; $i++ }
    Start-Sleep 1
    Write-Output "$f $((Get-Item $f -ErrorAction SilentlyContinue).Length)"
  }
}
