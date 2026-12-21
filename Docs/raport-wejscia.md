# Raport: wejścia do aplikacji — SzafranQueue

## 1.1 Mapa wejść

### Lista zidentyfikowanych wejść

1. **Własny schemat URL:**
   * Zarejestrowany schemat: `frontend://`.
   * Wszystkie 11 ekranów eksponowanych automatycznie przez file-based routing w `../Frontend/src/app`:
     * `frontend://` (`index.tsx`) — logowanie; parametr URL `registered` (`useLocalSearchParams`, linia 24).
     * `frontend://register` (`register.tsx`) — rejestracja z wyborem plików legitymacji.
     * `frontend://home` (`home.tsx`) — lista sal i panel nawigacji; brak przekierowania przy braku sesji.
     * `frontend://queue` (`queue.tsx`) — kolejka i akceptacja/odrzucenie oferty sali.
     * `frontend://currentRoom` (`currentRoom.tsx`) — aktywna sesja w sali; parametry URL `roomId`, `roomNumber` (`useLocalSearchParams`, linia 32).
     * `frontend://timeout` (`timeout.tsx`) — ekran zakończenia/wyrzucenia z sali; parametry URL `reason`, `under15Min` (`useLocalSearchParams`, linie 16–19).
     * `frontend://profile` (`profile.tsx`) — edycja e-maila i zmiana hasła; przekierowuje na `/` w `useEffect` (bez blokady wstępnego renderowania formularza).
     * `frontend://users` (`users.tsx`) — lista użytkowników (tylko manager `role_id === 1`; obecny guard `isCheckingAuth` + `isAuthorized`).
     * `frontend://editUser` (`editUser.tsx`) — tworzenie/edycja/usuwanie użytkownika (tylko manager); parametry URL `action`, `id` (`useLocalSearchParams`, linie 32–35).
     * `frontend://editRoom` (`editRoom.tsx`) — tworzenie/edycja/usuwanie sali, `kick`, `assign` (tylko manager); parametry URL `action`, `id` (`useLocalSearchParams`, linia 33).
     * `frontend://pendingUsers` (`pendingUsers.tsx`) — akceptacja/odrzucanie oczekujących kont i podgląd legitymacji; brak guardu sesji/roli na froncie.
2. **Komponenty IPC:**
   * Komponenty dodane przez moduły natywne w scalonym `AndroidManifest.xml`: `expo-image-picker` (`FileProvider`, intenty aparatu i galerii), `expo-document-picker` (odbiór `content://`), `expo-web-browser` (wtyczka obecna w `app.json:38`, nieużywana w kodzie `src/app`), `expo-local-authentication` (prompt biometryczny w `_layout.tsx:39-44`).
5. **Pliki (oraz pola formularzy i zdarzenia Web):**
   * Upload plików legitymacji w `register.tsx:74-145`: `expo-image-picker` (`launchCameraAsync`, `launchImageLibraryAsync`) oraz `expo-document-picker` (`type: ['application/pdf', 'image/*']`) -> `POST /api/register`.
   * Dodatkowe wyjście danych (Web): `currentRoom.tsx:289` wysyła `userToken` w parametrze URL (`navigator.sendBeacon(.../leave?token=${token})`).
---

### Tabela wejść

| Wejście | Adres | Kto może wywołać | Parametry | Co uruchamia | Problem | Decyzja i źródło |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Własny schemat URL** | `frontend://`<br>`frontend://register`<br>`frontend://home`<br>`frontend://queue`<br>`frontend://currentRoom`<br>`frontend://timeout`<br>`frontend://profile`<br>`frontend://users`<br>`frontend://editUser`<br>`frontend://editRoom`<br>`frontend://pendingUsers` | Każda aplikacja, strona WWW, SMS, kod QR (każda obca aplikacja może zarejestrować ten sam schemat `frontend://`) | `index.tsx`: `registered`<br>`currentRoom.tsx`: `roomId`, `roomNumber`<br>`timeout.tsx`: `reason`, `under15Min`<br>`editRoom.tsx`: `action`, `id`<br>`editUser.tsx`: `action`, `id` | Otwiera dowolny z 11 ekranów i natychmiast wywołuje żądania API / połączenia WebSocket | 1. Brak globalnego auth-guarda w `_layout.tsx`: nakładka biometryczna (`z-50`, linia 117) jedynie zasłania już wyrenderowaną stronę.<br>2. `home.tsx`, `queue.tsx`, `pendingUsers.tsx` i `timeout.tsx` nie sprawdzają sesji/roli na starcie; `editRoom.tsx:79` pobiera `/rooms/${id}` i `/users` bez warunku `isAuthorized`.<br>3. Parametry UI `registered` (`index.tsx:72`), `roomNumber` (`currentRoom.tsx:312`) oraz `reason`/`under15Min` (`timeout.tsx:25`) pozwalają manipulować wyświetlanym stanem i przyciskiem `rejoin-first`. | 1. Dodać centralny auth-guard i realnie wstrzymać renderowanie `<Stack />` w `_layout.tsx`, dopóki biometria nie odblokuje sesji.<br>2. Ograniczyć deep linki wyłącznie do tras, które faktycznie ich wymagają. |
| **Komponenty IPC** |  komponenty `expo-image-picker`, `expo-document-picker`, `expo-web-browser` | System Android oraz inne aplikacje (dla komponentów z `android:exported="true"`) | URI `content://` z pickera, URL dokumentu `d.url` z API | Uruchomienie aktywności, wybór zdjęcia/PDF, | 1. `Linking.openURL(d.url)` (`pendingUsers.tsx:89`) Brak sprawdzania czy link otwierający plik PDF faktycznie prowadzi do tego pliku.<br>2. Nieużywana wtyczka `expo-web-browser` w `app.json:38` poszerza manifest release. | 1. Przed `Linking.openURL(d.url)` parsować URL (`new URL`) i weryfikować schemat (`https:`/`http:`) oraz dokładny host API.<br>2. Usunąć nieużywane `expo-web-browser` z `app.json` i `package.json`. |
| **Pliki** | 1. Picker plików w `register.tsx:74-145` -> `POST /api/register`<br>2. Pola `AppInput` (`index.tsx`, `register.tsx`, `profile.tsx`, `editRoom.tsx`, `editUser.tsx`) | Użytkownik oraz zewnętrzne aplikacje dostarczające dokumenty (`content://`) lub dane ze schowka | Pliki: `uri`, `name`, `mimeType` (`id_card_photo_front`, `id_card_photo_back`).<br>Pola tekstowe: dane konta, `album_number`, hasła, numer sali | Upload plików do `storage/app/id_card_photos`; zapis w PostgreSQL przez Laravel Eloquent | 1. Brak walidacji rozmiaru (`<= 5 MB`) i białej listy typów MIME po stronie klienta w `register.tsx` przed wysłaniem `FormData`.<br>2. Brak limitów `maxLength` w polach `AppInput`.<br>3. (Web) `currentRoom.tsx:289` przekazuje `userToken` w query stringu `?token=...` w `sendBeacon` (wyciek tokena do logów serwera/proxy). | 1. Dodać walidację rozmiaru (`<= 5 MB`) i typu MIME pliku w `register.tsx` oraz `maxLength` na polach `AppInput`.<br>2. Utrzymać walidację serwerową (`RegisterRequest.php`) jako granicę bezpieczeństwa.<br>3. Zastąpić przekazywanie tokena w URL w `sendBeacon` bezpieczniejszym mechanizmem (`fetch` z `keepalive: true` i nagłówkiem `Authorization` lub sesją wygasającą przez brak heartbeat). |

---

## 1.2 Wrogie dane: scenariusze

| Scenariusz | Co powinno się stać | Co dzieje się u nas |
| :--- | :--- | :--- |
| **Link w trakcie blokady biometrycznej** (`frontend://editRoom?action=edit&id=1` lub `frontend://currentRoom?roomId=1&roomNumber=101`) | Chroniony ekran nie montuje się i nie wykonuje zapytań API ani połączeń Reverb do czasu przejścia biometrii | w `_layout.tsx:115` <Stack /> jest aktywny pod nakładką  |
| **Manipulacja stanem UI przez parametry URL** (`frontend://timeout?reason=kicked&under15Min=1`, `frontend://?registered=fake`) | Nieuprawniony użytkownik nie widzi opcji `Return to First Spot in Queue`; niepoprawne `registered` jest ignorowane | `timeout.tsx:25` odsłania przycisk rejoin-first nawet po wylogowaniu; `index.tsx:72` pokazuje zielony baner dla dowolnej wartości` | 
| **Obcy schemat / obca domena w `Linking.openURL` (`pendingUsers.tsx:89`)** | Akceptowany wyłącznie adres `https://` (lub `http://` w dev) z hostem API; inne schematy (`javascript:`, `file://`, `tel:`) odrzucane | brak walidacji d.url w `endingUsers.tsx:89` |
| **Wartości skrajne i znaki `'`, `<` w polach i URL** (10 000 znaków, `' OR 1=1 --`, `<script>`) | Brak crasha, wczesne ograniczenie długości w `AppInput`, backend zwraca `422` bez błędu SQL | Nie wszędzie jest sprawdana długość treści w `AppInput` | 
| **Złośliwy / przerośnięty plik w uploadzie legitymacji** (plik `.php` jako `.jpg` lub plik > 5 MB) | Klient odrzuca plik przed wysyłką; serwer odrzuca z `422` i nie zapisuje w `storage/app/id_card_photos` |  Frontend przepuści dowolny pliku, walidacja odbywa się dopiero po stronie API |
