# feature: Catálogo público — v3 (Acessório esgotado)

Revisão da [spec-v2](spec-v2.md). Tudo da v2 continua valendo, com as mudanças abaixo (usuário, 13/12/2026).

## regra

- Somente produtos com **categoria principal `Acessório`** podem aparecer como **esgotados**
- Esgotado = soma das quantidades em `estoque_itens` do produto **≤ 0** (sem nenhum lote conta como 0)
- Produtos das demais categorias seguem como hoje: o estoque não influencia o site
- O site acompanha o sistema: quando o acessório volta a ter estoque, deixa de aparecer como esgotado (em até 5 minutos, o mesmo cache de hoje)

## API

`GET /api/v1/catalogo/produtos` ganha o campo público `esgotado: boolean`.

- `true` apenas para Acessório com estoque ≤ 0; `false` em todos os outros casos
- A quantidade em estoque **continua fora** da resposta: só o sim/não

## site

- O cartão do produto esgotado fica **acinzentado** (foto e textos), com a palavra **ESGOTADO** em destaque no meio da foto
- O botão "Adicionar" dá lugar a um botão desabilitado "Esgotado": não dá para colocar no carrinho
- O preço continua visível, acinzentado
- Se o produto já estava no carrinho do cliente e esgotou, ele sai do carrinho com o mesmo aviso usado hoje para produtos que deixaram de estar disponíveis
- Na seção do catálogo, os esgotados ficam **no fim** da lista da categoria
- Na vitrine da página inicial ("Nossa seleção"), o sorteio usa primeiro os disponíveis; esgotados só entram se faltarem disponíveis para completar a faixa
- A seção "Promoções" da página inicial não mostra esgotados

## fora de escopo

- Mostrar quantidade em estoque ao cliente
- "Avise-me quando chegar"
- Esgotado em outras categorias

## critérios de aceitação

- [ ] Acessório sem estoque (ou sem nenhum lote) vem com `esgotado: true`; com estoque > 0, `false`
- [ ] Produto de outra categoria com estoque 0 vem com `esgotado: false`
- [ ] A resposta não traz a quantidade em estoque
- [ ] O cartão esgotado aparece cinza, com "ESGOTADO" no meio, e não pode ser adicionado ao carrinho
- [ ] Item esgotado que estava no carrinho é removido, com aviso
- [ ] No catálogo, esgotados ficam no fim da categoria
- [ ] Na vitrine, esgotados só entram quando não há disponíveis suficientes; não aparecem em Promoções
