import { Request, Response } from 'express';
import { UnauthorizedError } from '../../shared/errors/AppError';
import { buildPaginationMeta, sendSuccess } from '../../shared/utils/http';
import { ProjectService } from './project.service';
import {
  AddProjectMembersDTO,
  CreateProjectDTO,
  ListProjectsQueryDTO,
  UpdateProjectDTO,
} from './project.schemas';

export class ProjectController {
  constructor(private readonly projectService: ProjectService) {}

  public create = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    const created = await this.projectService.createProject(req.body as CreateProjectDTO, req.user);
    sendSuccess(res, created, 'Project created successfully', 201);
  };

  public list = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    const query = req.query as unknown as ListProjectsQueryDTO;
    const result = await this.projectService.listProjects(query, req.user);
    sendSuccess(
      res,
      result.items,
      'Projects retrieved successfully',
      200,
      buildPaginationMeta(result.totalItems, result.page, result.limit)
    );
  };

  public getById = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    const project = await this.projectService.getProjectDetails(String(req.params.id), req.user);
    sendSuccess(res, project, 'Project retrieved successfully');
  };

  public update = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    const updated = await this.projectService.updateProject(
      String(req.params.id),
      req.body as UpdateProjectDTO,
      req.user
    );
    sendSuccess(res, updated, 'Project updated successfully');
  };

  public remove = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    await this.projectService.deleteProject(String(req.params.id), req.user);
    sendSuccess(res, { id: req.params.id }, 'Project deleted successfully');
  };

  public addMembers = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    const body = req.body as AddProjectMembersDTO;
    const members = await this.projectService.addMembers(
      String(req.params.id),
      body.userIds,
      req.user
    );
    sendSuccess(res, members, 'Project members updated successfully', 201);
  };

  public removeMember = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    await this.projectService.removeMember(
      String(req.params.id),
      String(req.params.userId),
      req.user
    );
    sendSuccess(res, { userId: req.params.userId }, 'Member removed from project');
  };
}
