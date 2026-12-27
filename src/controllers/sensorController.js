const connection = require('../database/db');

function getStatusDoRuido(decibeis) {
  if (decibeis > 80) return 'Preocupante';
  if (decibeis > 65) return 'Moderado';
  if (decibeis > 50) return 'Normal';
  return 'Calmo';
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
    const sql = 'INSERT INTO leituras_som (sala_id, decibeis) SELECT id, ? FROM salas WHERE id = ?';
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
      SELECT l.*, s.nome_sala, s.logo_url 
      FROM leituras_som l
      JOIN salas s ON l.sala_id = s.id
      WHERE l.id IN (SELECT MAX(id) FROM leituras_som GROUP BY sala_id)
      ORDER BY l.sala_id;
    `;
    const [leituras] = await connection.query(sql);
    
    const leiturasComStatus = leituras.map(leitura => ({
      ...leitura,
      status: getStatusDoRuido(leitura.decibeis)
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