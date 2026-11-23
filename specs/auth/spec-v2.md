# feature: Autenticação — v2 (trocar minha senha)

Revisão da [spec-v1](spec-v1.md). Tudo da v1 e das [rules.md](rules.md) continua valendo. Motivo: depois da invasão do banco em 23/11/2026, cada usuário precisa conseguir trocar a própria senha pelo sistema, sem depender do terminal do banco.

## requisitos

- O usuário logado pode trocar a própria senha informando a senha atual e a nova
- Ao trocar, as outras sessões do usuário (outros computadores e celulares) são encerradas; a sessão em que ele trocou continua aberta
- No sistema interno, a troca fica no topo da tela, ao lado do botão Sair

## regras de negócio

- A senha atual precisa estar correta
- A nova senha segue a regra de sempre: no mínimo 8 caracteres, com ao menos 1 letra e 1 número
- A nova senha precisa ser diferente da atual
- A nova senha é gravada com hash bcrypt, custo 12, como no cadastro
- Senha atual errada na troca não conta para o bloqueio de login (o usuário já está logado)
- Cada usuário só troca a própria senha: o usuário vem do token, nunca do corpo do pedido

## endpoint

### PUT /auth/senha

**Header:** `Authorization: Bearer <token>`

**Request:**
```json
{ "senhaAtual": "senhaAntiga1", "novaSenha": "senhaNova123" }
```

**Response 200:** novo par de tokens para a sessão atual, no mesmo formato do refresh
```json
{ "data": { "token": "<novo-jwt>", "refreshToken": "<novo-uuid>", "expiresIn": 28800 } }
```

Todos os refresh tokens anteriores do usuário são apagados antes de emitir o novo.

## tela (sistema interno)

- Botão com ícone de chave, título "Trocar senha", ao lado do botão Sair no topo
- Abre uma janela com três campos: Senha atual, Nova senha, Confirmar nova senha, cada um com botão de mostrar/ocultar
- A tela confere antes de enviar: campos preenchidos, nova senha com 8+ caracteres, letra e número, e confirmação igual à nova senha
- Sucesso: a janela fecha e aparece o aviso "Senha alterada. Os outros aparelhos foram desconectados."
- Erro do servidor: a mensagem aparece dentro da janela, sem fechar e sem deslogar

## critérios de aceitação

- [ ] Com a senha atual certa e uma nova válida, a senha muda e o login passa a aceitar só a nova
- [ ] Senha atual errada retorna 400 `SENHA_ATUAL_INCORRETA` e não muda nada
- [ ] Nova senha fora da regra retorna 400 `VALIDATION_ERROR`
- [ ] Nova senha igual à atual retorna 400 `SENHA_IGUAL`
- [ ] Sem token retorna 401
- [ ] Depois da troca, refresh tokens antigos do usuário retornam 401; o novo funciona
- [ ] Senha atual errada na troca não bloqueia o login
- [ ] A tela mostra o botão "Trocar senha", confere os campos antes de enviar, mostra o aviso de sucesso e mantém o usuário logado
- [ ] A tela mostra o erro do servidor dentro da janela

## casos de erro

| Situação | HTTP | Código |
|----------|------|--------|
| Senha atual incorreta | 400 | `SENHA_ATUAL_INCORRETA` |
| Nova senha fora da regra | 400 | `VALIDATION_ERROR` |
| Nova senha igual à atual | 400 | `SENHA_IGUAL` |
| Sem token ou token inválido | 401 | `UNAUTHORIZED` (o mesmo de todas as rotas protegidas) |

Senha atual errada usa 400, não 401: um 401 faria o sistema achar que a sessão expirou e deslogar o usuário.

## fora de escopo (v2)

- Recuperação de senha por e-mail ("esqueci minha senha")
- Um administrador trocar ou redefinir a senha de outro usuário
- Obrigar troca de senha periódica ou no primeiro acesso
- 2FA
