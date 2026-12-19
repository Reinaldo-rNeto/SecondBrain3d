@echo off
rem ============================================================
rem Second Brain 3D - gera o .exe do PC com o PyInstaller
rem Como usar: duplo clique (ou rodar no terminal na pasta do projeto).
rem Resultado: dist\SecondBrain3D\SecondBrain3D.exe (levar a pasta inteira).
rem Perguntas rapidas:
rem  - Precisa instalar algo? Uma vez: python -m pip install pyinstaller
rem  - data.js entra no pacote? Nao: o app gera ao abrir, lendo o vault.
rem  - Outro vault? SecondBrain3D.exe --vault "D:\caminho\do\vault"
rem ============================================================
setlocal
cd /d "%~dp0"
python -m PyInstaller --noconfirm --clean --noconsole --name SecondBrain3D ^
  --specpath build ^
  --add-data "%CD%\index.html;." ^
  --add-data "%CD%\manifest.webmanifest;." ^
  --add-data "%CD%\sw.js;." ^
  --add-data "%CD%\css;css" ^
  --add-data "%CD%\js;js" ^
  --add-data "%CD%\vendor;vendor" ^
  --add-data "%CD%\icones;icones" ^
  app_pc.py
if errorlevel 1 ( echo Falha ao gerar o exe. & pause & exit /b 1 )
echo Pronto: dist\SecondBrain3D\SecondBrain3D.exe
endlocal
