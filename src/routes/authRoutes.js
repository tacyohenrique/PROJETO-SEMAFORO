const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const checarAutenticacao = require('../middlewares/authMiddleware');

router.post('/register', checarAutenticacao, authController.register);
router.post('/login', authController.login);
router.post('/logout', authController.logout);
router.get('/checar-login', checarAutenticacao, authController.checkAuthStatus);
router.post('/forgot-password', authController.forgotPassword);
router.post('/reset-password', authController.resetPassword);

module.exports = router;