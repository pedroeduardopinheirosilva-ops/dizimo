-- =============================================================
-- DizimoFácil — Schema PostgreSQL
-- =============================================================

-- Planos da plataforma
CREATE TABLE IF NOT EXISTS planos (
  id              SERIAL PRIMARY KEY,
  nome            VARCHAR(100)  NOT NULL,
  preco_mensal    NUMERIC(10,2) NOT NULL DEFAULT 0,
  limite_fieis    INT,                          -- NULL = ilimitado
  taxa_padrao     NUMERIC(5,2)  NOT NULL,       -- % padrão do plano
  ativo           BOOLEAN       NOT NULL DEFAULT TRUE,
  criado_em       TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- Paróquias (tenants)
CREATE TABLE IF NOT EXISTS paroquias (
  id                  SERIAL PRIMARY KEY,
  nome                VARCHAR(200)  NOT NULL,
  cnpj                VARCHAR(14)   UNIQUE,
  diocese             VARCHAR(200),
  cidade              VARCHAR(100),
  estado              CHAR(2),
  ativo               BOOLEAN       NOT NULL DEFAULT TRUE,
  -- Taxa específica da paróquia (NULL = herda do plano ou global)
  taxa_plataforma     NUMERIC(5,2),
  plano_id            INT           REFERENCES planos(id),
  -- Credenciais Sicoob
  sicoob_cooperativa  VARCHAR(10),
  sicoob_conta        VARCHAR(20),
  sicoob_agencia      VARCHAR(10),
  sicoob_chave_pix    VARCHAR(100),
  sicoob_client_id    VARCHAR(200),
  sicoob_client_secret VARCHAR(200),
  sicoob_certificado  TEXT,                     -- .p12 em base64
  criado_em           TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  atualizado_em       TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- Admins da plataforma (owner)
CREATE TABLE IF NOT EXISTS platform_admins (
  id          SERIAL PRIMARY KEY,
  nome        VARCHAR(200) NOT NULL,
  email       VARCHAR(320) NOT NULL UNIQUE,
  senha_hash  VARCHAR(255) NOT NULL,
  ativo       BOOLEAN      NOT NULL DEFAULT TRUE,
  criado_em   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Usuários das paróquias (secretárias)
CREATE TABLE IF NOT EXISTS secretarias (
  id          SERIAL PRIMARY KEY,
  paroquia_id INT          NOT NULL REFERENCES paroquias(id) ON DELETE CASCADE,
  nome        VARCHAR(200) NOT NULL,
  email       VARCHAR(320) NOT NULL UNIQUE,
  senha_hash  VARCHAR(255) NOT NULL,
  role        VARCHAR(30)  NOT NULL DEFAULT 'secretaria', -- 'secretaria' | 'paroquia_admin'
  ativo       BOOLEAN      NOT NULL DEFAULT TRUE,
  criado_em   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Fiéis
CREATE TABLE IF NOT EXISTS fieis (
  id              SERIAL PRIMARY KEY,
  paroquia_id     INT          NOT NULL REFERENCES paroquias(id) ON DELETE CASCADE,
  nome            VARCHAR(200) NOT NULL,
  cpf             VARCHAR(11)  NOT NULL,
  email           VARCHAR(320),
  telefone        VARCHAR(20),
  valor_dizimo    NUMERIC(10,2) NOT NULL DEFAULT 0,
  dia_vencimento  SMALLINT     NOT NULL DEFAULT 10 CHECK (dia_vencimento BETWEEN 1 AND 28),
  ativo           BOOLEAN      NOT NULL DEFAULT TRUE,
  criado_em       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  UNIQUE (paroquia_id, cpf)
);

-- Cobranças geradas (dízimos)
CREATE TABLE IF NOT EXISTS cobrancas (
  id                SERIAL PRIMARY KEY,
  paroquia_id       INT           NOT NULL REFERENCES paroquias(id),
  fiel_id           INT           REFERENCES fieis(id) ON DELETE SET NULL,
  -- Dados desnormalizados (imutáveis — histórico financeiro)
  fiel_nome         VARCHAR(200)  NOT NULL,
  fiel_cpf          VARCHAR(11)   NOT NULL,
  valor_bruto       NUMERIC(10,2) NOT NULL,
  taxa_plataforma   NUMERIC(5,2)  NOT NULL,     -- % capturada no momento
  valor_taxa        NUMERIC(10,2) NOT NULL,     -- valor_bruto * taxa / 100
  valor_liquido     NUMERIC(10,2) NOT NULL,     -- valor_bruto - valor_taxa
  referencia_mes    CHAR(7)       NOT NULL,     -- 'YYYY-MM'
  -- PIX
  pix_txid          VARCHAR(100)  UNIQUE,
  pix_payload       TEXT,                       -- copia e cola
  pix_qrcode        TEXT,                       -- base64 da imagem
  sicoob_e2eid      VARCHAR(100),               -- ID da transação no Sicoob
  -- Status
  status            VARCHAR(20)   NOT NULL DEFAULT 'pendente', -- pendente|pago|cancelado
  pago_em           TIMESTAMPTZ,
  taxa_repassada    BOOLEAN       NOT NULL DEFAULT FALSE,
  taxa_repassada_em TIMESTAMPTZ,
  criado_em         TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  UNIQUE (fiel_id, referencia_mes)
);

-- Log de envios (WhatsApp / e-mail)
CREATE TABLE IF NOT EXISTS envios (
  id          SERIAL PRIMARY KEY,
  cobranca_id INT         NOT NULL REFERENCES cobrancas(id),
  canal       VARCHAR(20) NOT NULL,             -- 'whatsapp' | 'email'
  status      VARCHAR(20) NOT NULL DEFAULT 'enviado', -- enviado|falhou
  erro        TEXT,
  enviado_em  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Repasses da plataforma para as paróquias
CREATE TABLE IF NOT EXISTS repasses (
  id              SERIAL PRIMARY KEY,
  paroquia_id     INT           NOT NULL REFERENCES paroquias(id),
  periodo_inicio  DATE          NOT NULL,
  periodo_fim     DATE          NOT NULL,
  total_bruto     NUMERIC(10,2) NOT NULL,
  total_taxa      NUMERIC(10,2) NOT NULL,       -- retido pela plataforma
  total_liquido   NUMERIC(10,2) NOT NULL,       -- repassado à paróquia
  qtd_pagamentos  INT           NOT NULL DEFAULT 0,
  sicoob_e2eid    VARCHAR(100),
  status          VARCHAR(20)   NOT NULL DEFAULT 'pendente', -- pendente|processando|pago
  pago_em         TIMESTAMPTZ,
  criado_em       TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- Configurações globais da plataforma
CREATE TABLE IF NOT EXISTS configuracoes_plataforma (
  chave         VARCHAR(100) PRIMARY KEY,
  valor         TEXT         NOT NULL,
  atualizado_em TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Dados iniciais
INSERT INTO planos (nome, preco_mensal, limite_fieis, taxa_padrao) VALUES
  ('Básico',     0,   100,  2.50),
  ('Padrão',     79,  500,  1.50),
  ('Enterprise', 199, NULL, 0.80)
ON CONFLICT DO NOTHING;

INSERT INTO configuracoes_plataforma (chave, valor) VALUES
  ('taxa_padrao_global', '2.50'),
  ('plataforma_chave_pix', ''),
  ('plataforma_nome', 'DizimoFácil')
ON CONFLICT DO NOTHING;

-- Índices
CREATE INDEX IF NOT EXISTS idx_cobrancas_paroquia_mes ON cobrancas(paroquia_id, referencia_mes);
CREATE INDEX IF NOT EXISTS idx_cobrancas_status ON cobrancas(status);
CREATE INDEX IF NOT EXISTS idx_cobrancas_fiel ON cobrancas(fiel_id);
CREATE INDEX IF NOT EXISTS idx_fieis_paroquia ON fieis(paroquia_id);
CREATE INDEX IF NOT EXISTS idx_fieis_cpf ON fieis(cpf);
CREATE INDEX IF NOT EXISTS idx_repasses_paroquia ON repasses(paroquia_id, periodo_inicio);
CREATE INDEX IF NOT EXISTS idx_secretarias_paroquia ON secretarias(paroquia_id);
CREATE INDEX IF NOT EXISTS idx_envios_cobranca ON envios(cobranca_id);
