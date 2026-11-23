import type { IUserRepository } from '../../domain/repositories/user.repository.interface.js'
import type { IRefreshTokenRepository } from '../../domain/repositories/refresh-token.repository.interface.js'
import type { IJwtService } from './login.use-case.js'
import type { RefreshTokenOutput } from './refresh-token.use-case.js'
import { Password } from '../../domain/value-objects/password.vo.js'
import { ValidationError } from '@/shared/errors/validation.error.js'
import { UnauthorizedError } from '@/shared/errors/unauthorized.error.js'

export interface AlterarSenhaInput {
  userId: string
  senhaAtual: string
  novaSenha: string
}

// specs/auth/spec-v2.md: o usuário troca a própria senha; as outras sessões são encerradas
// e a sessão atual recebe um par de tokens novo.
export class AlterarSenhaUseCase {
  constructor(
    private readonly userRepo: IUserRepository,
    private readonly refreshRepo: IRefreshTokenRepository,
    private readonly jwtService: IJwtService,
    private readonly jwtExpiresIn: number,
    private readonly refreshExpiresInDays: number,
  ) {}

  async execute(input: AlterarSenhaInput): Promise<RefreshTokenOutput> {
    const user = await this.userRepo.findById(input.userId)
    if (!user) {
      throw new UnauthorizedError('TOKEN_INVALID', 'Sessão inválida')
    }

    // Senha atual errada responde 400 e não conta para o bloqueio de login.
    const atual = Password.fromHash(user.senhaHash)
    if (!(await atual.compare(input.senhaAtual))) {
      throw new ValidationError('SENHA_ATUAL_INCORRETA', 'A senha atual está incorreta')
    }
    if (await atual.compare(input.novaSenha)) {
      throw new ValidationError('SENHA_IGUAL', 'A nova senha precisa ser diferente da atual')
    }

    user.alterarSenha(await Password.hash(input.novaSenha, 12))
    await this.userRepo.save(user)

    await this.refreshRepo.deleteByUserId(user.id)

    const token = this.jwtService.sign(
      { sub: user.id, email: user.email, papel: user.papel },
      this.jwtExpiresIn,
    )
    const refreshToken = crypto.randomUUID()
    const expiresAt = new Date()
    expiresAt.setDate(expiresAt.getDate() + this.refreshExpiresInDays)
    await this.refreshRepo.create({ token: refreshToken, userId: user.id, expiresAt })

    return { token, refreshToken, expiresIn: this.jwtExpiresIn }
  }
}
