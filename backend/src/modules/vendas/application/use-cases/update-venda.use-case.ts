import type { IVendaRepository } from '../../domain/repositories/venda.repository.interface.js'
import { Venda, type VendaItemData, type VendaItemReadOnly } from '../../domain/entities/venda.entity.js'
import { NotFoundError } from '@/shared/errors/not-found.error.js'

export interface UpdateVendaInput {
  id: string
  animalId?: string
  data?: Date
  formaPag?: string
  taxaCartao?: number
  taxaEntrega?: number
  desconto?: number
  obs?: string
  itens?: VendaItemData[]
}

/**
 * A tela de edição reenvia os itens sem o custo do pedido. Cada item que continua na venda
 * (mesmo produto ou, se avulso, mesmo nome) mantém o custo próprio que tinha (specs/vendas/spec-v8.md).
 */
export function manterCustoDoPedido(novos: VendaItemData[], antigos: VendaItemReadOnly[]): VendaItemData[] {
  const disponiveis = antigos.filter((i) => i.custoUnitario !== undefined)
  return novos.map((item) => {
    if (item.custoUnitario !== undefined) return item
    const idx = disponiveis.findIndex((a) =>
      item.id ? a.id === item.id : item.produtoId ? a.produtoId === item.produtoId : !a.produtoId && a.nome === item.nome,
    )
    if (idx < 0) return item
    const [antigo] = disponiveis.splice(idx, 1)
    return { ...item, custoUnitario: antigo.custoUnitario }
  })
}

export class UpdateVendaUseCase {
  constructor(private readonly vendaRepo: IVendaRepository) {}

  async execute(input: UpdateVendaInput): Promise<Venda> {
    const existing = await this.vendaRepo.findById(input.id)
    if (!existing) throw new NotFoundError('NOT_FOUND', 'Venda não encontrada')

    const updated = Venda.create({
      id: existing.id,
      clienteId: existing.clienteId,
      animalId: input.animalId !== undefined ? input.animalId : existing.animalId,
      data: input.data ?? existing.data,
      formaPag: input.formaPag ?? existing.formaPag,
      taxaCartao: input.taxaCartao ?? existing.taxaCartao,
      taxaEntrega: input.taxaEntrega ?? existing.taxaEntrega,
      desconto: input.desconto ?? existing.desconto,
      obs: input.obs !== undefined ? input.obs : existing.obs,
      itens: input.itens ? manterCustoDoPedido(input.itens, existing.itens) : existing.itens,
      // O que já foi pago não muda ao editar (specs/vendas/spec-v6.md)
      valorRecebido: existing.valorRecebidoInformado,
      pagamentos: existing.pagamentos,
    })

    await this.vendaRepo.save(updated)
    return updated
  }
}
