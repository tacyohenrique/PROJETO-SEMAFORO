const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

test('cadastro público exige sessão e a API exige segredo', async t => {
  const env = { ...process.env, SESSION_SECRET: '' };
  assert.throws(() => execFileSync(process.execPath, ['-e', "require('./src/app')"],
    { env, stdio: 'pipe' }), /SESSION_SECRET/);
  process.env.SESSION_SECRET = crypto.randomBytes(32).toString('hex');
  const app = require('../src/app');
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => server.close());
  const url = 'http://127.0.0.1:' + server.address().port + '/api/';
  const response = await fetch(url + 'auth/register', { method: 'POST' });
  assert.equal(response.status, 401);
  assert.equal(response.headers.get('set-cookie'), null);
  assert.equal((await fetch(url + 'auth/logout')).status, 404);
  assert.equal((await fetch(url + 'dados-sensor', { method: 'POST' })).status, 401);
});
