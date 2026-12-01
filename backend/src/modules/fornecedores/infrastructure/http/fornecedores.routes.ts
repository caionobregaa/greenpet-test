import type { FastifyInstance } from 'fastify'
import type { Fornecedor, PrismaClient } from '@prisma/client'
import type { ZodType } from 'zod'
import { PrismaFornecedorRepository } from '../repositories/prisma-fornecedor.repository.js'
import { CreateFornecedorSchema, ListFornecedoresQuerySchema, UpdateFornecedorSchema } from './fornecedores.schema.js'
import { ehDistribuidoraOficial } from '@/shared/domain/distribuidoras.js'
import { ValidationError } from '@/shared/errors/validation.error.js'

function validar<T>(schema: ZodType<T>, valor: unknown): T {
  const r = schema.safeParse(valor)
  if (!r.success) throw new ValidationError('VALIDATION_ERROR', r.error.issues[0].message)
  return r.data
}

/** A chave é interna; "oficial" diz à tela que o nome não pode mudar. */
function paraResposta<T extends Fornecedor>({ chave: _chave, ...f }: T) {
  return { ...f, oficial: ehDistribuidoraOficial(f.nome) }
}

// specs/fornecedores/spec-v1.md — rotas internas, com login (auth hook global).
export function registerFornecedoresRoutes(app: FastifyInstance, prisma: PrismaClient): void {
  const repo = new PrismaFornecedorRepository(prisma)

  app.get('/api/v1/fornecedores', async (req, rep) => {
    const filtro = validar(ListFornecedoresQuerySchema, req.query)
    rep.send({ data: (await repo.listar(filtro)).map(paraResposta) })
  })

  app.get('/api/v1/fornecedores/:id', async (req, rep) => {
    const { id } = req.params as { id: string }
    rep.send({ data: paraResposta(await repo.detalhar(id)) })
  })

  app.post('/api/v1/fornecedores', async (req, rep) => {
    const id = await repo.criar(validar(CreateFornecedorSchema, req.body))
    rep.status(201).send({ data: paraResposta(await repo.detalhar(id)) })
  })

  app.put('/api/v1/fornecedores/:id', async (req, rep) => {
    const { id } = req.params as { id: string }
    await repo.atualizar(id, validar(UpdateFornecedorSchema, req.body))
    rep.send({ data: paraResposta(await repo.detalhar(id)) })
  })

  app.delete('/api/v1/fornecedores/:id', async (req, rep) => {
    const { id } = req.params as { id: string }
    await repo.excluir(id)
    rep.status(204).send()
  })
}
