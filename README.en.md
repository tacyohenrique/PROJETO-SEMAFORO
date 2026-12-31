# Classroom Noise Indicator: API

[Português](README.md) · **English**

API of the Classroom Noise Indicator, built by the ETE Advogado José David Gil Rodrigues team. A sensor measures the room noise, and the API stores the reading and tells whether the room is calm or too loud.

The goal is to support students with sensory sensitivities, such as those on the autism spectrum.

Built with Node.js, Express and MySQL. The API answers in Portuguese, so the examples keep the original messages.

## Run locally

You need Node.js 22 or newer and a running MySQL or MariaDB. XAMPP works: open its panel and start MySQL.

```bash
git clone https://github.com/tacyohenrique/PROJETO-SEMAFORO.git
cd PROJETO-SEMAFORO
npm ci
cp .env.example .env
printf "SESSION_SECRET=%s\n" "$(openssl rand -hex 32)" >> .env
npm run banco:exemplo
npm start
```

The API runs at `http://localhost:3000`. To check it, open `http://localhost:3000/api/status-atual` in the browser: 12 sample rooms show up. Sample readings are valid for 5 minutes. After that, rooms become "Sem sinal" (no signal) until a new reading arrives.

| Command | What it does |
| --- | --- |
| `npm run banco` | Creates the database and any missing tables, without touching existing data |
| `npm run banco:exemplo` | Does the same and adds 12 rooms with made-up readings, if there are no rooms yet |
| `npm start` | Starts the API |
| `npm test` | Quick tests, no database |
| `npm run test:banco` | Tests against the MySQL set in `.env`. Creates a separate database and drops it at the end |

### Configuration

Lives in `.env`, which is not sent to GitHub.

| Variable | Purpose | Default |
| --- | --- | --- |
| `PORT` | API port | `3000` |
| `URL_SITE` | Address used in the password reset email link | `http://localhost:3000` |
| `MINUTOS_SEM_SINAL` | Minutes without readings before a room becomes "Sem sinal" | `5` |
| `BANCO_HOST`, `BANCO_PORTA` | Where MySQL runs | `localhost`, `3306` |
| `BANCO_USUARIO`, `BANCO_SENHA` | MySQL access | `root`, no password |
| `BANCO_NOME` | Database name | `projeto_semaforo_db` |
| `EMAIL_USER`, `EMAIL_PASS` | Gmail account that sends the reset email, with an app password | The email is not sent |

## Routes

The examples use `curl` on Linux, macOS or Git Bash. `cookies.txt` keeps the session, so log in before creating another administrator.

| Route | Login required? | What it does |
| --- | --- | --- |
| `GET /api/saude` | No | Tells whether the API and the database respond |
| `POST /api/dados-sensor` | X-Sensor-Key | Receives a sensor reading |
| `GET /api/status-atual` | No | Status of each room |
| `GET /api/historico/sala/:salaId` | Yes | Last 100 readings, newest first |
| `GET /api/analise/sala/:salaId` | Yes | Mean, peak, readings above 80 dB and busiest period |
| `POST /api/auth/register` | Yes | Creates the account |
| `POST /api/auth/login` | No | Logs in |
| `GET /api/auth/checar-login` | Yes | Shows who is logged in |
| `POST /api/auth/logout` | No | Logs out |
| `POST /api/auth/forgot-password` | No | Sends the password reset link |
| `POST /api/auth/reset-password` | No | Sets a new password with the code from the link |
| `GET /api/salas` | Yes | Lists the rooms |
| `POST /api/salas` | Yes | Creates a room |
| `GET /api/salas/:id` | Yes | Shows one room |
| `PUT /api/salas/:id` | Yes | Changes the name, the logo or both |
| `DELETE /api/salas/:id` | Yes | Deletes the room, or archives it if it has readings |

Every error is returned as JSON, with the reason in `mensagem`:

| Code | When |
| --- | --- |
| `400` | A field is missing, a value is invalid or the JSON is malformed |
| `401` | Login required, or wrong username or password |
| `404` | The room or route does not exist |
| `500` | Server or database failure |

### Health

```bash
curl http://localhost:3000/api/saude
```

```json
{ "api": "ok", "banco": "ok" }
```

If the database does not respond, it returns `503` with `"banco": "sem resposta"`. The API reconnects by itself once the database is back.

### Sensor readings

`decibeis` goes from 0 to 130 and the room must exist. Both fields are numbers, without quotes.

Run `npm run sensor -- esp32-a 1` to issue the key for room 1. Store it securely in SS_SENSOR_1. Repeating the command rotates the key. Use HTTPS. Missing, invalid or mismatched keys return 401.

```bash
curl -X POST http://localhost:3000/api/dados-sensor \
  -H "X-Sensor-Key: $SS_SENSOR_1" \
  -H "Content-Type: application/json" \
  -d '{ "salaId": 1, "decibeis": 75.25 }'
```

```json
{ "status": "sucesso", "dadosRecebidos": { "salaId": 1, "decibeis": 75.25 } }
```

A rejected reading says which field is wrong:

```json
{ "status": "erro", "campo": "decibeis", "mensagem": "decibeis precisa ser um número de 0 a 130." }
```

### Room status

```bash
curl http://localhost:3000/api/status-atual
```

```json
[
  {
    "id": 13,
    "sala_id": 1,
    "decibeis": "75.25",
    "data_hora": "2026-12-27T08:10:00.000Z",
    "nome_sala": "Spartta",
    "logo_url": "/logos/sala 1.png",
    "segundos_desde_leitura": 4,
    "status": "Moderado"
  }
]
```

| `status` | When |
| --- | --- |
| `Calmo` | Calm: up to 50 dB |
| `Normal` | Normal: above 50, up to 65 dB |
| `Moderado` | Moderate: above 65, up to 80 dB |
| `Preocupante` | Concerning: above 80 dB |
| `Sem sinal` | No signal: the last reading is older than `MINUTOS_SEM_SINAL`, or the room never sent one |

For a room that never sent a reading, `id`, `decibeis`, `data_hora` and `segundos_desde_leitura` are `null`.

### Account and login

Create the initial administrator on Linux, macOS or Git Bash. These commands prompt for the password without putting it in shell history:

```bash
read -r -p "Administrator email: " ADMIN_EMAIL
read -r -p "Administrator username: " ADMIN_USERNAME
read -r -s -p "Administrator password: " ADMIN_PASSWORD; printf '\n'
ADMIN_EMAIL="$ADMIN_EMAIL" ADMIN_USERNAME="$ADMIN_USERNAME" ADMIN_PASSWORD="$ADMIN_PASSWORD" npm run admin
unset ADMIN_EMAIL ADMIN_USERNAME ADMIN_PASSWORD
```

Run this from the project directory with the database configured. Use a password of at least 12 characters and at most 72 bytes. Login creates an eight-hour session. Repeated email or username returns 409.

Log in. `identifier` accepts the username or the email:

```bash
curl -c cookies.txt -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{ "identifier": "equipe", "password": "<senha>" }'
```

```json
{ "mensagem": "Login realizado com sucesso! Bem-vindo, equipe!" }
```

Check who is logged in:

```bash
curl -b cookies.txt http://localhost:3000/api/auth/checar-login
```

```json
{ "status": "autenticado", "userId": 1, "username": "equipe" }
```

Create the account:

```bash
curl -b cookies.txt -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"novo@example.invalid","username":"novo","password":"<senha>"}'
```

```json
{ "mensagem": "Usuário registrado com sucesso!" }
```

### Rooms

Create. The name can have up to 100 characters and the logo is optional:

```bash
curl -b cookies.txt -X POST http://localhost:3000/api/salas \
  -H "Content-Type: application/json" \
  -d '{ "nome_sala": "Vikings", "logo_url": "/logos/vikings.png" }'
```

```json
{ "id": 13, "nome_sala": "Vikings", "logo_url": "/logos/vikings.png" }
```

List all rooms or see one:

```bash
curl -b cookies.txt http://localhost:3000/api/salas
curl -b cookies.txt http://localhost:3000/api/salas/13
```

Edit. Only the fields you send change:

```bash
curl -b cookies.txt -X PUT http://localhost:3000/api/salas/13 \
  -H "Content-Type: application/json" \
  -d '{ "nome_sala": "Vikings 2027" }'
```

```json
{ "mensagem": "Sala atualizada com sucesso." }
```

Delete:

```bash
curl -b cookies.txt -X DELETE http://localhost:3000/api/salas/13
```

```json
{ "mensagem": "Sala deletada com sucesso." }
```

If the room already has readings, it is archived: it leaves the lists and stops receiving data, but its history stays in the database.

### History and analysis

Authenticated `GET /api/historico/sala/1` returns up to 100 `{ "decibeis", "data_hora" }` items, newest first. `GET /api/analise/sala/1` returns `{ "mediaRuido", "picoRuido", "contagemPreocupante", "periodoMaisAgitado" }`; the period is Madrugada, Manhã, Tarde or Noite, grouped into six-hour ranges using the database clock. Empty rooms return `[]` for history and `{ "mensagem": "Sala sem leituras." }` for analysis. Unknown or archived rooms return 404.

### Reset the password

Request the link, valid for 1 hour. It needs `EMAIL_USER` and `EMAIL_PASS` in `.env`. The link opens `reset-password.html` at `URL_SITE`, a page that is not in this repository yet:

```bash
curl -X POST http://localhost:3000/api/auth/forgot-password \
  -H "Content-Type: application/json" \
  -d '{ "email": "equipe@exemplo.invalid" }'
```

```json
{ "mensagem": "Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha." }
```

Use the code from the link:

```bash
curl -X POST http://localhost:3000/api/auth/reset-password \
  -H "Content-Type: application/json" \
  -d '{ "token": "<token>", "newPassword": "<nova senha>" }'
```

```json
{ "mensagem": "Senha redefinida com sucesso!" }
```

### Log out

```bash
curl -b cookies.txt -X POST http://localhost:3000/api/auth/logout
```

```json
{ "mensagem": "Logout realizado com sucesso." }
```

[Public Trello board](https://trello.com/b/1TB6IHrt)
