# feature: Vendas — v10 (lucro no Histórico de Vendas)

Revisão da [spec-v9](spec-v9.md). Tudo da v9 continua valendo (pedido do usuário, 11/12/2026).

## regra

- No Histórico de Vendas, embaixo do total de cada venda, aparece **"lucro R$ …"**, com o mesmo cálculo da tela da venda: líquido estimado − custo dos produtos (custo deste pedido, se houver, senão o da aba Produtos)
- O **"líq. R$ …"** continua, só em vendas com taxa de cartão, como hoje. O lucro vem embaixo dele e aparece em todas as vendas
- Lucro negativo aparece em vermelho
- `GET /vendas` passa a trazer `lucroEstimado` em cada venda, calculado como em `GET /vendas/:id`, sem uma consulta a mais por venda
- Por um tempo, as respostas de venda também trazem `lucroBruto` com o mesmo valor de `lucroEstimado`. Assim, o lucro não some enquanto o backend novo roda com o frontend antigo

## critérios de aceitação

- [ ] Na lista, V00138 (R$ 771,98, taxa de 4,84%, custo deste pedido de 2 × R$ 325,81) mostra "líq. R$ 734,62" e "lucro R$ 83,00"
- [ ] O lucro da lista é igual ao do detalhe, inclusive em vendas sem taxa
- [ ] Lucro negativo aparece em vermelho
- [ ] As respostas trazem `lucroBruto` igual a `lucroEstimado`
