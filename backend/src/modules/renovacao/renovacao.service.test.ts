import assert from "node:assert/strict";
import test from "node:test";
import { TermoRenovacaoService, UsuarioTermo } from "./renovacao.service";
import { TermoRenovacaoRepository } from "./renovacao.repository";
import { ForbiddenError, NotFoundError, ValidationError } from "../../common/errors";

type TermoFake = {
  id: number;
  idUsuarioEmissor: number;
  idSetorSolicitante: number | null;
  status: "EMITIDO" | "EM_ANALISE" | "RESOLVIDO" | "ARQUIVADO";
};

function criarService(opcoes: {
  contrato?: { id: number; setores: { idSetor: number }[] } | null;
  termo?: TermoFake | null;
} = {}) {
  const chamadas = {
    findAll: [] as any[],
    create: [] as any[],
    update: [] as any[],
  };

  const repository = {
    async findContratoComSetores() {
      return opcoes.contrato === undefined
        ? { id: 1, setores: [{ idSetor: 10 }] }
        : opcoes.contrato;
    },
    async findAll(filtro: any) {
      chamadas.findAll.push(filtro);
      return [];
    },
    async findById() {
      return opcoes.termo === undefined
        ? ({ id: 1, idUsuarioEmissor: 99, idSetorSolicitante: 10, status: "EMITIDO" } as TermoFake)
        : opcoes.termo;
    },
    async create(data: any) {
      chamadas.create.push(data);
      return { id: 1, ...data };
    },
    async update(id: number, data: any) {
      chamadas.update.push({ id, data });
      return { id, ...data };
    },
  };

  const service = new TermoRenovacaoService(repository as unknown as TermoRenovacaoRepository);
  return { service, chamadas };
}

const licitacao: UsuarioTermo = { id: 1, idSetor: 2, perfil: "licitacoes" };
const secretariaSaude: UsuarioTermo = { id: 5, idSetor: 10, perfil: "secretaria" };
const gabinete: UsuarioTermo = { id: 7, idSetor: 1, perfil: "gabinete", isAdmin: true };
const outraSecretaria: UsuarioTermo = { id: 8, idSetor: 20, perfil: "secretaria" };

test("emitir: bloqueia quando o setor não é beneficiário do contrato (sem bypass de admin)", async () => {
  const { service, chamadas } = criarService({
    contrato: { id: 1, setores: [{ idSetor: 10 }] }, // só Saúde
  });

  await assert.rejects(
    () =>
      service.emitir(gabinete, {
        idContrato: 1,
        tipo: "VIGENCIA",
        justificativa: "Precisamos prorrogar o contrato.",
        novaVigenciaFim: new Date("2027-01-01"),
      } as any),
    ForbiddenError,
  );
  assert.deepEqual(chamadas.create, []);
});

test("emitir: permite quando o setor é beneficiário do contrato", async () => {
  const { service, chamadas } = criarService({
    contrato: { id: 1, setores: [{ idSetor: 10 }] },
  });

  await service.emitir(secretariaSaude, {
    idContrato: 1,
    tipo: "VIGENCIA",
    justificativa: "Precisamos prorrogar o contrato.",
    novaVigenciaFim: new Date("2027-01-01"),
  } as any);

  assert.equal(chamadas.create.length, 1);
  assert.equal(chamadas.create[0].idUsuarioEmissor, 5);
  assert.equal(chamadas.create[0].idSetorSolicitante, 10);
});

test("listar: licitação vê a fila geral (sem escopo por setor)", async () => {
  const { service, chamadas } = criarService();

  await service.listar(licitacao, { status: "EMITIDO", busca: "001" });

  assert.deepEqual(chamadas.findAll, [
    { status: "EMITIDO", busca: "001", idSetor: undefined },
  ]);
});

test("listar: secretaria/gabinete vê apenas os próprios termos (escopo por setor/usuário)", async () => {
  const { service, chamadas } = criarService();

  await service.listar(secretariaSaude, { status: "RESOLVIDO" });

  assert.deepEqual(chamadas.findAll, [
    {
      status: "RESOLVIDO",
      busca: undefined,
      escopo: { idSetor: 10, idUsuario: 5 },
    },
  ]);
});

test("detalhe: bloqueia acesso a termo de outro setor para não-licitação", async () => {
  const { service } = criarService({
    termo: { id: 1, idUsuarioEmissor: 99, idSetorSolicitante: 10, status: "EMITIDO" },
  });

  await assert.rejects(() => service.detalhe(outraSecretaria, 1), ForbiddenError);
});

test("detalhe: licitação pode ver termo de qualquer setor", async () => {
  const { service } = criarService({
    termo: { id: 1, idUsuarioEmissor: 99, idSetorSolicitante: 10, status: "EMITIDO" },
  });

  const termo = await service.detalhe(licitacao, 1);
  assert.equal(termo.id, 1);
});

test("editarSolicitacao: bloqueia edição de termo de outro setor", async () => {
  const { service, chamadas } = criarService({
    termo: { id: 1, idUsuarioEmissor: 99, idSetorSolicitante: 10, status: "EMITIDO" },
  });

  await assert.rejects(
    () =>
      service.editarSolicitacao(outraSecretaria, 1, {
        tipo: "VIGENCIA",
        justificativa: "Justificativa válida com mais de 10 chars",
        novaVigenciaFim: new Date("2027-01-01"),
      } as any),
    ForbiddenError,
  );
  assert.deepEqual(chamadas.update, []);
});

test("editarSolicitacao: bloqueia edição quando termo não está EMITIDO", async () => {
  const { service } = criarService({
    termo: { id: 1, idUsuarioEmissor: 5, idSetorSolicitante: 10, status: "EM_ANALISE" },
  });

  await assert.rejects(
    () =>
      service.editarSolicitacao(secretariaSaude, 1, {
        tipo: "VIGENCIA",
        justificativa: "Justificativa válida com mais de 10 chars",
        novaVigenciaFim: new Date("2027-01-01"),
      } as any),
    ValidationError,
  );
});

test("alterarStatus: exige ação tomada ao resolver", async () => {
  const { service } = criarService({
    termo: { id: 1, idUsuarioEmissor: 5, idSetorSolicitante: 10, status: "EM_ANALISE" },
  });

  await assert.rejects(
    () => service.alterarStatus(licitacao, 1, { status: "RESOLVIDO" } as any),
    ValidationError,
  );
});

test("detalhe: retorna NotFound quando termo não existe", async () => {
  const { service } = criarService({ termo: null });
  await assert.rejects(() => service.detalhe(licitacao, 999), NotFoundError);
});
