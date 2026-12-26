import { StatusTermoRenovacao } from "@prisma/client";
import { TermoRenovacaoRepository } from "./renovacao.repository";
import {
  AtualizarTermoRenovacaoInput,
  CreateTermoRenovacaoInput,
  EditarTermoRenovacaoInput,
  TermoRenovacaoQuery,
} from "../../common/schemas";
import { ForbiddenError, NotFoundError, ValidationError } from "../../common/errors";
import { PerfilAcesso } from "../../common/perfil";

export interface UsuarioTermo {
  id: number;
  idSetor?: number;
  isAdmin?: boolean;
  perfil?: PerfilAcesso;
}

export class TermoRenovacaoService {
  constructor(private repository: TermoRenovacaoRepository) {}

  private podeAcessar(
    user: UsuarioTermo,
    termo: { idUsuarioEmissor: number; idSetorSolicitante: number | null },
  ): boolean {
    if (user.perfil === "licitacoes") return true;
    if (termo.idUsuarioEmissor === user.id) return true;
    if (user.idSetor != null && termo.idSetorSolicitante === user.idSetor) return true;
    return false;
  }

  async emitir(user: UsuarioTermo, input: CreateTermoRenovacaoInput) {
    const contrato = await this.repository.findContratoComSetores(input.idContrato);

    if (!contrato) {
      throw new NotFoundError("Contrato");
    }

    const eBeneficiaria = contrato.setores.some((s) => s.idSetor === user.idSetor);
    if (!eBeneficiaria) {
      throw new ForbiddenError("Seu setor não é beneficiário deste contrato");
    }

    return this.repository.create({
      idContrato: input.idContrato,
      idUsuarioEmissor: user.id,
      idSetorSolicitante: user.idSetor ?? null,
      tipo: input.tipo,
      justificativa: input.justificativa,
      novaVigenciaFim: input.novaVigenciaFim,
      percentualAcrescimo: input.percentualAcrescimo,
    });
  }

  async listar(user: UsuarioTermo, query: TermoRenovacaoQuery = {}) {
    if (user.perfil === "licitacoes") {
      return this.repository.findAll({
        status: query.status,
        busca: query.busca,
        idSetor: query.idSetor,
      });
    }

    return this.repository.findAll({
      status: query.status,
      busca: query.busca,
      escopo: { idSetor: user.idSetor, idUsuario: user.id },
    });
  }

  async detalhe(user: UsuarioTermo, id: number) {
    const termo = await this.repository.findById(id);

    if (!termo) {
      throw new NotFoundError("Termo de renovação");
    }

    if (!this.podeAcessar(user, termo)) {
      throw new ForbiddenError("Você não tem acesso a este termo de renovação");
    }

    return termo;
  }

  async editarSolicitacao(user: UsuarioTermo, id: number, input: EditarTermoRenovacaoInput) {
    const termo = await this.repository.findById(id);

    if (!termo) {
      throw new NotFoundError("Termo de renovação");
    }

    const mesmoSetor =
      termo.idSetorSolicitante != null && termo.idSetorSolicitante === user.idSetor;
    const mesmoEmissor = termo.idUsuarioEmissor === user.id;
    if (!mesmoSetor && !mesmoEmissor) {
      throw new ForbiddenError("Você não pode editar esta solicitação");
    }

    if (termo.status !== StatusTermoRenovacao.EMITIDO) {
      throw new ValidationError("Só é possível editar termos com status EMITIDO");
    }

    return this.repository.update(id, {
      tipo: input.tipo,
      justificativa: input.justificativa,
      novaVigenciaFim: input.novaVigenciaFim ?? null,
      percentualAcrescimo: input.percentualAcrescimo ?? null,
    });
  }

  async alterarStatus(user: UsuarioTermo, id: number, input: AtualizarTermoRenovacaoInput) {
    const termo = await this.repository.findById(id);

    if (!termo) {
      throw new NotFoundError("Termo de renovação");
    }

    if (input.status === StatusTermoRenovacao.RESOLVIDO && !input.acaoTomada) {
      throw new ValidationError("Informe a ação tomada pela Secretaria de Licitações");
    }

    const data = {
      status: input.status,
      parecerLicitacao: input.parecerLicitacao ?? undefined,
      acaoTomada: input.acaoTomada ?? undefined,
    };

    if (input.status === StatusTermoRenovacao.RESOLVIDO || input.status === StatusTermoRenovacao.ARQUIVADO) {
      (data as Record<string, unknown>).idUsuarioLicitacao = user.id;
      (data as Record<string, unknown>).dataResolucao = new Date();
    }

    return this.repository.update(id, data);
  }
}