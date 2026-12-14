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
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h3 className="text-lg font-semibold text-slate-900">Minha conta</h3>
                <p className="text-xs text-slate-500 mt-1 truncate">
                  {usuario.setor?.nome || "Gabinete"}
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
            <form onSubmit={salvarMinhaConta} className="p-6">
              <div className="space-y-4">
                <div>
                  <label htmlFor="contaNome" className="block text-sm font-medium text-slate-700 mb-1">
                    Nome
                  </label>
                  <input
                    id="contaNome"
                    type="text"
                    required
                    value={formConta.nome}
                    onChange={(e) => setFormConta({ ...formConta, nome: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="contaEmail" className="block text-sm font-medium text-slate-700 mb-1">
                    E-mail (login)
                  </label>
                  <input
                    id="contaEmail"
                    type="email"
                    required
                    value={formConta.email}
                    onChange={(e) => setFormConta({ ...formConta, email: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all text-sm"
                  />
                  <p className="text-xs text-slate-400 mt-1">
                    É com este e-mail que você entra no sistema.
                  </p>
                </div>
                <div>
                  <label htmlFor="contaSenha" className="block text-sm font-medium text-slate-700 mb-1">
                    Nova senha
                  </label>
                  <input
                    id="contaSenha"
                    type="text"
                    value={formConta.senha}
                    onChange={(e) => setFormConta({ ...formConta, senha: e.target.value })}
                    placeholder="Deixe em branco para manter a atual"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all text-sm"
                  />
                </div>
                {erroConta && <p className="text-xs text-red-600">{erroConta}</p>}
              </div>
              <div className="mt-6 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalContaAberto(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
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
      )}

      <Toaster position="top-right" richColors closeButton />
    </div>
  );
}
