import { apiRequest } from "./api";
import type {
  AcaoTomada,
  StatusTermoRenovacao,
  TermoRenovacao,
  TipoRenovacao,
} from "@/types/domain";

export interface CriarTermoPayload {
  idContrato: number;
  tipo: TipoRenovacao;
  justificativa: string;
  novaVigenciaFim?: string;
  percentualAcrescimo?: number;
}

export interface AtualizarTermoPayload {
  status: StatusTermoRenovacao;
  parecerLicitacao?: string;
  acaoTomada?: AcaoTomada;
}

export interface ListarTermosParams {
  status?: StatusTermoRenovacao;
  busca?: string;
  idSetor?: number;
}

export async function listarTermos(params: ListarTermosParams = {}): Promise<TermoRenovacao[]> {
  const qs = new URLSearchParams();
  if (params.status) qs.set("status", params.status);
  if (params.busca?.trim()) qs.set("busca", params.busca.trim());
  if (params.idSetor) qs.set("idSetor", String(params.idSetor));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<TermoRenovacao[]>(`/renovacoes${suffix}`);
}

export async function detalharTermo(id: number): Promise<TermoRenovacao> {
  return apiRequest<TermoRenovacao>(`/renovacoes/${id}`);
}

export async function emitirTermo(payload: CriarTermoPayload): Promise<TermoRenovacao> {
  return apiRequest<TermoRenovacao>("/renovacoes", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function atualizarTermo(
  id: number,
  payload: AtualizarTermoPayload
): Promise<TermoRenovacao> {
  return apiRequest<TermoRenovacao>(`/renovacoes/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export interface EditarTermoPayload {
  tipo: TipoRenovacao;
  justificativa: string;
  novaVigenciaFim?: string;
  percentualAcrescimo?: number;
}

export async function editarTermo(id: number, payload: EditarTermoPayload): Promise<TermoRenovacao> {
  return apiRequest<TermoRenovacao>(`/renovacoes/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}