# feature: Site público BEEZ PET — v6 (Acessórios como Novidade)

Revisão da [spec-v5](spec-v5.md). Tudo da v5 continua valendo, com as mudanças abaixo (usuário, 13/12/2026).

## campanha "Novidade"

- A categoria **Acessório** é destacada como **Novidade** no site público
- Vigência: até **31/12/2026 às 23:59:59, horário de Manaus** (UTC−4), ou seja, até o instante 2027-01-01T04:00:00Z (exclusivo)
- A data é fixa no código (`src/lib/novidade.ts`); a verificação acontece a cada acesso, sem precisar implantar de novo quando o prazo acaba
- Depois do prazo, o site volta sozinho ao comportamento da v5

## página inicial, durante a vigência

- A ordem das seções não muda (topo, Como funciona, Promoções, Nossa seleção…)
- Dentro de **"Nossa seleção"**, a faixa de **Acessório é a primeira**, com a etiqueta **"Novidade"** ao lado do título
- As demais faixas mantêm a ordem atual
- Mesma faixa que desliza da v5, com a mesma regra de sorteio (até 7 produtos)

## catálogo, durante a vigência

- O filtro e a seção **Acessório** vêm primeiro (logo depois de "Todas"), com o selo "Novidade"
- As demais categorias mantêm a ordem atual

## fora de escopo

- Configurar a campanha pelo sistema interno (data e categoria ficam no código)
- Selo "Novidade" em cada produto individual
- Mudanças no backend ou no banco

## critérios de aceitação

- [ ] Antes do prazo, Acessório é a primeira faixa de "Nossa seleção", com a etiqueta "Novidade"
- [ ] Em 31/12/2026 23:59 (Manaus) a novidade ainda vale; em 01/01/2027 00:00 (Manaus) não vale mais
- [ ] Depois do prazo, a página inicial e o catálogo voltam à ordem da v5, sem etiqueta nem selo
- [ ] No catálogo, durante a vigência, Acessório é a primeira categoria e mostra o selo "Novidade"
- [ ] Sem acessórios publicados, nenhuma faixa vazia nem selo aparece
