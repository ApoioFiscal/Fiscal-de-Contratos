import { useState, useEffect, useCallback } from "react";
import {
  listarFilaPedidos,
  listarMeusPedidos,
  criarPedido,
  atualizarStatusPedido,
  baixarTermoRecebimento,
  registrarAvisoPedido,
  type CriarPedidoPayload,
} from "@/services/pedidos";
import { registrarEntradaNota, resumoContrato, listarMovimentacoes } from "@/services/estoque";
import { listarContratos } from "@/services/contratos";
import { obterSessao } from "@/services/auth";
import { format, parseISO, isAfter, startOfToday } from "date-fns";
import {
  Plus, Search, FileText, CheckCircle, Clock, AlertCircle, X, Loader2,
  ChevronDown, ChevronUp, ShoppingCart, Truck, Ban, RotateCcw, ClipboardCheck,
  MessageSquareWarning, ReceiptText, Upload, FileDown, Filter, Maximize2
} from "lucide-react";
import type { ItemSaldo, Contrato, Movimentacao, Pedido, StatusPedido } from "@/types/domain";
import { STATUS_PEDIDO_LABEL } from "@/types/domain";

const fmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const PARSING_BASE_URL = import.meta.env.VITE_PARSING_URL ?? "http://localhost:3000";

// Formata um CPF enquanto o usuário digita: 000.000.000-00
function mascaraCpf(valor: string): string {
  const d = valor.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

type FiltroStatus = "TODOS" | StatusPedido;

const ORDEM_STATUS: StatusPedido[] = [
  "PENDENTE",
  "CONFIRMADO",
  "EFETUADO",
  "ENTREGUE",
  "CONCLUIDO",
  "DEVOLVIDO",
  "CANCELADO",
];

const statusChip: Record<StatusPedido, string> = {
  PENDENTE: "bg-amber-100 text-amber-800",
  CONFIRMADO: "bg-blue-100 text-blue-800",
  EFETUADO: "bg-violet-100 text-violet-800",
  ENTREGUE: "bg-cyan-100 text-cyan-800",
  CONCLUIDO: "bg-emerald-100 text-emerald-800",
  DEVOLVIDO: "bg-orange-100 text-orange-800",
  CANCELADO: "bg-slate-200 text-slate-600",
};

const statusIcon: Record<StatusPedido, typeof Clock> = {
  PENDENTE: Clock,
  CONFIRMADO: ShoppingCart,
  EFETUADO: ReceiptText,
  ENTREGUE: Truck,
  CONCLUIDO: CheckCircle,
  DEVOLVIDO: RotateCcw,
  CANCELADO: Ban,
};

const STATUS_TERMINAL: StatusPedido[] = ["CONCLUIDO", "DEVOLVIDO", "CANCELADO"];

export function Requests() {
  const sessao = obterSessao();
  const perfil = sessao?.perfil || "secretaria";
  // Compras conduz o pedido até a chegada; o FCON apenas confere e conclui.
  const podeExecutar = perfil === "compras";
  const podeConferir = perfil === "contratos" || perfil === "fiscal";
  const podeOperar = podeExecutar || podeConferir;
  const podeCriar = perfil === "secretaria" || perfil === "gabinete" || perfil === "licitacoes";

  const [searchTerm, setSearchTerm] = useState("");
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const [filtroStatus, setFiltroStatus] = useState<FiltroStatus>("TODOS");
  const [filtroSetor, setFiltroSetor] = useState<string>("TODOS");
  const [dataDe, setDataDe] = useState("");
  const [dataAte, setDataAte] = useState("");
  const [ordem, setOrdem] = useState<"recentes" | "antigos">("recentes");

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [contratos, setContratos] = useState<Contrato[]>([]);
  const [criando, setCriando] = useState(false);

  const [isStatusOpen, setIsStatusOpen] = useState(false);
  const [statusPedido, setStatusPedido] = useState<Pedido | null>(null);
  const [novoStatus, setNovoStatus] = useState<StatusPedido>("DEVOLVIDO");

  const [isChegadaOpen, setIsChegadaOpen] = useState(false);
  const [chegadaPedido, setChegadaPedido] = useState<Pedido | null>(null);

  const [isConferirOpen, setIsConferirOpen] = useState(false);
  const [conferirPedido, setConferirPedido] = useState<Pedido | null>(null);

  const [isAvisoOpen, setIsAvisoOpen] = useState(false);
  const [avisoPedido, setAvisoPedido] = useState<Pedido | null>(null);

  const [obsAberto, setObsAberto] = useState<number | null>(null);
  const [historicoAberto, setHistoricoAberto] = useState(false);

  const [saldos, setSaldos] = useState<ItemSaldo[]>([]);
  const [movs, setMovs] = useState<Movimentacao[]>([]);

  const reload = useCallback(() => {
    setLoading(true);
    const fetcher = podeOperar ? listarFilaPedidos : listarMeusPedidos;
    fetcher()
      .then(setPedidos)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [podeOperar]);

  useEffect(() => {
    reload();
  }, [reload]);

  useEffect(() => {
    if (!isCreateOpen) return;
    listarContratos()
      .then((lics) => {
        if (podeCriar && perfil === "secretaria") {
          const mine = lics.filter((l) => l.setores.some((s) => s.idSetor === sessao?.idSetor));
          setContratos(mine);
        } else {
          setContratos(lics);
        }
      })
      .catch((err) => setError(err.message));
  }, [isCreateOpen, perfil, podeCriar, sessao]);

  useEffect(() => {
    if (expandedId === null) return;
    const pedido = pedidos.find((p) => p.id === expandedId);
    if (!pedido) return;
    resumoContrato(pedido.idContrato)
      .then(setSaldos)
      .catch(() => setSaldos([]));
    listarMovimentacoes({ contratoId: pedido.idContrato })
      .then(setMovs)
      .catch(() => setMovs([]));
  }, [expandedId, pedidos]);

  const setoresLista = Array.from(new Map(pedidos.map((p) => [p.setor?.id, p.setor])).values())
    .filter((s): s is NonNullable<typeof s> => Boolean(s))
    .sort((a, b) => a.nome.localeCompare(b.nome));

  const atrasado = (p: Pedido) =>
    Boolean(p.dataPrevistaEntrega) &&
    !STATUS_TERMINAL.includes(p.status) &&
    isAfter(startOfToday(), parseISO(p.dataPrevistaEntrega!));

  const pedidosEntregues = pedidos.filter((p) => p.status === "ENTREGUE");
  const pedidosConferidos = pedidos.filter((p) => p.status === "CONCLUIDO");
  // O Compras enxerga a fila inteira por etapa; o Fiscal recebe apenas o que
  // chegou (ENTREGUE) para conferir, mais o histórico do que já conferiu.
  const pedidosBase = podeConferir ? pedidosEntregues : pedidos;

  const combinaBusca = (p: Pedido) => {
    const termo = searchTerm.toLowerCase();
    if (!termo) return true;
    return (
      p.numeroPedido.toLowerCase().includes(termo) ||
      (p.setor?.nome || "").toLowerCase().includes(termo) ||
      (p.contrato?.numero || "").toLowerCase().includes(termo) ||
      (p.contrato?.partes?.[0]?.nome ?? "").toLowerCase().includes(termo)
    );
  };

  const filtered = pedidosBase
    .filter((p) => {
      if (filtroStatus !== "TODOS" && p.status !== filtroStatus) return false;
      if (filtroSetor !== "TODOS" && p.setor?.id !== Number(filtroSetor)) return false;
      if (dataDe && isAfter(parseISO(dataDe).setHours(0, 0, 0, 0), parseISO(p.dataPedido).getTime())) return false;
      if (dataAte) {
        const fim = parseISO(dataAte).setHours(23, 59, 59, 999);
        if (isAfter(parseISO(p.dataPedido).getTime(), fim)) return false;
      }
      return combinaBusca(p);
    })
    .sort((a, b) =>
      ordem === "recentes"
        ? parseISO(b.dataPedido).getTime() - parseISO(a.dataPedido).getTime()
        : parseISO(a.dataPedido).getTime() - parseISO(b.dataPedido).getTime()
    );

  const conferidosFiltrados = podeConferir
    ? pedidosConferidos
        .filter(combinaBusca)
        .sort((a, b) => parseISO(b.dataPedido).getTime() - parseISO(a.dataPedido).getTime())
    : [];

  const contagemPorStatus = (status: FiltroStatus) =>
    status === "TODOS" ? pedidos.length : pedidos.filter((p) => p.status === status).length;

  const abrirCriacao = () => {
    setIsCreateOpen(true);
  };

  const handleCriar = async (payload: CriarPedidoPayload) => {
    setCriando(true);
    setError(null);
    try {
      await criarPedido(payload);
      setIsCreateOpen(false);
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao criar pedido.");
    } finally {
      setCriando(false);
    }
  };

  const abrirStatus = (pedido: Pedido, status: StatusPedido) => {
    setStatusPedido(pedido);
    setNovoStatus(status);
    setIsStatusOpen(true);
  };

  const confirmarStatus = async () => {
    if (!statusPedido) return;
    setCriando(true);
    setError(null);
    try {
      await atualizarStatusPedido(statusPedido.id, { status: novoStatus });
      setIsStatusOpen(false);
      setStatusPedido(null);
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao atualizar pedido.");
    } finally {
      setCriando(false);
    }
  };

  const baixarTermo = async (pedido: Pedido) => {
    setError(null);
    try {
      await baixarTermoRecebimento(pedido.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao baixar o termo.");
    }
  };

  type AcaoPedido = {
    kind: "status" | "chegada" | "conferir" | "termo" | "aviso";
    status?: StatusPedido;
    label: string;
    icon: typeof Clock;
    cor: string;
  };

  const acoesPorStatus = (pedido: Pedido): AcaoPedido[] => {
    const btn = (
      label: string,
      icon: typeof Clock,
      cor: string,
      kind: AcaoPedido["kind"],
      status?: StatusPedido
    ): AcaoPedido => ({ kind, status, label, icon, cor });

    const termo = btn(
      "Termo de Recebimento",
      FileDown,
      "bg-slate-50 text-slate-700 hover:bg-slate-100 border-slate-300",
      "termo"
    );

    if (podeExecutar) {
      switch (pedido.status) {
        case "PENDENTE":
          return [
            btn("Registrar Compra", ShoppingCart, "bg-blue-50 text-blue-700 hover:bg-blue-100 border-blue-200", "status", "CONFIRMADO"),
            btn("Cancelar", Ban, "bg-slate-50 text-slate-600 hover:bg-slate-100 border-slate-200", "status", "CANCELADO"),
          ];
        case "CONFIRMADO":
          return [
            btn("Compra Efetuada", ShoppingCart, "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-200", "status", "EFETUADO"),
          ];
        case "EFETUADO":
          return [
            btn("Informar Chegada", Truck, "bg-cyan-50 text-cyan-700 hover:bg-cyan-100 border-cyan-200", "chegada"),
          ];
        case "CONCLUIDO":
          return pedido.arquivoTermo ? [termo] : [];
        default:
          return [];
      }
    }

    if (podeConferir) {
      const aviso = btn(
        "Registrar Aviso",
        MessageSquareWarning,
        "bg-rose-50 text-rose-700 hover:bg-rose-100 border-rose-200",
        "aviso"
      );

      switch (pedido.status) {
        case "ENTREGUE":
          return [
            btn("Conferir e Concluir", ClipboardCheck, "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-200", "conferir"),
            aviso,
            btn("Devolver", RotateCcw, "bg-orange-50 text-orange-700 hover:bg-orange-100 border-orange-200", "status", "DEVOLVIDO"),
            btn("Cancelar", Ban, "bg-slate-50 text-slate-600 hover:bg-slate-100 border-slate-200", "status", "CANCELADO"),
          ];
        case "CONCLUIDO":
          return [termo];
        default:
          return [];
      }
    }

    return [];
  };

  const transicionarDireto = async (pedido: Pedido, status: StatusPedido) => {
    setCriando(true);
    setError(null);
    try {
      await atualizarStatusPedido(pedido.id, { status });
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao atualizar pedido.");
    } finally {
      setCriando(false);
    }
  };

  const handleAcao = (pedido: Pedido, acao: AcaoPedido) => {
    if (acao.kind === "status" && acao.status) {
      if (acao.status === "CONFIRMADO" || acao.status === "EFETUADO") {
        transicionarDireto(pedido, acao.status);
      } else {
        abrirStatus(pedido, acao.status);
      }
    } else if (acao.kind === "chegada") {
      setChegadaPedido(pedido);
      setIsChegadaOpen(true);
    } else if (acao.kind === "conferir") {
      setConferirPedido(pedido);
      setIsConferirOpen(true);
    } else if (acao.kind === "aviso") {
      setAvisoPedido(pedido);
      setIsAvisoOpen(true);
    } else if (acao.kind === "termo") baixarTermo(pedido);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Pedidos e Ordens de Compra</h1>
          <p className="text-sm text-slate-500 mt-1">
            {podeExecutar
              ? "Fila de compras: registre a compra, efetive e informe a chegada dos itens."
              : podeConferir
                ? "Pedidos entregues pelo Compras aguardando conferência — lance a nota fiscal, confira quantidades e marcas e devolva a relação ao Compras."
                : "Solicitações do seu setor, prazos e avisos da Fiscalização."}
          </p>
        </div>
        {podeCriar && (
          <button
            onClick={abrirCriacao}
            className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Novo Pedido
          </button>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-lg px-4 py-3">
          <AlertCircle className="w-4 h-4" />
          {error}
          <button onClick={() => setError(null)} className="ml-auto text-rose-500 hover:text-rose-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {podeExecutar && (
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setFiltroStatus("TODOS")}
            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
              filtroStatus === "TODOS" ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-600 border-slate-300 hover:bg-slate-50"
            }`}
          >
            Todos ({contagemPorStatus("TODOS")})
          </button>
          {ORDEM_STATUS.map((s) => (
            <button
              key={s}
              onClick={() => setFiltroStatus(s)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                filtroStatus === s ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-600 border-slate-300 hover:bg-slate-50"
              }`}
            >
              {STATUS_PEDIDO_LABEL[s]} ({contagemPorStatus(s)})
            </button>
          ))}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por número, secretaria, contrato ou fornecedor..."
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          {podeExecutar && (
            <>
              <select
                value={filtroSetor}
                onChange={(e) => setFiltroSetor(e.target.value)}
                aria-label="Filtrar por secretaria"
                className="px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              >
                <option value="TODOS">Secretaria: todas</option>
                {setoresLista.map((s) => (
                  <option key={s.id} value={s.id}>{s.nome}</option>
                ))}
              </select>
              <input
                type="date"
                value={dataDe}
                onChange={(e) => setDataDe(e.target.value)}
                aria-label="Data inicial"
                className="px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <span className="text-xs text-slate-400">até</span>
              <input
                type="date"
                value={dataAte}
                onChange={(e) => setDataAte(e.target.value)}
                aria-label="Data final"
                className="px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <select
                value={ordem}
                onChange={(e) => setOrdem(e.target.value as "recentes" | "antigos")}
                aria-label="Ordenar pedidos"
                className="px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              >
                <option value="recentes">Mais recentes</option>
                <option value="antigos">Mais antigos</option>
              </select>
              <Filter className="w-4 h-4 text-slate-400" />
            </>
          )}
        </div>

        {loading && <div className="p-8 text-center text-slate-500">Carregando pedidos...</div>}

        <div className="divide-y divide-slate-200">
          {filtered.map((pedido) => {
            const Icon = statusIcon[pedido.status];
            const total = pedido.itens.reduce((s, i) => s + i.valorTotal, 0);
            const expandido = expandedId === pedido.id;
            const prazoVencido = atrasado(pedido);
            const idItensPedido = new Set(pedido.itens.map((i) => i.idContratoItem));
            const movsPedido = movs.filter((m) => m.idPedido === pedido.id);
            const recebidoPorItem = new Map<number, number>();
            for (const m of movsPedido) {
              if (m.tipo === "ENTRADA") {
                recebidoPorItem.set(m.idContratoItem, (recebidoPorItem.get(m.idContratoItem) ?? 0) + m.quantidade);
              }
            }
            return (
              <div
                key={pedido.id}
                onClick={() => setExpandedId(expandido ? null : pedido.id)}
                className="hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <div className="p-4 sm:px-6">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="flex items-center gap-2 text-sm font-medium text-blue-600">
                      <FileText className="w-4 h-4" />
                      {pedido.numeroPedido}
                    </span>
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${statusChip[pedido.status]}`}>
                      <Icon className="w-3.5 h-3.5" /> {STATUS_PEDIDO_LABEL[pedido.status]}
                    </span>
                    <span className="text-sm text-slate-600">{pedido.setor?.nome}</span>
                    <span className="text-sm text-slate-400">· {pedido.contrato?.numero}</span>
                    <span className="text-sm text-slate-400">· {format(parseISO(pedido.dataPedido), "dd/MM/yyyy")}</span>
                    <div className="ml-auto flex items-center gap-3">
                      {pedido.dataPrevistaEntrega && (
                        <span className={`text-xs font-medium ${prazoVencido ? "text-rose-600" : "text-slate-500"}`}>
                          {prazoVencido ? "Prazo vencido · " : "Prazo · "}
                          {format(parseISO(pedido.dataPrevistaEntrega), "dd/MM/yyyy")}
                        </span>
                      )}
                      <span className="text-sm font-semibold text-slate-900">{fmt.format(total)}</span>
                      <span className="text-slate-400 pointer-events-none" aria-hidden="true">
                        {expandido ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                      </span>
                    </div>
                  </div>

                  {!podeConferir && pedido.historico?.some((h) => h.tipo === "AVISO") && (
                    <div className="mt-2 flex items-center gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-1.5">
                      <MessageSquareWarning className="w-4 h-4 shrink-0" />
                      {podeExecutar
                        ? "A Fiscalização registrou um aviso/divergência — verifique a timeline e contate o fornecedor."
                        : "Há avisos da Fiscalização neste pedido — confira a timeline."}
                    </div>
                  )}

                  {podeExecutar && pedido.status === "ENTREGUE" && (
                    <div className="mt-2 flex items-center gap-2 text-xs text-cyan-800 bg-cyan-50 border border-cyan-200 rounded-lg px-3 py-1.5">
                      <ClipboardCheck className="w-4 h-4 shrink-0" />
                      Entregue — aguardando conferência da Fiscalização de Contratos.
                    </div>
                  )}

                  {podeOperar && (
                    <div className="mt-3 flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
                      {acoesPorStatus(pedido).map((acao, i) => (
                        <button
                          key={i}
                          disabled={criando}
                          onClick={() => handleAcao(pedido, acao)}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors disabled:opacity-40 ${acao.cor}`}
                        >
                          <acao.icon className="w-3.5 h-3.5" />
                          {acao.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {!podeOperar && pedido.status === "CONCLUIDO" && pedido.arquivoTermo && (
                    <div className="mt-3" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => baixarTermo(pedido)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors bg-slate-50 text-slate-700 hover:bg-slate-100 border-slate-300"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        Termo de Recebimento
                      </button>
                    </div>
                  )}

                  {expandido && (
                    <div className="mt-4 bg-slate-50 border border-slate-100 rounded-lg p-4 space-y-4">
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                        <div>
                          <span className="block text-xs text-slate-500 mb-1">Solicitante</span>
                          <span className="font-medium text-slate-900">{pedido.usuario?.nome}</span>
                        </div>
                        <div>
                          <span className="block text-xs text-slate-500 mb-1">Secretaria</span>
                          <span className="font-medium text-slate-900">{pedido.setor?.nome}</span>
                        </div>
                        <div>
                          <span className="block text-xs text-slate-500 mb-1">Fornecedor</span>
                          <span className="font-medium text-slate-900">{pedido.contrato?.partes?.[0]?.nome}</span>
                          <span className="block text-xs text-slate-400">{pedido.contrato?.partes?.[0]?.documento}</span>
                        </div>
                        <div>
                          <span className="block text-xs text-slate-500 mb-1">Processo / Contrato</span>
                          <span className="font-medium text-slate-900">{pedido.contrato?.numeroProcesso}</span>
                          <span className="block text-xs text-slate-400">{pedido.contrato?.numero}</span>
                        </div>
                        <div>
                          <span className="block text-xs text-slate-500 mb-1">Prazo de Entrega</span>
                          <span className={`font-medium ${prazoVencido ? "text-rose-600" : "text-slate-900"}`}>
                            {pedido.dataPrevistaEntrega ? format(parseISO(pedido.dataPrevistaEntrega), "dd/MM/yyyy") : "—"}
                          </span>
                        </div>
                        <div>
                          <span className="block text-xs text-slate-500 mb-1">Ordem de Compra</span>
                          <span className="font-medium text-slate-900">{pedido.numeroOrdem || "—"}</span>
                        </div>
                        <div>
                          <span className="block text-xs text-slate-500 mb-1">Observação</span>
                          {pedido.observacao ? (
                            <div className="flex items-center gap-1.5">
                              <span className="font-medium text-slate-900 line-clamp-1">{pedido.observacao}</span>
                              <button
                                onClick={(e) => { e.stopPropagation(); setObsAberto(pedido.id); }}
                                aria-label="Ver observação completa"
                                className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                              >
                                <Maximize2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <span className="font-medium text-slate-900">—</span>
                          )}
                        </div>
                      </div>

                      <div className="max-h-64 overflow-auto">
                        <table className="min-w-full text-sm bg-white border border-slate-200 rounded-lg">
                          <thead className="bg-slate-50">
                            <tr>
                              <th className="px-3 py-2 text-left font-medium text-slate-500">Item</th>
                              <th className="px-3 py-2 text-right font-medium text-slate-500">Un.</th>
                              <th className="px-3 py-2 text-right font-medium text-slate-500">Qtd.</th>
                              <th className="px-3 py-2 text-right font-medium text-slate-500">Valor Unit.</th>
                              <th className="px-3 py-2 text-right font-medium text-slate-500">Total</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {pedido.itens.map((item) => (
                              <tr key={item.id}>
                                <td className="px-3 py-2 text-slate-900">
                                  {item.itemContrato?.descricao || `Item ${item.idContratoItem}`}
                                  {item.itemContrato?.marca ? ` (${item.itemContrato.marca})` : ""}
                                </td>
                                <td className="px-3 py-2 text-right text-slate-700">{item.itemContrato?.unidade || "—"}</td>
                                <td className="px-3 py-2 text-right text-slate-700">{item.quantidade}</td>
                                <td className="px-3 py-2 text-right text-slate-700">{fmt.format(item.valorUnitario)}</td>
                                <td className="px-3 py-2 text-right font-medium text-slate-900">{fmt.format(item.valorTotal)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {pedido.notasFiscais && pedido.notasFiscais.length > 0 && (
                        <p className="text-xs text-slate-500">
                          Notas fiscais: {pedido.notasFiscais.map((n) =>
                            `${n.numeroNota} (${format(parseISO(n.dataEntrada), "dd/MM/yyyy")}) — Conferido por: ${n.usuarioFiscal?.nome ?? "não registrado"}`
                          ).join(", ")}
                        </p>
                      )}

                      <div className={pedido.status === "CONCLUIDO" ? "grid grid-cols-1 lg:grid-cols-2 gap-4" : ""}>
                        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                          <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                            Linha do tempo
                          </div>
                          <div className="divide-y divide-slate-100 max-h-64 overflow-auto">
                            {(pedido.historico?.length ? pedido.historico : []).map((h) => (
                              <div key={h.id} className="px-3 py-2 flex items-start gap-2 text-xs">
                                {h.tipo === "AVISO" ? (
                                  <MessageSquareWarning className="w-3.5 h-3.5 text-rose-500 mt-0.5 shrink-0" />
                                ) : h.tipo === "STATUS" ? (
                                  <CheckCircle className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
                                ) : (
                                  <FileText className="w-3.5 h-3.5 text-blue-500 mt-0.5 shrink-0" />
                                )}
                                <div className="min-w-0">
                                  <p className="text-slate-800">
                                    <span className="font-medium">
                                      {h.tipo === "AVISO" ? "Aviso" : h.status ? STATUS_PEDIDO_LABEL[h.status] : "Criação"}
                                    </span>
                                    {h.mensagem ? ` — ${h.mensagem}` : ""}
                                  </p>
                                  <p className="text-slate-400">
                                    {format(parseISO(h.data), "dd/MM/yyyy HH:mm")} · {h.usuario?.nome}
                                  </p>
                                </div>
                              </div>
                            ))}
                            {!pedido.historico?.length && (
                              <div className="px-3 py-4 text-center text-slate-400">Sem histórico.</div>
                            )}
                          </div>
                        </div>

                        {pedido.status === "CONCLUIDO" && (
                          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                            <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                              Saldos do contrato · {pedido.contrato?.numero}
                            </div>
                            <table className="min-w-full text-xs">
                              <thead className="bg-slate-50 text-left text-slate-500">
                                <tr>
                                  <th className="px-3 py-1.5 font-medium">Item</th>
                                  <th className="px-3 py-1.5 text-right font-medium">Contr.</th>
                                  <th className="px-3 py-1.5 text-right font-medium">Rec.</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {saldos.filter((s) => idItensPedido.has(s.id)).map((s) => (
                                  <tr key={s.id}>
                                    <td className="px-3 py-1.5 text-slate-800 line-clamp-1">{s.descricao}</td>
                                    <td className="px-3 py-1.5 text-right text-slate-600">{s.quantidade}</td>
                                    <td className="px-3 py-1.5 text-right text-slate-900 font-medium">{recebidoPorItem.get(s.id) ?? 0}</td>
                                  </tr>
                                ))}
                                {saldos.filter((s) => idItensPedido.has(s.id)).length === 0 && (
                                  <tr><td colSpan={3} className="px-3 py-3 text-center text-slate-400">Sem dados.</td></tr>
                                )}
                              </tbody>
                            </table>
                            <div className="px-3 py-2 border-t border-slate-100 max-h-40 overflow-auto">
                              {movsPedido.map((m) => (
                                <p key={m.id} className="text-[11px] text-slate-500">
                                  <span className={`font-medium ${m.tipo === "ENTRADA" ? "text-emerald-600" : "text-orange-600"}`}>
                                    {m.tipo === "ENTRADA" ? "Entrada" : "Baixa"}
                                  </span>{" "}
                                  · {m.itemContrato?.descricao} · {m.quantidade} {m.itemContrato?.unidade}
                                  {m.notaFiscal ? ` · NF ${m.notaFiscal.numeroNota}` : ""} · {format(parseISO(m.data), "dd/MM/yyyy")}
                                </p>
                              ))}
                              {movsPedido.length === 0 && <p className="text-[11px] text-slate-400 text-center py-1">Sem movimentações.</p>}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {!loading && filtered.length === 0 && (
            <div className="p-8 text-center text-slate-500">
              {podeConferir
                ? "Nenhum pedido entregue aguardando conferência."
                : "Nenhum pedido encontrado."}
            </div>
          )}
        </div>
      </div>

      {podeConferir && (
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <button
            onClick={() => setHistoricoAberto((v) => !v)}
            aria-expanded={historicoAberto}
            className="w-full flex items-center justify-between px-4 py-3 hover:bg-slate-50 transition-colors"
          >
            <span className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <CheckCircle className="w-4 h-4 text-emerald-600" />
              Conferidos recentemente ({conferidosFiltrados.length})
            </span>
            {historicoAberto ? (
              <ChevronUp className="w-5 h-5 text-slate-400" />
            ) : (
              <ChevronDown className="w-5 h-5 text-slate-400" />
            )}
          </button>

          {historicoAberto && (
            <div className="border-t border-slate-200 divide-y divide-slate-200">
              {conferidosFiltrados.map((pedido) => {
                const total = pedido.itens.reduce((s, i) => s + i.valorTotal, 0);
                return (
                  <div key={pedido.id} className="p-4 sm:px-6 flex flex-wrap items-center gap-3">
                    <span className="flex items-center gap-2 text-sm font-medium text-blue-600">
                      <FileText className="w-4 h-4" />
                      {pedido.numeroPedido}
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">
                      <CheckCircle className="w-3.5 h-3.5" /> {STATUS_PEDIDO_LABEL[pedido.status]}
                    </span>
                    <span className="text-sm text-slate-600">{pedido.setor?.nome}</span>
                    <span className="text-sm text-slate-400">· {pedido.contrato?.numero}</span>
                    <span className="text-sm text-slate-500">
                      · Conferido por: {pedido.notasFiscais?.[0]?.usuarioFiscal?.nome ?? "não registrado"}
                    </span>
                    <span className="text-sm text-slate-400">
                      · {format(parseISO(pedido.dataPedido), "dd/MM/yyyy")}
                    </span>
                    <div className="ml-auto flex items-center gap-3">
                      <span className="text-sm font-semibold text-slate-900">{fmt.format(total)}</span>
                      {pedido.arquivoTermo && (
                        <button
                          disabled={criando}
                          onClick={() => baixarTermo(pedido)}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors bg-slate-50 text-slate-700 hover:bg-slate-100 border-slate-300 disabled:opacity-40"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                          Termo de Recebimento
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              {conferidosFiltrados.length === 0 && (
                <div className="p-6 text-center text-sm text-slate-500">
                  Nenhum pedido conferido até agora.
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {isCreateOpen && (
        <NovoPedidoModal
          contratos={contratos}
          carregando={criando}
          onCancel={() => setIsCreateOpen(false)}
          onSalvar={handleCriar}
        />
      )}

      {isStatusOpen && statusPedido && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="text-lg font-bold text-slate-900">
                {novoStatus === "DEVOLVIDO" ? "Devolver Pedido" : "Cancelar Pedido"} — {statusPedido.numeroPedido}
              </h3>
              <button onClick={() => setIsStatusOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-6 py-5 space-y-4">
              <p className="text-sm text-slate-600">
                O pedido <strong>{statusPedido.numeroPedido}</strong> será marcado como{" "}
                <strong>{STATUS_PEDIDO_LABEL[novoStatus]}</strong>. Confirma?
              </p>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 flex justify-end gap-3">
              <button
                onClick={() => setIsStatusOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Voltar
              </button>
              <button
                onClick={confirmarStatus}
                disabled={criando}
                className="flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 rounded-xl"
              >
                {criando && <Loader2 className="w-4 h-4 animate-spin" />}
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

      {isChegadaOpen && chegadaPedido && (
        <InformarChegadaModal
          pedido={chegadaPedido}
          carregando={criando}
          onCancel={() => {
            setIsChegadaOpen(false);
            setChegadaPedido(null);
          }}
          onConfirmar={async (observacao) => {
            setCriando(true);
            setError(null);
            try {
              await atualizarStatusPedido(chegadaPedido.id, {
                status: "ENTREGUE",
                observacao: observacao.trim() || undefined,
              });
              setIsChegadaOpen(false);
              setChegadaPedido(null);
              reload();
            } catch (err) {
              setError(err instanceof Error ? err.message : "Erro ao informar a chegada.");
            } finally {
              setCriando(false);
            }
          }}
        />
      )}

      {isConferirOpen && conferirPedido && (
        <ConferirConclusaoModal
          pedido={conferirPedido}
          carregando={criando}
          onCancel={() => {
            setIsConferirOpen(false);
            setConferirPedido(null);
          }}
          onConcluir={async (payload) => {
            setCriando(true);
            setError(null);
            try {
              await registrarEntradaNota({
                idPedido: conferirPedido.id,
                numeroNota: payload.numeroNota,
                dataEmissao: payload.dataEmissao,
                observacao: payload.observacao,
                itens: payload.itens,
              });
              await atualizarStatusPedido(conferirPedido.id, {
                status: "CONCLUIDO",
                cpf: payload.cpf,
                observacao: payload.observacao,
              });
              setIsConferirOpen(false);
              setConferirPedido(null);
              reload();
            } catch (err) {
              setError(err instanceof Error ? err.message : "Erro ao concluir o pedido.");
            } finally {
              setCriando(false);
            }
          }}
        />
      )}

      {isAvisoOpen && avisoPedido && (
        <RegistrarAvisoModal
          pedido={avisoPedido}
          carregando={criando}
          onCancel={() => {
            setIsAvisoOpen(false);
            setAvisoPedido(null);
          }}
          onConfirmar={async (mensagem) => {
            setCriando(true);
            setError(null);
            try {
              await registrarAvisoPedido(avisoPedido.id, mensagem);
              setIsAvisoOpen(false);
              setAvisoPedido(null);
              reload();
            } catch (err) {
              setError(err instanceof Error ? err.message : "Erro ao registrar o aviso.");
            } finally {
              setCriando(false);
            }
          }}
        />
      )}

      {obsAberto !== null && (() => {
        const obs = pedidos.find((p) => p.id === obsAberto)?.observacao;
        return (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setObsAberto(null)}>
            <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
                <h3 className="text-lg font-bold text-slate-900">Observação do Pedido</h3>
                <button onClick={() => setObsAberto(null)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="px-6 py-5">
                <p className="text-sm text-slate-700 whitespace-pre-wrap">{obs || "Sem observação."}</p>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

function RegistrarAvisoModal({
  pedido,
  carregando,
  onCancel,
  onConfirmar,
}: {
  pedido: Pedido;
  carregando: boolean;
  onCancel: () => void;
  onConfirmar: (mensagem: string) => Promise<void>;
}) {
  const [mensagem, setMensagem] = useState("");
  const [salvando, setSalvando] = useState(false);

  const valido = mensagem.trim().length >= 3;

  const confirmar = async () => {
    if (!valido) return;
    setSalvando(true);
    try {
      await onConfirmar(mensagem.trim());
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Registrar Aviso</h3>
            <p className="text-xs text-slate-500 mt-1">
              {pedido.numeroPedido} — o aviso aparece na timeline do pedido e é enviado ao setor
              solicitante e ao Compras.
            </p>
          </div>
          <button onClick={onCancel} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Aviso / divergência <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={4}
              value={mensagem}
              onChange={(e) => setMensagem(e.target.value)}
              placeholder="Ex.: fornecedor não entregou a quantidade contratada; item com marca divergente do contrato..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
          </div>
          <p className="text-xs text-slate-500">
            O Compras fica responsável por contatar o fornecedor e regularizar a situação.
          </p>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 flex justify-end gap-3">
          <button onClick={onCancel} className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl">
            Voltar
          </button>
          <button
            onClick={confirmar}
            disabled={!valido || salvando || carregando}
            className="flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-40 rounded-xl"
          >
            {(salvando || carregando) && <Loader2 className="w-4 h-4 animate-spin" />}
            Registrar Aviso
          </button>
        </div>
      </div>
    </div>
  );
}

function NovoPedidoModal({
  contratos,
  carregando,
  onCancel,
  onSalvar,
}: {
  contratos: Contrato[];
  carregando: boolean;
  onCancel: () => void;
  onSalvar: (payload: CriarPedidoPayload) => void;
}) {
  const [idContrato, setIdContrato] = useState<number | "">("");
  const [itens, setItens] = useState<{ idContratoItem: number; quantidade: string }[]>([]);
  const [dataPrevista, setDataPrevista] = useState("");
  const [observacao, setObservacao] = useState("");

  const contrato = contratos.find((c) => c.id === idContrato);

  const selecionarContrato = (id: number) => {
    setIdContrato(id);
    const lic = contratos.find((c) => c.id === id);
    setItens(lic ? lic.itens.map((i) => ({ idContratoItem: i.id, quantidade: "" })) : []);
  };

  const atualizarQtd = (idx: number, qtd: string) =>
    setItens((arr) => arr.map((it, i) => (i === idx ? { ...it, quantidade: qtd } : it)));

  const selecionados = itens
    .map((it, idx) => ({ item: contrato?.itens[idx], quantidade: Number(it.quantidade) || 0 }))
    .filter((s) => s.item && s.quantidade > 0);

  const valido = Boolean(contrato) && dataPrevista !== "" && selecionados.length > 0;

  const salvar = () => {
    if (!idContrato) return;
    onSalvar({
      idContrato: Number(idContrato),
      dataPrevistaEntrega: dataPrevista,
      observacao: observacao.trim() || undefined,
      itens: selecionados.map((s) => ({ idContratoItem: s.item!.id, quantidade: s.quantidade })),
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-end" role="dialog" aria-label="Novo Pedido">
      <div className="w-full max-w-2xl h-full bg-white flex flex-col shadow-2xl animate-in slide-in-from-right duration-300">
        <div className="flex items-center justify-between px-8 py-5 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Novo Pedido</h2>
            <p className="text-xs text-slate-500 mt-1">Solicite itens de um contrato vigente e informe até quando precisa.</p>
          </div>
          <button onClick={onCancel} className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-8 py-6 space-y-6">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Contrato <span className="text-red-500">*</span></label>
            <select
              value={idContrato}
              onChange={(e) => selecionarContrato(Number(e.target.value))}
              aria-label="Contrato do pedido"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Selecione um contrato...</option>
              {contratos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.numero} — {c.partes?.find((p) => p.papel === "CONTRATADO")?.nome ?? "—"}
                </option>
              ))}
            </select>
            {idContrato !== "" && !contrato && (
              <p className="text-xs text-amber-600 mt-1">Seu setor não é beneficiário deste contrato.</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Prazo de Entrega (até quando) <span className="text-red-500">*</span></label>
            <input
              type="date"
              value={dataPrevista}
              onChange={(e) => setDataPrevista(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Observação</label>
            <input
              type="text"
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              placeholder="Informações que a Fiscalização deve saber sobre este pedido..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {contrato && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-700">Itens Disponíveis</p>
                <ReceiptText className="w-4 h-4 text-slate-400" />
              </div>
              <div className="divide-y divide-slate-100">
                {itens.map((linha, idx) => {
                  const item = contrato.itens[idx];
                  const saldo = item.quantidade - item.consumido;
                  return (
                    <div key={item.id} className="px-4 py-3 flex items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-900">{item.descricao}</p>
                        <p className="text-xs text-slate-500">Saldo disponível: {saldo} {item.unidade}</p>
                      </div>
                      <input
                        type="number"
                        min="0"
                        max={saldo}
                        placeholder="0"
                        value={linha.quantidade}
                        onChange={(e) => atualizarQtd(idx, e.target.value)}
                        className="w-28 px-3 py-2 border border-slate-300 rounded-lg text-sm text-right focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

        </div>

        <div className="px-8 py-4 border-t border-slate-200 flex justify-end gap-3">
          <button onClick={onCancel} className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl">
            Cancelar
          </button>
          <button
            onClick={salvar}
            disabled={!valido || carregando}
            className="flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 rounded-xl"
          >
            {carregando && <Loader2 className="w-4 h-4 animate-spin" />}
            Criar Pedido
          </button>
        </div>
      </div>
    </div>
  );
}

function InformarChegadaModal({
  pedido,
  carregando,
  onCancel,
  onConfirmar,
}: {
  pedido: Pedido;
  carregando: boolean;
  onCancel: () => void;
  onConfirmar: (observacao: string) => Promise<void>;
}) {
  const [observacao, setObservacao] = useState("");
  const [salvando, setSalvando] = useState(false);

  const confirmar = async () => {
    setSalvando(true);
    try {
      await onConfirmar(observacao);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Informar Chegada</h3>
            <p className="text-xs text-slate-500 mt-1">
              {pedido.numeroPedido} — a mercadoria chegou? A conferência da nota é feita pela Fiscalização.
            </p>
          </div>
          <button onClick={onCancel} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
            <p className="text-xs font-semibold text-slate-500 mb-2">Itens do pedido</p>
            <ul className="space-y-1">
              {pedido.itens.map((item) => (
                <li key={item.id} className="text-sm text-slate-800 flex justify-between gap-3">
                  <span className="truncate">{item.itemContrato?.descricao}</span>
                  <span className="text-slate-500 shrink-0">
                    {item.quantidade} {item.itemContrato?.unidade}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Observação da chegada
            </label>
            <textarea
              rows={3}
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              placeholder="Ex.: entregue completo pelo fornecedor; ou faltaram 2 caixas..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 flex justify-end gap-3">
          <button onClick={onCancel} className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl">
            Voltar
          </button>
          <button
            onClick={confirmar}
            disabled={salvando || carregando}
            className="flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-cyan-600 hover:bg-cyan-700 disabled:opacity-40 rounded-xl"
          >
            {(salvando || carregando) && <Loader2 className="w-4 h-4 animate-spin" />}
            Confirmar Chegada
          </button>
        </div>
      </div>
    </div>
  );
}

function ConferirConclusaoModal({
  pedido,
  carregando,
  onCancel,
  onConcluir,
}: {
  pedido: Pedido;
  carregando: boolean;
  onCancel: () => void;
  onConcluir: (payload: {
    numeroNota: string;
    dataEmissao: string;
    cpf: string;
    observacao?: string;
    itens: { idContratoItem: number; quantidade: number; marcaConferida: boolean }[];
  }) => Promise<void>;
}) {
  const [numeroNota, setNumeroNota] = useState("");
  const [dataEmissao, setDataEmissao] = useState("");
  const [cpf, setCpf] = useState("");
  const [fornecedorExtraido, setFornecedorExtraido] = useState("");
  const [quantidades, setQuantidades] = useState<Record<number, string>>(() =>
    Object.fromEntries(pedido.itens.map((i) => [i.idContratoItem, String(i.quantidade)]))
  );
  const [marcasConferidas, setMarcasConferidas] = useState<Record<number, boolean>>(() =>
    Object.fromEntries(pedido.itens.map((i) => [i.idContratoItem, false]))
  );
  const [observacao, setObservacao] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const selecionados = pedido.itens
    .map((item) => ({
      idContratoItem: item.idContratoItem,
      quantidade: Number(quantidades[item.idContratoItem]) || 0,
      marcaConferida: Boolean(marcasConferidas[item.idContratoItem]),
    }))
    .filter((s) => s.quantidade > 0);

  const podeConcluir =
    Boolean(numeroNota.trim()) &&
    Boolean(dataEmissao) &&
    cpf.replace(/\D/g, "").length === 11 &&
    selecionados.length > 0;

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setErro(null);
    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch(`${PARSING_BASE_URL}/upload`, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) throw new Error("Falha ao processar o arquivo.");

      const result = await response.json();
      const nf = result.documento?.structured_data?.nota_fiscal;

      if (nf?.numero) setNumeroNota(String(nf.numero));
      if (nf?.data_de_emissao) {
        const d = String(nf.data_de_emissao);
        if (d.includes("/")) {
          const [dia, mes, ano] = d.split("/");
          setDataEmissao(`${ano}-${mes}-${dia}`);
        } else {
          setDataEmissao(d);
        }
      }
      if (nf?.fornecedor || nf?.cnpj_emitente) {
        setFornecedorExtraido([nf.fornecedor, nf.cnpj_emitente].filter(Boolean).join(" · "));
      }

      if (!nf?.numero && !nf?.data_de_emissao) {
        setErro("Não foi possível extrair a nota. Preencha manualmente os campos abaixo.");
      }
    } catch (err) {
      setErro("Não foi possível ler os dados do PDF. Preencha manualmente (fallback).");
      console.error("Erro ao enviar PDF:", err);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const concluir = async () => {
    setSalvando(true);
    setErro(null);
    try {
      await onConcluir({
        numeroNota: numeroNota.trim(),
        dataEmissao,
        cpf: cpf.trim(),
        observacao: observacao.trim() || undefined,
        itens: selecionados,
      });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-end">
      <div className="w-full max-w-2xl bg-white flex flex-col shadow-2xl animate-in slide-in-from-right duration-300">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Conferência e Conclusão</h3>
            <p className="text-xs text-slate-500 mt-1">
              {pedido.numeroPedido} — lance a NF, confira quantidades e marcas e gere o Termo de Recebimento.
            </p>
          </div>
          <button onClick={onCancel} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {erro && (
            <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-lg px-4 py-3">
              <AlertCircle className="w-4 h-4" />{erro}
            </div>
          )}

          <div className="border-2 border-dashed border-slate-300 rounded-xl p-4">
            <label className="flex items-center justify-center gap-2 cursor-pointer text-sm font-medium text-blue-600 hover:text-blue-700">
              <Upload className="w-4 h-4" />
              {uploading ? "Lendo o PDF..." : "Importar dados da NF (PDF)"}
              <input type="file" accept="application/pdf" className="hidden" onChange={handlePdfUpload} />
            </label>
            <p className="text-xs text-slate-400 text-center mt-1">
              A IA preenche número e data. Se falhar, preencha manualmente.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Número da Nota <span className="text-red-500">*</span></label>
              <input
                type="text"
                value={numeroNota}
                onChange={(e) => setNumeroNota(e.target.value)}
                placeholder="NF 0001"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Data de Emissão <span className="text-red-500">*</span></label>
              <input
                type="date"
                value={dataEmissao}
                onChange={(e) => setDataEmissao(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {fornecedorExtraido && (
            <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
              Fornecedor extraído: {fornecedorExtraido}
            </p>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
              <ReceiptText className="w-4 h-4 text-slate-400" />
              <p className="text-sm font-semibold text-slate-700">Conferência dos itens</p>
            </div>
            <div className="divide-y divide-slate-100">
              {pedido.itens.map((item) => (
                <div key={item.id} className="px-4 py-3 flex flex-wrap items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-900">{item.itemContrato?.descricao}</p>
                    <p className="text-xs text-slate-500">
                      Qtd pedida: {item.quantidade} {item.itemContrato?.unidade}
                      {item.itemContrato?.marca ? ` · Marca do contrato: ${item.itemContrato.marca}` : ""}
                    </p>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={Boolean(marcasConferidas[item.idContratoItem])}
                      onChange={(e) =>
                        setMarcasConferidas((m) => ({ ...m, [item.idContratoItem]: e.target.checked }))
                      }
                      aria-label={`Marca conferida de ${item.itemContrato?.descricao || item.idContratoItem}`}
                      className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    Marca conferida
                  </label>
                  <input
                    type="number"
                    min="0"
                    inputMode="decimal"
                    value={quantidades[item.idContratoItem] ?? ""}
                    onChange={(e) =>
                      setQuantidades((q) => ({ ...q, [item.idContratoItem]: e.target.value }))
                    }
                    aria-label={`Quantidade conferida de ${item.itemContrato?.descricao || item.idContratoItem}`}
                    className="w-24 px-3 py-2 border border-slate-300 rounded-lg text-sm text-right focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <span className="w-10 text-sm text-slate-500">{item.itemContrato?.unidade}</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              CPF do fiscal responsável <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={cpf}
              onChange={(e) => setCpf(mascaraCpf(e.target.value))}
              placeholder="000.000.000-00"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Observações da conferência
            </label>
            <textarea
              rows={3}
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              placeholder="Ex.: itens e quantidades de acordo com a nota; marca divergente no item X..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
          </div>

          <p className="text-xs text-slate-500">
            Ao concluir, a entrada da nota será lançada no Estoque, a baixa será feita pela quantidade
            conferida e o <strong>Termo de Recebimento</strong> será gerado com o CPF acima.
          </p>
        </div>
        <div className="px-6 py-4 border-t border-slate-200 flex justify-end gap-3">
          <button onClick={onCancel} className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl">
            Voltar
          </button>
          <button
            onClick={concluir}
            disabled={!podeConcluir || salvando || carregando}
            className="flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 rounded-xl"
          >
            {(salvando || carregando) && <Loader2 className="w-4 h-4 animate-spin" />}
            Concluir Pedido
          </button>
        </div>
      </div>
    </div>
  );
}