# Raport: backend i API
## 1.1 Mapa endpointów

| Endpoint | Metoda | Kto może wywołać | Czyje dane | Skąd ID użytkownika |
| :--- | :--- | :--- | :--- | :--- |
| **Logowanie, rejestracja**<br>`/api/login`, `/api/register`, `/api/roles`, `/api/logout` | `POST`, `GET` | Gość (publiczne); `/logout` – zalogowany (`auth:sanctum`) | Własne (konto logującego / rejestrującego się) | Z formularza (`email`) lub z tokenu Sanctum (`$request->user()`) |
| **Profil /users/me**<br>Brak dedykowanego `/users/me` (dane przy `/api/login` i `/api/queue/status`) | `POST`, `GET` | Zalogowany użytkownik (`auth:sanctum`) | Własne (dane profilu w `storage` + wpis w kolejce) | Z tokenu Sanctum (`$request->user()->id`) – brak ID w URL |
| **Obiekt /items/:id**<br>`/api/rooms/{room}`, `/occupy`, `/leave`, `/heartbeat`, `/api/id-cards/{path}` | `GET`, `POST` | Zalogowany (`auth:sanctum`); `/id-cards/{path}` – posiadacz podpisanego URL (`signed`) | Wybranej sali (`{room}`) i minimalne dane okupanta (`id, role_id`) | Z tokenu Sanctum (`$request->user()->id`), nie z body żądania |
| **Lista, wyszukiwanie**<br>`/api/rooms`, `/api/health` | `GET` | `/rooms` – zalogowany (`auth:sanctum`); `/health` – publiczny | Lista sal (relacja `currentUser` zawężona do `id, role_id`) | Z tokenu Sanctum (`$request->user()`) |
| **Funkcje admina**<br>`/api/rooms` (`POST/PUT/DELETE`), `/kick`, `/assign`, `/api/users/*`, `pending`, `approve`, `reject` | `GET`, `POST`, `PUT`, `DELETE` | Tylko Portier / Manager (`auth:sanctum` + `EnsureUserIsManager`, `role_id === 1`) | Wszystkich użytkowników i wszystkich sal | Admin z tokenu Sanctum; cel z URL (`{user}`, `{room}`) lub body (`user_id` w `assign`) |
| **Kolekcja / tabela**<br>`/api/queue/join`, `/accept`, `/reject`, `/rejoin-first` (tabela `queue_entries`) | `POST` | Zalogowany użytkownik (`auth:sanctum`) | Własny rekord w tabeli `queue_entries` | Z tokenu Sanctum (`$request->user()->id`), priorytet z `$user->role_id` |
| **BaaS**<br>Brak zewnętrznego BaaS – własny backend Laravel + PostgreSQL + Laravel Reverb (`ws://:8080`) | `WS`, `HTTP` | Każdy klient znający publiczny `REVERB_APP_KEY` na kanale `queue` | Brak danych w komunikacie WS (pusty sygnał `queue.updated`) | Nie dotyczy w WS; właściwe dane pobierane przez REST API z tokenem Sanctum |

## 1.2 Macierz autoryzacji

| Endpoint | Bez tokenu | Token A, obiekt A | Token A, obiekt B | Rola user → admin |
| :--- | :---: | :---: | :---: | :---: |
| `POST /login` | 200 | — | — | — |
| `GET /roles` | 200 | — | — | — |
| `POST /register` | 201 | — | — | `role_id` portiera ignorowane przy tworzeniu nowego konta |
| `GET /health` | 200 | — | — | — |
| `GET /id-cards/{path}` | 403 *(bez podpisu `signed`)* | 200 *(poprawny podpis)* | 403 *(niezgodny podpis)* | — |
| `POST /logout` | 401 | 200 | — | — |
| `GET /rooms` | 401 | 200 | — | — |
| `GET /rooms/{room}` | 401 | 200 | 200 | — |
| `POST /rooms/{room}/occupy` | 401 | 200 | 409  *(zajęta przez B)* | — |
| `POST /rooms/{room}/heartbeat` | 401 | 200 | 403 / 404 *(sala B)* | — |
| `POST /rooms/{room}/leave` | 401 | 200 | 403 / 404 *(sala B)* | — |
| `POST /queue/join` | 401 | 200 | — | — |
| `GET /queue/status` | 401 | 200 | — | — |
| `POST /queue/accept` | 401 | 200 | — *(403 / 409 dla oferty B)* | — |
| `POST /queue/reject` | 401 | 200 | — *(403 / 409 dla oferty B)* | — |
| `POST /queue/rejoin-first` | 401 | 200 | — | — |
| `POST /rooms` | 401 | — | — | 403 |
| `PUT /rooms/{room}` | 401 | — | — | 403 |
| `DELETE /rooms/{room}` | 401 | — | — | 403 |
| `POST /rooms/{room}/kick` | 401 | — | — | 403 |
| `POST /rooms/{room}/assign` | 401 | — | — | 403 |
| `GET /users/pending` | 401 | — | — | 403 |
| `POST /users/{user}/approve` | 401 | — | — | 403 |
| `POST /users/{user}/reject` | 401 | — | — | 403 |
| `GET /users` | 401 | — | — | 403 |
| `POST /users` | 401 | — | — | 403 |
| `GET /users/{user}` | 401 | — | — | 403 |
| `PUT/PATCH /users/{user}` | 401 | — | — | 403 |
| `DELETE /users/{user}` | 401 | — | — | 403 |