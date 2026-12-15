import { StatusTermoRenovacao } from "@prisma/client";
import { TermoRenovacaoRepository } from "./renovacao.repository";
import {
  AtualizarTermoRenovacaoInput,
  CreateTermoRenovacaoInput,
  EditarTermoRenovacaoInput,
} from "../../common/schemas";
import { ForbiddenError, NotFoundError, ValidationError } from "../../common/errors";

export interface UsuarioTermo {
  id: number;
  idSetor?: number;
  isAdmin?: boolean;
}

export class TermoRenovacaoService {
  constructor(private repository: TermoRenovacaoRepository) {}

  async emitir(user: UsuarioTermo, input: CreateTermoRenovacaoInput) {
    const contrato = await this.repository.findContratoComSetores(input.idContrato);

    if (!contrato) {
      throw new NotFoundError("Contrato");
    }

    const eBeneficiaria = contrato.setores.some((s) => s.idSetor === user.idSetor);
    if (!user.isAdmin && !eBeneficiaria) {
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

  async listar(status?: StatusTermoRenovacao) {
    return this.repository.findAll(status);
  }

  async detalhe(id: number) {
    const termo = await this.repository.findById(id);

    if (!termo) {
      throw new NotFoundError("Termo de renovação");
    }

    return termo;
  }

  async editarSolicitacao(user: UsuarioTermo, id: number, input: EditarTermoRenovacaoInput) {
    const termo = await this.repository.findById(id);

    if (!termo) {
      throw new NotFoundError("Termo de renova??o");
    }

    if (termo.status !== StatusTermoRenovacao.EMITIDO) {
      throw new ValidationError("S? ? poss?vel editar termos com status EMITIDO");
    }

    const mesmoSetor = termo.idSetorSolicitante != null && termo.idSetorSolicitante === user.idSetor;
    const mesmoEmissor = termo.idUsuarioEmissor === user.id;
    if (!user.isAdmin && !mesmoSetor && !mesmoEmissor) {
      throw new ForbiddenError("Voc? n?o pode editar esta solicita??o");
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