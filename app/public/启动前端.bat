@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

set "PY=C:\Users\a0611\miniconda3\envs\cosyvoice\python.exe"
if not exist "%PY%" set "PY=python"

echo.
echo   前端本地服务
echo   目录: %CD%
echo   地址: http://localhost:8000
echo.
echo   关闭这个窗口就停止服务。
echo.

start "" "http://localhost:8000/index.html"
"%PY%" -m http.server 8000
