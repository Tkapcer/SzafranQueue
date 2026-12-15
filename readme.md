# Nazwa projektu: SzafranQueue
### Członkowie zespołu:
- Matylda Kołek,
- Paweł Gaj,
- Kacper Trólka.
### Wybrany język:
- Frontend: React Native (JavaScript),
- Backend: Laravel (PHP).
### Opis:
System monitorujący zapełnienie sal ćwiczeniowych i umożliwiający zapisanie się do kolejki oczekujących.

## Instrukcja Uruchomienia

Ten projekt wykorzystuje architekturę hybrydową: backend działa w konteneryzowanym środowisku Docker (Laravel + PostgreSQL + Laravel Reverb do aktualizacji w czasie rzeczywistym przez WebSockets), natomiast frontend to aplikacja mobilna napisana w React Native (Expo).

## Wymagania wstępne

Aby uruchomić projekt na systemie Windows, upewnij się, że masz zainstalowane następujące narzędzia:

1. **[Docker Desktop](https://www.docker.com/products/docker-desktop/)** - niezbędny do uruchomienia bazy danych i backendu. Upewnij się, że aplikacja jest włączona przed startem.
2. **[Node.js](https://nodejs.org/)** - wymagany do obsługi paczek i uruchomienia serwera frontendu (Expo).
3. **[Aplikacja Expo Go](https://expo.dev/client)** - zainstaluj ją na swoim fizycznym telefonie (dostępna w App Store / Google Play), aby móc testować aplikację na żywo.

## Jak uruchomić projekt?

W środowisku Windows cały proces instalacji zależności, konfiguracji środowiska i uruchamiania serwerów został zautomatyzowany w jednym pliku.

### Zalecane
Jeśli chcesz wprowadzić własne ustawienia środowiska (np. hasło do bazy lub adres IP do testów na telefonie), wykonaj następujące czynności:
1. Skopiuj plik `.env.example` do `.env` w głównym folderze projektu oraz `frontend/.env.example` do `frontend/.env`.
2. Dokonaj odpowiednich modyfikacji zmiennych.

*Uwaga:*
- Jeśli używasz lokalnego PostgreSQL na domyślnym porcie, zmień wartość `EXTERNAL_POSTGRES_PORT` w głównym `.env`.
- Jeśli testujesz aplikację na fizycznym telefonie w Expo Go, ustaw w `frontend/.env` lokalny adres IP swojego komputera w sieci Wi-Fi jako `EXPO_PUBLIC_REVERB_HOST` (zamiast `localhost`), żeby działało odświeżanie kolejki na żywo.

### Uruchom plik `start.bat`

```cmd
.\start.bat
```

**Co dokładnie zrobi ten skrypt?**
- Sprawdzi, czy istnieją pliki `.env` oraz `frontend/.env` (jeśli nie, skopiuje je z odpowiednich plików `.env.example`).
- Uruchomi w tle kontenery Dockera dla bazy PostgreSQL, API Laravela oraz serwera WebSocket (Laravel Reverb).
- Wejdzie do folderu `frontend` i zaktualizuje/zainstaluje potrzebne paczki (`npm install`).
- Uruchomi serwer Expo.
- Otworzy osobne okno terminala z podglądem logów Laravela oraz Reverba.

Na końcu w terminalu pojawi się duży kod QR. Zeskanuj go aplikacją **Expo Go** na swoim telefonie, aby otworzyć aplikację!

## Adres aplikacji

- **Backend (API):** `http://localhost:8000`
- **WebSockets (Laravel Reverb):** `ws://localhost:8080`
- **Frontend:**
  - Dostępna na urządzeniu mobilnym po zeskanowaniu kodu QR w aplikacji Expo Go.
  - Wersja przeglądarkowa dostępna pod adresem `http://localhost:8081`

---

## Opis endpointu

Aplikacja posiada publiczny endpoint sprawdzający, czy serwer funkcjonuje poprawnie (status aplikacji). Endpoint ten jest dostępny bez logowania i nie wymaga żadnej autoryzacji.

- **Ścieżka:** `/api/health`
- **Metoda HTTP:** `GET`
- **Oczekiwany kod odpowiedzi:** `200 OK`

**Zwracany plik JSON:**
```json
{
  "status": "ok"
}
```

## Testy

Projekt zawiera zautomatyzowany zestaw testów uruchamiany w izolowanym środowisku, dzięki czemu testy nie ingerują w lokalną bazę deweloperską.

### Wykorzystane narzędzia

- **Playwright** – testy End-to-End (E2E) w przeglądarce Chromium, weryfikujące pełny przepływ aplikacji (Expo Web → Axios → Laravel API → PostgreSQL).
- **PHPUnit (Laravel Testing)** – testy jednostkowe i funkcjonalne (Feature) dla backendu w PHP/Laravel.
- **Jest** – testy jednostkowe i komponentowe po stronie frontendu (React Native / Expo).
- **Docker Compose (`docker-compose.test.yml`)** – uruchamianie odizolowanych kontenerów testowych (`backend_e2e` oraz osobnej bazy `db_test`) zasilanych dedykowanym seederem (`E2ETestSeeder`).

### Zakres testów

Testy obejmują weryfikację kluczowych warstw i ścieżek użytkownika w systemie:

1. **Testy E2E (Playwright):**
- **Łączność frontendu z backendem:** weryfikacja komunikacji aplikacji webowej Expo z testowym API Laravela.
- **Poprawne logowanie (`POST /api/login`):** wypełnienie formularza danymi użytkownika z seedera, sprawdzenie odpowiedzi `200 OK`, otrzymania tokena Laravel Sanctum, zapisu sesji oraz przekierowania na ekran główny (`/home`).
- **Obsługa błędnych danych logowania:** próba logowania z nieprawidłowym hasłem, weryfikacja kodu `401 Unauthorized`, wyświetlenia komunikatu błędu (`Invalid credentials.`), braku zapisania tokena w `localStorage` oraz pozostania na ekranie logowania.
2. **Testy backendu (Pest):**
- Weryfikacja działania endpointów API (m.in. `/api/health`, ścieżki autoryzacji), walidacji żądań oraz logiki biznesowej w Laravelu.

### Jak uruchomić testy?

Przed uruchomieniem testów upewnij się, że działa **Docker Desktop**.

**1. Uruchomienie pełnego zestawu testów:**
W katalogu głównym projektu wykonaj:
```cmd
.\test.bat
```
Skrypt automatycznie uruchomi testy, postawi izolowane kontenery testowe (`backend_e2e` i `db_test`), wykona migracje wraz z seederem `E2ETestSeeder`, uruchomi testy E2E w Playwright, a po zakończeniu posprząta kontenery testowe.

**2. Uruchomienie testów E2E z podglądem przeglądarki lub dodatkowymi flagami:**
Parametry podane po `.\test.bat` są przekazywane bezpośrednio do komendy `npx playwright test`:
```cmd
:: Uruchomienie z widocznym oknem przeglądarki
.\test.bat --headed

:: Uruchomienie pojedynczego pliku testowego z podglądem
.\test.bat tests/LoginBadCredentials.spec.ts --headed

:: Tryb debugowania krok po kroku
.\test.bat --debug
```

**3. Podgląd raportu HTML z testów E2E:**
Po zakończeniu testów możesz otworzyć interaktywny raport Playwright (ze zrzutami, krokami i zakładką Network):
```cmd
cd frontend
npx playwright show-report
```

---

## Kontrola bezpieczeństwa (SAST & SCA)

Projekt wykorzystuje automatyczną statyczną analizę kodu (SAST) oraz audyt podatności zależności zewnętrznych (SCA) osobno dla warstwy backendowej (Laravel) i frontendowej (React Native / Expo).

### Wykorzystane narzędzia

- **Backend SAST:** **PHPStan + Larastan** – statyczna analiza kodu PHP/Laravel (kontrola typów, relacji Eloquent, martwego kodu i błędów logicznych).
- **Backend SCA:** **Composer Audit (`composer audit`)** – weryfikacja zależności PHP z `Backend/composer.lock` pod kątem znanych podatności (PKSA / CVE / GHSA).
- **Frontend SAST:** **ESLint (`eslint-plugin-security`)** oraz kompilator **TypeScript (`tsc --noEmit`)** – wykrywanie niebezpiecznych wzorców w kodzie JS/TS oraz statyczna weryfikacja typów.
- **Frontend SCA:** **npm Audit (`npm audit`)** – weryfikacja drzewa zależności z `Frontend/package-lock.json` pod kątem znanych podatności (GHSA).

Wykaz narzędzi bezpieczeństwa wraz z dokładnymi wersjami znajduje się w pliku `requirements-security.txt`, a pełny rejestr wykrytych podatności, ostrzeżeń i podjętych decyzji w pliku `raport-bezpieczeństwa.md`.

### Zakres analizy

- **Backend (`Backend/`):** kod źródłowy aplikacji zdefiniowany w konfiguracji `Backend/phpstan.neon` (kontrolery, modele, zasoby API, walidatory) oraz wszystkie pakiety z `Backend/composer.lock`.
- **Frontend (`Frontend/`):** kod źródłowy aplikacji React Native / Expo (`Frontend/src/`, `Frontend/app/`) oraz wszystkie zależności z `Frontend/package-lock.json`.

### Jak uruchomić kontrole bezpieczeństwa lokalnie?

**Backend (w uruchomionym kontenerze Docker):**
```bash
docker exec -it my_laravel composer audit
docker exec -it my_laravel ./vendor/bin/phpstan analyse --memory-limit=512M
```

**Frontend (w katalogu `Frontend/`):**
```bash
npm audit --audit-level=high
npx eslint .
npx tsc --noEmit
```

---

## Przydatne komendy i rozwiązywanie problemów

**Twardy reset bazy danych (Migrate Fresh + Seed):**
Jeśli potrzebujesz całkowicie wyczyścić bazę danych i wgrać dane testowe (seedery) od nowa w nowej karcie terminala uruchom:
```bash
docker exec -it my_laravel php artisan migrate:fresh --seed
```

**Zatrzymywanie środowiska:**
Gdy kończysz pracę, możesz zamknąć serwer Expo skrótem `Ctrl + C` w terminalu. Aby wyłączyć kontenery działające w tle, wpisz:
```bash
docker-compose down
```

**Brak odświeżania kolejki na żywo (WebSockets / Reverb):**
Jeśli uruchamiałeś projekt przed dodaniem Laravel Reverb, upewnij się, że masz w głównym `.env` ustawione `BROADCAST_CONNECTION=reverb` oraz sekcję `REVERB_*` z `.env.example`, a w `frontend/.env` zmienne `EXPO_PUBLIC_REVERB_*` z `frontend/.env.example`. Logi samego serwera WebSocket sprawdzisz poleceniem:
```bash
docker logs -f my_reverb
```

---

## Ciągła integracja

- **Narzędzie:** GitHub Actions
- **Plik konfiguracyjny:** `.github/workflows/ci.yml`

Pipeline uruchamia się automatycznie:
- po każdym `push` na gałąź `main`,
- po otwarciu lub zaktualizowaniu pull requesta.

Workflow uruchamia równolegle trzy zadania (joby) na runnerze `ubuntu-latest`:

1. **`backend-tests` (testy backendu):**
  - pobranie kodu (`actions/checkout`), przygotowanie PHP 8.5 z wymaganymi rozszerzeniami (`shivammathur/setup-php`),
  - instalacja zależności (`composer install`), utworzenie `.env` i wygenerowanie `APP_KEY`,
  - uruchomienie testów aplikacji (`php artisan test`).
2. **`backend-security` (SAST & SCA backendu):**
  - przygotowanie środowiska PHP i instalacja zależności w katalogu `Backend/`,
  - skanowanie podatności zależności (`composer audit`),
  - statyczna analiza kodu (`./vendor/bin/phpstan analyse --memory-limit=512M`).
3. **`frontend-security` (SAST & SCA frontendu):**
  - przygotowanie Node.js 24 i instalacja zależności (`npm ci`) w katalogu `Frontend/`,
  - skanowanie podatności zależności z progiem błędu od poziomu `High` (`npm audit --audit-level=high`),
  - statyczna analiza bezpieczeństwa i typów (`npx eslint .` oraz `npx tsc --noEmit`).