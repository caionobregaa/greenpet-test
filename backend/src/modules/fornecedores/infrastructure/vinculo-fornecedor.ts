import type { Prisma } from '@prisma/client'
import { chaveFornecedor, nomeDeFornecedorValido, normalizarDistribuidora } from '@/shared/domain/distribuidoras.js'

/**
 * Nome do cadastro equivalente ao fornecedor informado; cria o cadastro se não houver
 * (specs/fornecedores/rules.md). Roda na mesma transação que grava o produto ou a despesa:
 * o FOR SHARE impede que o cadastro seja renomeado ou excluído no meio da gravação.
 */
export async function garantirFornecedor(tx: Prisma.TransactionClient, nome: string): Promise<string> {
  if (!nomeDeFornecedorValido(nome)) return nome
  const chave = chaveFornecedor(nome)
  const buscar = () => tx.$queryRaw<Array<{ nome: string }>>`
    SELECT nome FROM fornecedores WHERE chave = ${chave} FOR SHARE`

  let cadastro = (await buscar())[0]
  // Outra gravação pode criar ou excluir o mesmo cadastro entre um comando e outro.
  for (let tentativa = 0; !cadastro && tentativa < 3; tentativa++) {
    await tx.fornecedor.createMany({
      data: [{ nome: normalizarDistribuidora(nome).trim(), chave }],
      skipDuplicates: true,
    })
    cadastro = (await buscar())[0]
  }
  if (!cadastro) throw new Error(`Não foi possível vincular o fornecedor "${nome}"`)
  return cadastro.nome
}
