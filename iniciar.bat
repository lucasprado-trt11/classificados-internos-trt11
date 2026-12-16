@echo off
rem Inicia o prototipo no Windows: verifica o Node, instala dependencias se necessario e sobe o servidor.
chcp 65001 >nul
cd /d "%~dp0"
if "%PORT%"=="" set PORT=3411

where node >nul 2>nul
if errorlevel 1 goto instalar_node
node scripts\verificar-ambiente.cjs >"%TEMP%\cl-verif.txt" 2>&1
if not errorlevel 1 goto rodar
findstr /c:"DEPENDENCIAS_AUSENTES" "%TEMP%\cl-verif.txt" >nul
if not errorlevel 1 goto instalar_deps
type "%TEMP%\cl-verif.txt"
goto instalar_node

:instalar_node
echo.
echo Node.js 22.13 ou superior nao encontrado.
where winget >nul 2>nul
if errorlevel 1 (
  echo Instale a versao LTS em https://nodejs.org e execute este arquivo novamente.
  pause
  exit /b 1
)
echo Instalando Node.js LTS com o winget...
winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
echo.
echo Concluido. FECHE esta janela e abra "iniciar.bat" novamente para usar o Node recem-instalado.
pause
exit /b 0

:instalar_deps
echo Instalando dependencias (npm install)...
call npm install
if errorlevel 1 (
  echo Falha no npm install. Verifique a conexao/proxy da rede.
  pause
  exit /b 1
)

:rodar
echo.
echo Abrindo http://localhost:%PORT%  (feche esta janela ou use Ctrl+C para encerrar)
start "" cmd /c "timeout /t 3 >nul & start http://localhost:%PORT%"
call npm start
pause
