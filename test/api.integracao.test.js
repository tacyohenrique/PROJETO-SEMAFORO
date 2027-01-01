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
  const { execFileSync } = require('node:child_process');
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

  test('API volta a consultar depois que as conexões existentes caem', async () => {
    const mysql = require('mysql2/promise');
    const { banco: configBanco } = require('../src/config');
    const controle = await mysql.createConnection(configBanco);
    try {
      const [processos] = await controle.query(
        'SELECT ID FROM information_schema.PROCESSLIST WHERE DB = ? AND ID <> CONNECTION_ID()',
        [process.env.BANCO_NOME]
      );
      assert.ok(processos.length > 0, 'a API já abriu conexão com o banco');
      for (const { ID } of processos) {
        assert.ok(Number.isSafeInteger(Number(ID)), 'ID de conexão numérico');
        await controle.query(`KILL CONNECTION ${Number(ID)}`);
      }
    } finally {
      await controle.end();
    }

    const { codigo, json } = await pedir('GET', '/api/saude');
    assert.equal(codigo, 200);
    assert.deepEqual(json, { api: 'ok', banco: 'ok' });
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

  test('chave pertence a uma sala e a rotação invalida a anterior', async () => {
    const contarSala = async salaId => (await banco.query(
      'SELECT COUNT(*) AS total FROM leituras_som WHERE sala_id = ?', [salaId]
    ))[0][0].total;
    const antesSala12 = await contarSala(12);
    const chaveSala1 = 'chave-da-sala-1';
    await banco.query("INSERT INTO sensores VALUES ('sala-1', 1, UNHEX(SHA2(?,256)))", [chaveSala1]);

    const enviar = (key, salaId) => pedir('POST', '/api/dados-sensor',
      { salaId, decibeis: 60 },
      { headers: { 'Content-Type': 'application/json', 'X-Sensor-Key': key } });
    assert.equal((await enviar(chaveSala1, 12)).codigo, 401, 'a chave de outra sala não autoriza escrita');
    assert.equal(await contarSala(12), antesSala12, 'chave de outra sala não grava');

    const novaChave = execFileSync(process.execPath, ['src/sensor.js', 'a', '12'], {
      cwd: process.cwd(), env: process.env, encoding: 'utf8'
    }).trim();
    assert.match(novaChave, /^[a-f0-9]{64}$/);
    assert.equal((await enviar(chave, 12)).codigo, 401, 'a chave antiga deixa de funcionar');
    assert.equal((await enviar(novaChave, 12)).codigo, 201, 'a chave nova passa a funcionar');
    assert.equal(await contarSala(12), antesSala12 + 1);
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
    const semSessao = await pedir('GET', '/api/auth/checar-login');
    assert.equal(semSessao.codigo, 401);
    assert.equal(semSessao.cabecalhos.get('set-cookie'), null, 'visitante não recebe cookie de sessão');
    const entrada = await pedir('POST', '/api/auth/login', { identifier: 'equipe', password: 'senha-de-teste' });
    assert.equal(entrada.codigo, 200);
    const cookieDeEntrada = entrada.cabecalhos.get('set-cookie');
    assert.match(cookieDeEntrada, /HttpOnly/i);
    assert.match(cookieDeEntrada, /SameSite=Lax/i);
    const expiraCookie = Date.parse(cookieDeEntrada.match(/Expires=([^;]+)/i)?.[1]);
    const duracaoCookie = expiraCookie - Date.now();
    assert.ok(duracaoCookie > 7 * 60 * 60 * 1000 + 59 * 60 * 1000, 'cookie dura quase oito horas');
    assert.ok(duracaoCookie <= 8 * 60 * 60 * 1000 + 1000, 'cookie não passa de oito horas');
    cookie = cookieDeEntrada.split(';')[0];
    const [[sessao]] = await banco.query(`SELECT s.expira, s.versao, u.versao_sessao
      FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id WHERE u.username = ?`, ['equipe']);
    assert.ok(sessao, 'sessão foi persistida no MySQL');
    assert.ok(new Date(sessao.expira).getTime() > Date.now(), 'sessão expira no futuro');
    assert.equal(sessao.versao, sessao.versao_sessao);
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
    const saida = await pedir('POST', '/api/auth/logout');
    assert.equal(saida.codigo, 200);
    assert.match(saida.cabecalhos.get('set-cookie'), /connect\.sid=;.*Expires=/i);
    assert.equal((await banco.query(`SELECT s.sid FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id
      WHERE u.username = ?`, ['equipe']))[0].length, 0, 'logout remove a sessão persistida');
    assert.equal((await pedir('GET', '/api/auth/checar-login')).codigo, 401);
  });

  test('banco com a tabela antiga de salas ganha a coluna nova', async () => {
    await banco.query('ALTER TABLE salas DROP COLUMN arquivada_em');
    await criar({ exemplo: false });
    assert.equal((await pedir('GET', '/api/status-atual')).codigo, 200);
  });

  test('redefinir senha revoga uma sessão aberta em outro cliente', async () => {
    const primeiroCliente = await pedir('POST', '/api/auth/login', { identifier: 'equipe', password: 'senha-de-teste' });
    assert.equal(primeiroCliente.codigo, 200);
    const cookiePrimeiroCliente = primeiroCliente.cabecalhos.get('set-cookie').split(';')[0];
    const segundoCliente = await pedir('POST', '/api/auth/login', { identifier: 'equipe', password: 'senha-de-teste' });
    assert.equal(segundoCliente.codigo, 200);
    const cookieSegundoCliente = segundoCliente.cabecalhos.get('set-cookie').split(';')[0];

    cookie = cookiePrimeiroCliente;
    assert.equal((await pedir('GET', '/api/auth/checar-login')).codigo, 200);
    cookie = cookieSegundoCliente;
    assert.equal((await pedir('GET', '/api/auth/checar-login')).codigo, 200);

    const expirado = crypto.randomBytes(32).toString('hex');
    await banco.query(`UPDATE usuarios SET reset_token = ?, reset_token_expires = DATE_SUB(NOW(), INTERVAL 1 SECOND)
      WHERE username = ?`, [crypto.createHash('sha256').update(expirado).digest('hex'), 'equipe']);
    assert.equal((await pedir('POST', '/api/auth/reset-password', {
      token: expirado, newPassword: 'senha-nova-de-teste'
    })).codigo, 400, 'token expirado não redefine a senha');

    const token = crypto.randomBytes(32).toString('hex');
    const hash = crypto.createHash('sha256').update(token).digest('hex');
    await banco.query(`UPDATE usuarios SET reset_token = ?, reset_token_expires = DATE_ADD(NOW(), INTERVAL 1 HOUR)
      WHERE username = ?`, [hash, 'equipe']);
    const troca = await pedir('POST', '/api/auth/reset-password', {
      token, newPassword: 'senha-nova-de-teste'
    });
    assert.equal(troca.codigo, 200);
    assert.equal((await pedir('POST', '/api/auth/reset-password', {
      token, newPassword: 'outra-senha-nova'
    })).codigo, 400, 'token usado não pode ser reaproveitado');
    cookie = cookiePrimeiroCliente;
    assert.equal((await pedir('GET', '/api/auth/checar-login')).codigo, 401);
    cookie = cookieSegundoCliente;
    assert.equal((await pedir('GET', '/api/auth/checar-login')).codigo, 401);
  });
}
