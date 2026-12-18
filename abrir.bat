@echo off
rem ============================================================
rem Second Brain 3D - launcher do PC (sem processo em segundo plano)
rem O que faz: regenera data.js a partir do vault e abre index.html
rem            numa janela de app (Edge ou Chrome, sem barra de endereco).
rem Como usar: dar duplo clique em abrir.bat (ou criar atalho dele).
rem            Outro vault: abrir.bat "D:\caminho\do\vault"
rem Perguntas rapidas:
rem  - Fica rodando depois de fechar? Nao: o script termina ao abrir.
rem  - Atualiza ao vivo? Nao; para isso use: python gerar.py --observar
rem    e, sem ele, feche e abra de novo para ler o vault atualizado.
rem  - Precisa de servidor? Nao: o index.html abre direto por file://.
rem ============================================================
setlocal
cd /d "%~dp0"

rem 1) Atualiza data.js (vault padrao definido em gerar.py, ou o do argumento)
if "%~1"=="" (
  python gerar.py
) else (
  python gerar.py --vault "%~1"
)
if errorlevel 1 (
  echo Falha ao gerar data.js. Confira se o Python esta instalado.
  pause
  exit /b 1
)

rem 2) Procura Edge ou Chrome nos caminhos padrao
set "NAVEGADOR="
for %%P in (
  "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
  "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
  "%ProgramFiles%\Google\Chrome\Application\chrome.exe"
  "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
  "%LocalAppData%\Google\Chrome\Application\chrome.exe"
) do (
  if not defined NAVEGADOR if exist %%P set "NAVEGADOR=%%~P"
)

rem 3) Abre em janela de app; sem navegador achado, usa o padrao do sistema
if defined NAVEGADOR (
  start "" "%NAVEGADOR%" --app="file:///%CD:\=/%/index.html"
) else (
  start "" "%CD%\index.html"
)
endlocal
