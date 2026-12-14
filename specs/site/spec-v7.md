# feature: Site público BEEZ PET — v7 (preferência de entrega no pedido)

Revisão da [spec-v6](spec-v6.md). Tudo da v6 continua valendo, com as mudanças abaixo (usuário, 14/12/2026).

## gaveta "Seu pedido"

Depois da forma de pagamento, o cliente informa a **preferência de entrega**, em dois grupos de opções no mesmo estilo dos atuais:

- **Dia da entrega:** Hoje, Amanhã ou Outro dia
  - "Outro dia" abre um campo de data (calendário do celular)
  - A data vai de **depois de amanhã** até **30 dias** à frente; datas fora disso mostram "Escolha uma data entre DD/MM e DD/MM"
- **Período:** Manhã ou Tarde
- Depois do meio-dia, horário de Manaus, a combinação **Hoje + Manhã** fica indisponível; se já estava marcada, o período é desmarcado
- Os dois grupos são **obrigatórios**, com a mesma validação dos outros campos ("Escolha o dia da entrega", "Escolha o período", "Escolha a data")
- Texto de apoio abaixo: "É uma preferência: a loja confirma o horário na conversa."
- "Hoje" e "Amanhã" sempre são calculados no horário de Manaus (UTC−4)

## mensagem do WhatsApp

Nova linha em **Meus dados**, logo depois de "Pagamento", com o dia da semana e a data:

```
Entrega: Amanhã, terça 15/12, à tarde
Entrega: Hoje, segunda 14/12, de manhã
Entrega: sexta 18/12, à tarde
```

## regras mantidas

- Os dados do cliente, incluindo a entrega, vão só na mensagem: não são gravados no servidor nem no navegador
- Entrega grátis acima de R$ 80 e aviso de taxa continuam iguais

## fora de escopo

- Horários exatos ou faixas menores que manhã/tarde
- Bloquear domingos, feriados ou dias sem entrega
- Gravar o pedido ou a preferência no sistema interno

## critérios de aceitação

- [ ] Sem dia ou sem período, o pedido não é enviado e o campo mostra o erro
- [ ] "Outro dia" sem data, ou com data fora do intervalo, mostra o erro e não envia
- [ ] Depois das 12h em Manaus, "Hoje" + "Manhã" não pode ser escolhido
- [ ] A mensagem traz a linha "Entrega:" no formato acima, com a data correta para Hoje, Amanhã e Outro dia
- [ ] Hoje/Amanhã seguem o horário de Manaus, mesmo perto da meia-noite UTC
