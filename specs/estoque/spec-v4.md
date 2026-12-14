# feature: Estoque — v4 (baixa segura com vendas simultâneas)

Revisão da [spec-v3](spec-v3.md). Tudo da v3 continua valendo (usuário, 14/12/2026).

## problema

Caso relatado: Pelúcia Puppy Festa em Casa Macaco continuou com 1 no estoque depois da venda para a Fernanda.

Levantamento no banco:

- V00141 (11/12) e V00146 (13/12) estão ligadas ao produto certo e cada uma registra que tirou 1
- O único lote restante (1 unidade) é o "Estorno da venda V00145 (excluída)", criado 50 s antes da V00146
- Pelas contas do sistema, havia 2 unidades antes da venda da Fernanda: uma a mais do que existia de fato

Teste no banco de teste reproduziu uma falha que gera exatamente esse tipo de unidade a mais:

- Duas vendas do mesmo produto gravadas **ao mesmo tempo**, por exemplo com duplo clique em "Registrar Venda", leem o mesmo lote
- Com lote de 3: as duas registram "tirou 1", mas o estoque cai só para 2, e não para 1
- Ao excluir a venda duplicada, o estorno devolve 1 que nunca saiu, e o estoque fica com uma unidade fantasma
- Com lote de 1, a segunda venda falha com erro em vez de ser registrada tirando 0

## regras de negócio

- A baixa de estoque de uma venda é feita com os lotes do produto **travados** até o fim da gravação da venda
- Uma segunda venda simultânea do mesmo produto espera a primeira terminar e enxerga o estoque já atualizado
- A quantidade do lote é reduzida pelo próprio banco (`quantidade - n`), nunca regravada a partir de um valor lido antes
- Vale para criar, editar e converter orçamento em venda, e para a correção retroativa
- Botões "Registrar Venda" e "Confirmar Venda" ignoram um segundo clique enquanto a venda está sendo gravada

## fora de escopo

- Histórico de movimentações de estoque (entradas e saídas com data e motivo)
- Corrigir automaticamente estoques já afetados: o ajuste da pelúcia é feito na tela de Estoque

## critérios de aceitação

- [ ] Duas vendas simultâneas de 1 unidade com lote de 3: estoque final 1, cada venda com qtdBaixada 1
- [ ] Duas vendas simultâneas de 1 unidade com lote de 1: as duas são registradas; uma tira 1, a outra tira 0 e avisa falta de estoque; estoque final 0
- [ ] Excluir a mesma venda várias vezes ao mesmo tempo devolve ao estoque uma única vez
- [ ] Duplo clique em "Registrar Venda" envia uma única venda
- [ ] Os testes de estoque × vendas da spec-v2 continuam passando
