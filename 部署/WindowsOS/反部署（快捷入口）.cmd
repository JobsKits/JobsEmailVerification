@echo off
rem One audited target only. Keep policy and caller environment intact.
setlocal DisableDelayedExpansion
set "impl=%~dp0Deploy.ps1\Deploy.ps1"
if not exist "%impl%" goto missing
set "host=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
if exist "%SystemRoot%\Sysnative\WindowsPowerShell\v1.0\powershell.exe" set "host=%SystemRoot%\Sysnative\WindowsPowerShell\v1.0\powershell.exe"
if not exist "%host%" goto missing
set "operation=--undeploy "
for %%A in (%*) do if "%%~A"=="--check" set "operation="
for %%A in (%*) do if "%%~A"=="--plan" set "operation="
for %%A in (%*) do if "%%~A"=="--help" set "operation="
"%host%" -NoProfile -File "%impl%" %operation%%*
set "code=%ERRORLEVEL%"
endlocal & exit /b %code%
:missing
echo Missing implementation or PowerShell host. 1>&2
endlocal & exit /b 2
