import { Request, Response } from "express";
import { TermoRenovacaoService } from "./renovacao.service";
import { sendSuccess } from "../../common/middleware";
import { TermoRenovacaoQuerySchema } from "../../common/schemas";
import { obterPerfil } from "../../common/perfil";

export class TermoRenovacaoController {
  constructor(private service: TermoRenovacaoService) {}

  private usuario(req: Request) {
    return {
      id: req.user?.id as number,
      idSetor: req.user?.idSetor,
      isAdmin: req.user?.isAdmin,
      perfil: obterPerfil(req.user),
    };
  }

  async emitir(req: Request, res: Response): Promise<void> {
    const termo = await this.service.emitir(this.usuario(req), req.body);
    sendSuccess(res, termo, 201);
  }

  async listar(req: Request, res: Response): Promise<void> {
    const query = TermoRenovacaoQuerySchema.parse(req.query);
    const termos = await this.service.listar(this.usuario(req), query);
    sendSuccess(res, termos);
  }

  async detalhe(req: Request, res: Response): Promise<void> {
    const termo = await this.service.detalhe(this.usuario(req), Number(req.params.id));
    sendSuccess(res, termo);
  }

  async editar(req: Request, res: Response): Promise<void> {
    const termo = await this.service.editarSolicitacao(
      this.usuario(req),
      Number(req.params.id),
      req.body,
    );
    sendSuccess(res, termo);
  }

  async alterarStatus(req: Request, res: Response): Promise<void> {
    const termo = await this.service.alterarStatus(this.usuario(req), Number(req.params.id), req.body);
    sendSuccess(res, termo);
  }
}