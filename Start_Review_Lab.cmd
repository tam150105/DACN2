@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Review Lab: http://127.0.0.1:8000
echo Giu cua so nay mo trong khi thu model. Nhan Ctrl+C de dung server.
echo Model co the can mot luc de nap vao bo nho.
python -m uvicorn review_lab.api:app --host 127.0.0.1 --port 8000
pause
