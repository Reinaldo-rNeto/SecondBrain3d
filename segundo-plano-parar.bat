@echo off
rem Para o servidor.py que roda em segundo plano (so os pythonw deste projeto).
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='pythonw.exe'\" | Where-Object { $_.CommandLine -like '*servidor.py*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force; 'Parado: ' + $_.ProcessId }"
