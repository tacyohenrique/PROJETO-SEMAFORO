const { porta } = require('./src/config');
const app = require('./src/app');

app.listen(porta, () => {
  console.log(`  SERVIDOR NO AR NA PORTA ${porta}`);
});
