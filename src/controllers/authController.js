const crypto = require('crypto');
const { enviarEmailRecuperacao } = require('../services/emailService');
const connection = require('../database/db');
const bcrypt = require('bcrypt');

const { criarAdmin, senhaValida } = require('../services/admin');

exports.register = async (req, res) => {
  try {
    const error = await criarAdmin(req.body || {});
    if (error) {
      return res.status(error.startsWith('Informe') ? 400 : 409).json({ mensagem: error });
    }
    res.status(201).json({ mensagem: 'Usuário registrado com sucesso!' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ mensagem: 'E-mail ou usuário já cadastrado.' });
    }
    res.status(500).json({ mensagem: 'Erro ao registrar.' });
  }
};

exports.login = async (req, res) => {
  try {

    const { identifier, password } = req.body || {};
    if (typeof identifier !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ mensagem: 'Informe usuário e senha.' });
    }

    const sql = 'SELECT * FROM usuarios WHERE username = ? OR email = ?';
    const [users] = await connection.query(sql, [identifier, identifier]);

    if (users.length === 0) {
      return res.status(401).json({ mensagem: 'Credenciais inválidas.' });
    }

    const user = users[0];
    const match = await bcrypt.compare(password, user.password);

    if (match) {
      await new Promise((resolve, reject) => {
        req.session.regenerate(err => err ? reject(err) : resolve());
      });
      req.session.version = user.versao_sessao;
      req.session.userId = user.id;
      req.session.username = user.username;
      res.status(200).json({ mensagem: `Login realizado com sucesso! Bem-vindo, ${user.username}!` });
    } else {
      res.status(401).json({ mensagem: 'Credenciais inválidas.' });
    }
  } catch (err) {

    res.status(500).json({ mensagem: 'Erro interno no servidor.' });
  }
};

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

exports.forgotPassword = async (req, res) => {
  const email = req.body?.email;
  if (typeof email !== 'string' || !email.trim()) {
    return res.status(400).json({ mensagem: 'O e-mail é obrigatório.' });
  }
  try {
    const [users] = await connection.query('SELECT id, email FROM usuarios WHERE email = ?', [email]);
    if (users.length) {
      const token = crypto.randomBytes(32).toString('hex');
      await connection.query(`UPDATE usuarios SET reset_token = ?,
        reset_token_expires = DATE_ADD(NOW(), INTERVAL 1 HOUR) WHERE id = ?`,
        [hashToken(token), users[0].id]);
      await enviarEmailRecuperacao(users[0].email, token);
    }
  } catch {
    console.error('Falha na recuperação de senha.');
  }
  res.json({ mensagem: 'Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha.' });
};

exports.resetPassword = async (req, res) => {
  const { token, newPassword } = req.body || {};
  if (typeof token !== 'string' || !senhaValida(newPassword)) {
    return res.status(400).json({ mensagem: 'Informe o token e uma senha de 12 caracteres a 72 bytes.' });
  }
  const hash = await bcrypt.hash(newPassword, 10);
  const [result] = await connection.query(`UPDATE usuarios SET password = ?,
    reset_token = NULL, reset_token_expires = NULL, versao_sessao = versao_sessao + 1
    WHERE reset_token = ? AND reset_token_expires > NOW()`, [hash, hashToken(token)]);
  if (!result.affectedRows) {
    return res.status(400).json({ mensagem: 'Token inválido ou expirado.' });
  }
  res.json({ mensagem: 'Senha redefinida com sucesso!' });
};

exports.logout = (req, res) => {
  req.session.destroy(err => {
    if (err) {
      return res.status(500).json({ mensagem: 'Não foi possível fazer logout.' });
    }

    res.clearCookie('connect.sid');
    res.status(200).json({ mensagem: 'Logout realizado com sucesso.' });
  });
};

exports.checkAuthStatus = (req, res) => {

  res.status(200).json({
    status: 'autenticado',
    userId: req.session.userId,
    username: req.session.username
  });
};