# feature: Compras / Despesas — v3 (busca de fornecedores cadastrados)

Revisão da [spec-v2](spec-v2.md). Tudo da v2 continua valendo (pedidos do usuário, 01/12/2026). Usa o cadastro da aba Fornecedores ([fornecedores/spec-v1](../fornecedores/spec-v1.md)).

## motivo

Na Nova Despesa, o fornecedor é digitado do zero toda vez. Isso dá retrabalho e cria nomes repetidos com grafias diferentes, que aparecem separados no BI.

## requisitos

- Em despesas `Produtos Pets`, o campo **Fornecedor** busca entre os fornecedores **ativos**, ao criar e ao editar a despesa
- Um fornecedor novo continua podendo ser digitado: ao salvar a despesa, ele é cadastrado só com o nome, e os outros dados são preenchidos depois na aba Fornecedores
- O vínculo entre a despesa e o cadastro segue as [regras de Fornecedores](../fornecedores/rules.md)

## tela (Nova Despesa e Editar Despesa)

- Ao clicar no campo, aparece a lista em ordem alfabética. Ao digitar, ela filtra por qualquer parte do nome, da razão social ou do CNPJ, sem diferenciar maiúscula, acento nem pontuação do CNPJ
- Cada opção mostra o nome e, se houver, o CNPJ
- Dá para escolher com o mouse ou o toque e também com o teclado (setas e Enter). Esc fecha só a lista, não a janela da despesa
- Enter com uma opção marcada escolhe o fornecedor e não salva a despesa
- Se nada for encontrado, aparece o aviso "Nenhum fornecedor encontrado. O nome digitado será cadastrado como novo ao salvar."
- Se a lista não carregar, o campo continua aceitando digitação
- A lista é atualizada depois de salvar um fornecedor, um produto ou uma despesa

## critérios de aceitação

- [ ] A lista mostra só fornecedores ativos e filtra por nome, razão social e CNPJ
- [ ] A escolha preenche o campo com o nome (mouse e teclado)
- [ ] Enter em uma opção não salva a despesa, e Esc não fecha a janela
- [ ] Nome novo é aceito, inclusive quando a lista não carrega, e aparece na aba Fornecedores depois de salvar
- [ ] Editar Despesa abre com o fornecedor gravado, mesmo inativo, e usa a mesma busca
- [ ] Nas outras categorias, "Fonte / Referência" continua um campo de texto livre e não cria fornecedor

## fora de escopo

- Busca no campo "Fonte / Referência" das outras categorias
- Preencher CNPJ e contato dentro da janela de despesa
