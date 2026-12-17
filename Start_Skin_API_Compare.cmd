@echo off
cd /d "%~dp0"
python -m streamlit run skin_lab/api_app.py --server.address 127.0.0.1 --server.port 8503 --server.headless true --server.maxUploadSize 10 --browser.gatherUsageStats false --theme.base light --theme.primaryColor "#6846ac" --theme.backgroundColor "#fcfbfe" --theme.secondaryBackgroundColor "#f1edf8" --theme.textColor "#292637"
pause
