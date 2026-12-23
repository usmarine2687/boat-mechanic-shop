$ErrorActionPreference = 'Stop'

$frontendRoot = Split-Path -Parent $PSScriptRoot
$backendSource = Join-Path (Split-Path -Parent $frontendRoot) 'backend'
$backendDestination = Join-Path $frontendRoot 'dist\backend'
$bundledBackend = Join-Path $backendSource 'boat-mechanic-shop-backend'

if (Test-Path (Join-Path $bundledBackend 'boat-mechanic-shop-backend.exe')) {
    New-Item -ItemType Directory -Path $backendDestination -Force | Out-Null
    Copy-Item -Path (Join-Path $bundledBackend '*') -Destination $backendDestination -Recurse -Force
} elseif (-not (Test-Path $backendDestination)) {
    Copy-Item -Path $backendSource -Destination $backendDestination -Recurse -Force
}
