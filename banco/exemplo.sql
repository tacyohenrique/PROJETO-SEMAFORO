-- Salas com os logos de public/logos e leituras inventadas.
INSERT INTO salas (id, nome_sala, logo_url) VALUES
  (1, 'Spartta', '/logos/sala 1.png'),
  (2, 'Electra', '/logos/sala 2.png'),
  (3, 'Arcania', '/logos/sala 3.png'),
  (4, 'Valhalla', '/logos/sala 4.png'),
  (5, 'Monarcas', '/logos/sala 5.png'),
  (6, 'Ardharia', '/logos/sala 6.png'),
  (7, 'Sala 7', '/logos/sala 7.png'),
  (8, 'Atlantis', '/logos/sala 8.png'),
  (9, 'Imperiais', '/logos/sala 9.png'),
  (10, 'Alatares', '/logos/sala 10.png'),
  (11, 'Hunters', '/logos/sala 11.png'),
  (12, 'Extreme', '/logos/sala 12.png');

-- A sala 11 parou de enviar há três dias e a 12 nunca enviou.
INSERT INTO leituras_som (sala_id, decibeis, data_hora) VALUES
  (1, 58.40, NOW() - INTERVAL 2 MINUTE),
  (1, 66.20, NOW() - INTERVAL 1 MINUTE),
  (2, 82.10, NOW()),
  (3, 47.30, NOW()),
  (4, 61.00, NOW()),
  (5, 71.80, NOW()),
  (6, 49.90, NOW()),
  (7, 55.20, NOW()),
  (8, 68.70, NOW()),
  (9, 85.60, NOW()),
  (10, 44.10, NOW()),
  (11, 38.00, NOW() - INTERVAL 3 DAY);
