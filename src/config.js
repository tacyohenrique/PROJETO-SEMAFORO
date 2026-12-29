const path = require('node:path');

require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

function numero(valor, padrao) {
  const lido = Number(valor);
  return Number.isFinite(lido) && lido > 0 ? lido : padrao;
}

const porta = numero(process.env.PORT, 3000);

module.exports = {
  porta,
  urlSite: (process.env.URL_SITE || `http://localhost:${porta}`).replace(/\/+$/, ''),
  minutosSemSinal: numero(process.env.MINUTOS_SEM_SINAL, 5),
  banco: {
    socketPath: process.env.BANCO_SOCKET,
    host: process.env.BANCO_HOST || 'localhost',
    port: numero(process.env.BANCO_PORTA, 3306),
    user: process.env.BANCO_USUARIO || 'root',
    password: process.env.BANCO_SENHA || '',
    database: process.env.BANCO_NOME || 'projeto_semaforo_db'
  }
};
