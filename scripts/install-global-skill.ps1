$ErrorActionPreference = 'Stop'
$WorkspaceRoot = Split-Path -Parent $PSScriptRoot
$SourceSkill = Join-Path $WorkspaceRoot '.agents\skills\fusion-cad-guide'
$TargetSkill = Join-Path $HOME '.gemini\config\skills\fusion-cad-guide'

New-Item -ItemType Directory -Force -Path $TargetSkill | Out-Null
Copy-Item -Path (Join-Path $SourceSkill '*') -Destination $TargetSkill -Recurse -Force

Write-Host "Installed global Antigravity skill at: $TargetSkill" -ForegroundColor Green
Write-Host ""
Write-Host "Optional: add CadPilot Overlay Bridge to your Antigravity mcp_config.json:" -ForegroundColor Cyan
Write-Host @"
{
  "mcpServers": {
    "cadpilot-overlay": {
      "serverUrl": "http://127.0.0.1:27183/mcp"
    }
  }
}
"@
