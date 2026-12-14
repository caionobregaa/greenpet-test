// Preferência de entrega do pedido (specs/site/spec-v7.md). Datas sempre no horário de Manaus.

export const OPCOES_DIA = ["Hoje", "Amanhã", "Outro dia"];
export const OPCOES_PERIODO = ["Manhã", "Tarde"];
export const DIAS_OUTRO_DIA = { de: 2, ate: 30 } as const;

const OFFSET_MANAUS_MS = -4 * 60 * 60 * 1000;
const SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

export interface PreferenciaEntrega {
  entregaDia: string;
  entregaPeriodo: string;
  /** AAAA-MM-DD, só para "Outro dia". */
  entregaData: string;
}

export type ErrosEntrega = Partial<Record<keyof PreferenciaEntrega, string>>;

/** Data (AAAA-MM-DD) e hora de agora em Manaus, independente do fuso do aparelho. */
export function agoraEmManaus(agora: Date = new Date()): { data: string; hora: number } {
  const local = new Date(agora.getTime() + OFFSET_MANAUS_MS);
  return { data: local.toISOString().slice(0, 10), hora: local.getUTCHours() };
}

export function somarDias(data: string, dias: number): string {
  const d = new Date(`${data}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Datas permitidas em "Outro dia": de depois de amanhã até 30 dias à frente. */
export function intervaloOutroDia(agora: Date = new Date()): { min: string; max: string } {
  const hoje = agoraEmManaus(agora).data;
  return { min: somarDias(hoje, DIAS_OUTRO_DIA.de), max: somarDias(hoje, DIAS_OUTRO_DIA.ate) };
}

/** Depois do meio-dia em Manaus, não dá para entregar hoje de manhã. */
export function manhaIndisponivel(dia: string, agora: Date = new Date()): boolean {
  return dia === "Hoje" && agoraEmManaus(agora).hora >= 12;
}

/** 2026-12-15 → "15/12". */
export function diaMes(data: string): string {
  const [, m, d] = data.split("-");
  return `${d}/${m}`;
}

export function validarEntrega(p: PreferenciaEntrega, agora: Date = new Date()): ErrosEntrega {
  const erros: ErrosEntrega = {};
  if (!OPCOES_DIA.includes(p.entregaDia)) erros.entregaDia = "Escolha o dia da entrega";
  if (!OPCOES_PERIODO.includes(p.entregaPeriodo) || (p.entregaPeriodo === "Manhã" && manhaIndisponivel(p.entregaDia, agora))) {
    erros.entregaPeriodo = "Escolha o período";
  }
  if (p.entregaDia === "Outro dia") {
    const { min, max } = intervaloOutroDia(agora);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.entregaData)) erros.entregaData = "Escolha a data";
    else if (p.entregaData < min || p.entregaData > max) erros.entregaData = `Escolha uma data entre ${diaMes(min)} e ${diaMes(max)}`;
  }
  return erros;
}

/** Linha da mensagem: "Amanhã, terça 15/12, à tarde" ou "sexta 18/12, de manhã". */
export function descreverEntrega(p: PreferenciaEntrega, agora: Date = new Date()): string {
  const hoje = agoraEmManaus(agora).data;
  const data = p.entregaDia === "Hoje" ? hoje : p.entregaDia === "Amanhã" ? somarDias(hoje, 1) : p.entregaData;
  const semana = SEMANA[new Date(`${data}T00:00:00Z`).getUTCDay()];
  const periodo = p.entregaPeriodo === "Manhã" ? "de manhã" : "à tarde";
  const quando = `${semana} ${diaMes(data)}, ${periodo}`;
  return p.entregaDia === "Outro dia" ? quando : `${p.entregaDia}, ${quando}`;
}
