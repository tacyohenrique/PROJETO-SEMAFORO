// Usa um MySQL de verdade: cria um banco só para o teste e apaga no fim.
// Rode com: npm run test:banco
const test = require('node:test');
const assert = require('node:assert/strict');

if (!process.argv.includes('--com-banco')) {
  test('integração com o banco', { skip: 'rode npm run test:banco' }, () => {});
} else {
  process.env.BANCO_NOME = `semaforo_teste_${process.pid}`;
  const bcrypt = require('bcrypt');
  const crypto = require('node:crypto');
  process.env.SESSION_SECRET = crypto.randomBytes(32).toString('hex');
  const chave = crypto.randomBytes(32).toString('hex');
  const criar = require('../banco/criar');
  const app = require('../src/app');
  const banco = require('../src/database/db');

  let servidor, base, cookie;

  async function pedir(metodo, rota, corpo, extra = {}) {
    const resposta = await fetch(base + rota, {
      method: metodo,
      headers: { ...(rota === '/api/dados-sensor' && { "X-Sensor-Key": chave }), ...(corpo === undefined ? {} : { 'Content-Type': 'application/json' }), ...(cookie ? { cookie } : {}) },
      body: corpo === undefined ? undefined : typeof corpo === 'string' ? corpo : JSON.stringify(corpo),
      ...extra
    });
    const texto = await resposta.text();
    const json = /json/.test(resposta.headers.get('content-type') || '') ? JSON.parse(texto) : null;
    return { codigo: resposta.status, json, texto, cabecalhos: resposta.headers };
  }

  test.before(async () => {
    await criar({ exemplo: true });
    await banco.query("INSERT INTO sensores VALUES ('a', 12, UNHEX(SHA2(?,256)))", [chave]);
    await banco.query('INSERT INTO usuarios (email, username, password) VALUES (?, ?, ?)', [
      'equipe@exemplo.invalid', 'equipe', await bcrypt.hash('senha-de-teste', 4)
    ]);
    servidor = app.listen(0, '127.0.0.1');
    await new Promise(pronto => servidor.once('listening', pronto));
    base = `http://127.0.0.1:${servidor.address().port}`;
  });

  test.after(async () => {
    servidor?.close();
    await banco.query('DROP DATABASE IF EXISTS ??', [process.env.BANCO_NOME]);
    await banco.end();
  });

  test('criar o banco de novo não muda o que já existe', async () => {
    await criar({ exemplo: true });
    const [[{ total }]] = await banco.query('SELECT COUNT(*) AS total FROM salas');
    assert.equal(total, 12);
  });

  test('saúde mostra que o banco responde', async () => {
    const { codigo, json, cabecalhos } = await pedir('GET', '/api/saude');
    assert.equal(codigo, 200);
    assert.deepEqual(json, { api: 'ok', banco: 'ok' });
    assert.equal(cabecalhos.get('x-powered-by'), null);
  });

  test('situação atual traz as doze salas, com e sem sinal', async () => {
    const { json } = await pedir('GET', '/api/status-atual');
    assert.equal(json.length, 12);
    const status = Object.fromEntries(json.map(sala => [sala.sala_id, sala.status]));
    assert.equal(status[1], 'Moderado');
    assert.equal(status[2], 'Preocupante');
    assert.equal(status[3], 'Calmo');
    assert.equal(status[11], 'Sem sinal');
    assert.equal(status[12], 'Sem sinal');
    assert.ok(json[10].segundos_desde_leitura >= 3 * 24 * 3600);
    assert.equal(json[11].segundos_desde_leitura, null);
    assert.ok(Math.abs(Date.now() - new Date(json[1].data_hora)) < 60_000, 'hora da leitura no fuso certo');
  });

  test('leitura válida grava; inválida ou de sala inexistente, não', async () => {
    const contar = async () => (await banco.query('SELECT COUNT(*) AS total FROM leituras_som'))[0][0].total;
    const antes = await contar();
    for (const key of ['', 'invalida']) {
      const resposta = await pedir('POST', '/api/dados-sensor', { salaId: 12, decibeis: 60 },
        { headers: { 'Content-Type': 'application/json', 'X-Sensor-Key': key } });
      assert.equal(resposta.codigo, 401);
    }
    assert.equal((await pedir('POST', '/api/dados-sensor')).codigo, 400);
    assert.equal((await pedir('POST', '/api/dados-sensor', { salaId: 12, decibeis: 9999 })).codigo, 400);
    assert.equal((await pedir('POST', '/api/dados-sensor', { salaId: 999, decibeis: 60 })).codigo, 401);
    assert.equal(await contar(), antes);
    assert.equal((await pedir('POST', '/api/dados-sensor', { salaId: 12, decibeis: 75.25 })).codigo, 201);
    const { json } = await pedir('GET', '/api/status-atual');
    assert.equal(json[11].status, 'Moderado');
    assert.equal(json[11].decibeis, '75.25');
  });

  test('erros saem em JSON, sem detalhe interno', async () => {
    const casos = [
      [await pedir('GET', '/api/nao-existe'), 404],
      [await pedir('GET', '/nada.html'), 404],
      [await pedir('GET', '/%E0%A4%A'), 404],
      [await pedir('POST', '/api/dados-sensor', '{"salaId": 1,'), 400],
      [await pedir('POST', '/api/dados-sensor', JSON.stringify({ lixo: 'x'.repeat(200_000) })), 413]
    ];
    for (const [resposta, codigo] of casos) {
      assert.equal(resposta.codigo, codigo);
      assert.deepEqual(Object.keys(resposta.json), ['mensagem']);
      assert.doesNotMatch(resposta.texto, /node_modules|\.js|Error/);
    }
  });

  test('entrada sem usuário ou senha responde 400', async () => {
    for (const corpo of [undefined, {}, { identifier: 'equipe' }, { password: 'x' }, { identifier: { id: 1 }, password: 'x' }]) {
      assert.equal((await pedir('POST', '/api/auth/login', corpo)).codigo, 400);
    }
    assert.equal((await pedir('POST', '/api/auth/login', { identifier: 'equipe', password: 'errada' })).codigo, 401);
  });

  test('valor que não é texto não casa com nenhum código de troca', async () => {
    const corpo = { token: { reset_token: 1 }, newPassword: 'outra-senha' };
    assert.equal((await pedir('POST', '/api/auth/reset-password', corpo)).codigo, 400);
  });

  test('imagem da sala abre mesmo com a API iniciada de outra pasta', async t => {
    const pasta = process.cwd();
    t.after(() => process.chdir(pasta));
    process.chdir('/');
    const { codigo, cabecalhos } = await pedir('GET', '/logos/sala%201.png');
    assert.equal(codigo, 200);
    assert.equal(cabecalhos.get('content-type'), 'image/png');
  });

  test('salas: criar, editar, arquivar e apagar', async () => {
    assert.equal((await pedir('GET', '/api/salas')).codigo, 401);
    const entrada = await pedir('POST', '/api/auth/login', { identifier: 'equipe', password: 'senha-de-teste' });
    assert.equal(entrada.codigo, 200);
    cookie = entrada.cabecalhos.get('set-cookie').split(';')[0];
    assert.equal((await pedir('GET', '/api/historico/sala/12')).codigo, 200);
    assert.equal((await pedir('GET', '/api/analise/sala/12')).json.picoRuido, 75.25);
    assert.equal((await pedir('GET', '/api/analise/sala/999')).codigo, 404);
    assert.equal((await pedir('POST', '/api/auth/register', {
      username: 'equipe', email: 'novo@example.invalid', password: 'senha-de-teste'
    })).codigo, 409);

    assert.equal((await pedir('POST', '/api/salas', {})).codigo, 400);
    assert.equal((await pedir('POST', '/api/salas', { nome_sala: 'x'.repeat(101) })).codigo, 400);
    const nova = await pedir('POST', '/api/salas', { nome_sala: 'Vikings', logo_url: '/logos/vikings.png' });
    assert.equal(nova.codigo, 201);
    const rota = `/api/salas/${nova.json.id}`;

    assert.equal((await pedir('PUT', rota, {})).codigo, 400);
    assert.equal((await pedir('PUT', rota, { nome_sala: ' ' })).codigo, 400);
    assert.equal((await pedir('PUT', rota, { nome_sala: 'Vikings 2' })).codigo, 200);
    assert.equal((await pedir('PUT', rota, { nome_sala: 'Vikings 2' })).codigo, 200, 'salvar sem mudar nada');
    assert.deepEqual((await pedir('GET', rota)).json, { id: nova.json.id, nome_sala: 'Vikings 2', logo_url: '/logos/vikings.png' });

    for (const id of ['999', 'abc', '1abc', '0', '-1']) {
      assert.equal((await pedir('GET', `/api/salas/${id}`)).codigo, 404, id);
      assert.equal((await pedir('PUT', `/api/salas/${id}`, { nome_sala: 'Outra' })).codigo, 404, id);
      assert.equal((await pedir('DELETE', `/api/salas/${id}`)).codigo, 404, id);
    }

    assert.match((await pedir('DELETE', rota)).json.mensagem, /deletada/);
    assert.match((await pedir('DELETE', '/api/salas/1')).json.mensagem, /arquivada/);
    assert.equal((await pedir('DELETE', '/api/salas/1')).codigo, 404);
    assert.equal((await pedir('GET', '/api/salas')).json.length, 11);
    assert.equal((await pedir('GET', '/api/status-atual')).json.length, 11);
    assert.equal((await pedir('POST', '/api/dados-sensor', { salaId: 1, decibeis: 60 })).codigo, 401);
    const [[{ total }]] = await banco.query('SELECT COUNT(*) AS total FROM leituras_som WHERE sala_id = 1');
    assert.equal(total, 2, 'as leituras da sala arquivada continuam');
  });

  test('banco com a tabela antiga de salas ganha a coluna nova', async () => {
    await banco.query('ALTER TABLE salas DROP COLUMN arquivada_em');
    await criar({ exemplo: false });
    assert.equal((await pedir('GET', '/api/status-atual')).codigo, 200);
  });
}
