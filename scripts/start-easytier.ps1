param([switch]$InstallLogonTask)
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectRoot
$profileDirectory=Join-Path $projectRoot '.local\easytier'
$core='D:\Apps\EasyTier\easytier-windows-x86_64\easytier-core.exe'
$config=Join-Path $profileDirectory 'pc.toml'
$nodeExecutable=(Get-Command node.exe -ErrorAction Stop).Source
if(-not (Test-Path -LiteralPath $core)){throw 'Install the official portable EasyTier on D: first.'}
if(-not (Test-Path -LiteralPath $config)){throw 'Run setup:easytier with verified shared node URLs first.'}
function Test-OwnedProcess($pidFile,$executable,$commandFragment){
  if(-not (Test-Path -LiteralPath $pidFile)){return $false}
  $processIdText=(Get-Content -LiteralPath $pidFile -Raw).Trim()
  if($processIdText -notmatch '^\d+$'){return $false}
  $process=Get-CimInstance Win32_Process -Filter ('ProcessId='+$processIdText) -ErrorAction SilentlyContinue
  return ($process -and $process.ExecutablePath -eq $executable -and $process.CommandLine.Contains($commandFragment))
}
$corePid=Join-Path $profileDirectory 'core.pid'
if(-not (Test-OwnedProcess $corePid $core $config)){
  # Config validation and runtime logs can contain secrets: keep them private.
  & $core --config-file $config --check-config *> (Join-Path $profileDirectory 'config-check.log')
  if($LASTEXITCODE -ne 0){throw 'EasyTier configuration rejected; inspect the private log locally.'}
  $process=Start-Process -FilePath $core -ArgumentList @('--config-file',('"'+$config+'"'),'--console-log-level','error') -WorkingDirectory $profileDirectory -WindowStyle Hidden -RedirectStandardOutput (Join-Path $profileDirectory 'core.stdout.log') -RedirectStandardError (Join-Path $profileDirectory 'core.stderr.log') -PassThru
  $process.Id | Set-Content -LiteralPath $corePid
}
& $nodeExecutable (Join-Path $PSScriptRoot 'setup-lan.mjs') --easytier
if($LASTEXITCODE -ne 0){throw 'HTTPS pairing setup failed.'}
$serverPid=Join-Path $profileDirectory 'server.pid'
if(-not (Test-OwnedProcess $serverPid $nodeExecutable 'apps/server/src/lan.ts --easytier')){
  $health=Start-Process -FilePath $nodeExecutable -ArgumentList @('--import','tsx','scripts/check-lan.mjs','--easytier','--local','--health') -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $profileDirectory 'health.stdout.log') -RedirectStandardError (Join-Path $profileDirectory 'health.stderr.log') -Wait -PassThru
  if($health.ExitCode -ne 0){
    $server=Start-Process -FilePath $nodeExecutable -ArgumentList @('node_modules/tsx/dist/cli.mjs','apps/server/src/lan.ts','--easytier') -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $profileDirectory 'server.stdout.log') -RedirectStandardError (Join-Path $profileDirectory 'server.stderr.log') -PassThru
    $server.Id | Set-Content -LiteralPath $serverPid
  }
}
Write-Output 'EasyTier and the private HTTPS service were started. Run test:easytier to check the local API; phone cross-network access still needs verification.'
if($InstallLogonTask){
  $windowsPowerShell=Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
  $startupScript=Join-Path $PSScriptRoot 'start-easytier.ps1'
  $currentIdentity=[Security.Principal.WindowsIdentity]::GetCurrent().Name
  $action=New-ScheduledTaskAction -Execute $windowsPowerShell -Argument ('-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "'+$startupScript+'"') -WorkingDirectory $projectRoot
  $previousTask=Get-ScheduledTask -TaskName 'ByYourSide-EasyTier' -ErrorAction SilentlyContinue
  if($previousTask -and -not ($previousTask.Actions.Arguments -contains $action.Arguments)){throw 'A different task already owns this name.'}
  $trigger=New-ScheduledTaskTrigger -AtLogOn -User $currentIdentity
  $settings=New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
  $principal=New-ScheduledTaskPrincipal -UserId $currentIdentity -LogonType Interactive -RunLevel Limited
  Register-ScheduledTask -TaskName 'ByYourSide-EasyTier' -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
  Write-Output 'Registered EasyTier startup at current-user logon. MySQL/Docker must also be running.'
}
