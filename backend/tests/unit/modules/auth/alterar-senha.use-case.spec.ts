import { describe, it, expect, beforeEach } from 'vitest'
import { AlterarSenhaUseCase } from '@/modules/auth/application/use-cases/alterar-senha.use-case'
import { LoginUseCase, type IJwtService } from '@/modules/auth/application/use-cases/login.use-case'
import { RefreshTokenUseCase } from '@/modules/auth/application/use-cases/refresh-token.use-case'
import { InMemoryUserRepository } from './fakes/in-memory-user.repository'
import { InMemoryRefreshTokenRepository } from './fakes/in-memory-refresh-token.repository'
import { User } from '@/modules/auth/domain/entities/user.entity'
import { Password } from '@/modules/auth/domain/value-objects/password.vo'

// specs/auth/spec-v2.md — trocar minha senha
const fakeJwt: IJwtService = { sign: () => 'fake.jwt.token' }

describe('AlterarSenhaUseCase', () => {
  let userRepo: InMemoryUserRepository
  let refreshRepo: InMemoryRefreshTokenRepository
  let useCase: AlterarSenhaUseCase
  let login: LoginUseCase
  let userId: string

  beforeEach(async () => {
    userRepo = new InMemoryUserRepository()
    refreshRepo = new InMemoryRefreshTokenRepository()
    useCase = new AlterarSenhaUseCase(userRepo, refreshRepo, fakeJwt, 28800, 30)
    login = new LoginUseCase(userRepo, refreshRepo, fakeJwt, 28800, 30)
    const user = User.create({ nome: 'Caio', email: 'caio@beezpet.com', senhaHash: await Password.hash('senhaAntiga1') })
    userId = user.id
    await userRepo.save(user)
  })

  it('com a senha atual certa, a senha muda e o login passa a aceitar só a nova', async () => {
    const r = await useCase.execute({ userId, senhaAtual: 'senhaAntiga1', novaSenha: 'senhaNova123' })
    expect(r).toMatchObject({ token: 'fake.jwt.token', expiresIn: 28800 })
    expect(r.refreshToken).toBeTruthy()

    await expect(login.execute({ email: 'caio@beezpet.com', password: 'senhaNova123' })).resolves.toBeTruthy()
    await expect(login.execute({ email: 'caio@beezpet.com', password: 'senhaAntiga1' })).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' })
  })

  it('a nova senha é gravada com bcrypt custo 12', async () => {
    await useCase.execute({ userId, senhaAtual: 'senhaAntiga1', novaSenha: 'senhaNova123' })
    const hash = (await userRepo.findById(userId))!.senhaHash
    expect(hash).toMatch(/^\$2[aby]\$12\$/)
  })

  it('senha atual errada lança SENHA_ATUAL_INCORRETA (400) e não muda nada', async () => {
    const antes = (await userRepo.findById(userId))!.senhaHash
    await expect(useCase.execute({ userId, senhaAtual: 'errada999', novaSenha: 'senhaNova123' }))
      .rejects.toMatchObject({ code: 'SENHA_ATUAL_INCORRETA', statusCode: 400 })
    expect((await userRepo.findById(userId))!.senhaHash).toBe(antes)
  })

  it('senha atual errada não conta para o bloqueio de login', async () => {
    for (let i = 0; i < 6; i++) {
      await expect(useCase.execute({ userId, senhaAtual: 'errada999', novaSenha: 'senhaNova123' })).rejects.toBeTruthy()
    }
    const user = (await userRepo.findById(userId))!
    expect(user.loginAttempts).toBe(0)
    expect(user.isLocked).toBe(false)
    await expect(login.execute({ email: 'caio@beezpet.com', password: 'senhaAntiga1' })).resolves.toBeTruthy()
  })

  it('nova senha igual à atual lança SENHA_IGUAL (400)', async () => {
    await expect(useCase.execute({ userId, senhaAtual: 'senhaAntiga1', novaSenha: 'senhaAntiga1' }))
      .rejects.toMatchObject({ code: 'SENHA_IGUAL', statusCode: 400 })
  })

  it('depois da troca, os refresh tokens antigos deixam de valer e o novo funciona', async () => {
    const sessaoAntiga = await login.execute({ email: 'caio@beezpet.com', password: 'senhaAntiga1' })
    const r = await useCase.execute({ userId, senhaAtual: 'senhaAntiga1', novaSenha: 'senhaNova123' })

    const refresh = new RefreshTokenUseCase(userRepo, refreshRepo, fakeJwt, 28800, 30)
    await expect(refresh.execute(sessaoAntiga.refreshToken)).rejects.toMatchObject({ statusCode: 401 })
    await expect(refresh.execute(r.refreshToken)).resolves.toMatchObject({ expiresIn: 28800 })
  })

  it('usuário do token que não existe mais lança 401', async () => {
    await expect(useCase.execute({ userId: 'inexistente', senhaAtual: 'senhaAntiga1', novaSenha: 'senhaNova123' }))
      .rejects.toMatchObject({ statusCode: 401 })
  })
})
