@echo off
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe py -3.12 -m venv .venv
if errorlevel 1 goto failed
.venv\Scripts\python.exe scripts\configure.py
if errorlevel 1 goto failed
.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
if errorlevel 1 goto failed
if not exist frontend\out\index.html (
  pushd frontend
  call npm ci
  if errorlevel 1 goto failed
  call npm run build
  if errorlevel 1 goto failed
  popd
)
cd backend
..\.venv\Scripts\python.exe -m alembic upgrade head
if errorlevel 1 goto failed
echo Open http://localhost:8000 in your browser once the server starts.
..\.venv\Scripts\python.exe -m uvicorn app.main:app --no-access-log
if errorlevel 1 goto failed
exit /b 0
:failed
echo Startup failed. Check the messages above and DEPLOYMENT.md.
pause
exit /b 1
