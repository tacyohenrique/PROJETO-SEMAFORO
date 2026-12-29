const crypto = require('crypto');
const connection = require('../database/db');

function getStatusDoRuido(decibeis) {
  if (decibeis > 80) return 'Preocupante';
  if (decibeis > 65) return 'Moderado';
  if (decibeis > 50) return 'Normal';
  return 'Calmo';
}

exports.salvarDados = async (req, res) => {
  try {
    const { salaId, decibeis } = req.body || {};
    const key = req.get('X-Sensor-Key');
    if (!key) return res.status(401).json({ mensagem: 'Sensor não autorizado.' });
    if (!Number.isSafeInteger(salaId) || !Number.isFinite(decibeis)) {
      return res.status(400).json({ mensagem: 'Dados incompletos.' });
    }
    const hash = crypto.createHash('sha256').update(key).digest();
    const [result] = await connection.query(`INSERT INTO leituras_som (sala_id, decibeis)
      SELECT s.id, ? FROM sensores d JOIN salas s ON s.id = d.sala_id
      WHERE d.chave_hash = ? AND s.id = ?`, [decibeis, hash, salaId]);
    if (!result.affectedRows) return res.status(401).json({ mensagem: 'Sensor não autorizado.' });
    res.status(201).json({ status: 'sucesso', dadosRecebidos: req.body });
  } catch (err) {
    console.error("Falha ao salvar leitura.");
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

async function consultarSala(req, res, sql) {
  const id = req.params.salaId;
  if (!/^[1-9]\d*$/.test(id)) {
    res.status(404).json({ mensagem: "Sala inexistente." });
    return;
  }
  const [salas] = await connection.query('SELECT id FROM salas WHERE id = ?', [id]);
  if (!salas.length) {
    res.status(404).json({ mensagem: 'Sala inexistente.' });
    return;
  }
  const [rows] = await connection.query(sql, [id]);
  return rows;
}

exports.buscarHistoricoSala = async (req, res) => {
  const rows = await consultarSala(req, res, `SELECT decibeis, data_hora
    FROM leituras_som WHERE sala_id = ? ORDER BY data_hora DESC, id DESC LIMIT 100`);
  if (rows) res.json(rows);
};

exports.gerarAnaliseSala = async (req, res) => {
  const rows = await consultarSala(req, res, `SELECT AVG(decibeis) AS media, SUM(decibeis) AS soma, COUNT(*) AS quantidade,
    MAX(decibeis) AS pico, SUM(decibeis > 80) AS acima,
    CASE WHEN HOUR(data_hora) < 6 THEN 'Madrugada'
         WHEN HOUR(data_hora) < 12 THEN 'Manhã'
         WHEN HOUR(data_hora) < 18 THEN 'Tarde'
         ELSE 'Noite' END AS periodo
    FROM leituras_som WHERE sala_id = ? GROUP BY periodo ORDER BY media DESC, periodo`);
  if (!rows) return;
  if (!rows.length) return res.json({ mensagem: 'Sala sem leituras.' });
  const total = rows.reduce((sum, row) => sum + Number(row.soma), 0);
  const quantidade = rows.reduce((sum, row) => sum + Number(row.quantidade), 0);
  res.json({
    mediaRuido: String(total / quantidade),
    picoRuido: Math.max(...rows.map(row => Number(row.pico))),
    contagemPreocupante: rows.reduce((sum, row) => sum + Number(row.acima), 0),
    periodoMaisAgitado: rows[0].periodo
  });
};
