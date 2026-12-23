@echo off
setlocal
title Attainment
cd /d "%~dp0"
echo Attainment abrira en tu navegador.
echo Manten esta ventana abierta mientras estudias.
echo Para cerrar Attainment, pulsa Ctrl+C.
"%~dp0node.exe" "%~dp0hosts\local\index.js" --open
if errorlevel 1 pause
