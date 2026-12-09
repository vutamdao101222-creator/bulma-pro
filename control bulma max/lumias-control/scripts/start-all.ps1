$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$BackendScript = Join-Path $PSScriptRoot 'start-backend.ps1'
$FrontendScript = Join-Path $PSScriptRoot 'start-frontend.ps1'

Start-Process powershell.exe -ArgumentList @(
    '-NoExit', '-ExecutionPolicy', 'Bypass', '-File', $BackendScript
) -Verb RunAs
Start-Process powershell.exe -ArgumentList @(
    '-NoExit', '-ExecutionPolicy', 'Bypass', '-File', $FrontendScript
)

Write-Host "Lumias Control starting from $ProjectRoot"
Write-Host 'Frontend: http://127.0.0.1:5173'
Write-Host 'Backend:  http://127.0.0.1:8000/docs'
