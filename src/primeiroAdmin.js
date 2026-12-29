require('dotenv').config({ quiet: true });
const db = require('./database/db');
const { criarAdmin } = require('./services/admin');

criarAdmin({
  email: process.env.ADMIN_EMAIL,
  username: process.env.ADMIN_USERNAME,
  password: process.env.ADMIN_PASSWORD
}, true).then(error => {
  if (error) {
    console.error(error);
    process.exitCode = 1;
  } else {
    console.log('Administrador criado.');
  }
}).catch(() => {
  console.error('Falha ao criar administrador.');
  process.exitCode = 1;
}).finally(() => db.end());
