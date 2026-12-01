# Run ONCE, as administrator, on the lab PC: lets administrators update FM2 from the app
# (Settings › Updates › Update now, 2.3.2). Creates the scheduled task "FM2 Update", which has no
# schedule: it runs only when the app starts it, as SYSTEM, and executes update-from-app.ps1.
#
#   powershell -ExecutionPolicy Bypass -File C:\FermentationManager\deploy\windows\install-update-task.ps1
#
# Remove with:  Unregister-ScheduledTask -TaskName "FM2 Update" -Confirm:$false
$ErrorActionPreference = "Stop"
$script = Join-Path $PSScriptRoot "update-from-app.ps1"
$action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$script`""
$principal = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit (New-TimeSpan -Minutes 30) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName "FM2 Update" -Action $action -Principal $principal -Settings $settings `
  -Description "Fermentation Manager 2: update started from the app (Settings › Updates). No schedule." -Force | Out-Null
Write-Host "Task 'FM2 Update' installed: administrators can now update from Settings › Updates." -ForegroundColor Green
