-- Parcelamento das despesas no cartão de crédito (specs/compras/spec-v4.md).
ALTER TABLE "compras" ADD COLUMN "parcelas" INTEGER NOT NULL DEFAULT 1;

CREATE TABLE "compra_parcelas" (
    "id" TEXT NOT NULL,
    "compraId" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "data" TIMESTAMP(3) NOT NULL,
    "valor" DECIMAL(10,2) NOT NULL,

    CONSTRAINT "compra_parcelas_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "compra_parcelas_compraId_numero_key" ON "compra_parcelas"("compraId", "numero");
CREATE INDEX "compra_parcelas_data_idx" ON "compra_parcelas"("data");

ALTER TABLE "compra_parcelas" ADD CONSTRAINT "compra_parcelas_compraId_fkey"
    FOREIGN KEY ("compraId") REFERENCES "compras"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Despesas existentes: uma parcela com a data e o total já gravados, para nenhum mês mudar.
INSERT INTO "compra_parcelas" ("id", "compraId", "numero", "data", "valor")
SELECT gen_random_uuid()::text, "id", 1, "dataPedido", "total" FROM "compras";
