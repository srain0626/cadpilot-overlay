$ErrorActionPreference = 'Stop'
$WorkspaceRoot = Split-Path -Parent $PSScriptRoot
$SourceScript = Join-Path $WorkspaceRoot 'fusion-scripts\CycloidDiscGenerator'
$TargetScript = Join-Path $env:APPDATA 'Autodesk\Autodesk Fusion 360\API\Scripts\CycloidDiscGenerator'

New-Item -ItemType Directory -Force -Path $TargetScript | Out-Null
Copy-Item -Path (Join-Path $SourceScript '*') -Destination $TargetScript -Recurse -Force

Write-Host "Installed Fusion 360 Script at: $TargetScript" -ForegroundColor Green
Write-Host ""
Write-Host "Fusion 360에서 사용 방법:" -ForegroundColor Cyan
Write-Host "  1. Fusion 360에서 [유틸리티] > [스크립트 및 애드인] (Shift+S)"
Write-Host "  2. [내 스크립트] > 'CycloidDiscGenerator' 선택 후 [실행(Run)]"
Write-Host "  3. 대화상자에서 감속비(N), 피치 반지름(R), 편심량(E), 공차를 입력하고 확인을 누르면 닫힌 스플라인 스케치가 생성됩니다."
