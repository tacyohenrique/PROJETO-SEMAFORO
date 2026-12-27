const connection = require('../database/db');

const TAMANHO_NOME = 100;
const TAMANHO_LOGO = 255;
const CAMPOS = 'id, nome_sala, logo_url';

// Confere só os campos enviados e devolve os valores prontos para gravar.
function lerSala({ nome_sala, logo_url }) {
  const valores = {};
  if (nome_sala !== undefined) {
    const nome = typeof nome_sala === 'string' ? nome_sala.trim() : '';
    if (!nome) return { mensagem: 'O nome da sala é obrigatório.' };
    if (nome.length > TAMANHO_NOME) {
      return { mensagem: `O nome da sala pode ter até ${TAMANHO_NOME} caracteres.` };
    }
    valores.nome_sala = nome;
  }
  if (logo_url !== undefined) {
    if (logo_url !== null && (typeof logo_url !== 'string' || logo_url.length > TAMANHO_LOGO)) {
      return { mensagem: `O endereço do logo precisa ser um texto de até ${TAMANHO_LOGO} caracteres.` };
    }
    valores.logo_url = logo_url || null;
  }
  return { valores };
}

exports.conferirId = (req, res, next, id) => {
  if (!/^[1-9]\d{0,8}$/.test(id)) {
    return res.status(404).json({ mensagem: 'Sala não encontrada.' });
  }
  next();
};

exports.listarSalas = async (req, res) => {
  try {
    const [salas] = await connection.query(`SELECT ${CAMPOS} FROM salas WHERE arquivada_em IS NULL ORDER BY id`);
    res.status(200).json(salas);
  } catch (err) {
    console.error('ERRO AO LISTAR SALAS:', err);
    res.status(500).json({ mensagem: 'Erro ao buscar salas.' });
  }
};

exports.obterSalaPorId = async (req, res) => {
  try {
    const sql = `SELECT ${CAMPOS} FROM salas WHERE id = ? AND arquivada_em IS NULL`;
    const [salas] = await connection.query(sql, [req.params.id]);
    if (salas.length === 0) {
      return res.status(404).json({ mensagem: 'Sala não encontrada.' });
    }
    res.status(200).json(salas[0]);
  } catch (err) {
    console.error('ERRO AO BUSCAR SALA:', err);
    res.status(500).json({ mensagem: 'Erro ao buscar sala.' });
  }
};

exports.criarSala = async (req, res) => {
  try {
    const { nome_sala = '', logo_url = null } = req.body;
    const { mensagem, valores } = lerSala({ nome_sala, logo_url });
    if (mensagem) return res.status(400).json({ mensagem });

    const sql = 'INSERT INTO salas (nome_sala, logo_url) VALUES (?, ?)';
    const [result] = await connection.query(sql, [valores.nome_sala, valores.logo_url]);
    res.status(201).json({ id: result.insertId, ...valores });
  } catch (err) {
    console.error('ERRO AO CRIAR SALA:', err);
    res.status(500).json({ mensagem: 'Erro ao criar sala.' });
  }
};

exports.atualizarSala = async (req, res) => {
  try {
    const { mensagem, valores } = lerSala(req.body);
    if (mensagem) return res.status(400).json({ mensagem });

    const campos = Object.keys(valores);
    if (campos.length === 0) {
      return res.status(400).json({ mensagem: 'Envie nome_sala, logo_url ou os dois.' });
    }
    const sql = `UPDATE salas SET ${campos.map(campo => `${campo} = ?`).join(', ')} WHERE id = ? AND arquivada_em IS NULL`;
    const [result] = await connection.query(sql, [...Object.values(valores), req.params.id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ mensagem: 'Sala não encontrada.' });
    }
    res.status(200).json({ mensagem: 'Sala atualizada com sucesso.' });
  } catch (err) {
    console.error('ERRO AO ATUALIZAR SALA:', err);
    res.status(500).json({ mensagem: 'Erro ao atualizar sala.' });
  }
};

// Sala com leituras sai da lista, mas o histórico dela continua no banco.
exports.deletarSala = async (req, res) => {
  try {
    const { id } = req.params;
    const [apagada] = await connection.query(
      'DELETE FROM salas WHERE id = ? AND arquivada_em IS NULL AND NOT EXISTS (SELECT 1 FROM leituras_som WHERE sala_id = ?)',
      [id, id]
    );
    if (apagada.affectedRows > 0) {
      return res.status(200).json({ mensagem: 'Sala deletada com sucesso.' });
    }
    const [arquivada] = await connection.query(
      'UPDATE salas SET arquivada_em = NOW() WHERE id = ? AND arquivada_em IS NULL',
      [id]
    );
    if (arquivada.affectedRows === 0) {
      return res.status(404).json({ mensagem: 'Sala não encontrada.' });
    }
    res.status(200).json({ mensagem: 'Sala arquivada. As leituras dela foram mantidas.' });
  } catch (err) {
    console.error('ERRO AO DELETAR SALA:', err);
    res.status(500).json({ mensagem: 'Erro ao deletar sala.' });
  }
};
