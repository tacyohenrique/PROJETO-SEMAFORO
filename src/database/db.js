const mysql = require('mysql2');
const { banco } = require('../config');

const connection = mysql.createConnection(banco);

connection.connect((err) => {
  if (err) {
    console.error('--- ERRO AO CONECTAR NO BANCO ---', err.stack);
    return;
  }
  console.log('>>> Conexão com o banco MySQL estabelecida!');
});

module.exports = connection.promise(); 