const express = require('express');
const session = require('express-session');
const sensorRoutes = require('./routes/sensorRoutes');
const authRoutes = require('./routes/authRoutes');
const salaRoutes = require('./routes/salaRoutes');

const app = express();
const SessionStore = require('./database/sessionStore');
const secret = process.env.SESSION_SECRET;
if (!secret || secret.trim().length < 32) throw new Error('Configure SESSION_SECRET com pelo menos 32 caracteres.');
if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);

app.use(express.json());
app.use(express.static('public'));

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

module.exports = app;