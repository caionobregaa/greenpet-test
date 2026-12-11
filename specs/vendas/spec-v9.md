# feature: Vendas — v9 (lucro estimado depois da taxa do cartão)

Revisão da [spec-v8](spec-v8.md). Tudo da v8 continua valendo (pedido do usuário, 11/12/2026).

## problema

O lucro estimado na tela da venda era total − custo dos produtos. Ele não descontava a taxa do cartão, que a própria tela já mostra. Exemplo, a venda V00138: R$ 771,98 − 2 × R$ 325,81 = R$ 120,36, mas o que fica para a loja depois da taxa de 4,84% é R$ 83,00.

## regra

- **Lucro estimado = líquido estimado − custo dos produtos**, em que líquido estimado = total − taxa do cartão (total × percentual da taxa, o mesmo valor mostrado na tela)
- Venda sem taxa: o lucro é total − custo, como antes
- O custo de cada item segue a v8: o custo neste pedido, se houver, senão o da aba Produtos
- O lucro é calculado sem arredondar a taxa, e o resultado é arredondado para centavos
- A legenda passa a ser "Lucro estimado (líquido − custo dos produtos)"
- O detalhe da venda (`GET /vendas/:id` e a resposta da troca de custo) entrega `lucroEstimado` no lugar de `lucroBruto`
- Não muda: Dashboard e BI (o lucro líquido real deles já desconta a taxa), o recibo e o total da venda

## tela

- Na coluna Custo, a marca "neste pedido" fica numa linha só, e o custo do produto riscado fica na linha de baixo

## critérios de aceitação

- [ ] V00138 (R$ 771,98 em cartão com taxa de 4,84%, 2 itens de custo R$ 325,81 neste pedido) mostra lucro estimado de R$ 83,00
- [ ] Venda sem taxa mantém total − custo
- [ ] Trocar o custo neste pedido recalcula o lucro já com a taxa
- [ ] "neste pedido" não quebra no meio
