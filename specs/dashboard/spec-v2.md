# feature: Dashboard — v2 (despesas parceladas)

Revisão da [spec-v1](spec-v1.md). Tudo da v1 continua valendo. Define como os relatórios tratam a despesa parcelada no cartão ([compras/spec-v4](../compras/spec-v4.md), 01/12/2026).

## regras

Há dois tipos de número, e cada um usa uma data:

| Pergunta | Números | Como conta |
|---|---|---|
| **Quanto pesa em cada mês?** | Custo de Aquisição (e a comparação com o período anterior) e Despesas por Categoria | Cada **parcela** na data dela |
| **Quanto foi comprado de cada fornecedor?** | Compras por Distribuidora (gráfico e quadro mês a mês do BI) e o resumo da aba Fornecedores | O **total da compra** na data da compra, como hoje |

- Despesas canceladas continuam fora
- Em Despesas por Categoria, uma compra com mais de uma parcela no período conta como uma despesa, e o valor soma as parcelas do período
- O lucro não muda: ele usa o custo dos produtos vendidos, não as despesas

## critérios de aceitação

- [ ] Custo de Aquisição e Despesas por Categoria somam só as parcelas do período, e os dois totais batem entre si
- [ ] A comparação com o período anterior também usa as parcelas
- [ ] Um período com duas parcelas da mesma compra soma as duas e conta uma despesa
- [ ] Compras por Distribuidora (gráfico e quadro) e o resumo de Fornecedores mostram o total uma vez, na data da compra
- [ ] Despesas em 1x e o lucro dão os mesmos números de antes
