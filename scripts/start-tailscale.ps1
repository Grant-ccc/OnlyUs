param([switch]$InstallLogonTask)
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectRoot
$nodeExecutable=(Get-Command node.exe -ErrorAction Stop).Source
$profileDirectory=Join-Path $projectRoot '.local\tailscale'
# Never replace the existing Wi-Fi profile. Daemon discovery verifies the assigned tailnet address.
& $nodeExecutable (Join-Path $PSScriptRoot 'setup-lan.mjs') --tailscale
if($LASTEXITCODE -ne 0){throw '请先在 D:\Apps\Tailscale 中登录 Tailscale，再重试。'}
$ownedServerRunning=$false
$pidFile=Join-Path $profileDirectory 'server.pid'
if(Test-Path -LiteralPath $pidFile){
  $oldPidText=(Get-Content -LiteralPath $pidFile -Raw).Trim()
  if($oldPidText -match '^\d+$'){
    $oldServer=Get-CimInstance Win32_Process -Filter ("ProcessId="+$oldPidText) -ErrorAction SilentlyContinue
    if($oldServer -and $oldServer.Name -eq 'node.exe' -and $oldServer.CommandLine -like '*apps/server/src/lan.ts*--tailscale*'){
      $ownedServerRunning=$true
      Write-Output '私人连接服务进程已运行，未启动重复进程。'
      if(-not $InstallLogonTask){exit 0}
    }
  }
}
& $nodeExecutable --import tsx (Join-Path $PSScriptRoot 'check-lan.mjs') --tailscale --health 2>$null
if($LASTEXITCODE -ne 0 -and -not $ownedServerRunning){
  $server=Start-Process -FilePath $nodeExecutable -ArgumentList @('node_modules/tsx/dist/cli.mjs','apps/server/src/lan.ts','--tailscale') -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $profileDirectory 'server.stdout.log') -RedirectStandardError (Join-Path $profileDirectory 'server.stderr.log') -PassThru
  $server.Id | Set-Content -LiteralPath (Join-Path $profileDirectory 'server.pid')
  Write-Output '已发起后台服务启动，可运行 npm run test:tailscale 核对。'
}else{Write-Output '私人连接服务已运行，未启动重复进程。'}
if($InstallLogonTask){
  $startupScript=Join-Path $PSScriptRoot 'start-tailscale.ps1'
  $windowsPowerShell=Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
  $currentIdentity=[Security.Principal.WindowsIdentity]::GetCurrent().Name
  $action=New-ScheduledTaskAction -Execute $windowsPowerShell -Argument ('-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "'+$startupScript+'"') -WorkingDirectory $projectRoot
  $trigger=New-ScheduledTaskTrigger -AtLogOn -User $currentIdentity
  $settings=New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
  $principal=New-ScheduledTaskPrincipal -UserId $currentIdentity -LogonType Interactive -RunLevel Limited
  $previousTask=Get-ScheduledTask -TaskName 'ByYourSide-Tailscale' -ErrorAction SilentlyContinue
  if($previousTask -and -not ($previousTask.Actions.Arguments -contains $action.Arguments)){throw '已有同名启动任务指向其他位置，未覆盖。'}
  Register-ScheduledTask -TaskName 'ByYourSide-Tailscale' -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
  Write-Output '已设置登录电脑后启动私人连接服务。电脑仍需开机且不休眠。'
}
