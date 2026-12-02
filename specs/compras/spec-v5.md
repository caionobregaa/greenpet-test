# feature: Compras / Despesas — v5 (valor visível no celular)

Revisão da [spec-v4](spec-v4.md). Tudo da v4 continua valendo (pedido do usuário, 01/12/2026).

## problema

No celular, a tabela de Despesas era mais larga que a tela. O valor, a marca da parcela e os botões só apareciam arrastando a tabela para o lado.

## regras

- Em telas estreitas (menos de 640 px), cada linha mostra, sem arrastar: data, valor, marca da parcela, total da compra e os botões Ver, Editar e Excluir
- A categoria, o status e o fornecedor (ou a descrição) aparecem embaixo da data, na mesma linha da tabela
- Do tablet para cima, a tabela continua como na v4
- O botão Ver ganha um nome para leitores de tela: "Ver despesa"

## critérios de aceitação

- [ ] Com 360 px e 390 px de largura, nada da lista nem do topo (Categorias e Nova Despesa) passa da largura da tela, e o valor e os botões ficam visíveis
- [ ] No celular, categoria, status e fornecedor aparecem embaixo da data
- [ ] No computador, as colunas são as mesmas da v4
