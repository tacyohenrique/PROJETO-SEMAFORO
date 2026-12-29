ALTER TABLE usuarios
  ADD UNIQUE KEY ss_email (email),
  ADD UNIQUE KEY ss_username (username),
  ADD COLUMN versao_sessao INT UNSIGNED NOT NULL DEFAULT 0,
  MODIFY reset_token VARCHAR(64) NULL,
  ADD UNIQUE KEY ss_token (reset_token);

UPDATE usuarios SET reset_token = NULL, reset_token_expires = NULL;

CREATE TABLE sessoes (
  sid VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  usuario_id BIGINT NOT NULL,
  versao INT UNSIGNED NOT NULL,
  expira DATETIME(3) NOT NULL,
  dados JSON NOT NULL,
  INDEX (expira),
  INDEX (usuario_id)
);

CREATE TABLE sensores (
  id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  sala_id BIGINT NOT NULL,
  chave_hash BINARY(32) NOT NULL UNIQUE
);
