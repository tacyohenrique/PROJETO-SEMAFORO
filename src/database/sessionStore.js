const { Store } = require('express-session');
const db = require('./db');

class SessionStore extends Store {
  get(sid, callback) {
    db.query(`SELECT dados FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id
      WHERE sid = ? AND expira > NOW(3) AND s.versao = u.versao_sessao`, [sid])
      .then(([rows]) => {
        const data = rows[0]?.dados;
        return typeof data === 'string' ? JSON.parse(data) : data;
      }).then(data => callback(null, data), callback);
  }

  set(sid, data, callback) {
    const expires = new Date(data.cookie.expires);
    const json = JSON.stringify(data);
    db.query(`INSERT INTO sessoes (sid, usuario_id, versao, expira, dados)
      VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE expira = ?, dados = ?`,
      [sid, data.userId, data.version, expires, json, expires, json])
      .then(() => callback(), callback);
  }

  destroy(sid, callback) {
    db.query('DELETE FROM sessoes WHERE sid = ?', [sid])
      .then(() => callback(), callback);
  }
}

module.exports = SessionStore;
