# feature: Vendas — v8 (custo do produto só neste pedido)

Revisão da [spec-v7](spec-v7.md). Tudo da v7 continua valendo (pedido do usuário, 27/11/2026).

## motivo

Às vezes a loja compra o produto fora do distribuidor habitual, mais caro, para não perder o cliente. A margem daquela venda cai. Hoje o lucro de toda venda é calculado com o custo cadastrado na aba Produtos, e não há como registrar que, naquele pedido, o produto custou outro valor.

## requisitos

- Depois de confirmada, a venda permite informar, item por item, o **custo neste pedido**
- O custo informado vale **só para aquele item daquela venda**. O custo do produto na aba Produtos não muda
- Item sem custo próprio continua usando o custo da aba Produtos, como hoje (se o custo do produto mudar depois, o item acompanha)
- Dá para voltar ao custo padrão do produto, apagando o custo próprio do item

## onde o custo do pedido vale

O custo do item é: o custo próprio, se houver; senão, o custo do produto. Ele é usado em:

- Lucro estimado na tela da venda
- Lucro e margem do Dashboard, do Dashboard operacional e do BI
- Aviso de "vendas com produto sem custo": item com custo próprio não entra no aviso

Não muda: a Curva de venda (análise por produto, usa o preço das compras), o preço de venda, o total, o estoque e o recibo do cliente (o cliente nunca vê o custo).

## regras

- Custo próprio é um valor em reais maior ou igual a zero, com até 2 casas
- Item sem produto vinculado (item avulso) também pode receber custo próprio
- Brinde segue a v5: o custo dele conta no lucro, agora com o custo próprio se houver
- Editar a venda depois (mudar quantidade, forma de pagamento etc.) **mantém** o custo próprio dos itens que continuam na venda
- Só quem está logado no sistema altera, como o resto da venda

## tela (detalhe da venda)

- A tabela de itens ganha a coluna **Custo**, com o custo unitário usado no cálculo
- Item com custo próprio mostra a marca "neste pedido" e, ao lado, o custo padrão do produto riscado para comparação
- Botão de lápis no custo de cada item abre um campo para digitar o novo custo, com **Salvar**, **Cancelar** e **Usar custo do produto** (este só aparece quando já há custo próprio)
- Ao salvar, o lucro estimado da venda é atualizado na hora

## endpoint

### PATCH /vendas/:id/itens/:itemId/custo

```json
{ "custoUnitario": 42.5 }
```

`null` apaga o custo próprio (volta ao custo do produto). Responde a venda atualizada, com o lucro estimado. Cada item de `GET /vendas/:id` traz `custoUnitario` (o próprio, ou `null`) e `custoProduto` (o da aba Produtos).

## critérios de aceitação

- [ ] Informar o custo de um item muda o lucro estimado daquela venda e não muda o custo do produto
- [ ] Outra venda do mesmo produto continua usando o custo da aba Produtos
- [ ] Apagar o custo próprio volta a usar o custo do produto
- [ ] Dashboard, Dashboard operacional e BI usam o custo próprio quando existe
- [ ] Item com custo próprio não aparece no aviso de produto sem custo
- [ ] Editar a venda mantém o custo próprio dos itens
- [ ] Custo negativo retorna 400 `VALIDATION_ERROR`; venda ou item inexistente retorna 404
- [ ] A tela mostra a coluna Custo, permite editar e voltar ao padrão, e atualiza o lucro

## fora de escopo

- Alterar o custo durante a criação da venda (fica para depois, se precisar)
- Histórico de quem alterou o custo e quando
- Mudar o custo do produto na aba Produtos a partir da venda
