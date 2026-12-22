@echo off
REM ================================================================
REM  Deploy website (thu muc frontend) len Cloudflare Pages: nhay dup file nay.
REM  Lan dau: trinh duyet se mo de dang nhap Cloudflare. Can Node.js: https://nodejs.org
REM  (Cach khac khong can Node: keo tha thu muc app\frontend tren dashboard Cloudflare.)
REM ================================================================
set PROJECT=ai4greenn
REM  ^ Ten project tren Cloudflare Pages (trang web: %PROJECT%.pages.dev). Sua neu khac.

cd /d "%~dp0.."
where npx >nul 2>nul || (echo Chua cai Node.js. Tai tai https://nodejs.org roi chay lai. & pause & exit /b 1)
if not exist "frontend\index.html" (echo Khong tim thay frontend\index.html. & pause & exit /b 1)

echo Dang deploy thu muc frontend len project "%PROJECT%" ...
call npx --yes wrangler@3 pages deploy frontend --project-name %PROJECT% --branch main --commit-dirty=true
echo.
echo Xong! Mo https://%PROJECT%.pages.dev de kiem tra (Ctrl+F5 neu van thay ban cu).
pause
