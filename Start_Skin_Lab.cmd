@echo off
cd /d "%~dp0"
if not exist ".venv-skin\Scripts\python.exe" (
  echo Chua co moi truong Skin Lab. Xem skin_lab\README.md.
  pause
  exit /b 1
)
".venv-skin\Scripts\python.exe" -m streamlit run skin_lab/app.py --server.address 127.0.0.1 --server.port 8502 --server.headless true --server.fileWatcherType none --server.maxUploadSize 10 --browser.gatherUsageStats false --theme.base light --theme.primaryColor "#6846ac" --theme.backgroundColor "#fcfbfe" --theme.secondaryBackgroundColor "#f1edf8" --theme.textColor "#292637"
pause
