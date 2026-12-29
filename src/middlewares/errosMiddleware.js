const MENSAGENS = {
  'entity.parse.failed': 'O corpo do pedido não é um JSON válido.',
  'entity.too.large': 'O corpo do pedido é grande demais.'
};

function rotaInexistente(req, res) {
  res.status(404).json({ mensagem: 'Rota não encontrada.' });
}

// O Express reconhece o tratador de erros pelos quatro parâmetros.
function tratarErro(err, req, res, next) {
  if (res.headersSent) return next(err);
  const codigo = err.status >= 400 && err.status < 500 ? err.status : 500;
  if (codigo === 500) {
    console.error('ERRO INESPERADO:', err);
    return res.status(500).json({ mensagem: 'Erro interno no servidor.' });
  }
  res.status(codigo).json({ mensagem: MENSAGENS[err.type] || 'Pedido inválido.' });
}

module.exports = { rotaInexistente, tratarErro };
