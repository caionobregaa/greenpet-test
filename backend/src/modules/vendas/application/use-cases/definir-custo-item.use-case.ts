import type { IVendaRepository } from '../../domain/repositories/venda.repository.interface.js'
import type { Venda } from '../../domain/entities/venda.entity.js'
import { NotFoundError } from '@/shared/errors/not-found.error.js'

/**
 * Custo do produto só neste pedido (specs/vendas/spec-v8.md). O custo da aba Produtos não muda;
 * custoUnitario null volta o item ao custo do produto.
 */
export class DefinirCustoItemUseCase {
  constructor(private readonly vendaRepo: IVendaRepository) {}

  async execute(input: { vendaId: string; itemId: string; custoUnitario: number | null }): Promise<Venda> {
    const venda = await this.vendaRepo.findById(input.vendaId)
    if (!venda) throw new NotFoundError('NOT_FOUND', 'Venda não encontrada')
    if (!venda.definirCustoItem(input.itemId, input.custoUnitario)) {
      throw new NotFoundError('NOT_FOUND', 'Item não encontrado nesta venda')
    }
    await this.vendaRepo.save(venda)
    return venda
  }
}
