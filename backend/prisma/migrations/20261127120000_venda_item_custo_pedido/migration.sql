-- specs/vendas/spec-v8.md: custo do produto só neste pedido.
-- Vazio = o item usa o custo da aba Produtos (como antes).
ALTER TABLE "venda_itens" ADD COLUMN "custoUnitario" DECIMAL(10,2);
