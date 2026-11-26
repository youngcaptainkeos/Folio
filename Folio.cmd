@echo off
setlocal
where py.exe >nul 2>nul
if errorlevel 1 goto python
py -3.12 -c "import sys" >nul 2>nul
if errorlevel 1 goto defaultpython
py -3.12 "%~dp0bootstrap.py" %*
goto finished
:defaultpython
py -3 "%~dp0bootstrap.py" %*
goto finished
:python
python "%~dp0bootstrap.py" %*
:finished
set "FOLIO_RESULT=%ERRORLEVEL%"
if not "%FOLIO_RESULT%"=="0" pause
exit /b %FOLIO_RESULT%
