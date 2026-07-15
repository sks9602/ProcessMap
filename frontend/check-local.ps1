<#
.SYNOPSIS
Runs all ProcessMap frontend quality checks with a supported Node.js runtime.
#>

$ErrorActionPreference = 'Stop'
$frontendDirectory = Split-Path -Parent $MyInvocation.MyCommand.Path
$bundledNode = Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'

if (Test-Path -LiteralPath $bundledNode) {
    $nodeExecutable = $bundledNode
} else {
    $nodeCommand = Get-Command node -ErrorAction SilentlyContinue
    if (-not $nodeCommand) {
        throw 'Node.js 20.19 이상을 설치한 뒤 다시 실행해 주세요.'
    }
    $nodeExecutable = $nodeCommand.Source
}

$checks = @(
    @{ Name = 'TypeScript'; Entry = 'node_modules\typescript\bin\tsc'; Arguments = @('--noEmit', '--pretty', 'false') },
    @{ Name = 'ESLint'; Entry = 'node_modules\eslint\bin\eslint.js'; Arguments = @('.') },
    @{ Name = 'Vitest'; Entry = 'node_modules\vitest\vitest.mjs'; Arguments = @('run') },
    @{ Name = 'Vite build'; Entry = 'node_modules\vite\bin\vite.js'; Arguments = @('build') }
)

Set-Location -LiteralPath $frontendDirectory
foreach ($check in $checks) {
    Write-Host "[$($check.Name)]" -ForegroundColor Cyan
    & $nodeExecutable $check.Entry @($check.Arguments)
    if ($LASTEXITCODE -ne 0) {
        throw "$($check.Name) 검증에 실패했습니다."
    }
}

Write-Host 'Frontend 검증이 모두 완료되었습니다.' -ForegroundColor Green
