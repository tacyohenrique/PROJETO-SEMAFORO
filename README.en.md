# Classroom noise indicator — Backend

[Português](README.md) · **English**

Node.js, Express and MySQL backend developed by the ETE Advogado José David Gil Rodrigues team. This IoT project monitors classroom noise to support students with sensory sensitivities.

## Local setup

Install Node.js and start MySQL, for example through XAMPP with Apache and MySQL enabled.

```bash
    # Clone the repository
    git clone https://github.com/tacyohenrique/PROJETO-SEMAFORO.git

    # Open the project directory
    cd PROJETO-SEMAFORO

    # Install dependencies
    npm install
```

```bash
    # Follow the database and access setup in README.md first
    # Start the server
    node server.js
```

The server runs at `http://localhost:3000`.

## API reference

All endpoints use the `/api` prefix. JSON examples retain the original response keys and messages.

### `POST /api/dados-sensor`

Requires X-Sensor-Key. See README.md for database migration, SESSION_SECRET, npm run admin and sensor provisioning.

Save an ESP32 noise reading. Request and 201 response.

```json
    {
      "salaId": 1,
      "decibeis": 75.25
    }
```

```json
    {
      "status": "sucesso",
      "dadosRecebidos": {
        "salaId": 1,
        "decibeis": 75.25
      }
    }
```

### `GET /api/status-atual`

Latest readings by room. Authentication required.

```json
    [
      {
        "id": 482,
        "sala_id": 1,
        "decibeis": "65.50",
        "data_hora": "2025-10-07T21:30:00.000Z",
        "nome_sala": "1° A ADM | SPARTTA",
        "logo_url": "/logos/sala 1.png",
        "status": "Moderado"
      },
      {
        "id": 483,
        "sala_id": 2,
        "decibeis": "82.10",
        "data_hora": "2025-10-07T21:30:05.000Z",
        "nome_sala": "1° B ADM | ELECTRA",
        "logo_url": "/logos/sala 2.png",
        "status": "Preocupante"
      }
    ]
```

### `GET /api/historico/sala/:salaId`

Last 100 readings for one room. Authentication required.

```json
    [
      {
        "decibeis": 85,
        "data_hora": "2025-10-07T22:10:00.000Z"
      },
      {
        "decibeis": 92,
        "data_hora": "2025-10-07T22:09:50.000Z"
      }
    ]
```

### `GET /api/analise/sala/:salaId`

Room metrics based on the full history. Authentication required.

```json
    {
      "mediaRuido": "78",
      "picoRuido": 112,
      "contagemPreocupante": 15,
      "periodoMaisAgitado": "Tarde"
    }
```

### `POST /api/auth/register`

Authenticated administrators only. Request and 201 response.

```json
    {
      "email": "novo@example.invalid",
      "username": "novo_admin",
      "password": "<senha>"
    }
```

```json
    {
      "mensagem": "Usuário registrado com sucesso!"
    }
```

### `POST /api/auth/login`

Start a session. Request and success response.

```json
    {
      "identifier": "admin",
      "password": "<senha>"
    }
```

```json
    {
      "mensagem": "Login realizado com sucesso! Bem-vindo, admin!"
    }
```

### `GET /api/salas`

List rooms by ID. All room management routes require authentication.

```json
    [
      { "id": 1, "nome_sala": "1° A ADM | SPARTTA", "logo_url": "/logos/sala 1.png" },
      { "id": 2, "nome_sala": "1° B ADM | ELECTRA", "logo_url": "/logos/sala 2.png" }
    ]
```

### `POST /api/salas`

Create a room. Request and 201 response.

```json
    {
      "nome_sala": "3° C DS | VIKINGS",
      "logo_url": "/logos/sala13.png"
    }
```

```json
    {
      "id": 13,
      "nome_sala": "3° C DS | VIKINGS",
      "logo_url": "/logos/sala13.png"
    }
```

### `PUT /api/salas/:id`

Update the room name or logo URL.

```json
    {
      "nome_sala": "3° C DS | VIKINGS (ATUALIZADO)",
      "logo_url": "/logos/vikings_novo.png"
    }
```

```json
    { "mensagem": "Sala atualizada com sucesso." }
```

### `DELETE /api/salas/:id`

Permanently delete a room.

```json
    { "mensagem": "Sala deletada com sucesso." }
```

### `POST /api/auth/logout`

Invalidate the session cookie.

```json
    { "mensagem": "Logout realizado com sucesso." }
```

### `GET /api/auth/checar-login`

Check the active session. Examples show success and HTTP 401.

```json
    {
      "status": "autenticado",
      "userId": 5,
      "username": "admin"
    }
```

```json
    { "mensagem": "Acesso não autorizado. Faça o login primeiro." }
```

### `POST /api/auth/forgot-password`

Request a reset link by email. The response is generic to protect account privacy.

```json
    { "email": "usuario@example.invalid" }
```

```json
    { "mensagem": "Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha." }
```

### `POST /api/auth/reset-password`

Submit the email token and a new password. The server checks validity and expiry.

```json
    {
      "token": "token_secreto_recebido_no_email",
      "newPassword": "<nova senha>"
    }
```

```json
    { "mensagem": "Senha redefinida com sucesso!" }
```

## Test readings

Use Node.js 22. Run `npm ci` and `npm test` at the root. Tests mock the database and cover transitions at 50, 65 and 80 dB, empty rooms and query failures. GitHub Actions also checks server syntax.

[Public Trello board](https://trello.com/b/1TB6IHrt)
