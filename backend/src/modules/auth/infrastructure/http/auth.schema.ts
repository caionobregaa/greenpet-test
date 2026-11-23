import { z } from 'zod'

export const LoginBodySchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

export const RefreshBodySchema = z.object({
  refreshToken: z.string().guid(),
})

// specs/auth/spec-v2.md + rules.md: mínimo 8 caracteres, com ao menos 1 letra e 1 número.
export const AlterarSenhaBodySchema = z.object({
  senhaAtual: z.string().min(1, 'Informe a senha atual'),
  novaSenha: z
    .string()
    .min(8, 'A nova senha precisa ter no mínimo 8 caracteres')
    .regex(/[a-zA-Z]/, 'A nova senha precisa ter pelo menos 1 letra')
    .regex(/\d/, 'A nova senha precisa ter pelo menos 1 número'),
})

export type LoginBody = z.infer<typeof LoginBodySchema>
export type RefreshBody = z.infer<typeof RefreshBodySchema>
