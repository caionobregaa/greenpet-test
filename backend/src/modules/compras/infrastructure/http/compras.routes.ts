import type { FastifyInstance } from 'fastify'
import type { PrismaClient } from '@prisma/client'
import { PrismaCompraRepository } from '../repositories/prisma-compra.repository.js'
import { CreateCompraUseCase } from '../../application/use-cases/create-compra.use-case.js'
import { GetCompraUseCase } from '../../application/use-cases/get-compra.use-case.js'
import { ListComprasUseCase } from '../../application/use-cases/list-compras.use-case.js'
import { UpdateCompraUseCase } from '../../application/use-cases/update-compra.use-case.js'
import { UpdateCompraStatusUseCase } from '../../application/use-cases/update-compra-status.use-case.js'
import { DeleteCompraUseCase } from '../../application/use-cases/delete-compra.use-case.js'
import {
  CreateCompraSchema,
  UpdateCompraSchema,
  UpdateCompraStatusSchema,
  ListComprasQuerySchema,
} from './compras.schema.js'
import { ValidationError } from '@/shared/errors/validation.error.js'
import type { Compra } from '../../domain/entities/compra.entity.js'
import type { Parcela } from '../../domain/parcelas.js'

const parcelaParaResposta = (p: Parcela) => ({ ...p, data: p.data.toISOString().slice(0, 10) })

function toResponse(c: Compra) {
  return {
    id: c.id,
    fornecedor: c.fornecedor,
    dataPedido: c.dataPedido,
    dataRecebimento: c.dataRecebimento,
    categoria: c.categoria,
    descricaoSimples: c.descricaoSimples,
    formaPag: c.formaPag ?? null,
    parcelas: c.parcelas,
    listaParcelas: c.listaParcelas.map(parcelaParaResposta),
    status: c.status,
    total: c.total,
    obs: c.obs,
    itens: c.itens.map((i) => ({ ...i, pesoKg: i.pesoKg ?? null })),
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  }
}

async function autoImportarEstoque(prisma: PrismaClient, compra: Compra) {
  if (compra.categoria !== 'Produtos Pets' || compra.itens.length === 0) return
  await Promise.all(
    compra.itens
      .filter((i) => i.produtoId)
      .map((i) =>
        prisma.estoqueItem.create({
          data: {
            id: crypto.randomUUID(),
            produtoId: i.produtoId!,
            quantidade: i.qtd,
            validade: null,
            lote: null,
            obs: `Importado da despesa`,
          },
        }),
      ),
  )
}

export function registerComprasRoutes(app: FastifyInstance, prisma: PrismaClient): void {
  const repo = new PrismaCompraRepository(prisma)
  const createUC = new CreateCompraUseCase(repo)
  const getUC = new GetCompraUseCase(repo)
  const listUC = new ListComprasUseCase(repo)
  const updateUC = new UpdateCompraUseCase(repo)
  const statusUC = new UpdateCompraStatusUseCase(repo)
  const deleteUC = new DeleteCompraUseCase(repo)

  app.get('/api/v1/compras', async (req, rep) => {
    const q = ListComprasQuerySchema.safeParse(req.query)
    if (!q.success) throw new ValidationError('VALIDATION_ERROR', q.error.issues[0].message)
    const result = await listUC.execute(q.data)
    const data = result.compras.map(({ compra, parcela }) => ({
      ...toResponse(compra),
      ...(parcela ? { parcela: parcelaParaResposta(parcela) } : {}),
    }))
    rep.send({ data, meta: { page: q.data.page, limit: q.data.limit, total: result.total, totalValor: result.totalValor } })
  })

  app.post('/api/v1/compras', async (req, rep) => {
    const body = CreateCompraSchema.safeParse(req.body)
    if (!body.success) throw new ValidationError('VALIDATION_ERROR', body.error.issues[0].message)
    const compra = await createUC.execute(body.data)
    rep.status(201).send({ data: toResponse(compra) })
  })

  app.post('/api/v1/compras/:id/importar-estoque', async (req, rep) => {
    const { id } = req.params as { id: string }
    const compra = await getUC.execute({ id })
    const itens = compra.itens.filter((i) => i.produtoId)
    if (itens.length === 0) {
      rep.send({ data: { importados: 0 } })
      return
    }
    await Promise.all(
      itens.map((i) =>
        prisma.estoqueItem.create({
          data: {
            id: crypto.randomUUID(),
            produtoId: i.produtoId!,
            quantidade: i.qtd,
            validade: null,
            lote: null,
            obs: `Importado da despesa`,
          },
        }),
      ),
    )
    rep.send({ data: { importados: itens.length } })
  })

  app.get('/api/v1/compras/:id', async (req, rep) => {
    const { id } = req.params as { id: string }
    const compra = await getUC.execute({ id })
    rep.send({ data: toResponse(compra) })
  })

  app.put('/api/v1/compras/:id', async (req, rep) => {
    const { id } = req.params as { id: string }
    const body = UpdateCompraSchema.safeParse(req.body)
    if (!body.success) throw new ValidationError('VALIDATION_ERROR', body.error.issues[0].message)
    const compra = await updateUC.execute({ id, ...body.data })
    rep.send({ data: toResponse(compra) })
  })

  app.patch('/api/v1/compras/:id/status', async (req, rep) => {
    const { id } = req.params as { id: string }
    const body = UpdateCompraStatusSchema.safeParse(req.body)
    if (!body.success) throw new ValidationError('VALIDATION_ERROR', body.error.issues[0].message)
    const compra = await statusUC.execute({ id, acao: body.data.acao })
    rep.send({ data: toResponse(compra) })
  })

  app.delete('/api/v1/compras/:id', async (req, rep) => {
    const { id } = req.params as { id: string }
    await deleteUC.execute({ id })
    rep.status(204).send()
  })
}
