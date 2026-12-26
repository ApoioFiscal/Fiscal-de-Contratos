import { Prisma, StatusTermoRenovacao } from "@prisma/client";
import { prisma } from "../../prisma/client";
import { CreateTermoRenovacaoInput } from "../../common/schemas";

const termoInclude = {
  contrato: {
    select: {
      id: true,
      numero: true,
      vigenciaFim: true,
      status: true,
    },
  },
  usuarioEmissor: { select: { id: true, nome: true } },
  usuarioLicitacao: { select: { id: true, nome: true } },
  setorSolicitante: { select: { id: true, nome: true, sigla: true } },
} as const;

export interface FiltroTermoRenovacao {
  status?: StatusTermoRenovacao;
  busca?: string;
  idSetor?: number;
  /** Restringe a termos do setor/usuário (visão do emissor). */
  escopo?: { idSetor?: number; idUsuario: number };
}

export class TermoRenovacaoRepository {
  async findContratoComSetores(id: number) {
    return prisma.contrato.findUnique({
      where: { id },
      select: {
        id: true,
        setores: { select: { idSetor: true } },
      },
    });
  }

  async create(
    data: CreateTermoRenovacaoInput & { idUsuarioEmissor: number; idSetorSolicitante: number | null },
  ) {
    return prisma.termoRenovacao.create({
      data: {
        idContrato: data.idContrato,
        idUsuarioEmissor: data.idUsuarioEmissor,
        idSetorSolicitante: data.idSetorSolicitante,
        tipo: data.tipo,
        justificativa: data.justificativa,
        novaVigenciaFim: data.novaVigenciaFim ?? null,
        percentualAcrescimo: data.percentualAcrescimo ?? null,
      },
      include: termoInclude,
    });
  }

  async findAll(filtro: FiltroTermoRenovacao = {}) {
    const where: Prisma.TermoRenovacaoWhereInput = {};

    if (filtro.status) {
      where.status = filtro.status;
    }

    if (filtro.idSetor) {
      where.idSetorSolicitante = filtro.idSetor;
    }

    if (filtro.escopo) {
      const or: Prisma.TermoRenovacaoWhereInput[] = [
        { idUsuarioEmissor: filtro.escopo.idUsuario },
      ];
      if (filtro.escopo.idSetor != null) {
        or.push({ idSetorSolicitante: filtro.escopo.idSetor });
      }
      where.OR = or;
    }

    if (filtro.busca) {
      const busca = filtro.busca.trim();
      const idNumero = Number(busca);
      const buscaOu: Prisma.TermoRenovacaoWhereInput[] = [
        { justificativa: { contains: busca, mode: "insensitive" } },
        { parecerLicitacao: { contains: busca, mode: "insensitive" } },
        { contrato: { numero: { contains: busca, mode: "insensitive" } } },
        { setorSolicitante: { nome: { contains: busca, mode: "insensitive" } } },
        { setorSolicitante: { sigla: { contains: busca, mode: "insensitive" } } },
        { usuarioEmissor: { nome: { contains: busca, mode: "insensitive" } } },
      ];
      if (Number.isInteger(idNumero) && idNumero > 0) {
        buscaOu.push({ id: idNumero });
      }
      where.AND = [...((where.AND as Prisma.TermoRenovacaoWhereInput[]) ?? []), { OR: buscaOu }];
    }

    return prisma.termoRenovacao.findMany({
      where,
      include: termoInclude,
      orderBy: { dataEmissao: "desc" },
    });
  }

  async findById(id: number) {
    return prisma.termoRenovacao.findUnique({
      where: { id },
      include: termoInclude,
    });
  }

  async update(id: number, data: Prisma.TermoRenovacaoUpdateInput) {
    return prisma.termoRenovacao.update({
      where: { id },
      data,
      include: termoInclude,
    });
  }
}