const test = require('node:test');
const assert = require('node:assert/strict');

// O módulo real abre uma conexão ao ser carregado.
const caminho = require.resolve('../src/database/db');
const banco = { query: test.mock.fn() };
require.cache[caminho] = { exports: banco };
const { buscarStatusAtual, salvarDados } = require('../src/controllers/sensorController');
delete require.cache[caminho];

function novaResposta() {
  return {
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; }
  };
}

async function consultar(query) {
  banco.query.mock.mockImplementation(query);
  const resposta = novaResposta();
  await buscarStatusAtual({}, resposta);
  return resposta;
}

test('classifica as leituras nos limites de cada faixa', async () => {
  const leituras = [50, 51, 65, 66, 80, 81].map((decibeis, sala_id) => ({ sala_id, decibeis }));
  const resposta = await consultar(async () => [leituras]);
  assert.equal(resposta.code, 200);
  const faixas = ['Calmo', 'Normal', 'Normal', 'Moderado', 'Moderado', 'Preocupante'];
  assert.deepEqual(resposta.body, leituras.map((item, i) => ({ ...item, status: faixas[i] })));
});

test('retorna uma lista vazia se ainda não há leituras', async () => {
  const resposta = await consultar(async () => [[]]);
  assert.equal(resposta.code, 200);
  assert.deepEqual(resposta.body, []);
});

test('avisa quando a consulta falha', async t => {
  t.mock.method(console, 'error', () => {});
  const resposta = await consultar(async () => { throw new Error('falha simulada'); });
  assert.equal(resposta.code, 500);
  assert.deepEqual(resposta.body, { status: 'erro', mensagem: 'Falha ao buscar.' });
});

test('mostra "Sem sinal" para leitura velha ou sala que nunca enviou', async () => {
  const leituras = [
    { decibeis: '38.00', segundos_desde_leitura: 300 },
    { decibeis: '38.00', segundos_desde_leitura: 301 },
    { decibeis: null, segundos_desde_leitura: null }
  ];
  const resposta = await consultar(async () => [leituras]);
  assert.deepEqual(resposta.body.map(item => item.status), ['Calmo', 'Sem sinal', 'Sem sinal']);
});

test('recusa leitura inválida e diz qual campo está errado', async () => {
  const casos = [
    [{}, 'salaId'],
    [{ salaId: '1', decibeis: 60 }, 'salaId'],
    [{ salaId: 0, decibeis: 60 }, 'salaId'],
    [{ salaId: 1.5, decibeis: 60 }, 'salaId'],
    [{ salaId: 1 }, 'decibeis'],
    [{ salaId: 1, decibeis: '' }, 'decibeis'],
    [{ salaId: 1, decibeis: 'alto' }, 'decibeis'],
    [{ salaId: 1, decibeis: null }, 'decibeis'],
    [{ salaId: 1, decibeis: NaN }, 'decibeis'],
    [{ salaId: 1, decibeis: -1 }, 'decibeis'],
    [{ salaId: 1, decibeis: 9999 }, 'decibeis']
  ];
  banco.query.mock.mockImplementation(async () => assert.fail('não pode gravar'));
  for (const [body, campo] of casos) {
    const resposta = novaResposta();
    await salvarDados({ get: () => 'test', body }, resposta);
    assert.equal(resposta.code, 400, JSON.stringify(body));
    assert.equal(resposta.body.campo, campo, JSON.stringify(body));
  }
});
