import type { CompraListada, ICompraRepository } from '../../domain/repositories/compra.repository.interface.js'

export class ListComprasUseCase {
  constructor(private readonly repo: ICompraRepository) {}

  async execute(params: {
    status?: string
    categoria?: string
    fornecedor?: string
    mes?: string
    page?: number
    limit?: number
  }): Promise<{ compras: CompraListada[]; total: number; totalValor: number }> {
    return this.repo.findMany({
      status: params.status,
      categoria: params.categoria,
      fornecedor: params.fornecedor,
      mes: params.mes,
      page: params.page ?? 1,
      limit: params.limit ?? 20,
    })
  }
}
