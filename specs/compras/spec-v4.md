# feature: Compras / Despesas — v4 (parcelamento no cartão de crédito)

Revisão da [spec-v3](spec-v3.md). Tudo da v3 continua valendo, exceto o que muda aqui (pedido do usuário, 01/12/2026). Os relatórios mudam conforme a [spec-v2 do Dashboard](../dashboard/spec-v2.md).

## requisitos

- Na despesa paga com `Cartão Crédito`, informar em quantas vezes ela foi parcelada, ao criar e ao editar, em qualquer categoria
- Cada parcela aparece e soma no mês dela, inclusive em meses futuros
- A despesa continua sendo uma só: o parcelamento não repete os itens, a entrada no estoque nem a compra no histórico do fornecedor

## regras do parcelamento

- `parcelas` vai de 1 a 24 (padrão 1). Mais de 1 só é aceito com `Cartão Crédito`
- **1x**, ou qualquer outra forma de pagamento: o valor inteiro fica na data da compra, como hoje
- **2x ou mais:** a 1ª parcela é sempre no **mês da compra**, na data da compra (usuário, 01/12/2026). As outras caem nos meses seguintes, uma por mês, sem pular nenhum
- A data da parcela usa o dia da compra. Se o mês não tiver esse dia, usa o último dia do mês (compra em 31/01: 2ª parcela em 28/02 e 3ª em 31/03)
- A soma das parcelas é sempre igual ao total da despesa. Os centavos que sobram ficam na 1ª parcela (R$ 100,00 em 3x: 33,34 + 33,33 + 33,33)
- Cada parcela tem pelo menos R$ 0,01
- O valor informado é o total da compra; juros não são calculados
- As parcelas são gravadas no banco, na mesma transação da despesa. Se uma parte falhar, nada é gravado

## editar, cancelar e excluir

- Mudar o total, a data, a forma de pagamento ou a quantidade de parcelas refaz todas as parcelas
- Trocar `Cartão Crédito` por outra forma volta a despesa para 1x
- Mudar só o status não altera o total nem as parcelas
- Cancelar tira todas as parcelas dos totais. Excluir apaga todas elas
- Continuam valendo as regras de status: despesa confirmada, recebida ou cancelada não pode ser editada

## despesas já gravadas (migração)

- Cada despesa existente recebe uma parcela, com o total e a data já gravados. Nenhum total de mês muda e nada mais é alterado
- As compras antigas no cartão ficam em 1x, porque o sistema não sabe em quantas vezes foram feitas. As pendentes podem ser parceladas em Editar Despesa

## correções necessárias

Sem elas, o valor ou o mês da parcela apareceria errado:

1. **Itens editados:** hoje, editar os itens grava o novo total, mas mantém os itens antigos. Itens e total passam a ser gravados juntos. Despesas que já ficaram diferentes não são alteradas pela migração
2. **Data:** as telas de Despesas mostram um dia a menos em Manaus, e uma parcela do dia 1º apareceria no mês anterior. As telas passam a mostrar a data gravada
3. **Valor ao editar:** hoje, salvar a edição de uma despesa sem itens grava o total como zero. O valor informado passa a ser gravado; sem valor novo, fica o atual. Com itens, o total é sempre a soma deles. Em Editar Despesa, o valor abre preenchido com o que está gravado, inclusive ao reabrir logo depois de salvar

## endpoints

### POST /compras e PUT /compras/:id

Campo novo, opcional:

```json
{ "formaPag": "Cartão Crédito", "parcelas": 3 }
```

No `PUT`, campo não enviado não muda, respeitadas as regras acima.

### GET /compras/:id

A resposta ganha `parcelas` (quantidade) e `listaParcelas`. Exemplo de uma compra em 10/12/2026:

```json
{
  "total": 100.00, "parcelas": 3,
  "listaParcelas": [
    { "numero": 1, "data": "2026-12-10", "valor": 33.34 },
    { "numero": 2, "data": "2027-01-10", "valor": 33.33 },
    { "numero": 3, "data": "2027-02-10", "valor": 33.33 }
  ]
}
```

### GET /compras

- **Com `mes`:** traz uma linha por parcela daquele mês, da data mais recente para a mais antiga, em ordem fixa. Cada linha é a despesa com `parcela` (`numero`, `data` e `valor`); `total` continua sendo o valor da despesa inteira. `meta.total` conta as linhas, e `meta.totalValor` soma as parcelas do mês, sem as despesas canceladas
- **Sem `mes`:** traz cada despesa uma vez, e `meta.totalValor` soma o total das despesas, como na v2

## tela

- **Nova Despesa e Editar Despesa:** ao escolher `Cartão Crédito`, aparece **Parcelas** (1x a 24x). De 2x em diante, aparece uma prévia com o mês e o valor de cada parcela, atualizada na hora
- Ao registrar uma despesa parcelada, o aviso mostra o número de parcelas (ex. "Despesa registrada em 3x.")
- **Lista do mês:** mostra a data e o valor da parcela, a marca "Parcela 2/3" e, abaixo, o total da compra. Despesa em 1x continua como hoje
- **Total do mês:** soma as parcelas do mês. A contagem passa a dizer "lançamentos"
- **Detalhe:** mostra "Cartão Crédito em 3x" e a lista de parcelas, além da data e do total da compra
- **Excluir despesa parcelada:** a confirmação avisa que todas as parcelas, de todos os meses, serão apagadas

## critérios de aceitação

- [ ] R$ 100,00 em 3x gera 33,34 + 33,33 + 33,33, uma por mês, e cada mês mostra e soma só a sua parcela
- [ ] A 1ª parcela fica na data da compra, e as outras nos meses seguintes
- [ ] Compra no dia 31 e parcelas que passam de um ano para o outro caem no mês certo
- [ ] 1x e as outras formas de pagamento continuam na data da compra
- [ ] Total do mês, contagem e paginação consideram as parcelas, sem repetir nem pular nenhuma
- [ ] Sem `mes`, a despesa parcelada aparece uma vez
- [ ] Editar total, data, forma de pagamento ou quantidade de parcelas refaz as parcelas, e a soma continua igual ao total
- [ ] Trocar a forma de pagamento volta para 1x; mudar o status não altera as parcelas
- [ ] Cancelar tira todas as parcelas dos totais, e excluir apaga todas
- [ ] Importar para o estoque lança os itens uma vez, sem multiplicar pelas parcelas
- [ ] A migração cria uma parcela por despesa e mantém os totais de todos os meses
- [ ] Editar itens grava os itens e o total, e reabrir a despesa mostra os dois certos
- [ ] Uma despesa do dia 1º aparece como dia 1º na lista e no detalhe, no fuso de Manaus
- [ ] Editar despesa sem itens abre com o valor gravado e, ao salvar, não zera o total
- [ ] A tela mostra os campos só no cartão de crédito, com a prévia correta, e o aviso, a lista, o detalhe e a exclusão seguem as regras acima

## casos de erro

| Situação | HTTP | Código |
|----------|------|--------|
| `parcelas` fora de 1 a 24, ou não inteiro | 400 | `VALIDATION_ERROR` |
| Mais de 1 parcela sem `Cartão Crédito` | 400 | `VALIDATION_ERROR` |
| Total menor que R$ 0,01 por parcela | 400 | `VALIDATION_ERROR` |

## fora de escopo

- Escolher outro mês para a 1ª parcela
- Cadastro de cartões, dia de fechamento e vencimento da fatura
- Juros e parcelas com valores diferentes (além dos centavos da 1ª)
- Marcar parcela como paga, adiantar parcelas ou cancelar só algumas
- Parcelamento de boleto ou de outras formas de pagamento
