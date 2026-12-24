export const swaggerDocument = {
  openapi: '3.0.3',
  info: {
    title: 'TaskFlow API',
    version: '1.0.0',
    description:
      'REST API documentation for TaskFlow – Project & Task Management System with DDD backend architecture, PostgreSQL/Sequelize optimization, and RabbitMQ asynchronous notifications.',
  },
  servers: [
    {
      url: '/api/v1',
      description: 'API v1',
    },
  ],
  tags: [
    { name: 'Health', description: 'Service health check' },
    { name: 'Auth', description: 'Registration and login' },
    { name: 'Users', description: 'User profile management and member lookup' },
    { name: 'Dashboard', description: 'Aggregated workspace statistics' },
    { name: 'Projects', description: 'Project CRUD and listing' },
    { name: 'Project Members', description: 'Manage project collaborators' },
    { name: 'Tasks', description: 'Task CRUD, filtering, and optimized details' },
    { name: 'Task Activities', description: 'Task audit history' },
    { name: 'Notifications', description: 'In-app notifications generated via RabbitMQ' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          error: {
            type: 'object',
            properties: {
              code: { type: 'string', example: 'VALIDATION_ERROR' },
              message: { type: 'string', example: 'Request validation failed' },
              details: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    field: { type: 'string' },
                    message: { type: 'string' },
                  },
                },
              },
            },
          },
        },
      },
      RegisterRequest: {
        type: 'object',
        required: ['name', 'email', 'password'],
        properties: {
          name: { type: 'string', example: 'Jane Doe' },
          email: { type: 'string', format: 'email', example: 'jane@taskflow.local' },
          password: { type: 'string', minLength: 8, example: 'Password123!' },
        },
      },
      LoginRequest: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email', example: 'admin@taskflow.local' },
          password: { type: 'string', example: 'Password123!' },
        },
      },
      UpdateProfileRequest: {
        type: 'object',
        properties: {
          name: { type: 'string', example: 'Jane Doe' },
          jobTitle: { type: 'string', nullable: true, example: 'Senior Backend Engineer' },
          bio: { type: 'string', nullable: true, example: 'Building reliable distributed systems.' },
          avatarUrl: { type: 'string', format: 'uri', nullable: true },
          emailNotificationsEnabled: { type: 'boolean', example: true },
        },
      },
      CreateProjectRequest: {
        type: 'object',
        required: ['name'],
        properties: {
          name: { type: 'string', example: 'Q1 Platform Migration' },
          description: { type: 'string', nullable: true, example: 'Migrate services to new PostgreSQL cluster.' },
          status: { type: 'string', enum: ['ACTIVE', 'ARCHIVED', 'COMPLETED'], example: 'ACTIVE' },
          memberIds: {
            type: 'array',
            items: { type: 'string', format: 'uuid' },
            example: ['11111111-1111-4111-8111-111111111102'],
          },
        },
      },
      UpdateProjectRequest: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          description: { type: 'string', nullable: true },
          status: { type: 'string', enum: ['ACTIVE', 'ARCHIVED', 'COMPLETED'] },
        },
      },
      AddMembersRequest: {
        type: 'object',
        required: ['userIds'],
        properties: {
          userIds: {
            type: 'array',
            minItems: 1,
            items: { type: 'string', format: 'uuid' },
            example: ['11111111-1111-4111-8111-111111111103'],
          },
        },
      },
      CreateTaskRequest: {
        type: 'object',
        required: ['title'],
        properties: {
          title: { type: 'string', example: 'Implement RabbitMQ DLQ monitoring' },
          description: { type: 'string', nullable: true, example: 'Add metrics and retry alerts.' },
          status: { type: 'string', enum: ['TODO', 'IN_PROGRESS', 'COMPLETED'], default: 'TODO' },
          priority: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH'], default: 'MEDIUM' },
          assigneeId: { type: 'string', format: 'uuid', nullable: true },
          dueDate: { type: 'string', nullable: true, example: '2026-12-31T23:59:59.000Z' },
        },
      },
      UpdateTaskRequest: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          description: { type: 'string', nullable: true },
          status: { type: 'string', enum: ['TODO', 'IN_PROGRESS', 'COMPLETED'] },
          priority: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH'] },
          assigneeId: { type: 'string', format: 'uuid', nullable: true },
          dueDate: { type: 'string', nullable: true },
        },
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'Health check endpoint',
        security: [],
        responses: {
          '200': {
            description: 'Service is healthy',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string', example: 'TaskFlow API is running' },
                    data: {
                      type: 'object',
                      properties: {
                        status: { type: 'string', example: 'ok' },
                        environment: { type: 'string', example: 'production' },
                        rabbitmqConnected: { type: 'boolean', example: true },
                        consumerActive: { type: 'boolean', example: true },
                        timestamp: { type: 'string', format: 'date-time' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a new user account (assigned MEMBER role)',
        security: [],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/RegisterRequest' } } },
        },
        responses: {
          '201': { description: 'User registered; returns JWT accessToken and user profile' },
          '400': { description: 'Validation error', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
          '409': { description: 'Email already registered' },
          '429': { description: 'Too many authentication attempts', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
        },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Authenticate and receive a JWT access token',
        security: [],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/LoginRequest' } } },
        },
        responses: {
          '200': { description: 'Login successful' },
          '401': { description: 'Invalid credentials' },
          '429': { description: 'Too many authentication attempts', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
        },
      },
    },
    '/users/me': {
      get: {
        tags: ['Users'],
        summary: 'Retrieve current authenticated user profile',
        responses: { '200': { description: 'Profile retrieved' }, '401': { description: 'Unauthorized' } },
      },
      patch: {
        tags: ['Users'],
        summary: 'Update current user profile information',
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/UpdateProfileRequest' } } },
        },
        responses: { '200': { description: 'Profile updated' } },
      },
    },
    '/users': {
      get: {
        tags: ['Users'],
        summary: 'List/search users for project collaboration assignment',
        parameters: [
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 50 } },
        ],
        responses: { '200': { description: 'Users list' } },
      },
    },
    '/dashboard': {
      get: {
        tags: ['Dashboard'],
        summary: 'Get dashboard overview, task statistics, recent tasks, and unread notifications',
        responses: { '200': { description: 'Dashboard overview data' } },
      },
    },
    '/projects': {
      get: {
        tags: ['Projects'],
        summary: 'List accessible projects with pagination, filtering, and sorting',
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['ACTIVE', 'ARCHIVED', 'COMPLETED'] } },
          { name: 'sortBy', in: 'query', schema: { type: 'string', enum: ['name', 'status', 'createdAt', 'updatedAt'], default: 'createdAt' } },
          { name: 'sortOrder', in: 'query', schema: { type: 'string', enum: ['ASC', 'DESC'], default: 'DESC' } },
        ],
        responses: { '200': { description: 'Paginated project listing' } },
      },
      post: {
        tags: ['Projects'],
        summary: 'Create a new project (creator becomes OWNER member)',
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/CreateProjectRequest' } } },
        },
        responses: { '201': { description: 'Project created' } },
      },
    },
    '/projects/{id}': {
      get: {
        tags: ['Projects'],
        summary: 'Get project details including members and task status summary',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Project details' }, '403': { description: 'Not a project member' }, '404': { description: 'Project not found' } },
      },
      patch: {
        tags: ['Projects'],
        summary: 'Update project (creator or ADMIN only)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/UpdateProjectRequest' } } },
        },
        responses: { '200': { description: 'Project updated' }, '403': { description: 'Forbidden' } },
      },
      delete: {
        tags: ['Projects'],
        summary: 'Delete project (creator or ADMIN only)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Project deleted' }, '403': { description: 'Forbidden' } },
      },
    },
    '/projects/{id}/members': {
      post: {
        tags: ['Project Members'],
        summary: 'Add one or more users to a project (creator or ADMIN only)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/AddMembersRequest' } } },
        },
        responses: { '201': { description: 'Updated members list' }, '403': { description: 'Forbidden' } },
      },
    },
    '/projects/{id}/members/{userId}': {
      delete: {
        tags: ['Project Members'],
        summary: 'Remove a user from a project (creator or ADMIN only)',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          { name: 'userId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: { '200': { description: 'Member removed' }, '422': { description: 'Cannot remove project owner' } },
      },
    },
    '/projects/{projectId}/tasks': {
      get: {
        tags: ['Tasks'],
        summary: 'List tasks under a specific project',
        parameters: [
          { name: 'projectId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['TODO', 'IN_PROGRESS', 'COMPLETED'] } },
          { name: 'priority', in: 'query', schema: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH'] } },
          { name: 'assigneeId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
        ],
        responses: { '200': { description: 'Paginated tasks list' } },
      },
      post: {
        tags: ['Tasks'],
        summary: 'Create a task under a project (publishes RabbitMQ events after DB commit)',
        parameters: [{ name: 'projectId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/CreateTaskRequest' } } },
        },
        responses: {
          '201': { description: 'Task created' },
          '422': { description: 'Assignee is not a member of the project' },
        },
      },
    },
    '/tasks': {
      get: {
        tags: ['Tasks'],
        summary: 'List tasks across all accessible projects with filters and pagination',
        parameters: [
          { name: 'projectId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['TODO', 'IN_PROGRESS', 'COMPLETED'] } },
          { name: 'priority', in: 'query', schema: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH'] } },
          { name: 'assigneeId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'sortBy', in: 'query', schema: { type: 'string', enum: ['title', 'status', 'priority', 'dueDate', 'createdAt', 'updatedAt'] } },
          { name: 'sortOrder', in: 'query', schema: { type: 'string', enum: ['ASC', 'DESC'] } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
        ],
        responses: { '200': { description: 'Paginated tasks list' } },
      },
      post: {
        tags: ['Tasks'],
        summary: 'Create a task specifying projectId in the request body',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                allOf: [
                  { $ref: '#/components/schemas/CreateTaskRequest' },
                  {
                    type: 'object',
                    required: ['projectId'],
                    properties: { projectId: { type: 'string', format: 'uuid' } },
                  },
                ],
              },
            },
          },
        },
        responses: { '201': { description: 'Task created' } },
      },
    },
    '/tasks/{id}/details': {
      get: {
        tags: ['Tasks'],
        summary: 'Optimized Task Details API (task + project + assignee + creator + activity history)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Full optimized task details' }, '404': { description: 'Task not found' } },
      },
    },
    '/tasks/{id}': {
      get: {
        tags: ['Tasks'],
        summary: 'Retrieve task details (alias of /tasks/{id}/details)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Task details' } },
      },
      patch: {
        tags: ['Tasks'],
        summary: 'Update task fields, status, priority, or assignee (records activity history and emits events)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/UpdateTaskRequest' } } },
        },
        responses: { '200': { description: 'Task updated' } },
      },
      delete: {
        tags: ['Tasks'],
        summary: 'Delete a task',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Task deleted' } },
      },
    },
    '/tasks/{id}/activities': {
      get: {
        tags: ['Task Activities'],
        summary: 'Retrieve chronological activity history for a task',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Task activity history' } },
      },
    },
    '/tasks/trigger-due-reminders': {
      post: {
        tags: ['Tasks'],
        summary: 'Trigger due-date reminder scan manually (ADMIN only)',
        responses: { '200': { description: 'Scan executed' }, '403': { description: 'Admin role required' } },
      },
    },
    '/notifications': {
      get: {
        tags: ['Notifications'],
        summary: 'List notifications for the authenticated user',
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
          { name: 'unreadOnly', in: 'query', schema: { type: 'boolean', default: false } },
        ],
        responses: { '200': { description: 'Notifications list with unreadCount' } },
      },
    },
    '/notifications/read-all': {
      patch: {
        tags: ['Notifications'],
        summary: 'Mark all notifications as read',
        responses: { '200': { description: 'All notifications marked read' } },
      },
    },
    '/notifications/{id}/read': {
      patch: {
        tags: ['Notifications'],
        summary: 'Mark a single notification as read',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Notification marked read' } },
      },
    },
  },
} as const;
