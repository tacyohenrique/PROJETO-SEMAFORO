const test = require('node:test');
const assert = require('node:assert/strict');

const { senhaValida, criarAdmin } = require('../src/services/admin');

test('a senha do administrador tem 12 caracteres, não é só espaço e cabe em 72 bytes', () => {
  assert.equal(senhaValida('abcdefghijkl'), true);
  assert.equal(senhaValida('           '), false);
  assert.equal(senhaValida('curta'), false);
  assert.equal(senhaValida('a'.repeat(73)), false);
  assert.equal(senhaValida('á'.repeat(36)), true);
  assert.equal(senhaValida('á'.repeat(37)), false);
  assert.equal(senhaValida(null), false);
});

test('o cadastro rejeita e-mail, usuário e senha inválidos antes de abrir o banco', async () => {
  const casos = [
    [{ email: 'sem-arroba', username: 'equipe2', password: 'senha-longa-de-teste' }, /e-mail válido/],
    [{ email: 'equipe@example.invalid', username: '   ', password: 'senha-longa-de-teste' }, /usuário/],
    [{ email: 'equipe@example.invalid', username: 'equipe2', password: 'curta' }, /12 caracteres/],
    [{ email: 'equipe@example.invalid', username: 'equipe2', password: 'a'.repeat(73) }, /72 bytes/],
  ];

  for (const [dados, mensagem] of casos) {
    assert.match(await criarAdmin(dados), mensagem);
  }
});
