const connection = require('../database/db');

exports.verificar = async (req, res) => {
  try {
    await connection.query({ sql: 'SELECT 1', timeout: 3000 });
    res.status(200).json({ api: 'ok', banco: 'ok' });
  } catch (err) {
    console.error('BANCO SEM RESPOSTA:', err.code);
    res.status(503).json({ api: 'ok', banco: 'sem resposta' });
  }
};
