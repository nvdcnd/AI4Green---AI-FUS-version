@echo off
setlocal EnableExtensions
chcp 65001 >nul
title AI4Green - Backend
REM ======================================================================
REM  CHAY TOAN BO BACKEND AI4GREEN: nhay dup file nay.
REM   1. Tao moi truong Python (.venv) va cai thu vien (chi lan dau / khi doi)
REM   2. Kiem tra .env, key Gemini, file serviceAccount.json
REM   3. Mo ngrok (cua so rieng) de website tren Cloudflare goi duoc API
REM   4. Chay API FastAPI tai http://localhost:8000  (tai lieu: /docs)
REM  Tat backend: dong 2 cua so "AI4Green - Backend" va "AI4Green - ngrok".
REM ======================================================================
set "NGROK_DOMAIN=illusive-synopses-negotiate.ngrok-free.dev"
set "PORT=8000"
set "ROOT=%~dp0"
cd /d "%ROOT%backend" || (echo [LOI] Khong tim thay thu muc backend & pause & exit /b 1)

echo.
echo  ==============================================
echo     AI4Green - khoi dong backend
echo  ==============================================
echo.

REM ---- 1. Python + moi truong ao ----
if not exist ".venv\Scripts\python.exe" (
  echo [1/4] Tao moi truong Python .venv ...
  where py >nul 2>nul && (py -3.12 -m venv .venv) || (python -m venv .venv)
  if not exist ".venv\Scripts\python.exe" (
    echo [LOI] Chua cai Python. Tai tai https://www.python.org/downloads/ ^(tich "Add python.exe to PATH"^)
    pause & exit /b 1
  )
) else (
  echo [1/4] Da co moi truong Python .venv
)
set "PY=%CD%\.venv\Scripts\python.exe"

REM ---- 2. Thu vien: cai lai khi danh sach phu thuoc thay doi ----
set "NEED_INSTALL="
fc /b requirements.txt ".venv\.requirements.installed" >nul 2>nul
if errorlevel 1 set "NEED_INSTALL=1"
fc /b requirements-base.txt ".venv\.requirements-base.installed" >nul 2>nul
if errorlevel 1 set "NEED_INSTALL=1"
if defined NEED_INSTALL (
  echo [2/4] Dang cai thu vien ^(lan dau co the mat vai phut^) ...
  "%PY%" -m pip install --upgrade pip >nul
  "%PY%" -m pip install -r requirements.txt
  if errorlevel 1 ( echo [LOI] Cai thu vien that bai, xem loi phia tren. & pause & exit /b 1 )
  copy /y requirements.txt ".venv\.requirements.installed" >nul
  copy /y requirements-base.txt ".venv\.requirements-base.installed" >nul
) else (
  echo [2/4] Thu vien da du
)

REM ---- 3. Kiem tra cau hinh ----
echo [3/4] Kiem tra cau hinh ...
if not exist ".env" (
  copy /y ".env.example" ".env" >nul
  echo     - Da tao backend\.env tu mau .env.example
)
findstr /r /c:"^VAI_API_KEY=.." ".env" >nul || echo     [CANH BAO] Chua co VAI_API_KEY trong backend\.env - soan giao an se dung Gemini thay VAI.
findstr /r /c:"^GEMINI_API_KEY=.." ".env" >nul || echo     [CANH BAO] Chua co GEMINI_API_KEY trong backend\.env - nhan dien anh bang AI va du phong giao an se khong chay.
if exist "serviceAccount.json" (
  echo     - Co serviceAccount.json
) else (
  echo     [CANH BAO] Thieu backend\serviceAccount.json - dang nhap/coin/cua hang se bao loi 503.
)
if not exist "models\best.pt" if not exist "best.pt" echo     [CANH BAO] Thieu models\best.pt - nhan dien anh se khong chay.

netstat -ano | findstr /r /c:":%PORT% .*LISTENING" >nul
if not errorlevel 1 (
  echo     [CANH BAO] Cong %PORT% dang bi chiem ^(co the backend cu con chay^). Hay dong cua so cu roi chay lai.
  pause & exit /b 1
)

REM ---- 4. ngrok (cua so rieng) ----
where ngrok >nul 2>nul
if errorlevel 1 (
  echo [4/4] Khong tim thay ngrok - chi chay tren may ^(http://localhost:%PORT%^).
  echo       Cai ngrok: winget install ngrok -s msstore  roi  ngrok config add-authtoken ^<token^>
) else (
  tasklist /fi "imagename eq ngrok.exe" | find /i "ngrok.exe" >nul
  if errorlevel 1 (
    echo [4/4] Mo ngrok: https://%NGROK_DOMAIN%
    start "AI4Green - ngrok" cmd /k ngrok http --url=%NGROK_DOMAIN% %PORT%
  ) else (
    echo [4/4] ngrok dang chay san
  )
)

echo.
echo  API:      http://localhost:%PORT%/docs
echo  Cong khai: https://%NGROK_DOMAIN%
echo  ^(Lan dau khoi dong mat ~10-30 giay de nap model YOLO^)
echo  Dong cua so nay de tat backend.
echo.
"%PY%" -m uvicorn app:app --host 127.0.0.1 --port %PORT% --proxy-headers --forwarded-allow-ips 127.0.0.1
echo.
echo Backend da dung.
pause
