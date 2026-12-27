// npm run banco          cria o banco e as tabelas que faltarem
// npm run banco:exemplo  faz o mesmo e coloca salas e leituras inventadas
const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const { banco } = require('../src/config');

const ler = arquivo => fs.readFileSync(path.join(__dirname, arquivo), 'utf8');

async function criar({ exemplo }) {
  const { database, ...acesso } = banco;
  const conexao = await mysql.createConnection({ ...acesso, multipleStatements: true });
  try {
    await conexao.query('CREATE DATABASE IF NOT EXISTS ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci', [database]);
    await conexao.query('USE ??', [database]);
    await conexao.query(ler('estrutura.sql'));
    console.log(`Tabelas prontas no banco ${database}.`);

    if (!exemplo) return;
    const [[{ total }]] = await conexao.query('SELECT COUNT(*) AS total FROM salas');
    if (total > 0) {
      console.log(`O banco já tem ${total} sala(s), então o exemplo não foi colocado.`);
      return;
    }
    await conexao.beginTransaction();
    await conexao.query(ler('exemplo.sql'));
    await conexao.commit();
    console.log('Exemplo colocado: 12 salas e leituras inventadas.');
  } finally {
    await conexao.end();
  }
}

criar({ exemplo: process.argv.includes('--exemplo') }).catch(erro => {
  console.error(`Não deu para preparar o banco: ${erro.message || erro.code}`);
  console.error('Confira se o MySQL está ligado e se o .env tem o endereço, o usuário e a senha certos.');
  process.exitCode = 1;
});
