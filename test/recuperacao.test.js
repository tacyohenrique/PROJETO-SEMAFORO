const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const caminhoBanco = require.resolve('../src/database/db');
const caminhoEmail = require.resolve('../src/services/emailService');
const banco = { query: async () => { throw new Error('consulta não configurada'); } };
let enviar = async () => false;
require.cache[caminhoBanco] = { id: caminhoBanco, filename: caminhoBanco, loaded: true, exports: banco };
require.cache[caminhoEmail] = {
  id: caminhoEmail, filename: caminhoEmail, loaded: true,
  exports: { enviarEmailRecuperacao: (...args) => enviar(...args) }
};
const { forgotPassword, resetPassword } = require('../src/controllers/authController');

function resposta() {
  return {
    status(code) { this.code = code; return this; },
    json(body) { this.code ??= 200; this.body = body; }
  };
}

test('esqueci a senha responde igual para conta existente e inexistente', async () => {
  let emailCadastrado = true;
  let envioChamado = false;
  banco.query = async sql => sql.startsWith('SELECT')
    ? [emailCadastrado ? [{ id: 7, email: 'aluno@example.invalid' }] : []]
    : [{ affectedRows: 1 }];
  enviar = async () => { envioChamado = true; return false; };

  const existente = resposta();
  await forgotPassword({ body: { email: 'aluno@example.invalid' } }, existente);
  assert.equal(envioChamado, true);

  emailCadastrado = false;
  envioChamado = false;
  const inexistente = resposta();
  await forgotPassword({ body: { email: 'ausente@example.invalid' } }, inexistente);
  assert.equal(envioChamado, false);
  assert.equal(existente.code, inexistente.code);
  assert.deepEqual(existente.body, inexistente.body);
});

test('falha do provedor não muda a resposta nem grava o e-mail em log', async t => {
  const logs = [];
  t.mock.method(console, 'error', (...args) => logs.push(args.join(' ')));
  banco.query = async sql => {
    if (sql.startsWith('SELECT')) return [[{ id: 7, email: 'privado@example.invalid' }]];
    return [{ affectedRows: 1 }];
  };
  enviar = async () => { throw new Error('provedor indisponível'); };
  const saida = resposta();
  await forgotPassword({ body: { email: 'privado@example.invalid' } }, saida);
  assert.equal(saida.code, 200);
  assert.deepEqual(saida.body, {
    mensagem: 'Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha.'
  });
  assert.doesNotMatch(logs.join(' '), /privado@example\.invalid/);
  assert.doesNotMatch(logs.join(' '), /provedor indisponível/);
});

test('token enviado por e-mail é armazenado como SHA-256', async () => {
  let tokenSalvo;
  let tokenEnviado;
  banco.query = async (sql, parametros) => {
    if (sql.startsWith('SELECT')) return [[{ id: 7, email: 'aluno@example.invalid' }]];
    tokenSalvo = parametros[0];
    return [{ affectedRows: 1 }];
  };
  enviar = async (_email, token) => { tokenEnviado = token; return true; };
  await forgotPassword({ body: { email: 'aluno@example.invalid' } }, resposta());
  assert.match(tokenEnviado, /^[a-f0-9]{64}$/);
  assert.equal(tokenSalvo, crypto.createHash('sha256').update(tokenEnviado).digest('hex'));
  assert.notEqual(tokenSalvo, tokenEnviado);
});

test('redefinição incrementa a versão que invalida sessões antigas', async () => {
  let sqlExecutado;
  let parametros;
  banco.query = async (sql, values) => {
    sqlExecutado = sql;
    parametros = values;
    return [{ affectedRows: 1 }];
  };
  const saida = resposta();
  await resetPassword({ body: { token: 'token-sintetico', newPassword: 'senha-nova-sintetica' } }, saida);
  assert.equal(saida.code, 200);
  assert.match(sqlExecutado, /versao_sessao = versao_sessao \+ 1/);
  assert.match(sqlExecutado, /reset_token = NULL,\s*reset_token_expires = NULL/);
  assert.equal(parametros[1], crypto.createHash('sha256').update('token-sintetico').digest('hex'));
});
