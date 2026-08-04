<#
.SYNOPSIS
Starts the prototype-based ProcessMap frontend development server.

.DESCRIPTION
Uses the Codex bundled Node.js runtime when available and otherwise requires
an installed Node.js 20 or newer runtime. Press Ctrl+C to stop the server.
#>

$ErrorActionPreference = 'Stop'
$frontendDirectory = Split-Path -Parent $MyInvocation.MyCommand.Path
$bundledNode = Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'
$viteEntry = Join-Path $frontendDirectory 'node_modules\vite\bin\vite.js'

if (Test-Path -LiteralPath $bundledNode) {
    $nodeExecutable = $bundledNode
} else {
    $nodeCommand = Get-Command node -ErrorAction SilentlyContinue
    if (-not $nodeCommand) {
        throw 'Node.js 20 이상을 설치한 뒤 다시 실행해 주세요.'
    }

    $nodeExecutable = $nodeCommand.Source
    $nodeMajorVersion = [int](& $nodeExecutable -p "process.versions.node.split('.')[0]")
    if ($nodeMajorVersion -lt 20) {
        throw "현재 Node.js 버전은 $nodeMajorVersion 입니다. Node.js 20 이상이 필요합니다."
    }
}

if (-not (Test-Path -LiteralPath $viteEntry)) {
    throw 'frontend 의존성이 없습니다. frontend 경로에서 npm install을 먼저 실행해 주세요.'
}

Set-Location -LiteralPath $frontendDirectory
Write-Host 'ProcessMap frontend: http://localhost:5173/prcm/' -ForegroundColor Cyan
Write-Host '서버를 종료하려면 Ctrl+C를 누르세요.' -ForegroundColor DarkGray
& $nodeExecutable $viteEntry --host 127.0.0.1 --port 5173
