# feature: Vendas — v7 (ordem fixa no histórico de vendas)

Revisão da [spec-v6](spec-v6.md). Tudo da v6 continua valendo (pedido do usuário, 27/11/2026).

## problema

O histórico de vendas ordenava só pela data. Vendas do mesmo dia ficavam empatadas e o banco devolvia o empate em qualquer ordem: depois de abrir uma venda e voltar, os códigos do mesmo dia apareciam misturados (V00129 antes de V00130).

## regra

- A lista de vendas (`GET /vendas`, também filtrada por cliente ou animal) vem da mais recente para a mais antiga: primeiro pela data, depois pelo código da venda (`numero`), do maior para o menor
- A ordem é sempre a mesma, em qualquer página e quantas vezes a lista for aberta

## critérios de aceitação

- [ ] Vendas do mesmo dia aparecem do maior código para o menor (V00130 antes de V00129)
- [ ] Uma venda de dia mais recente vem antes, mesmo com código menor
- [ ] Abrir a lista várias vezes, inclusive depois de editar uma venda, mantém a mesma ordem
- [ ] A paginação não repete nem pula vendas
