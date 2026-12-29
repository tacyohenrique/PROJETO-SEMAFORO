// npm run banco          cria o banco e as tabelas que faltarem
// npm run banco:exemplo  faz o mesmo e coloca salas e leituras inventadas
const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const { banco } = require('../src/config');

const ler = arquivo => fs.readFileSync(path.join(__dirname, arquivo), 'utf8');

// Quem já tinha a tabela de salas ganha a coluna nova sem perder nada.
async function acertarBancoAntigo(conexao, database) {
  const [versao] = await conexao.query(
    "SELECT 1 FROM information_schema.columns WHERE table_schema = ? AND table_name = 'usuarios' AND column_name = 'versao_sessao'",
    [database]
  );
  if (!versao.length) {
    await conexao.query('UPDATE usuarios SET reset_token = NULL, reset_token_expires = NULL');
    await conexao.query('ALTER TABLE usuarios ADD COLUMN versao_sessao INT UNSIGNED NOT NULL DEFAULT 0');
  }
  const [colunas] = await conexao.query(
    "SELECT 1 FROM information_schema.columns WHERE table_schema = ? AND table_name = 'salas' AND column_name = 'arquivada_em'",
    [database]
  );
  if (colunas.length === 0) {
    await conexao.query('ALTER TABLE salas ADD COLUMN arquivada_em TIMESTAMP NULL DEFAULT NULL');
  }
}

async function criar({ exemplo }) {
  const { database, ...acesso } = banco;
  const conexao = await mysql.createConnection({ ...acesso, multipleStatements: true });
  try {
    await conexao.query('CREATE DATABASE IF NOT EXISTS ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci', [database]);
    await conexao.query('USE ??', [database]);
    await conexao.query(ler('estrutura.sql'));
    await acertarBancoAntigo(conexao, database);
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

module.exports = criar;

if (require.main === module) {
  criar({ exemplo: process.argv.includes('--exemplo') }).catch(erro => {
    console.error(`Não deu para preparar o banco: ${erro.message || erro.code}`);
    console.error('Confira se o MySQL está ligado e se o .env tem o endereço, o usuário e a senha certos.');
    process.exitCode = 1;
  });
}
