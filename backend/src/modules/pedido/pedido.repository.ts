import { Prisma, StatusPedido, TipoHistoricoPedido, TipoMovimentacao } from "@prisma/client";
import { prisma } from "../../prisma/client";
import { CreatePedidoInput, AtualizarStatusPedidoInput } from "../../common/schemas";
import { NotFoundError } from "../../common/errors";

export interface PedidoItemEntrada {
  idContratoItem: number;
  quantidade: number;
  valorUnitario: number;
}

type CriarPedidoData = Omit<CreatePedidoInput, "itens"> & {
  idUsuarioCriador: number;
  idSetorCriador: number;
};

const pedidoInclude = {
  itens: {
    include: {
      itemContrato: {
        select: {
          id: true,
          descricao: true,
          unidade: true,
          quantidade: true,
          valorUnitario: true,
        },
      },
    },
  },
  contrato: {
    select: {
      id: true,
      numero: true,
      numeroProcesso: true,
      objeto: true,
      valorTotal: true,
      vigenciaFim: true,
      partes: {
        where: { papel: "CONTRATADO" as const },
        take: 1,
        select: { nome: true, documento: true },
      },
    },
  },
  setor: {
    select: { id: true, nome: true, sigla: true },
  },
  usuario: {
    select: { id: true, nome: true },
  },
  notasFiscais: {
    select: {
      id: true,
      idUsuarioFiscal: true,
      numeroNota: true,
      dataEmissao: true,
      dataEntrada: true,
      usuarioFiscal: { select: { id: true, nome: true } },
      itens: {
        select: { idContratoItem: true, quantidade: true, marcaConferida: true },
      },
    },
    orderBy: { dataEntrada: "desc" as const },
  },
  historico: {
    include: { usuario: { select: { id: true, nome: true } } },
    orderBy: { data: "asc" as const },
  },
};

export class PedidoRepository {
  async findContratoComSetoresEItens(id: number) {
    return prisma.contrato.findUnique({
      where: { id },
      include: {
        setores: { select: { idSetor: true } },
        itens: {
          select: {
            id: true,
            descricao: true,
            unidade: true,
            quantidade: true,
            valorUnitario: true,
            consumido: true,
          },
        },
      },
    });
  }

  async somarComprometido(idContratoItem: number): Promise<number> {
    const itens = await prisma.pedidoItem.findMany({
      where: {
        idContratoItem,
        pedido: {
          status: {
            in: [
              StatusPedido.PENDENTE,
              StatusPedido.CONFIRMADO,
              StatusPedido.EFETUADO,
              StatusPedido.ENTREGUE,
            ],
          },
        },
      },
      select: { quantidade: true },
    });

    return itens.reduce((sum, item) => sum + item.quantidade, 0);
  }

  async countPedidos(): Promise<number> {
    return prisma.pedido.count();
  }

  async countOrdensPorSetor(idSetor: number): Promise<number> {
    return prisma.pedido.count({
      where: { idSetorCriador: idSetor, numeroOrdem: { not: null } },
    });
  }

  async create(data: CriarPedidoData, itens: PedidoItemEntrada[], numeroPedido: string) {
    const valorTotal = itens.reduce((sum, item) => sum + item.valorUnitario * item.quantidade, 0);

    return prisma.pedido.create({
      data: {
        numeroPedido,
        idUsuarioCriador: data.idUsuarioCriador,
        idSetorCriador: data.idSetorCriador,
        idContrato: data.idContrato,
        dataPrevistaEntrega: data.dataPrevistaEntrega,
        observacao: data.observacao ?? null,
        itens: {
          create: itens.map((item) => ({
            idContratoItem: item.idContratoItem,
            quantidade: item.quantidade,
            valorUnitario: item.valorUnitario,
            valorTotal: item.valorUnitario * item.quantidade,
          })),
        },
        historico: {
          create: {
            tipo: TipoHistoricoPedido.CRIACAO,
            idUsuario: data.idUsuarioCriador,
            mensagem: `Pedido criado pela ${data.idSetorCriador ? "secretaria solicitante" : "secretaria"}`,
          },
        },
      },
      include: pedidoInclude,
    });
  }

  async findById(id: number) {
    return prisma.pedido.findUnique({
      where: { id },
      include: pedidoInclude,
    });
  }

  async findAll() {
    return prisma.pedido.findMany({
      include: pedidoInclude,
      orderBy: { dataPedido: "desc" },
    });
  }

  async findBySetor(idSetor: number) {
    return prisma.pedido.findMany({
      where: { idSetorCriador: idSetor },
      include: pedidoInclude,
      orderBy: { dataPedido: "desc" },
    });
  }

  async updateStatus(
    id: number,
    status: StatusPedido,
    input: AtualizarStatusPedidoInput,
    idUsuario: number,
    arquivoTermo?: { filename: string; conteudo: Buffer }
  ) {
    return prisma.$transaction(async (tx) => {
      const pedido = await tx.pedido.findUnique({
        where: { id },
        include: {
          itens: { select: { idContratoItem: true, quantidade: true } },
          notasFiscais: {
            select: {
              itens: { select: { idContratoItem: true, quantidade: true } },
            },
            orderBy: { dataEntrada: "desc" },
            take: 1,
          },
        },
      });

      if (!pedido) {
        throw new NotFoundError("Pedido");
      }

      const data: Prisma.PedidoUncheckedUpdateInput = { status };

      if (status === StatusPedido.CONFIRMADO) {
        data.numeroOrdem = input.numeroOrdem ?? null;
        data.dataOrdem = new Date();
      }

      if (status === StatusPedido.CONCLUIDO && arquivoTermo) {
        data.arquivoTermo = arquivoTermo.filename;
        data.dataGeracaoTermo = new Date();
      }

      if (input.observacao) {
        data.observacao = input.observacao;
      }

      const atualizado = await tx.pedido.update({ where: { id }, data });

      if (status === StatusPedido.CONCLUIDO && arquivoTermo) {
        await tx.pedidoTermo.upsert({
          where: { idPedido: id },
          create: {
            idPedido: id,
            filename: arquivoTermo.filename,
            // Prisma 7 tipa `Bytes` como `Uint8Array<ArrayBuffer>`; o Buffer do
            // Node carrega `ArrayBufferLike`, então copiamos para um Uint8Array.
            conteudo: new Uint8Array(arquivoTermo.conteudo),
          },
          update: {
            filename: arquivoTermo.filename,
            conteudo: new Uint8Array(arquivoTermo.conteudo),
          },
        });
      }

      await tx.pedidoHistorico.create({
        data: {
          idPedido: id,
          tipo: TipoHistoricoPedido.STATUS,
          status,
          idUsuario,
          mensagem:
            status === StatusPedido.CONFIRMADO
              ? `Compra registrada (ordem ${input.numeroOrdem ?? "—"})`
              : undefined,
        },
      });

      if (input.aviso) {
        await tx.pedidoHistorico.create({
          data: {
            idPedido: id,
            tipo: TipoHistoricoPedido.AVISO,
            idUsuario,
            mensagem: input.aviso,
          },
        });
      }

      if (status === StatusPedido.CONCLUIDO) {
        // Baixa pelo que foi efetivamente conferido na nota fiscal; sem nota,
        // usa a quantidade pedida.
        const itensConferidos = pedido.notasFiscais[0]?.itens ?? [];

        for (const item of pedido.itens) {
          const conferido = itensConferidos.find((n) => n.idContratoItem === item.idContratoItem);
          const quantidade = conferido?.quantidade ?? item.quantidade;

          await tx.contratoItem.update({
            where: { id: item.idContratoItem },
            data: { consumido: { increment: quantidade } },
          });

          await tx.movimentacaoEstoque.create({
            data: {
              tipo: TipoMovimentacao.BAIXA,
              idContratoItem: item.idContratoItem,
              idPedido: id,
              quantidade,
              observacao: "Baixa automática na conclusão do pedido",
            },
          });
        }
      }

      return atualizado;
    }).then(() => this.findById(id));
  }

  async findTermo(idPedido: number) {
    return prisma.pedidoTermo.findUnique({ where: { idPedido } });
  }

  async registrarAviso(id: number, idUsuario: number, mensagem: string) {
    await prisma.pedidoHistorico.create({
      data: {
        idPedido: id,
        tipo: TipoHistoricoPedido.AVISO,
        idUsuario,
        mensagem,
      },
    });

    return this.findById(id);
  }
}