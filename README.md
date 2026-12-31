# Semáforo Sensorial de Sala de Aula: API

**Português** · [English](README.en.md)

API do Semáforo Sensorial, projeto da equipe da ETE Advogado José David Gil Rodrigues. Um sensor mede o ruído da sala, a API guarda a leitura e diz se o ambiente está calmo ou barulhento demais.

O objetivo é ajudar na inclusão de estudantes com hipersensibilidade sensorial, como os que estão no espectro autista (TEA).

Feita com Node.js, Express e MySQL.

## Rodar no computador

Precisa do Node.js 22 ou mais novo e de um MySQL ou MariaDB ligado. O XAMPP serve: abra o painel e ligue o MySQL.

```bash
git clone https://github.com/tacyohenrique/PROJETO-SEMAFORO.git
cd PROJETO-SEMAFORO
npm ci
cp .env.example .env
printf "SESSION_SECRET=%s\n" "$(openssl rand -hex 32)" >> .env
npm run banco:exemplo
npm start
```

A API abre em `http://localhost:3000`. Para conferir, abra `http://localhost:3000/api/status-atual` no navegador: aparecem 12 salas de exemplo. As leituras de exemplo valem por 5 minutos. Depois disso as salas viram "Sem sinal", até chegar uma leitura nova.

| Comando | O que faz |
| --- | --- |
| `npm run banco` | Cria o banco e as tabelas que faltarem, sem mexer no que já existe |
| `npm run banco:exemplo` | Faz o mesmo e coloca 12 salas com leituras inventadas, se não houver nenhuma sala |
| `npm start` | Liga a API |
| `npm test` | Testes rápidos, sem banco |
| `npm run test:banco` | Testes com o MySQL do `.env`. Cria um banco separado e apaga no fim |

### Configuração

Fica no `.env`, que não vai para o GitHub.

| Variável | Para que serve | Se não preencher |
| --- | --- | --- |
| `PORT` | Porta da API | `3000` |
| `URL_SITE` | Endereço que vai no link do e-mail de recuperação | `http://localhost:3000` |
| `MINUTOS_SEM_SINAL` | Tempo sem leitura até a sala virar "Sem sinal" | `5` |
| `BANCO_HOST`, `BANCO_PORTA` | Onde está o MySQL | `localhost`, `3306` |
| `BANCO_USUARIO`, `BANCO_SENHA` | Acesso ao MySQL | `root`, sem senha |
| `BANCO_NOME` | Nome do banco | `projeto_semaforo_db` |
| `EMAIL_USER`, `EMAIL_PASS` | Gmail que envia a recuperação de senha, com senha de app | O e-mail não é enviado |

## Rotas

Os exemplos usam `curl` no terminal do Linux, do Mac ou no Git Bash. O arquivo `cookies.txt` guarda a entrada, então faça login antes de cadastrar outro usuário.

| Rota | Precisa entrar? | O que faz |
| --- | --- | --- |
| `GET /api/saude` | Não | Diz se a API e o banco respondem |
| `POST /api/dados-sensor` | X-Sensor-Key | Recebe a leitura do sensor |
| `GET /api/status-atual` | Não | Situação de cada sala |
| `GET /api/historico/sala/:salaId` | Sim | Últimas 100 leituras, da mais recente para a mais antiga |
| `GET /api/analise/sala/:salaId` | Sim | Média, pico, leituras acima de 80 dB e período mais agitado |
| `POST /api/auth/register` | Sim | Cria a conta |
| `POST /api/auth/login` | Não | Entra |
| `GET /api/auth/checar-login` | Sim | Mostra quem está na sessão |
| `POST /api/auth/logout` | Não | Sai |
| `POST /api/auth/forgot-password` | Não | Envia o link para trocar a senha |
| `POST /api/auth/reset-password` | Não | Troca a senha com o código do link |
| `GET /api/salas` | Sim | Lista as salas |
| `POST /api/salas` | Sim | Cria uma sala |
| `GET /api/salas/:id` | Sim | Mostra uma sala |
| `PUT /api/salas/:id` | Sim | Muda o nome, o logo ou os dois |
| `DELETE /api/salas/:id` | Sim | Apaga a sala ou arquiva, se ela tiver leituras |

Todo erro volta em JSON, com o motivo em `mensagem`:

| Código | Quando |
| --- | --- |
| `400` | Falta um campo, o valor é inválido ou o JSON está quebrado |
| `401` | Precisa entrar, ou o usuário ou a senha estão errados |
| `404` | A sala ou a rota não existe |
| `500` | Falha do servidor ou do banco |

### Saúde

```bash
curl http://localhost:3000/api/saude
```

```json
{ "api": "ok", "banco": "ok" }
```

Se o banco não responder, volta `503` com `"banco": "sem resposta"`. Quando ele voltar, a API se conecta de novo sozinha.

### Leituras do sensor

`decibeis` vai de 0 a 130 e a sala precisa existir. Os dois campos são números, sem aspas.

Use `npm run sensor -- esp32-a 1` para emitir a chave da sala 1. Guarde a chave em SS_SENSOR_1. Repetir o comando troca a chave. Use HTTPS. Chave ausente, incorreta ou de outra sala retorna 401.

```bash
curl -X POST http://localhost:3000/api/dados-sensor \
  -H "X-Sensor-Key: $SS_SENSOR_1" \
  -H "Content-Type: application/json" \
  -d '{ "salaId": 1, "decibeis": 75.25 }'
```

```json
{ "status": "sucesso", "dadosRecebidos": { "salaId": 1, "decibeis": 75.25 } }
```

Leitura recusada diz qual campo está errado:

```json
{ "status": "erro", "campo": "decibeis", "mensagem": "decibeis precisa ser um número de 0 a 130." }
```

### Situação das salas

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

| `status` | Quando |
| --- | --- |
| `Calmo` | Até 50 dB |
| `Normal` | Acima de 50, até 65 dB |
| `Moderado` | Acima de 65, até 80 dB |
| `Preocupante` | Acima de 80 dB |
| `Sem sinal` | A última leitura passou de `MINUTOS_SEM_SINAL`, ou a sala nunca enviou |

Na sala que nunca enviou, `id`, `decibeis`, `data_hora` e `segundos_desde_leitura` vêm como `null`.

### Conta e entrada

Crie o primeiro administrador em Linux, macOS ou Git Bash. Estes comandos pedem a senha sem colocá-la no histórico do shell:

```bash
read -r -p "E-mail do administrador: " ADMIN_EMAIL
read -r -p "Usuário do administrador: " ADMIN_USERNAME
read -r -s -p "Senha do administrador: " ADMIN_PASSWORD; printf '\n'
ADMIN_EMAIL="$ADMIN_EMAIL" ADMIN_USERNAME="$ADMIN_USERNAME" ADMIN_PASSWORD="$ADMIN_PASSWORD" npm run admin
unset ADMIN_EMAIL ADMIN_USERNAME ADMIN_PASSWORD
```

Execute o comando no diretório do projeto, com o banco configurado. Use uma senha de pelo menos 12 caracteres e até 72 bytes. A sessão dura 8 horas. E-mail ou usuário repetido retorna 409.

Entrar. O campo `identifier` aceita o usuário ou o e-mail:

```bash
curl -c cookies.txt -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{ "identifier": "equipe", "password": "<senha>" }'
```

```json
{ "mensagem": "Login realizado com sucesso! Bem-vindo, equipe!" }
```

Ver quem está na sessão:

```bash
curl -b cookies.txt http://localhost:3000/api/auth/checar-login
```

```json
{ "status": "autenticado", "userId": 1, "username": "equipe" }
```

Criar a conta:

```bash
curl -b cookies.txt -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"novo@example.invalid","username":"novo","password":"<senha>"}'
```

```json
{ "mensagem": "Usuário registrado com sucesso!" }
```

### Salas

Criar. O nome pode ter até 100 caracteres e o logo é opcional:

```bash
curl -b cookies.txt -X POST http://localhost:3000/api/salas \
  -H "Content-Type: application/json" \
  -d '{ "nome_sala": "Vikings", "logo_url": "/logos/vikings.png" }'
```

```json
{ "id": 13, "nome_sala": "Vikings", "logo_url": "/logos/vikings.png" }
```

Listar todas ou ver uma:

```bash
curl -b cookies.txt http://localhost:3000/api/salas
curl -b cookies.txt http://localhost:3000/api/salas/13
```

Editar. Só muda o campo enviado:

```bash
curl -b cookies.txt -X PUT http://localhost:3000/api/salas/13 \
  -H "Content-Type: application/json" \
  -d '{ "nome_sala": "Vikings 2027" }'
```

```json
{ "mensagem": "Sala atualizada com sucesso." }
```

Apagar:

```bash
curl -b cookies.txt -X DELETE http://localhost:3000/api/salas/13
```

```json
{ "mensagem": "Sala deletada com sucesso." }
```

Se a sala já tiver leituras, ela é arquivada: sai das listas e para de receber dados, mas o histórico fica no banco.

### Histórico e análise

Com login, `GET /api/historico/sala/1` devolve uma lista de até 100 itens `{ "decibeis", "data_hora" }`, da leitura mais recente para a mais antiga. `GET /api/analise/sala/1` devolve `{ "mediaRuido", "picoRuido", "contagemPreocupante", "periodoMaisAgitado" }`; o período é Madrugada, Manhã, Tarde ou Noite, agrupado em faixas de seis horas pelo relógio do banco. Sala sem leituras retorna `[]` no histórico e `{ "mensagem": "Sala sem leituras." }` na análise. Sala inexistente ou arquivada retorna 404.

### Trocar a senha

Pedir o link, que vale por 1 hora. Precisa de `EMAIL_USER` e `EMAIL_PASS` no `.env`. O link abre `reset-password.html` no `URL_SITE`, página que ainda não está neste repositório:

```bash
curl -X POST http://localhost:3000/api/auth/forgot-password \
  -H "Content-Type: application/json" \
  -d '{ "email": "equipe@exemplo.invalid" }'
```

```json
{ "mensagem": "Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha." }
```

Usar o código que veio no link:

```bash
curl -X POST http://localhost:3000/api/auth/reset-password \
  -H "Content-Type: application/json" \
  -d '{ "token": "<token>", "newPassword": "<nova senha>" }'
```

```json
{ "mensagem": "Senha redefinida com sucesso!" }
```

### Sair

```bash
curl -b cookies.txt -X POST http://localhost:3000/api/auth/logout
```

```json
{ "mensagem": "Logout realizado com sucesso." }
```

[Trello público](https://trello.com/b/1TB6IHrt)
