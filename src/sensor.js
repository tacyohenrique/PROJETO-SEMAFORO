require('dotenv').config({ quiet: true });
const crypto = require('crypto');
const db = require('./database/db');

async function emitirChave() {
  const [id, sala] = process.argv.slice(2);
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id) || !/^[1-9]\d*$/.test(sala)) {
    throw new Error('Informe o identificador do sensor e o ID da sala.');
  }
  const key = crypto.randomBytes(32).toString('hex');
  const hash = crypto.createHash('sha256').update(key).digest();
  const [result] = await db.query(`INSERT INTO sensores (id, sala_id, chave_hash)
    SELECT ?, id, ? FROM salas WHERE id = ? AND arquivada_em IS NULL
    ON DUPLICATE KEY UPDATE sala_id = ?, chave_hash = ?`, [id, hash, sala, sala, hash]);
  if (!result.affectedRows) throw new Error('Sala inexistente.');
  console.log(key);
}

emitirChave().catch(() => {
  console.error('Confira o identificador, a sala e a conexão com o banco.');
  process.exitCode = 1;
}).finally(() => db.end());
