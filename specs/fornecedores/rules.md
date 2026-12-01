# Regras de Negócio — Fornecedores

## nome e vínculo

- O nome é obrigatório e salvo sem espaços nas pontas. Precisa ter ao menos uma letra ou número, e `Produtos Pets` é reservado
- Dois nomes são o mesmo fornecedor quando ficam iguais depois de aplicar as variações da [spec-v5 de Produtos](../produtos/spec-v5.md) e ignorar maiúscula, acento, espaço e pontuação. Não pode haver dois cadastros equivalentes, mesmo com um deles inativo
- Essa comparação liga o fornecedor aos produtos não excluídos e às despesas `Produtos Pets`
- Ao salvar um produto ou uma despesa `Produtos Pets`, o sistema grava o nome do cadastro equivalente. Se não houver, cria um fornecedor ativo só com o nome, na mesma transação
- Sem fornecedor, ou com o nome `Produtos Pets`, nenhum cadastro é criado
- Renomear atualiza, na mesma transação, todos os produtos (inclusive excluídos) e as despesas `Produtos Pets` vinculados, em qualquer status. É a única exceção à regra de não editar despesa recebida ou cancelada, e só muda o nome do fornecedor
- As 10 distribuidoras oficiais não podem ser renomeadas nem excluídas, porque o sistema usa esses nomes para unir variações. O nome completo da empresa vai em Razão social

## CNPJ e contato

- O CNPJ é opcional e único. É salvo com 14 caracteres, sem pontuação e em maiúsculas
- Aceita o CNPJ numérico e o alfanumérico (12 letras ou números e 2 dígitos verificadores), sempre conferindo os dígitos. Caracteres todos iguais são recusados
- Telefone com DDD tem 10 ou 11 dígitos. CEP tem 8 dígitos. UF precisa ser uma das 27 siglas. E-mail precisa ser válido, e site aceita apenas endereços `http` ou `https`
- Campo opcional vazio é salvo como vazio (`null`)

## inativar e excluir

- Fornecedor inativo sai da busca em Despesas e das listas de Produtos e Estoque. O nome continua no produto ou na despesa que já o usa, e o histórico não muda
- Salvar um produto ou uma despesa com o nome de um fornecedor inativo é permitido e não o reativa
- Só pode ser excluído quem não é distribuidora oficial e não tem produto (inclusive excluído) nem despesa `Produtos Pets` (em qualquer status)

## resumo

- `totalComprado`, `qtdDespesas` e `ultimaCompra` consideram as despesas `Produtos Pets` vinculadas de todas as datas, exceto as de status `cancelado`
- `qtdProdutos` conta os produtos vinculados que não foram excluídos
- O resumo é calculado na consulta, sem ser gravado no cadastro
