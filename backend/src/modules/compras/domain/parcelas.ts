import { ValidationError } from '@/shared/errors/validation.error.js'

// specs/compras/spec-v4.md — parcelamento no cartão de crédito.

export const CARTAO_CREDITO = 'Cartão Crédito'
export const MAX_PARCELAS = 24

export interface Parcela {
  numero: number
  data: Date
  valor: number
}

const emCentavos = (valor: number) => Math.round(valor * 100)

export function validarParcelamento(parcelas: number, formaPag: string | undefined, total: number): void {
  if (!Number.isInteger(parcelas) || parcelas < 1 || parcelas > MAX_PARCELAS) {
    throw new ValidationError('VALIDATION_ERROR', `Informe de 1 a ${MAX_PARCELAS} parcelas`)
  }
  if (parcelas === 1) return
  if (formaPag !== CARTAO_CREDITO) {
    throw new ValidationError('VALIDATION_ERROR', 'Só é possível parcelar no Cartão Crédito')
  }
  if (emCentavos(total) < parcelas) {
    throw new ValidationError('VALIDATION_ERROR', 'O total é baixo demais para essa quantidade de parcelas')
  }
}

/** Mesmo dia `n` meses depois (em UTC); se o mês não tiver esse dia, o último dia dele. */
function somarMeses(data: Date, n: number): Date {
  const ano = data.getUTCFullYear()
  const mes = data.getUTCMonth() + n
  const ultimoDia = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate()
  const resultado = new Date(data)
  resultado.setUTCFullYear(ano, mes, Math.min(data.getUTCDate(), ultimoDia))
  return resultado
}

/** A 1ª na data da compra e uma por mês; os centavos que sobram ficam na 1ª. */
export function calcularParcelas(total: number, dataCompra: Date, quantidade: number): Parcela[] {
  const centavos = emCentavos(total)
  const base = Math.floor(centavos / quantidade)
  const primeira = centavos - base * (quantidade - 1)
  return Array.from({ length: quantidade }, (_, i) => ({
    numero: i + 1,
    data: somarMeses(dataCompra, i),
    valor: (i === 0 ? primeira : base) / 100,
  }))
}
