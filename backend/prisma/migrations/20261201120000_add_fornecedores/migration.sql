-- Cadastro de fornecedores (specs/fornecedores/spec-v1.md).
CREATE TABLE "fornecedores" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "chave" TEXT NOT NULL,
    "razaoSocial" TEXT,
    "cnpj" TEXT,
    "contato" TEXT,
    "telefone" TEXT,
    "email" TEXT,
    "site" TEXT,
    "cep" TEXT,
    "endereco" TEXT,
    "bairro" TEXT,
    "cidade" TEXT,
    "uf" TEXT,
    "obs" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fornecedores_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "fornecedores_chave_key" ON "fornecedores"("chave");
CREATE UNIQUE INDEX "fornecedores_cnpj_key" ON "fornecedores"("cnpj");

-- Carga inicial: oficiais, fornecedores dos produtos não excluídos e das despesas "Produtos Pets",
-- nessa prioridade e sem repetir. Só lê produtos e compras. A chave repete a regra de
-- src/shared/domain/distribuidoras.ts (sem acento, caixa, espaço e pontuação + variações).
WITH oficiais(nome) AS (
  VALUES ('PRIME'), ('ZOOCENTER'), ('MARKET'), ('PETZ'), ('DUNORTE'), ('AMAZON'),
         ('BASSO PANCOTTE'), ('AGROMINAS'), ('LATIDUS'), ('CENTRAL PEC')
),
variacoes(chave, oficial) AS (
  VALUES ('marketprime', 'MARKET'), ('basso', 'BASSO PANCOTTE'),
         ('bassopacotte', 'BASSO PANCOTTE'), ('bassoepancotte', 'BASSO PANCOTTE')
),
origens AS (
  SELECT 1 AS prioridade, nome FROM oficiais
  UNION ALL
  SELECT 2, "fornecedor" FROM "produtos" WHERE "deletedAt" IS NULL AND "fornecedor" IS NOT NULL
  UNION ALL
  SELECT 3, "fornecedor" FROM "compras" WHERE "categoria" = 'Produtos Pets'
),
com_chave AS (
  SELECT prioridade,
         regexp_replace(nome, '^\s+|\s+$', '', 'g') AS nome,
         regexp_replace(lower(normalize(nome, NFD)), '[^a-z0-9]', '', 'g') AS chave
  FROM origens
),
oficializados AS (
  SELECT c.prioridade,
         CASE WHEN c.chave LIKE '%dunort%' THEN 'DUNORTE' ELSE COALESCE(v.oficial, c.nome) END AS nome
  FROM com_chave c
  LEFT JOIN variacoes v ON v.chave = c.chave
  WHERE c.chave <> '' AND c.chave <> 'produtospets'
),
finais AS (
  SELECT prioridade, nome,
         regexp_replace(lower(normalize(nome, NFD)), '[^a-z0-9]', '', 'g') AS chave
  FROM oficializados
)
INSERT INTO "fornecedores" ("id", "nome", "chave", "updatedAt")
SELECT DISTINCT ON (chave) gen_random_uuid()::text, nome, chave, CURRENT_TIMESTAMP
FROM finais
ORDER BY chave, prioridade, nome;
