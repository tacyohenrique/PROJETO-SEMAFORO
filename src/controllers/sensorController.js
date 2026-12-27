const connection = require('../database/db');
const { minutosSemSinal } = require('../config');

function getStatusDoRuido(decibeis) {
  if (decibeis > 80) return 'Preocupante';
  if (decibeis > 65) return 'Moderado';
  if (decibeis > 50) return 'Normal';
  return 'Calmo';
}

function getSituacao({ decibeis, segundos_desde_leitura }) {
  if (decibeis === null || decibeis === undefined) return 'Sem sinal';
  if (segundos_desde_leitura > minutosSemSinal * 60) return 'Sem sinal';
  return getStatusDoRuido(decibeis);
}

// Do silêncio ao limite de dor. Fora disso, o microfone está com defeito.
const DECIBEIS_MINIMO = 0;
const DECIBEIS_MAXIMO = 130;

function problemaNaLeitura({ salaId, decibeis }) {
  if (!Number.isSafeInteger(salaId) || salaId < 1) {
    return { campo: 'salaId', mensagem: 'salaId precisa ser o número de uma sala.' };
  }
  if (typeof decibeis !== 'number' || decibeis < DECIBEIS_MINIMO || decibeis > DECIBEIS_MAXIMO) {
    return { campo: 'decibeis', mensagem: `decibeis precisa ser um número de ${DECIBEIS_MINIMO} a ${DECIBEIS_MAXIMO}.` };
  }
  return null;
}

exports.salvarDados = async (req, res) => {
  try {
    const { salaId, decibeis } = req.body;
    const problema = problemaNaLeitura({ salaId, decibeis });
    if (problema) {
      return res.status(400).json({ status: 'erro', ...problema });
    }
    // Só grava se a sala existir.
    const sql = 'INSERT INTO leituras_som (sala_id, decibeis) SELECT id, ? FROM salas WHERE id = ? AND arquivada_em IS NULL';
    const [resultado] = await connection.query(sql, [decibeis, salaId]);
    if (resultado.affectedRows === 0) {
      return res.status(404).json({ status: 'erro', campo: 'salaId', mensagem: 'Sala não encontrada.' });
    }
    res.status(201).json({ status: 'sucesso', dadosRecebidos: { salaId, decibeis } });
  } catch (err) {
    console.error("ERRO AO SALVAR:", err);
    res.status(500).json({ status: 'erro', mensagem: 'Falha ao salvar.' });
  }
};

exports.buscarStatusAtual = async (req, res) => {
  try {
    const sql = `
      SELECT l.id, s.id AS sala_id, l.decibeis, l.data_hora, s.nome_sala, s.logo_url,
             TIMESTAMPDIFF(SECOND, l.data_hora, NOW()) AS segundos_desde_leitura
      FROM salas s
      LEFT JOIN leituras_som l
        ON l.id = (SELECT MAX(id) FROM leituras_som WHERE sala_id = s.id)
      WHERE s.arquivada_em IS NULL
      ORDER BY s.id;
    `;
    const [leituras] = await connection.query(sql);
    
    const leiturasComStatus = leituras.map(leitura => ({
      ...leitura,
      status: getSituacao(leitura)
    }));

    res.status(200).json(leiturasComStatus);
  } catch (err) {
    console.error("ERRO AO BUSCAR STATUS ATUAL:", err);
    res.status(500).json({ status: 'erro', mensagem: 'Falha ao buscar.' });
  }
};

exports.buscarHistoricoSala = async (req, res) => {
   
};

exports.gerarAnaliseSala = async (req, res) => {
    
};