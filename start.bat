@echo off
echo Sprawdzanie konfiguracji projektu...

:: --- 1. BACKEND (DOCKER) ---
if not exist .env (
    echo Brak pliku .env. Kopiowanie z .env.example...
    copy .env.example .env
)

if not exist frontend\.env (
    if exist frontend\.env.example (
        echo Brak pliku frontend\.env. Kopiowanie z frontend\.env.example...
        copy frontend\.env.example frontend\.env
    )
)

echo Uruchamianie backendu i serwera WebSocket (Docker)...
docker-compose up -d --build

:: Otwiera logi backendu i Reverb w nowym oknie Windowsa
echo Otwieranie logow w nowym oknie...
start "Logi Backend + Reverb" cmd /k "docker-compose logs -f backend reverb"

:: --- 2. FRONTEND (EXPO) ---
cd frontend

echo Aktualizacja zaleznosci frontendu (npm install)...
call npm install

echo Uruchamianie aplikacji mobilnej Expo...
call npm start