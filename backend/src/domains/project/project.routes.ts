import { Router } from 'express';
import { authenticate } from '../../shared/middleware/auth';
import { validate } from '../../shared/middleware/validate';
import { asyncHandler } from '../../shared/utils/http';
import { ProjectController } from './project.controller';
import {
  addProjectMembersSchema,
  createProjectSchema,
  listProjectsQuerySchema,
  projectIdParamSchema,
  projectMemberParamSchema,
  updateProjectSchema,
} from './project.schemas';

export function createProjectRouter(controller: ProjectController): Router {
  const router = Router();
  router.use(authenticate);

  router.get('/', validate({ query: listProjectsQuerySchema }), asyncHandler(controller.list));
  router.post('/', validate({ body: createProjectSchema }), asyncHandler(controller.create));
  router.get('/:id', validate({ params: projectIdParamSchema }), asyncHandler(controller.getById));
  router.patch(
    '/:id',
    validate({ params: projectIdParamSchema, body: updateProjectSchema }),
    asyncHandler(controller.update)
  );
  router.delete('/:id', validate({ params: projectIdParamSchema }), asyncHandler(controller.remove));

  // Project Member Management
  router.post(
    '/:id/members',
    validate({ params: projectIdParamSchema, body: addProjectMembersSchema }),
    asyncHandler(controller.addMembers)
  );
  router.delete(
    '/:id/members/:userId',
    validate({ params: projectMemberParamSchema }),
    asyncHandler(controller.removeMember)
  );

  return router;
}
