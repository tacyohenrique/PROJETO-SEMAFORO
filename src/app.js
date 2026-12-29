const path = require('node:path');
const express = require('express');
const session = require('express-session');
const sensorRoutes = require('./routes/sensorRoutes');
const authRoutes = require('./routes/authRoutes');
const salaRoutes = require('./routes/salaRoutes');
const saudeController = require('./controllers/saudeController');
const { rotaInexistente, tratarErro } = require('./middlewares/errosMiddleware');

const app = express();
const SessionStore = require('./database/sessionStore');
const secret = process.env.SESSION_SECRET;
if (!secret || secret.trim().length < 32) throw new Error('Configure SESSION_SECRET com pelo menos 32 caracteres.');
if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);

app.disable('x-powered-by');

app.use(express.json());
// Pedido sem corpo cai na validação de cada rota, e não em erro 500.
app.use((req, res, next) => {
  req.body ??= {};
  next();
});
app.use(express.static(path.join(__dirname, '..', 'public')));

// Antes da sessão: quem monitora não precisa de cookie.
app.get('/api/saude', saudeController.verificar);

app.use(session({
  secret,
  store: new SessionStore(),
  resave: false,
  saveUninitialized: false,
  cookie: { secure: 'auto', sameSite: 'lax', httpOnly: true, maxAge: 28800000 }
}));

app.use('/api', sensorRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/salas', salaRoutes);

app.use(rotaInexistente);
app.use(tratarErro);

module.exports = app;