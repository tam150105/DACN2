@echo off
cd /d "%~dp0"
if not exist ".venv-skin\Scripts\python.exe" (
  echo Chua co moi truong Skin Lab. Xem skin_lab\README.md.
  pause
  exit /b 1
)
echo Dien thoai va may tinh can cung mang noi bo.
echo Dung nut Chup bang dien thoai khi mo qua HTTP.
".venv-skin\Scripts\python.exe" -m streamlit run skin_lab/app.py --server.address 0.0.0.0 --server.port 8502 --server.headless true --server.fileWatcherType none --server.maxUploadSize 10 --browser.gatherUsageStats false --theme.base light --theme.primaryColor "#6846ac" --theme.backgroundColor "#fcfbfe" --theme.secondaryBackgroundColor "#f1edf8" --theme.textColor "#292637"
pause
