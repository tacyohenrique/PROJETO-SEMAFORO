const mysql = require('mysql2');
const { banco } = require('../config');

// O grupo descarta conexão perdida e abre outra na consulta seguinte.
const conexoes = mysql.createPool({
  ...banco,
  connectionLimit: 10,
  connectTimeout: 5000,
  timezone: 'Z',
  // Valor recebido vira sempre texto, nunca pedaço de SQL.
  stringifyObjects: true
});

// Horas iguais na API e no banco, qualquer que seja o relógio de cada máquina.
conexoes.on('connection', conexao => {
  conexao.query("SET time_zone = '+00:00'", erro => {
    if (erro) conexao.destroy();
  });
});

module.exports = conexoes.promise();
