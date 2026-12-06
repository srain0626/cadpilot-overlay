$ErrorActionPreference = 'Stop'
$WorkspaceRoot = Split-Path -Parent $PSScriptRoot
$SourceAddin = Join-Path $WorkspaceRoot 'fusion-addin\CadPilotBridge'
$TargetAddin = Join-Path $env:APPDATA 'Autodesk\Autodesk Fusion 360\API\AddIns\CadPilotBridge'

New-Item -ItemType Directory -Force -Path $TargetAddin | Out-Null
Copy-Item -Path (Join-Path $SourceAddin '*') -Destination $TargetAddin -Recurse -Force

Write-Host "Installed Fusion 360 Add-In at: $TargetAddin" -ForegroundColor Green
Write-Host ""
Write-Host "Fusion 360에서 아래 순서대로 1회만 활성화하세요:" -ForegroundColor Cyan
Write-Host "  1. Fusion 360 상단 [유틸리티] > [애드인] > [스크립트 및 애드인] (Shift+S)"
Write-Host "  2. [애드인(Add-Ins)] 탭 > 'CadPilotBridge' 선택"
Write-Host "  3. '시작 시 실행(Run on Startup)' 체크 후 [실행(Run)] 클릭"
Write-Host "  4. 이후 CadPilot Overlay가 자동으로 Add-In 0-누수 모드(127.0.0.1:27184)로 연결됩니다."
