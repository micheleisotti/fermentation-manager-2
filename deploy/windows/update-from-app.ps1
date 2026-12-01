# Run by the Windows scheduled task "FM2 Update" (as SYSTEM) when an administrator presses
# "Update now" in Settings › Updates (2.3.2). Do not run by hand: use update.ps1.
#
# Reads data\update-request.json (release tag), updates with update.ps1 -Ref <tag>, and if anything
# fails goes back to the commit it started from. The result goes to data\update-status.json; the
# service reports it as an event (and a notification) when it starts again.
$ErrorActionPreference = "Stop"
$data = "C:\ProgramData\FermentationManager\data"
$logs = "C:\ProgramData\FermentationManager\logs"
$repo = Resolve-Path (Join-Path $PSScriptRoot "..\..")
Set-Location $repo
New-Item -ItemType Directory -Force -Path $logs | Out-Null
Start-Transcript -Path (Join-Path $logs ("update-{0:yyyyMMdd-HHmmss}.log" -f (Get-Date))) | Out-Null

# SYSTEM is not the owner of the repository folder: let git work there anyway (this process only)
$env:GIT_CONFIG_COUNT = "1"; $env:GIT_CONFIG_KEY_0 = "safe.directory"; $env:GIT_CONFIG_VALUE_0 = "*"

function Status($o) { $o | ConvertTo-Json | Set-Content -Path (Join-Path $data "update-status.json") -Encoding UTF8 }

$req = Get-Content (Join-Path $data "update-request.json") -Raw | ConvertFrom-Json
$old = (git rev-parse HEAD).Trim()
$from = $req.from
Status @{ state = "running"; ref = $req.ref; by = $req.by; from = $from; started = (Get-Date).ToString("o") }
try {
  & (Join-Path $PSScriptRoot "update.ps1") -Ref $req.ref -RefuseIfRecording
  $ver = (Invoke-RestMethod "http://localhost:8000/api/health" -TimeoutSec 10).version
  Status @{ state = "done"; ref = $req.ref; by = $req.by; from = $from; to = $ver; reported = $false; finished = (Get-Date).ToString("o") }
} catch {
  $msg = $_.Exception.Message
  Write-Host "Update failed: $msg -- going back to $old" -ForegroundColor Yellow
  $back = $false
  $now = (git rev-parse HEAD).Trim()
  if ($now -ne $old) {
    try { & (Join-Path $PSScriptRoot "update.ps1") -Ref $old -Force; $back = $true } catch { Write-Host "Rollback failed: $($_.Exception.Message)" }
  }
  try { if ((Get-Service fm2).Status -ne "Running") { Start-Service fm2 } } catch { }
  Status @{ state = "failed"; ref = $req.ref; by = $req.by; from = $from; message = $msg; rolled_back = $back; reported = $false;
            finished = (Get-Date).ToString("o") }
} finally {
  Remove-Item (Join-Path $data "update-request.json") -ErrorAction SilentlyContinue
  Stop-Transcript | Out-Null
}
