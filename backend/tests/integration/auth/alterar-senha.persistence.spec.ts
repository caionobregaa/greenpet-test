import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import { prismaTest, truncateAll } from '../../helpers/prisma-test-client.js'
import { buildApp } from '@/shared/infrastructure/http/fastify-app'
import { PrismaUserRepository } from '@/modules/auth/infrastructure/repositories/prisma-user.repository'
import { PrismaRefreshTokenRepository } from '@/modules/auth/infrastructure/repositories/prisma-refresh-token.repository'
import { JwtService } from '@/modules/auth/infrastructure/services/jwt.service'
import { LoginUseCase } from '@/modules/auth/application/use-cases/login.use-case'
import { RefreshTokenUseCase } from '@/modules/auth/application/use-cases/refresh-token.use-case'
import { LogoutUseCase } from '@/modules/auth/application/use-cases/logout.use-case'
import { AlterarSenhaUseCase } from '@/modules/auth/application/use-cases/alterar-senha.use-case'
import { AuthController } from '@/modules/auth/infrastructure/http/auth.controller'
import { registerAuthRoutes } from '@/modules/auth/infrastructure/http/auth.routes'
import { Password } from '@/modules/auth/domain/value-objects/password.vo'

// specs/auth/spec-v2.md: PUT /auth/senha pelo app completo (com o controle de token) e banco real.
const SECRET = 'test-secret-at-least-32-chars-long!!'

async function montarApp() {
  const app = await buildApp({ jwtSecret: SECRET })
  const users = new PrismaUserRepository(prismaTest)
  const refresh = new PrismaRefreshTokenRepository(prismaTest)
  const jwt = new JwtService(SECRET)
  registerAuthRoutes(app, new AuthController(
    new LoginUseCase(users, refresh, jwt, 28800, 30),
    new RefreshTokenUseCase(users, refresh, jwt, 28800, 30),
    new LogoutUseCase(refresh),
    new AlterarSenhaUseCase(users, refresh, jwt, 28800, 30),
  ))
  await app.ready()
  return app
}

describe('Trocar minha senha — PUT /api/v1/auth/senha', () => {
  beforeEach(async () => {
    await truncateAll()
    await prismaTest.user.create({
      data: { nome: 'Caio', email: 'caio@beezpet.com', senhaHash: await Password.hash('senhaAntiga1'), papel: 'admin' },
    })
  })

  afterAll(() => prismaTest.$disconnect())

  async function entrar(app: Awaited<ReturnType<typeof montarApp>>, password = 'senhaAntiga1') {
    return app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'caio@beezpet.com', password } })
  }

  it('troca a senha, encerra as outras sessões e mantém a sessão atual', async () => {
    const app = await montarApp()
    const outroAparelho = (await entrar(app)).json().data
    const esteAparelho = (await entrar(app)).json().data

    const r = await app.inject({
      method: 'PUT', url: '/api/v1/auth/senha',
      headers: { authorization: `Bearer ${esteAparelho.token}` },
      payload: { senhaAtual: 'senhaAntiga1', novaSenha: 'senhaNova123' },
    })
    expect(r.statusCode).toBe(200)
    const novo = r.json().data
    expect(novo).toMatchObject({ expiresIn: 28800 })

    expect((await entrar(app, 'senhaAntiga1')).statusCode).toBe(401)
    expect((await entrar(app, 'senhaNova123')).statusCode).toBe(200)

    const refreshAntigo = await app.inject({ method: 'POST', url: '/api/v1/auth/refresh', payload: { refreshToken: outroAparelho.refreshToken } })
    expect(refreshAntigo.statusCode).toBe(401)
    const refreshNovo = await app.inject({ method: 'POST', url: '/api/v1/auth/refresh', payload: { refreshToken: novo.refreshToken } })
    expect(refreshNovo.statusCode).toBe(200)
  })

  it('senha atual errada retorna 400 SENHA_ATUAL_INCORRETA', async () => {
    const app = await montarApp()
    const { token } = (await entrar(app)).json().data
    const r = await app.inject({
      method: 'PUT', url: '/api/v1/auth/senha', headers: { authorization: `Bearer ${token}` },
      payload: { senhaAtual: 'errada999', novaSenha: 'senhaNova123' },
    })
    expect(r.statusCode).toBe(400)
    expect(r.json().error.code).toBe('SENHA_ATUAL_INCORRETA')
    expect((await entrar(app)).statusCode).toBe(200)
  })

  it.each([
    ['curta1', 'menos de 8 caracteres'],
    ['somenteletras', 'sem número'],
    ['12345678', 'sem letra'],
  ])('nova senha "%s" (%s) retorna 400 VALIDATION_ERROR', async (novaSenha) => {
    const app = await montarApp()
    const { token } = (await entrar(app)).json().data
    const r = await app.inject({
      method: 'PUT', url: '/api/v1/auth/senha', headers: { authorization: `Bearer ${token}` },
      payload: { senhaAtual: 'senhaAntiga1', novaSenha },
    })
    expect(r.statusCode).toBe(400)
    expect(r.json().error.code).toBe('VALIDATION_ERROR')
  })

  it('nova senha igual à atual retorna 400 SENHA_IGUAL', async () => {
    const app = await montarApp()
    const { token } = (await entrar(app)).json().data
    const r = await app.inject({
      method: 'PUT', url: '/api/v1/auth/senha', headers: { authorization: `Bearer ${token}` },
      payload: { senhaAtual: 'senhaAntiga1', novaSenha: 'senhaAntiga1' },
    })
    expect(r.statusCode).toBe(400)
    expect(r.json().error.code).toBe('SENHA_IGUAL')
  })

  it('sem token retorna 401', async () => {
    const app = await montarApp()
    const r = await app.inject({ method: 'PUT', url: '/api/v1/auth/senha', payload: { senhaAtual: 'senhaAntiga1', novaSenha: 'senhaNova123' } })
    expect(r.statusCode).toBe(401)
  })
})
