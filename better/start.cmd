@echo off
cd /d "%~dp0"
python balance.py
if errorlevel 1 pause
