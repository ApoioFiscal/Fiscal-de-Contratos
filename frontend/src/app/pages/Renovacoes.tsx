import { useState, useEffect, useCallback, useMemo } from "react";
import { listarContratos } from "@/services/contratos";
import {
  listarTermos,
  emitirTermo,
  atualizarTermo,
  editarTermo,
  type CriarTermoPayload,
  type AtualizarTermoPayload,
  type EditarTermoPayload,
} from "@/services/renovacoes";
import { obterSessao } from "@/services/auth";
import { format, parseISO } from "date-fns";
import {
  Plus,
  X,
  AlertCircle,
  Loader2,
  Scale,
  CalendarClock,
  FilePlus2,
  CheckCircle,
  Search,
  ChevronDown,
  ChevronRight,
  Building2,
  Pencil,
} from "lucide-react";
import type {
  AcaoTomada,
  Contrato,
  StatusTermoRenovacao,
  TermoRenovacao,
  TipoRenovacao,
} from "@/types/domain";
import { TIPO_RENOVACAO_LABEL, STATUS_TERMO_LABEL, ACAO_TOMADA_LABEL } from "@/types/domain";

const statusChip: Record<StatusTermoRenovacao, string> = {
  EMITIDO: "bg-blue-100 text-blue-800",
  EM_ANALISE: "bg-amber-100 text-amber-800",
  RESOLVIDO: "bg-emerald-100 text-emerald-800",
  ARQUIVADO: "bg-slate-200 text-slate-600",
};

type AbaLic = "analise" | "resolvido" | "arquivado";

const ABAS_LIC: { key: AbaLic; label: string; statuses: StatusTermoRenovacao[] }[] = [
  { key: "analise", label: "Em Análise", statuses: ["EMITIDO", "EM_ANALISE"] },
  { key: "resolvido", label: "Resolvido", statuses: ["RESOLVIDO"] },
  { key: "arquivado", label: "Arquivado", statuses: ["ARQUIVADO"] },
];

function nomeSolicitante(t: TermoRenovacao): string {
  return t.setorSolicitante?.sigla || t.setorSolicitante?.nome || t.usuarioEmissor?.nome || "—";
}

function valorChave(t: TermoRenovacao): string {
  if (t.tipo === "FINANCEIRO") {
    return t.percentualAcrescimo != null ? `${t.percentualAcrescimo}% de acréscimo` : "Acréscimo não informado";
  }
  return t.novaVigenciaFim
    ? `Nova vigência: ${format(parseISO(t.novaVigenciaFim), "dd/MM/yyyy")}`
    : "Nova vigência não informada";
}

export function Renovacoes() {
  const sessao = obterSessao();
  const perfil = sessao?.perfil || "secretaria";
  const podeEmitir = perfil === "secretaria" || perfil === "gabinete";
  const podeResolver = perfil === "licitacoes";
  const ehLic = perfil === "licitacoes";

  const [termos, setTermos] = useState<TermoRenovacao[]>([]);
  const [contratos, setContratos] = useState<Contrato[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [busca, setBusca] = useState("");
  const [filtroSetor, setFiltroSetor] = useState<number | "">("");
  const [aba, setAba] = useState<AbaLic>("analise");
  const [expandidoId, setExpandidoId] = useState<number | null>(null);

  const [isEmitirOpen, setIsEmitirOpen] = useState(false);
  const [isResolverOpen, setIsResolverOpen] = useState(false);
  const [isEditarOpen, setIsEditarOpen] = useState(false);
  const [termoAtual, setTermoAtual] = useState<TermoRenovacao | null>(null);

  const reload = useCallback(() => {
    setLoading(true);
    Promise.all([listarTermos(), listarContratos()])
      .then(([ts, cs]) => {
        setTermos(ts);
        setContratos(cs);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const contratosEmitiveis = useMemo(
    () =>
      contratos.filter(
        (c) => c.status === "ATIVA" && c.setores.some((s) => s.idSetor === sessao?.idSetor),
      ),
    [contratos, sessao?.idSetor],
  );

  const opcoesSetor = useMemo(() => {
    const mapa = new Map<number, string>();
    for (const t of termos) {
      if (t.setorSolicitante) {
        mapa.set(t.setorSolicitante.id, t.setorSolicitante.sigla || t.setorSolicitante.nome);
      }
    }
    return [...mapa.entries()]
      .map(([id, label]) => ({ id, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [termos]);

  const termosFiltrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return termos.filter((t) => {
      if (ehLic) {
        const abaAtual = ABAS_LIC.find((a) => a.key === aba);
        if (abaAtual && !abaAtual.statuses.includes(t.status)) return false;
        if (filtroSetor !== "" && t.setorSolicitante?.id !== filtroSetor) return false;
      }

      if (!q) return true;
      const alvo = [
        String(t.id),
        t.contrato?.numero,
        t.justificativa,
        t.parecerLicitacao,
        t.setorSolicitante?.nome,
        t.setorSolicitante?.sigla,
        t.usuarioEmissor?.nome,
        TIPO_RENOVACAO_LABEL[t.tipo],
        STATUS_TERMO_LABEL[t.status],
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return alvo.includes(q);
    });
  }, [termos, busca, ehLic, aba, filtroSetor]);

  const contagens = useMemo(() => {
    const base = {
      analise: 0,
      resolvido: 0,
      arquivado: 0,
    } as Record<AbaLic, number>;
    for (const t of termos) {
      if (t.status === "EMITIDO" || t.status === "EM_ANALISE") base.analise += 1;
      else if (t.status === "RESOLVIDO") base.resolvido += 1;
      else if (t.status === "ARQUIVADO") base.arquivado += 1;
    }
    return base;
  }, [termos]);

  const abrirResolver = (termo: TermoRenovacao) => {
    setTermoAtual(termo);
    setIsResolverOpen(true);
  };

  const abrirEditar = (termo: TermoRenovacao) => {
    setTermoAtual(termo);
    setIsEditarOpen(true);
  };

  const toggleExpandido = (id: number) => {
    setExpandidoId((atual) => (atual === id ? null : id));
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Termos de Renovação</h1>
          <p className="text-sm text-slate-500 mt-1">
            {podeResolver
              ? "Analise e resolva os termos de renovação solicitados pelas secretarias."
              : podeEmitir
                ? "Solicite termos de renovação e acompanhe o histórico do seu setor."
                : "Acompanhamento de termos de renovação contratual."}
          </p>
        </div>
        {podeEmitir && (
          <button
            onClick={() => setIsEmitirOpen(true)}
            className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Solicitar Termo
          </button>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-lg px-4 py-3">
          <AlertCircle className="w-4 h-4" />
          {error}
          <button
            onClick={() => setError(null)}
            className="ml-auto text-rose-500 hover:text-rose-700"
            aria-label="Fechar erro"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 space-y-3">
          <div className="flex flex-col lg:flex-row gap-3">
            <label className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder={
                  ehLic
                    ? "Buscar por nº do termo, contrato, secretaria ou justificativa..."
                    : "Buscar por nº do termo, contrato, tipo ou justificativa..."
                }
                className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>

            {ehLic && (
              <label className="relative min-w-[240px]">
                <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <select
                  value={filtroSetor}
                  onChange={(e) => setFiltroSetor(e.target.value ? Number(e.target.value) : "")}
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white appearance-none"
                  aria-label="Filtrar por secretaria"
                >
                  <option value="">Todas as secretarias</option>
                  {opcoesSetor.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {ehLic && (
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Status dos termos">
              {ABAS_LIC.map((tab) => {
                const ativa = aba === tab.key;
                return (
                  <button
                    key={tab.key}
                    role="tab"
                    aria-selected={ativa}
                    onClick={() => setAba(tab.key)}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                      ativa
                        ? "bg-blue-50 border-blue-300 text-blue-700"
                        : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {tab.label}
                    <span
                      className={`inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full text-[11px] ${
                        ativa ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {contagens[tab.key]}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {loading && <div className="p-8 text-center text-slate-500">Carregando termos...</div>}

        {!loading && (
          <div className="divide-y divide-slate-200">
            {termosFiltrados.map((t) => {
              const expandido = expandidoId === t.id;
              const podeAtuar = t.status !== "RESOLVIDO" && t.status !== "ARQUIVADO";
              return (
                <div key={t.id} className="hover:bg-slate-50/60 transition-colors">
                  <div className="p-4 sm:px-5 flex items-start gap-3">
                    <button
                      onClick={() => toggleExpandido(t.id)}
                      className="mt-0.5 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                      aria-label={expandido ? "Recolher detalhes" : "Expandir detalhes"}
                      aria-expanded={expandido}
                    >
                      {expandido ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    </button>

                    <div
                      className={`shrink-0 p-2 rounded-lg ${
                        t.tipo === "VIGENCIA"
                          ? "bg-blue-50 text-blue-600"
                          : t.tipo === "QUANTITATIVO"
                            ? "bg-emerald-50 text-emerald-600"
                            : "bg-amber-50 text-amber-600"
                      }`}
                    >
                      {t.tipo === "VIGENCIA" ? (
                        <CalendarClock className="w-4 h-4" />
                      ) : t.tipo === "QUANTITATIVO" ? (
                        <Scale className="w-4 h-4" />
                      ) : (
                        <FilePlus2 className="w-4 h-4" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <button
                          onClick={() => toggleExpandido(t.id)}
                          className="text-sm font-semibold text-slate-900 hover:text-blue-700 text-left"
                        >
                          Termo #{t.id}
                        </button>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${statusChip[t.status]}`}
                        >
                          {STATUS_TERMO_LABEL[t.status]}
                        </span>
                        <span className="text-xs text-slate-500">
                          Contrato {t.contrato?.numero ?? "—"}
                        </span>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-xs text-slate-500">{TIPO_RENOVACAO_LABEL[t.tipo]}</span>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-xs text-slate-500">
                          {format(parseISO(t.dataEmissao), "dd/MM/yyyy")}
                        </span>
                        {ehLic && (
                          <>
                            <span className="text-xs text-slate-400">·</span>
                            <span className="text-xs text-slate-500">{nomeSolicitante(t)}</span>
                          </>
                        )}
                      </div>

                      <p className="text-sm text-slate-600 mt-1 truncate">{valorChave(t)}</p>

                      {expandido && (
                        <div className="mt-3 space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
                            <InfoBox label="Solicitante" value={nomeSolicitante(t)} />
                            <InfoBox label="Tipo" value={TIPO_RENOVACAO_LABEL[t.tipo]} />
                            <InfoBox
                              label="Emitido em"
                              value={format(parseISO(t.dataEmissao), "dd/MM/yyyy")}
                            />
                            <InfoBox
                              label={t.tipo === "FINANCEIRO" ? "Acréscimo" : "Nova vigência"}
                              value={
                                t.tipo === "FINANCEIRO"
                                  ? t.percentualAcrescimo != null
                                    ? `${t.percentualAcrescimo}%`
                                    : "—"
                                  : t.novaVigenciaFim
                                    ? format(parseISO(t.novaVigenciaFim), "dd/MM/yyyy")
                                    : "—"
                              }
                            />
                          </div>

                          <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5">
                            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 mb-1">
                              Justificativa
                            </p>
                            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                              {t.justificativa}
                            </p>
                          </div>

                          {t.status === "RESOLVIDO" && (
                            <div className="flex items-start gap-2 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2.5">
                              <CheckCircle className="w-4 h-4 shrink-0 mt-0.5" />
                              <div>
                                <p className="font-medium">
                                  {t.acaoTomada ? ACAO_TOMADA_LABEL[t.acaoTomada] : "Resolvido"}
                                </p>
                                <p className="text-emerald-700 mt-0.5">
                                  {t.parecerLicitacao || "Sem parecer registrado."}
                                  {t.usuarioLicitacao ? ` · ${t.usuarioLicitacao.nome}` : ""}
                                </p>
                              </div>
                            </div>
                          )}

                          {t.status === "ARQUIVADO" && t.parecerLicitacao && (
                            <div className="text-sm text-slate-700 bg-slate-100 border border-slate-200 rounded-lg px-3 py-2.5">
                              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 mb-1">
                                Parecer
                              </p>
                              <p>{t.parecerLicitacao}</p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="shrink-0 flex items-center gap-2 ml-2">
                      {podeEmitir && t.status === "EMITIDO" && (
                        <button
                          onClick={() => abrirEditar(t)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Editar
                        </button>
                      )}
                      {podeResolver && podeAtuar && (
                        <button
                          onClick={() => abrirResolver(t)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors whitespace-nowrap"
                        >
                          <FilePlus2 className="w-3.5 h-3.5" />
                          Analisar
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {termosFiltrados.length === 0 && (
              <div className="p-8 text-center text-slate-500">
                {busca || filtroSetor
                  ? "Nenhum termo encontrado para os filtros informados."
                  : "Nenhum termo de renovação."}
              </div>
            )}
          </div>
        )}
      </div>

      {isEmitirOpen && (
        <EmitirTermoModal
          contratos={contratosEmitiveis}
          onCancel={() => setIsEmitirOpen(false)}
          onSalvar={async (payload: CriarTermoPayload) => {
            await emitirTermo(payload);
            setIsEmitirOpen(false);
            reload();
          }}
        />
      )}

      {isResolverOpen && termoAtual && (
        <ResolverTermoModal
          termo={termoAtual}
          onCancel={() => {
            setIsResolverOpen(false);
            setTermoAtual(null);
          }}
          onSalvar={async (payload: AtualizarTermoPayload) => {
            await atualizarTermo(termoAtual.id, payload);
            setIsResolverOpen(false);
            setTermoAtual(null);
            reload();
          }}
        />
      )}

      {isEditarOpen && termoAtual && (
        <EditarTermoModal
          termo={termoAtual}
          onCancel={() => {
            setIsEditarOpen(false);
            setTermoAtual(null);
          }}
          onSalvar={async (payload: EditarTermoPayload) => {
            await editarTermo(termoAtual.id, payload);
            setIsEditarOpen(false);
            setTermoAtual(null);
            reload();
          }}
        />
      )}
    </div>
  );
}

function InfoBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg px-3 py-2">
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="text-sm font-medium text-slate-800 mt-0.5 truncate" title={value}>
        {value}
      </p>
    </div>
  );
}

function EmitirTermoModal({
  contratos,
  onCancel,
  onSalvar,
}: {
  contratos: Contrato[];
  onCancel: () => void;
  onSalvar: (payload: CriarTermoPayload) => Promise<void>;
}) {
  const [idContrato, setIdContrato] = useState<number | "">("");
  const [tipo, setTipo] = useState<TipoRenovacao>("VIGENCIA");
  const [justificativa, setJustificativa] = useState("");
  const [novaVigenciaFim, setNovaVigenciaFim] = useState("");
  const [percentual, setPercentual] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const valido =
    idContrato !== "" &&
    justificativa.trim().length >= 10 &&
    (tipo !== "VIGENCIA" || novaVigenciaFim !== "") &&
    (tipo !== "FINANCEIRO" || percentual !== "");

  const salvar = async () => {
    if (idContrato === "") return;
    setSalvando(true);
    setErro(null);
    try {
      await onSalvar({
        idContrato: Number(idContrato),
        tipo,
        justificativa: justificativa.trim(),
        novaVigenciaFim: tipo === "VIGENCIA" ? novaVigenciaFim : undefined,
        percentualAcrescimo: tipo === "FINANCEIRO" ? Number(percentual) : undefined,
      });
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao emitir termo.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-end">
      <div className="w-full max-w-lg h-full bg-white flex flex-col shadow-2xl animate-in slide-in-from-right duration-300">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Solicitar Termo de Renovação</h3>
            <p className="text-xs text-slate-500 mt-1">O termo será encaminhado à Secretaria de Licitações.</p>
          </div>
          <button onClick={onCancel} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {erro && (
            <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-lg px-4 py-3">
              <AlertCircle className="w-4 h-4" />
              {erro}
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Contrato <span className="text-red-500">*</span></label>
            <select
              value={idContrato}
              onChange={(e) => setIdContrato(e.target.value ? Number(e.target.value) : "")}
              aria-label="Contrato do termo"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            >
              <option value="">Selecione o contrato...</option>
              {contratos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.numero} — {c.partes?.find((p) => p.papel === "CONTRATADO")?.nome ?? "—"} (vigência até {c.vigenciaFim ? format(parseISO(c.vigenciaFim), "dd/MM/yyyy") : "—"})
                </option>
              ))}
            </select>
            {contratos.length === 0 && (
              <p className="text-xs text-amber-600 mt-1">Seu setor não é beneficiário de nenhum contrato ativo.</p>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Tipo de Renovação <span className="text-red-500">*</span></label>
            <select
              value={tipo}
              onChange={(e) => setTipo(e.target.value as TipoRenovacao)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            >
              <option value="VIGENCIA">Vigência</option>
              <option value="QUANTITATIVO">Quantitativo</option>
              <option value="FINANCEIRO">Financeiro</option>
            </select>
          </div>
          {tipo === "VIGENCIA" && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Nova Vigência <span className="text-red-500">*</span></label>
              <input
                type="date"
                value={novaVigenciaFim}
                onChange={(e) => setNovaVigenciaFim(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          )}
          {tipo === "FINANCEIRO" && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Percentual de Acréscimo (%) <span className="text-red-500">*</span></label>
              <input
                type="number"
                min="0"
                max="25"
                step="0.1"
                value={percentual}
                onChange={(e) => setPercentual(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-xs text-slate-400 mt-1">Limite legal de 25%.</p>
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Justificativa <span className="text-red-500">*</span></label>
            <textarea
              rows={4}
              value={justificativa}
              onChange={(e) => setJustificativa(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
            <p className="text-xs text-slate-400 mt-1">Mínimo de 10 caracteres.</p>
          </div>
        </div>
        <div className="px-6 py-4 border-t border-slate-200 flex justify-end gap-3">
          <button onClick={onCancel} className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl">
            Cancelar
          </button>
          <button
            onClick={salvar}
            disabled={!valido || salvando}
            className="flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 rounded-xl"
          >
            {salvando && <Loader2 className="w-4 h-4 animate-spin" />}
            Solicitar Termo
          </button>
        </div>
      </div>
    </div>
  );
}

function ResolverTermoModal({
  termo,
  onCancel,
  onSalvar,
}: {
  termo: TermoRenovacao;
  onCancel: () => void;
  onSalvar: (payload: AtualizarTermoPayload) => Promise<void>;
}) {
  const [status, setStatus] = useState<StatusTermoRenovacao>(
    termo.status === "EMITIDO" ? "EM_ANALISE" : "RESOLVIDO",
  );
  const [parecer, setParecer] = useState("");
  const [acaoTomada, setAcaoTomada] = useState<AcaoTomada | "">("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const sendoResolvido = status === "RESOLVIDO";
  const valido =
    (status === "ARQUIVADO" && parecer.trim().length > 0) ||
    status === "EM_ANALISE" ||
    (sendoResolvido && acaoTomada !== "" && parecer.trim().length >= 5);

  const salvar = async () => {
    setSalvando(true);
    setErro(null);
    try {
      await onSalvar({
        status,
        parecerLicitacao: parecer.trim() || undefined,
        acaoTomada: sendoResolvido ? (acaoTomada as AcaoTomada) : undefined,
      });
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao resolver termo.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl animate-in fade-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Analisar Termo #{termo.id}</h3>
            <p className="text-xs text-slate-500 mt-1">
              {termo.contrato?.numero} · {TIPO_RENOVACAO_LABEL[termo.tipo]}
            </p>
          </div>
          <button onClick={onCancel} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {erro && (
            <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-lg px-4 py-3">
              <AlertCircle className="w-4 h-4" />
              {erro}
            </div>
          )}
          <div className="bg-slate-50 rounded-xl p-4 text-sm text-slate-700 leading-relaxed">
            {termo.justificativa}
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Ação</label>
            <div className="flex gap-2">
              {termo.status === "EMITIDO" && (
                <button
                  onClick={() => setStatus("EM_ANALISE")}
                  className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${status === "EM_ANALISE" ? "bg-amber-100 border-amber-300 text-amber-800" : "border-slate-300 text-slate-600 hover:bg-slate-50"}`}
                >
                  Em Análise
                </button>
              )}
              {(termo.status === "EMITIDO" || termo.status === "EM_ANALISE") && (
                <button
                  onClick={() => setStatus("RESOLVIDO")}
                  className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${sendoResolvido ? "bg-emerald-100 border-emerald-300 text-emerald-800" : "border-slate-300 text-slate-600 hover:bg-slate-50"}`}
                >
                  Resolver
                </button>
              )}
              <button
                onClick={() => setStatus("ARQUIVADO")}
                className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${status === "ARQUIVADO" ? "bg-slate-200 border-slate-400 text-slate-700" : "border-slate-300 text-slate-600 hover:bg-slate-50"}`}
              >
                Arquivar
              </button>
            </div>
          </div>
          {sendoResolvido && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Ação Tomada <span className="text-red-500">*</span></label>
              <select
                value={acaoTomada}
                onChange={(e) => setAcaoTomada(e.target.value as AcaoTomada)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              >
                <option value="">Selecione a ação...</option>
                {(Object.keys(ACAO_TOMADA_LABEL) as AcaoTomada[]).map((a) => (
                  <option key={a} value={a}>
                    {ACAO_TOMADA_LABEL[a]}
                  </option>
                ))}
              </select>
              {acaoTomada === "DENEGADO" && (
                <p className="text-xs text-amber-600 mt-1">Ao negar, o contrato segue sem alteração.</p>
              )}
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Parecer da Licitação {sendoResolvido && <span className="text-red-500">*</span>}
            </label>
            <textarea
              rows={3}
              value={parecer}
              onChange={(e) => setParecer(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
          </div>
        </div>
        <div className="px-6 py-4 border-t border-slate-200 flex justify-end gap-3">
          <button onClick={onCancel} className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl">
            Cancelar
          </button>
          <button
            onClick={salvar}
            disabled={!valido || salvando}
            className="flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 rounded-xl"
          >
            {salvando && <Loader2 className="w-4 h-4 animate-spin" />}
            Salvar
          </button>
        </div>
      </div>
    </div>
  );
}

function EditarTermoModal({
  termo,
  onCancel,
  onSalvar,
}: {
  termo: TermoRenovacao;
  onCancel: () => void;
  onSalvar: (payload: EditarTermoPayload) => Promise<void>;
}) {
  const [tipo, setTipo] = useState<TipoRenovacao>(termo.tipo);
  const [justificativa, setJustificativa] = useState(termo.justificativa || "");
  const [novaVigenciaFim, setNovaVigenciaFim] = useState(
    termo.novaVigenciaFim ? termo.novaVigenciaFim.slice(0, 10) : "",
  );
  const [percentual, setPercentual] = useState(
    termo.percentualAcrescimo != null ? String(termo.percentualAcrescimo) : "",
  );
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const valido =
    justificativa.trim().length >= 10 &&
    (tipo !== "VIGENCIA" || novaVigenciaFim !== "") &&
    (tipo !== "FINANCEIRO" || percentual !== "");

  const salvar = async () => {
    setSalvando(true);
    setErro(null);
    try {
      await onSalvar({
        tipo,
        justificativa: justificativa.trim(),
        novaVigenciaFim: tipo === "VIGENCIA" ? novaVigenciaFim : undefined,
        percentualAcrescimo: tipo === "FINANCEIRO" ? Number(percentual) : undefined,
      });
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao editar termo.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl animate-in fade-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Editar Termo #{termo.id}</h3>
            <p className="text-xs text-slate-500 mt-1">Ajuste os dados da solicitação antes da análise.</p>
          </div>
          <button onClick={onCancel} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {erro && (
            <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-lg px-4 py-3">
              <AlertCircle className="w-4 h-4" />
              {erro}
            </div>
          )}
          <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-700">
            <span className="text-slate-500">Contrato:</span>{" "}
            <span className="font-medium">{termo.contrato?.numero ?? "—"}</span>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Tipo de Renovação <span className="text-red-500">*</span></label>
            <select
              value={tipo}
              onChange={(e) => setTipo(e.target.value as TipoRenovacao)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            >
              <option value="VIGENCIA">Vigência</option>
              <option value="QUANTITATIVO">Quantitativo</option>
              <option value="FINANCEIRO">Financeiro</option>
            </select>
          </div>
          {tipo === "VIGENCIA" && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Nova Vigência <span className="text-red-500">*</span></label>
              <input
                type="date"
                value={novaVigenciaFim}
                onChange={(e) => setNovaVigenciaFim(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          )}
          {tipo === "FINANCEIRO" && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Percentual de Acréscimo (%) <span className="text-red-500">*</span></label>
              <input
                type="number"
                min="0"
                max="25"
                step="0.1"
                value={percentual}
                onChange={(e) => setPercentual(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-xs text-slate-400 mt-1">Limite legal de 25%.</p>
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Justificativa <span className="text-red-500">*</span></label>
            <textarea
              rows={4}
              value={justificativa}
              onChange={(e) => setJustificativa(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
            <p className="text-xs text-slate-400 mt-1">Mínimo de 10 caracteres.</p>
          </div>
        </div>
        <div className="px-6 py-4 border-t border-slate-200 flex justify-end gap-3">
          <button onClick={onCancel} className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl">
            Cancelar
          </button>
          <button
            onClick={salvar}
            disabled={!valido || salvando}
            className="flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 rounded-xl"
          >
            {salvando && <Loader2 className="w-4 h-4 animate-spin" />}
            Salvar alterações
          </button>
        </div>
      </div>
    </div>
  );
}
