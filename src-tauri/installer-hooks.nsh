!macro StopInstalledSnapiServer
  IfFileExists "$INSTDIR\snapi-server.exe" 0 +10
  Push $OUTDIR
  SetOutPath "$INSTDIR"
  nsExec::ExecToStack '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "$$ErrorActionPreference = $\'Stop$\'; $$server = Join-Path (Get-Location).Path $\'snapi-server.exe$\'; Get-CimInstance Win32_Process | Where-Object { $$_.ExecutablePath -eq $$server } | ForEach-Object { & taskkill.exe /PID $$_.ProcessId /T /F | Out-Null; if (Get-Process -Id $$_.ProcessId -ErrorAction SilentlyContinue) { throw $\'Snapi server is still running$\' } }"'
  Pop $0
  Pop $1
  Pop $1
  SetOutPath "$1"
  StrCmp $0 0 +2
  Abort "Не удалось остановить сервер Snapi. Закройте приложение и повторите установку."
!macroend

!macro NSIS_HOOK_PREINSTALL
  !insertmacro StopInstalledSnapiServer
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  !insertmacro StopInstalledSnapiServer
!macroend
