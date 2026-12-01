# feature: Produtos — v12 (fornecedores vindos do cadastro)

Revisão da [spec-v11](spec-v11.md). Tudo da v11 continua valendo, exceto a origem da lista de distribuidoras definida na [spec-v5](spec-v5.md). Acompanha a aba Fornecedores ([fornecedores/spec-v1](../fornecedores/spec-v1.md), 01/12/2026).

## requisitos

- A lista de distribuidoras no cadastro de produto e nos filtros de Produtos e Estoque vem dos fornecedores ativos do banco, não mais do navegador (`localStorage`)
- O "+" do cadastro de produto continua: o nome novo vira fornecedor quando o produto é salvo
- Ao editar um produto de fornecedor inativo, o nome atual continua selecionado
- Os filtros encontram todos os produtos vinculados ao fornecedor, mesmo com diferença de maiúscula, acento, espaço ou pontuação
- As variações conhecidas da spec-v5 continuam virando o nome oficial
- Um nome que foi adicionado só no navegador e nunca foi salvo em um produto não é importado

## critérios de aceitação

- [ ] Fornecedor criado na aba aparece no cadastro de produto e nos filtros de Produtos e Estoque, em qualquer computador
- [ ] Fornecedor inativo sai das listas, mas continua no produto que já o usa
- [ ] Produto salvo com um nome novo pelo "+" cria o fornecedor, e a lista é atualizada
- [ ] Filtrar por fornecedor encontra as grafias equivalentes
- [ ] A lista não usa mais o `localStorage`
