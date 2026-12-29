const bcrypt = require('bcrypt');
const db = require('../database/db');

function senhaValida(password) {
  return typeof password === 'string' && password.length >= 12 &&
    password.trim().length > 0 && Buffer.byteLength(password) <= 72;
}

async function criarAdmin({ email, username, password }, primeira = false) {
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email) ||
      email.length > 254 || typeof username !== 'string' || !username.trim() ||
      username.length > 60 || username.includes('@') || !senhaValida(password)) {
    return 'Informe e-mail válido, usuário sem @ e senha de 12 caracteres a 72 bytes.';
  }

  const hash = await bcrypt.hash(password, 10);
  const conn = await db.getConnection();
  try {
    const [[lock]] = await conn.query("SELECT GET_LOCK('semaforo_admin', 5) AS acquired");
    if (lock.acquired !== 1) throw new Error('Cadastro ocupado');
    try {
      const [users] = await conn.query('SELECT id FROM usuarios WHERE email = ? OR username = ? LIMIT 1',
        [email, username.trim()]);
      if (users.length) return 'E-mail ou usuário já cadastrado.';
      if (primeira) {
        const [existing] = await conn.query('SELECT id FROM usuarios LIMIT 1');
        if (existing.length) return 'Já existe um administrador.';
      }
      await conn.query('INSERT INTO usuarios (email, username, password) VALUES (?, ?, ?)',
        [email, username.trim(), hash]);
    } finally {
      await conn.query("SELECT RELEASE_LOCK('semaforo_admin')");
    }
  } finally {
    conn.release();
  }
}

module.exports = { criarAdmin, senhaValida };
