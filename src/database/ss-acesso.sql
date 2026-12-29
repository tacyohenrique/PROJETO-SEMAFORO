-- Pré-requisito: banco/estrutura.sql do SS-009, com índices únicos de e-mail,
-- usuário e token. Os links antigos deixam de valer na troca para tokens com hash.
ALTER TABLE usuarios ADD COLUMN versao_sessao INT UNSIGNED NOT NULL DEFAULT 0;

UPDATE usuarios SET reset_token = NULL, reset_token_expires = NULL;

CREATE TABLE sessoes (
  sid VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  usuario_id INT UNSIGNED NOT NULL,
  versao INT UNSIGNED NOT NULL,
  expira DATETIME(3) NOT NULL,
  dados JSON NOT NULL,
  INDEX (expira),
  INDEX (usuario_id)
);

CREATE TABLE sensores (
  id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  sala_id INT UNSIGNED NOT NULL,
  chave_hash BINARY(32) NOT NULL UNIQUE
);
