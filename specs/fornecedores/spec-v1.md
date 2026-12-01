# feature: Fornecedores

Pedido do usuário, 01/12/2026: uma aba com os locais onde a loja compra e os dados de cada um (nome, CNPJ, contato etc.), criada a partir das informações já salvas no sistema.

## requisitos

- Nova aba **Fornecedores** no menu, dentro de **Finanças**, abaixo de Despesas
- Listar, buscar, cadastrar, editar, inativar, reativar e excluir fornecedores
- Mostrar o histórico de cada fornecedor, calculado dos produtos e das despesas já salvos
- Criar os primeiros cadastros por migração no banco de dados
- O cadastro é a fonte da busca em Despesas ([compras/spec-v3](../compras/spec-v3.md)) e das listas em Produtos e Estoque ([produtos/spec-v12](../produtos/spec-v12.md))

## regras de negócio

Ver [rules.md](rules.md).

## dados do fornecedor

| Campo | Obrigatório |
|---|---|
| Nome (como aparece no sistema, ex. `MARKET`) | sim |
| Razão social | não |
| CNPJ | não |
| Nome do contato ou vendedor | não |
| Telefone / WhatsApp | não |
| E-mail | não |
| Site | não |
| CEP, endereço, bairro, cidade e UF | não |
| Observações (ex. prazo de entrega, pedido mínimo) | não |
| Situação: ativo ou inativo | sim (padrão: ativo) |

## carga inicial (migração)

- Cria um cadastro para cada nome, sem repetir, juntando nesta ordem de prioridade: distribuidoras oficiais, fornecedores dos produtos não excluídos e fornecedores das despesas `Produtos Pets`
- O banco só tem os **nomes**. CNPJ, contato e endereço começam vazios e são preenchidos pela loja; nenhum dado é inventado nem buscado fora do sistema
- Produtos e despesas não são alterados pela migração
- Nome vazio e o nome `Produtos Pets` (texto gravado em despesa sem fornecedor) não viram cadastro
- Despesas de outras categorias (aluguel, energia etc.) não geram fornecedor

## endpoints

Todos exigem login.

| Método e rota | O que faz |
|---|---|
| `GET /fornecedores` | Lista em ordem alfabética. Query opcional: `busca`, `situacao` (`ativos`, o padrão, `inativos` ou `todos`). Cada item traz os dados e o resumo |
| `GET /fornecedores/:id` | Dados, resumo, produtos vinculados e as 10 despesas mais recentes |
| `POST /fornecedores` | Cadastra e responde 201 |
| `PUT /fornecedores/:id` | Altera os dados, inclusive `ativo`. Campo não enviado não muda; `null` apaga um campo opcional |
| `DELETE /fornecedores/:id` | Exclui um fornecedor sem vínculo e responde 204 |

Resumo: `{ "totalComprado": 3200.00, "qtdDespesas": 4, "ultimaCompra": "2026-11-20", "qtdProdutos": 12 }`. Sem despesas, os valores são 0 e `ultimaCompra` é `null`.

## tela

- **Lista:** nome, CNPJ, contato, telefone, última compra, total comprado e quantidade de produtos. No celular, mostra o essencial, sem rolagem lateral
- **Busca** por nome, razão social, CNPJ ou contato, e filtro Ativos / Inativos / Todos
- Cadastro sem CNPJ mostra a marca "Completar dados"
- **Novo fornecedor** e **Editar** abrem o formulário. CNPJ, CEP e telefone são formatados ao digitar
- **Detalhe:** todos os dados, o resumo, os produtos vinculados e as últimas despesas, com link para cada despesa
- Excluir pede confirmação. Com vínculo, a tela explica o motivo e oferece inativar
- Nas distribuidoras oficiais, o nome fica bloqueado com a explicação, e os outros campos são editáveis
- Erro ao salvar aparece no formulário, sem perder o que foi digitado

## critérios de aceitação

- [ ] A migração cria os cadastros das três fontes, sem repetir, e não altera produtos nem despesas
- [ ] Produto excluído, despesa de outra categoria, nome vazio e `Produtos Pets` não geram cadastro
- [ ] Cadastrar só com o nome funciona; os outros campos podem ser preenchidos e apagados depois
- [ ] CNPJ válido, numérico ou alfanumérico, é aceito com ou sem pontuação; inválido retorna 400 e repetido retorna 409
- [ ] Nome equivalente a um já cadastrado retorna 409, inclusive se o outro estiver inativo
- [ ] Renomear atualiza o nome em produtos e despesas `Produtos Pets`, tudo ou nada, sem mexer em outras categorias
- [ ] Renomear distribuidora oficial ou usar uma variação dela como nome novo é recusado
- [ ] Salvar produto ou despesa `Produtos Pets` com nome novo cria o cadastro; com nome já existente, não duplica
- [ ] Despesa de outra categoria ou sem fornecedor não cria cadastro
- [ ] Fornecedor com vínculo, ou distribuidora oficial, não pode ser excluído (409), mas pode ser inativado
- [ ] Inativo sai das buscas e das listas, e o histórico continua
- [ ] O resumo ignora despesas `cancelado` e confere com as despesas gravadas
- [ ] A busca encontra por nome, razão social, CNPJ (com ou sem pontuação) e contato, sem diferenciar maiúscula nem acento
- [ ] Sem login, as rotas retornam 401
- [ ] A tela lista, busca, filtra, cadastra, edita, inativa, reativa e exclui, e mostra o detalhe com o histórico
- [ ] O menu mostra Fornecedores dentro de Finanças

## casos de erro

| Situação | HTTP | Código |
|----------|------|--------|
| Nome vazio ou reservado, ou CNPJ, e-mail, telefone, site, CEP ou UF inválido | 400 | `VALIDATION_ERROR` |
| Nome já cadastrado | 409 | `FORNECEDOR_DUPLICADO` |
| CNPJ já cadastrado | 409 | `CNPJ_DUPLICADO` |
| Renomear ou excluir distribuidora oficial | 409 | `FORNECEDOR_OFICIAL` |
| Excluir fornecedor com produto ou despesa | 409 | `FORNECEDOR_EM_USO` |
| Fornecedor inexistente | 404 | `NOT_FOUND` |
| Sem token ou token inválido | 401 | `UNAUTHORIZED` |

## fora de escopo (v1)

- Preencher os dados automaticamente pelo CNPJ (consulta à Receita ou a outro serviço)
- Juntar dois fornecedores cadastrados em um só
- Fornecedores de outras categorias de despesa (aluguel, energia, internet etc.)
- Mais de um contato ou endereço por fornecedor, e anexos como contratos e boletos
