const crypto = require("crypto");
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
  if (!Number.isFinite(decibeis) || decibeis < DECIBEIS_MINIMO || decibeis > DECIBEIS_MAXIMO) {
    return { campo: 'decibeis', mensagem: `decibeis precisa ser um número de ${DECIBEIS_MINIMO} a ${DECIBEIS_MAXIMO}.` };
  }
  return null;
}

exports.salvarDados = async (req, res) => {
  try {
    const { salaId, decibeis } = req.body;
    const key = req.get('X-Sensor-Key');
    if (!key) return res.status(401).json({ mensagem: 'Sensor não autorizado.' });
    const problema = problemaNaLeitura({ salaId, decibeis });
    if (problema) {
      return res.status(400).json({ status: 'erro', ...problema });
    }
    const hash = crypto.createHash('sha256').update(key).digest();
    const [result] = await connection.query(`INSERT INTO leituras_som (sala_id, decibeis)
      SELECT s.id, ? FROM sensores d JOIN salas s ON s.id = d.sala_id
      WHERE d.chave_hash = ? AND s.id = ? AND s.arquivada_em IS NULL`, [decibeis, hash, salaId]);
    if (!result.affectedRows) return res.status(401).json({ mensagem: 'Sensor não autorizado.' });
    res.status(201).json({ status: 'sucesso', dadosRecebidos: { salaId, decibeis } });
  } catch (err) {
    console.error("Falha ao salvar leitura.");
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

async function consultarSala(req, res, sql) {
  const id = req.params.salaId;
  if (!/^[1-9]\d*$/.test(id)) {
    res.status(404).json({ mensagem: "Sala inexistente." });
    return;
  }
  const [salas] = await connection.query('SELECT id FROM salas WHERE id = ? AND arquivada_em IS NULL', [id]);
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
