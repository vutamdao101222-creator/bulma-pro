$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$Frontend = Join-Path $ProjectRoot 'frontend'

if (-not (Test-Path -LiteralPath (Join-Path $Frontend 'node_modules'))) {
    throw 'Frontend dependencies not found. Run: npm install inside frontend'
}

Push-Location $Frontend
try {
    npm run dev
} finally {
    Pop-Location
}
