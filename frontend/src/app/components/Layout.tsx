import { useState } from "react";
import { Outlet, NavLink, useNavigate, useLocation } from "react-router";
import {
  LayoutDashboard,
  FileText,
  ShoppingCart,
  Star,
  RefreshCcw,
  Users,
  LogOut,
  ArrowLeft,
  Package,
  ChevronUp,
  UserCog,
  UserRound,
  Mail,
  KeyRound,
  AlertCircle,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { apiRequest, ApiError } from "@/services/api";
import { atualizarUsuarioSessao, encerrarSessao, obterSessao } from "@/services/auth";
import { Toaster } from "@/app/components/ui/sonner";
import type { PerfilAcesso, UsuarioAutenticado } from "@/types/auth";

interface NavItem {
  to: string;
  icon: typeof LayoutDashboard;
  label: string;
}

const navItemsPorPerfil: Record<PerfilAcesso, NavItem[]> = {
  gabinete: [
    { to: "/", icon: LayoutDashboard, label: "Dashboard" },
    { to: "/pedidos", icon: ShoppingCart, label: "Pedidos e Ordens" },
    { to: "/renovacoes", icon: RefreshCcw, label: "Renovacoes" },
    { to: "/secretarias", icon: Users, label: "Setores e Secretarias" },
  ],
  licitacoes: [
    { to: "/", icon: LayoutDashboard, label: "Dashboard" },
    { to: "/contratos", icon: FileText, label: "Contratos" },
    { to: "/pedidos", icon: ShoppingCart, label: "Pedidos e Ordens" },
    { to: "/renovacoes", icon: RefreshCcw, label: "Renovacoes" },
  ],
  compras: [
    { to: "/", icon: LayoutDashboard, label: "Dashboard" },
    { to: "/contratos", icon: FileText, label: "Contratos" },
    { to: "/pedidos", icon: ShoppingCart, label: "Pedidos e Ordens" },
  ],
  contratos: [
    { to: "/", icon: LayoutDashboard, label: "Dashboard" },
    { to: "/contratos", icon: FileText, label: "Contratos" },
    { to: "/pedidos", icon: ShoppingCart, label: "Pedidos e Ordens" },
    { to: "/estoque", icon: Package, label: "Estoque" },
    { to: "/avaliacoes", icon: Star, label: "Avaliacoes" },
    { to: "/renovacoes", icon: RefreshCcw, label: "Renovacoes" },
  ],
  secretaria: [
    { to: "/", icon: LayoutDashboard, label: "Dashboard" },
    { to: "/pedidos", icon: ShoppingCart, label: "Pedidos e Ordens" },
    { to: "/renovacoes", icon: RefreshCcw, label: "Renovacoes" },
  ],
  fiscal: [
    { to: "/", icon: LayoutDashboard, label: "Dashboard" },
    { to: "/contratos", icon: FileText, label: "Contratos" },
    { to: "/pedidos", icon: ShoppingCart, label: "Pedidos e Ordens" },
    { to: "/estoque", icon: Package, label: "Estoque" },
    { to: "/avaliacoes", icon: Star, label: "Avaliacoes" },
    { to: "/renovacoes", icon: RefreshCcw, label: "Renovacoes" },
  ],
};

function mensagemDeErro(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    const detalhes = error.details as Record<string, string> | undefined;
    const primeiroDetalhe = detalhes ? Object.values(detalhes)[0] : undefined;
    return primeiroDetalhe || error.message || fallback;
  }
  if (error instanceof Error) return error.message;
  return fallback;
}

export function Layout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [usuario, setUsuario] = useState<UsuarioAutenticado | null>(() => obterSessao());

  // Card de conta aberto ao clicar na foto de perfil (rodapé da sidebar).
  const [menuContaAberto, setMenuContaAberto] = useState(false);
  const [modalContaAberto, setModalContaAberto] = useState(false);
  const [formConta, setFormConta] = useState({ nome: "", email: "", senha: "" });
  const [erroConta, setErroConta] = useState("");
  const [salvandoConta, setSalvandoConta] = useState(false);

  const userName = usuario?.nome || "Usuario";
  const userDepartment = usuario?.setor?.nome || "Secretaria Municipal";
  const navItems = navItemsPorPerfil[usuario?.perfil || "secretaria"];

  const handleLogout = () => {
    encerrarSessao();
    navigate("/login");
  };

  const abrirMinhaConta = () => {
    if (!usuario) return;
    setFormConta({ nome: usuario.nome, email: usuario.email, senha: "" });
    setErroConta("");
    setMenuContaAberto(false);
    setModalContaAberto(true);
  };

  const salvarMinhaConta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usuario) return;

    setErroConta("");
    if (!formConta.nome.trim() || !formConta.email.trim()) {
      setErroConta("Nome e e-mail são obrigatórios.");
      return;
    }
    if (formConta.senha.length > 0 && formConta.senha.length < 6) {
      setErroConta("A nova senha deve ter no mínimo 6 caracteres.");
      return;
    }

    setSalvandoConta(true);
    try {
      const atualizado = await apiRequest<any>(`/usuarios/${usuario.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          nome: formConta.nome.trim(),
          email: formConta.email.trim(),
          ...(formConta.senha.length > 0 ? { senha: formConta.senha } : {}),
        }),
      });

      const sessaoAtualizada = atualizarUsuarioSessao({
        nome: atualizado?.nome || formConta.nome.trim(),
        email: atualizado?.email || formConta.email.trim(),
      });
      if (sessaoAtualizada) setUsuario(sessaoAtualizada);

      setModalContaAberto(false);
      toast.success("Dados atualizados", {
        description: "As informações da sua conta foram salvas.",
      });
    } catch (error) {
      console.error("Erro ao atualizar a conta:", error);
      setErroConta(mensagemDeErro(error, "Não foi possível salvar os dados da conta."));
    } finally {
      setSalvandoConta(false);
    }
  };

  // Verifica se a URL atual é a de detalhes da secretaria 
  const isSecretariatDetail = location.pathname.startsWith('/secretarias/') && location.pathname !== '/secretarias';

  return (
    <div className="flex h-screen w-full bg-slate-50 text-slate-900 overflow-hidden font-sans">
      {/* Sidebar */}
      <aside className="w-64 bg-slate-900 text-slate-100 flex flex-col">
        <div className="p-6">
          <h1 className="text-xl font-bold tracking-tight">Fiscal de Contratos</h1>
          <p className="text-xs text-slate-400 mt-1">Gestao de Contratos</p>
        </div>
        
        <nav className="flex-1 px-4 space-y-2 mt-4">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-md transition-colors ${
                  isActive ? "bg-blue-600 text-white" : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`
              }
            >
              <item.icon className="w-5 h-5" />
              <span className="text-sm font-medium">{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="relative p-4 border-t border-slate-800">
          {menuContaAberto && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setMenuContaAberto(false)}
                aria-hidden="true"
              />
              <div
                role="menu"
                aria-label="Minha conta"
                className="absolute bottom-full left-3 right-3 mb-2 z-50 bg-white text-slate-900 rounded-xl border border-slate-200 shadow-xl overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-slate-100">
                  <p className="text-sm font-semibold truncate">{userName}</p>
                  <p className="text-xs text-slate-500 truncate">{usuario?.email}</p>
                </div>
                <div className="p-1.5">
                  {usuario?.isAdmin && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={abrirMinhaConta}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-slate-700 hover:bg-slate-100 transition-colors"
                    >
                      <UserCog className="w-4 h-4 text-slate-400" />
                      Minha conta
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-rose-600 hover:bg-rose-50 transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    Sair da conta
                  </button>
                </div>
              </div>
            </>
          )}

          <button
            type="button"
            onClick={() => setMenuContaAberto((aberto) => !aberto)}
            aria-haspopup="menu"
            aria-expanded={menuContaAberto}
            title="Minha conta"
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center font-bold text-sm shrink-0">
              {userName.charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0 text-left">
              <p className="text-sm font-medium truncate">{userName}</p>
              <p className="text-xs text-slate-400 truncate">{userDepartment}</p>
            </div>
            <ChevronUp
              className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                menuContaAberto ? "rotate-180" : ""
              }`}
            />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-8 shrink-0">
          
          {/* Se for a tela da secretaria, mostra o botão, senão mostra o título normal */}
          {isSecretariatDetail ? (
            <button
              onClick={() => navigate("/secretarias")}
              className="flex items-center gap-2 text-slate-500 hover:text-slate-900 transition-colors text-sm font-medium"
            >
              <ArrowLeft className="w-4 h-4" />
              Voltar para Setores e Secretarias
            </button>
          ) : (
            <h2 className="text-lg font-semibold text-slate-800">Sistema Integrado de Gestão</h2>
          )}

          <div className="flex items-center gap-4">
            <button 
              onClick={handleLogout}
              className="text-slate-500 hover:text-slate-700 transition-colors p-2 rounded-md hover:bg-slate-100"
              title="Sair do sistema"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </header>
        
        <div className="flex-1 overflow-auto p-8">
          <Outlet />
        </div>
      </main>

      {modalContaAberto && usuario && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-[60] p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] sm:h-[600px] flex flex-col overflow-hidden">
            {/* Cabeçalho do modal */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <h3 className="text-lg font-semibold text-slate-900">Minha conta</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Gerencie seus dados de acesso e informações pessoais.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalContaAberto(false)}
                aria-label="Fechar"
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-1 min-h-0 flex-col sm:flex-row">
              {/* Navegação lateral — espaço reservado para futuras seções */}
              <nav
                aria-label="Seções da conta"
                className="sm:w-56 shrink-0 bg-slate-50 border-b sm:border-b-0 sm:border-r border-slate-200 p-3 flex sm:flex-col gap-1"
              >
                <button
                  type="button"
                  aria-current="page"
                  className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium bg-white text-blue-700 border border-blue-100 shadow-sm text-left"
                >
                  <UserCog className="w-4 h-4 shrink-0" />
                  Geral
                </button>

                <div className="hidden sm:flex flex-1 flex-col justify-end pt-4">
                  <div className="rounded-lg border border-dashed border-slate-200 px-3 py-4">
                    <p className="text-[11px] leading-relaxed text-slate-400 text-center">
                      Espaço reservado para futuras opções de perfil, como segurança e preferências.
                    </p>
                  </div>
                </div>
              </nav>

              {/* Conteúdo da seção "Geral" */}
              <form onSubmit={salvarMinhaConta} className="flex flex-col flex-1 min-w-0 min-h-0">
                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                  {/* Identificação da conta */}
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-full bg-blue-600 text-white flex items-center justify-center text-lg font-bold shrink-0">
                      {(formConta.nome.trim().charAt(0) || userName.charAt(0)).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {formConta.nome.trim() || userName}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <span className="text-xs text-slate-500 truncate">{formConta.email}</span>
                        {usuario.setor?.sigla && (
                          <span className="text-[10px] font-medium text-slate-600 bg-slate-100 rounded-full px-2 py-0.5">
                            {usuario.setor.sigla}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Dados pessoais */}
                  <div className="space-y-4">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">Dados pessoais</h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Essas informações identificam sua conta no sistema.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="contaNome"
                          className="block text-sm font-medium text-slate-700 mb-1"
                        >
                          Nome
                        </label>
                        <div className="relative">
                          <UserRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="contaNome"
                            type="text"
                            required
                            autoFocus
                            value={formConta.nome}
                            onChange={(e) => setFormConta({ ...formConta, nome: e.target.value })}
                            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all text-sm"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="contaEmail"
                          className="block text-sm font-medium text-slate-700 mb-1"
                        >
                          E-mail (login)
                        </label>
                        <div className="relative">
                          <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="contaEmail"
                            type="email"
                            required
                            value={formConta.email}
                            onChange={(e) => setFormConta({ ...formConta, email: e.target.value })}
                            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all text-sm"
                          />
                        </div>
                        <p className="text-xs text-slate-400 mt-1">
                          É com este e-mail que você entra no sistema.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Segurança */}
                  <div className="space-y-4">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">Segurança</h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Deixe em branco para manter a senha atual.
                      </p>
                    </div>

                    <div className="max-w-sm">
                      <label
                        htmlFor="contaSenha"
                        className="block text-sm font-medium text-slate-700 mb-1"
                      >
                        Nova senha
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="contaSenha"
                          type="text"
                          autoComplete="new-password"
                          value={formConta.senha}
                          onChange={(e) => setFormConta({ ...formConta, senha: e.target.value })}
                          placeholder="Deixe em branco para manter a atual"
                          className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all text-sm"
                        />
                      </div>
                    </div>
                  </div>

                  {erroConta && (
                    <div className="flex items-start gap-2 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-lg px-3 py-2">
                      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                      <span>{erroConta}</span>
                    </div>
                  )}
                </div>

                <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => setModalContaAberto(false)}
                    className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200/60 rounded-xl transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={salvandoConta}
                    className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-xl transition-colors shadow-sm"
                  >
                    {salvandoConta ? "Salvando..." : "Salvar alterações"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      <Toaster position="top-right" richColors closeButton />
    </div>
  );
}
