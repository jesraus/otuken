@echo off
chcp 65001 >nul
rem Otuken - ARKADAS TESTI: Google girisi olmadan arkadaslarinla internetten oynamak icin.
rem Sunucuyu giris kontrolu KAPALI baslatir (OTUKEN_NO_AUTH) ve gecici bir internet adresi acar.
rem Adresi sadece guvendigin arkadaslarinla paylas. Bu pencereyi kapatinca adres de kapanir.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js bulunamadi. https://nodejs.org adresinden kurun.
  pause
  exit /b 1
)
set PORT=5180
set OTUKEN_NO_AUTH=1
start "Otuken arkadas sunucusu" /min cmd /c "for /l %%i in (1,1,9999) do (node server.js & timeout /t 1 /nobreak >nul)"
timeout /t 3 /nobreak >nul

echo.
echo ===================================================================
echo   OTUKEN - ARKADAS TESTI
echo.
echo   Birazdan asagida bir internet adresi cikacak, ornegin:
echo        https://abcd1234.lhr.life   veya   https://xxxx.trycloudflare.com
echo.
echo   O adresin SONUNA  /?test  ekleyip arkadaslarina gonder:
echo        https://abcd1234.lhr.life/?test
echo   (Isim icin:  /?test^&ad=Murat )
echo.
echo   Hepiniz O ADRESTEN girin (sen de). Sonra:
echo        Cok Oyunculu ^> Oda Kur ^> oda kodunu arkadaslarina soyle
echo        Arkadaslarin: Cok Oyunculu ^> Odaya Katil ^> kodu yaz
echo.
echo   Bu pencereyi KAPATMA. Kapatinca adres calismaz.
echo ===================================================================
echo.

where cloudflared >nul 2>nul
if not errorlevel 1 (
  cloudflared tunnel --url http://127.0.0.1:5180 --no-autoupdate
  goto :end
)
where ssh >nul 2>nul
if errorlevel 1 (
  echo OpenSSH bulunamadi. Windows Ayarlar ^> Uygulamalar ^> Istege bagli ozellikler ^> OpenSSH Istemcisi'ni kurun.
  goto :end
)
ssh -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30 -o ExitOnForwardFailure=yes -R 80:127.0.0.1:5180 nokey@localhost.run

:end
echo.
echo Tunel kapandi. Yeniden acmak icin bu dosyayi tekrar calistir.
pause
