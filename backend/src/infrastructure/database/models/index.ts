import {
  DataTypes,
  Model,
  InferAttributes,
  InferCreationAttributes,
  CreationOptional,
  ForeignKey,
  NonAttribute,
} from 'sequelize';
import { sequelize } from '../../../config/database';

export type UserRoleValue = 'ADMIN' | 'MEMBER';
export type ProjectStatusValue = 'ACTIVE' | 'ARCHIVED' | 'COMPLETED';
export type ProjectRoleValue = 'OWNER' | 'MEMBER';
export type TaskStatusValue = 'TODO' | 'IN_PROGRESS' | 'COMPLETED';
export type TaskPriorityValue = 'LOW' | 'MEDIUM' | 'HIGH';
export type ActivityActionValue =
  | 'CREATED'
  | 'ASSIGNED'
  | 'UNASSIGNED'
  | 'STATUS_CHANGED'
  | 'PRIORITY_CHANGED'
  | 'DETAILS_UPDATED';
export type NotificationTypeValue =
  | 'TASK_ASSIGNED'
  | 'TASK_DUE_SOON'
  | 'TASK_OVERDUE'
  | 'TASK_STATUS_CHANGED';
export type OutboxEventStatusValue = 'PENDING' | 'SENT' | 'FAILED';

export class UserModel extends Model<
  InferAttributes<UserModel>,
  InferCreationAttributes<UserModel>
> {
  declare id: CreationOptional<string>;
  declare name: string;
  declare email: string;
  declare passwordHash: string;
  declare role: CreationOptional<UserRoleValue>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare profile?: NonAttribute<UserProfileModel>;
  declare ownedProjects?: NonAttribute<ProjectModel[]>;
  declare projects?: NonAttribute<ProjectModel[]>;
  declare ProjectMemberModel?: NonAttribute<ProjectMemberModel>;
}

export class UserProfileModel extends Model<
  InferAttributes<UserProfileModel>,
  InferCreationAttributes<UserProfileModel>
> {
  declare id: CreationOptional<string>;
  declare userId: ForeignKey<UserModel['id']>;
  declare jobTitle: CreationOptional<string | null>;
  declare bio: CreationOptional<string | null>;
  declare avatarUrl: CreationOptional<string | null>;
  declare emailNotificationsEnabled: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare user?: NonAttribute<UserModel>;
}

export class ProjectModel extends Model<
  InferAttributes<ProjectModel>,
  InferCreationAttributes<ProjectModel>
> {
  declare id: CreationOptional<string>;
  declare name: string;
  declare description: CreationOptional<string | null>;
  declare status: CreationOptional<ProjectStatusValue>;
  declare createdBy: ForeignKey<UserModel['id']>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare creator?: NonAttribute<UserModel>;
  declare members?: NonAttribute<UserModel[]>;
  declare memberships?: NonAttribute<ProjectMemberModel[]>;
  declare tasks?: NonAttribute<TaskModel[]>;
}

export class ProjectMemberModel extends Model<
  InferAttributes<ProjectMemberModel>,
  InferCreationAttributes<ProjectMemberModel>
> {
  declare id: CreationOptional<string>;
  declare projectId: ForeignKey<ProjectModel['id']>;
  declare userId: ForeignKey<UserModel['id']>;
  declare projectRole: CreationOptional<ProjectRoleValue>;
  declare joinedAt: CreationOptional<Date>;

  declare user?: NonAttribute<UserModel>;
  declare project?: NonAttribute<ProjectModel>;
}

export class TaskModel extends Model<
  InferAttributes<TaskModel>,
  InferCreationAttributes<TaskModel>
> {
  declare id: CreationOptional<string>;
  declare projectId: ForeignKey<ProjectModel['id']>;
  declare title: string;
  declare description: CreationOptional<string | null>;
  declare status: CreationOptional<TaskStatusValue>;
  declare priority: CreationOptional<TaskPriorityValue>;
  declare assigneeId: CreationOptional<ForeignKey<UserModel['id']> | null>;
  declare createdBy: ForeignKey<UserModel['id']>;
  declare dueDate: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare project?: NonAttribute<ProjectModel>;
  declare assignee?: NonAttribute<UserModel | null>;
  declare creator?: NonAttribute<UserModel>;
  declare activities?: NonAttribute<TaskActivityModel[]>;
}

export class TaskActivityModel extends Model<
  InferAttributes<TaskActivityModel>,
  InferCreationAttributes<TaskActivityModel>
> {
  declare id: CreationOptional<string>;
  declare taskId: ForeignKey<TaskModel['id']>;
  declare performedBy: ForeignKey<UserModel['id']>;
  declare action: ActivityActionValue;
  declare previousValue: CreationOptional<Record<string, unknown> | null>;
  declare newValue: CreationOptional<Record<string, unknown> | null>;
  declare description: string;
  declare createdAt: CreationOptional<Date>;

  declare task?: NonAttribute<TaskModel>;
  declare actor?: NonAttribute<UserModel>;
}

export class NotificationModel extends Model<
  InferAttributes<NotificationModel>,
  InferCreationAttributes<NotificationModel>
> {
  declare id: CreationOptional<string>;
  declare userId: ForeignKey<UserModel['id']>;
  declare taskId: CreationOptional<ForeignKey<TaskModel['id']> | null>;
  declare type: NotificationTypeValue;
  declare title: string;
  declare message: string;
  declare isRead: CreationOptional<boolean>;
  declare eventId: CreationOptional<string | null>;
  declare emailSentAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare user?: NonAttribute<UserModel>;
  declare task?: NonAttribute<TaskModel | null>;
}

export class ProcessedEventModel extends Model<
  InferAttributes<ProcessedEventModel>,
  InferCreationAttributes<ProcessedEventModel>
> {
  declare eventId: string;
  declare eventType: string;
  declare consumerName: string;
  declare processedAt: CreationOptional<Date>;
}

export class OutboxEventModel extends Model<
  InferAttributes<OutboxEventModel>,
  InferCreationAttributes<OutboxEventModel>
> {
  declare id: CreationOptional<string>;
  declare eventId: string;
  declare eventType: string;
  declare payload: Record<string, unknown>;
  declare status: CreationOptional<OutboxEventStatusValue>;
  declare attempts: CreationOptional<number>;
  declare lastError: CreationOptional<string | null>;
  declare nextAttemptAt: CreationOptional<Date>;
  declare sentAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

UserModel.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
    },
    passwordHash: {
      type: DataTypes.STRING(255),
      allowNull: false,
      field: 'password_hash',
    },
    role: {
      type: DataTypes.ENUM('ADMIN', 'MEMBER'),
      allowNull: false,
      defaultValue: 'MEMBER',
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'created_at',
    },
    updatedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'updated_at',
    },
  },
  {
    sequelize,
    tableName: 'users',
    modelName: 'User',
    underscored: true,
  }
);

UserProfileModel.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      unique: true,
      field: 'user_id',
    },
    jobTitle: {
      type: DataTypes.STRING(120),
      allowNull: true,
      field: 'job_title',
    },
    bio: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    avatarUrl: {
      type: DataTypes.STRING(500),
      allowNull: true,
      field: 'avatar_url',
    },
    emailNotificationsEnabled: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: 'email_notifications_enabled',
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'created_at',
    },
    updatedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'updated_at',
    },
  },
  {
    sequelize,
    tableName: 'user_profiles',
    modelName: 'UserProfile',
    underscored: true,
  }
);

ProjectModel.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING(160),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM('ACTIVE', 'ARCHIVED', 'COMPLETED'),
      allowNull: false,
      defaultValue: 'ACTIVE',
    },
    createdBy: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'created_by',
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'created_at',
    },
    updatedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'updated_at',
    },
  },
  {
    sequelize,
    tableName: 'projects',
    modelName: 'Project',
    underscored: true,
  }
);

ProjectMemberModel.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    projectId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'project_id',
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'user_id',
    },
    projectRole: {
      type: DataTypes.ENUM('OWNER', 'MEMBER'),
      allowNull: false,
      defaultValue: 'MEMBER',
      field: 'project_role',
    },
    joinedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      field: 'joined_at',
    },
  },
  {
    sequelize,
    tableName: 'project_members',
    modelName: 'ProjectMember',
    underscored: true,
    timestamps: false,
  }
);

TaskModel.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    projectId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'project_id',
    },
    title: {
      type: DataTypes.STRING(200),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM('TODO', 'IN_PROGRESS', 'COMPLETED'),
      allowNull: false,
      defaultValue: 'TODO',
    },
    priority: {
      type: DataTypes.ENUM('LOW', 'MEDIUM', 'HIGH'),
      allowNull: false,
      defaultValue: 'MEDIUM',
    },
    assigneeId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'assignee_id',
    },
    createdBy: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'created_by',
    },
    dueDate: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'due_date',
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'created_at',
    },
    updatedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'updated_at',
    },
  },
  {
    sequelize,
    tableName: 'tasks',
    modelName: 'Task',
    underscored: true,
  }
);

TaskActivityModel.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    taskId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'task_id',
    },
    performedBy: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'performed_by',
    },
    action: {
      type: DataTypes.ENUM(
        'CREATED',
        'ASSIGNED',
        'UNASSIGNED',
        'STATUS_CHANGED',
        'PRIORITY_CHANGED',
        'DETAILS_UPDATED'
      ),
      allowNull: false,
    },
    previousValue: {
      type: DataTypes.JSONB,
      allowNull: true,
      field: 'previous_value',
    },
    newValue: {
      type: DataTypes.JSONB,
      allowNull: true,
      field: 'new_value',
    },
    description: {
      type: DataTypes.STRING(500),
      allowNull: false,
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      field: 'created_at',
    },
  },
  {
    sequelize,
    tableName: 'task_activities',
    modelName: 'TaskActivity',
    underscored: true,
    updatedAt: false,
  }
);

NotificationModel.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'user_id',
    },
    taskId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'task_id',
    },
    type: {
      type: DataTypes.ENUM(
        'TASK_ASSIGNED',
        'TASK_DUE_SOON',
        'TASK_OVERDUE',
        'TASK_STATUS_CHANGED'
      ),
      allowNull: false,
    },
    title: {
      type: DataTypes.STRING(200),
      allowNull: false,
    },
    message: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    isRead: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: 'is_read',
    },
    eventId: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: 'event_id',
    },
    emailSentAt: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,
      field: 'email_sent_at',
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'created_at',
    },
    updatedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'updated_at',
    },
  },
  {
    sequelize,
    tableName: 'notifications',
    modelName: 'Notification',
    underscored: true,
  }
);

ProcessedEventModel.init(
  {
    eventId: {
      type: DataTypes.STRING(255),
      primaryKey: true,
      field: 'event_id',
    },
    eventType: {
      type: DataTypes.STRING(120),
      allowNull: false,
      field: 'event_type',
    },
    consumerName: {
      type: DataTypes.STRING(120),
      allowNull: false,
      field: 'consumer_name',
    },
    processedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      field: 'processed_at',
    },
  },
  {
    sequelize,
    tableName: 'processed_events',
    modelName: 'ProcessedEvent',
    underscored: true,
    timestamps: false,
  }
);

OutboxEventModel.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    eventId: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
      field: 'event_id',
    },
    eventType: {
      type: DataTypes.STRING(120),
      allowNull: false,
      field: 'event_type',
    },
    payload: {
      type: DataTypes.JSONB,
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM('PENDING', 'SENT', 'FAILED'),
      allowNull: false,
      defaultValue: 'PENDING',
    },
    attempts: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    lastError: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'last_error',
    },
    nextAttemptAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      field: 'next_attempt_at',
    },
    sentAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'sent_at',
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'created_at',
    },
    updatedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'updated_at',
    },
  },
  {
    sequelize,
    tableName: 'outbox_events',
    modelName: 'OutboxEvent',
    underscored: true,
  }
);

// ============================================================================
// Associations
// ============================================================================

// One-to-One: User <-> UserProfile
UserModel.hasOne(UserProfileModel, {
  foreignKey: 'userId',
  as: 'profile',
  onDelete: 'CASCADE',
});
UserProfileModel.belongsTo(UserModel, {
  foreignKey: 'userId',
  as: 'user',
});

// One-to-Many: User (creator) -> Projects
UserModel.hasMany(ProjectModel, {
  foreignKey: 'createdBy',
  as: 'ownedProjects',
});
ProjectModel.belongsTo(UserModel, {
  foreignKey: 'createdBy',
  as: 'creator',
});

// Many-to-Many: Projects <-> Users through ProjectMembers
ProjectModel.belongsToMany(UserModel, {
  through: ProjectMemberModel,
  foreignKey: 'projectId',
  otherKey: 'userId',
  as: 'members',
});
UserModel.belongsToMany(ProjectModel, {
  through: ProjectMemberModel,
  foreignKey: 'userId',
  otherKey: 'projectId',
  as: 'projects',
});

ProjectModel.hasMany(ProjectMemberModel, {
  foreignKey: 'projectId',
  as: 'memberships',
  onDelete: 'CASCADE',
});
ProjectMemberModel.belongsTo(ProjectModel, {
  foreignKey: 'projectId',
  as: 'project',
});
ProjectMemberModel.belongsTo(UserModel, {
  foreignKey: 'userId',
  as: 'user',
});

// One-to-Many: Project -> Tasks
ProjectModel.hasMany(TaskModel, {
  foreignKey: 'projectId',
  as: 'tasks',
  onDelete: 'CASCADE',
});
TaskModel.belongsTo(ProjectModel, {
  foreignKey: 'projectId',
  as: 'project',
});

// One-to-Many: User -> Tasks (assignee and creator)
UserModel.hasMany(TaskModel, {
  foreignKey: 'assigneeId',
  as: 'assignedTasks',
});
TaskModel.belongsTo(UserModel, {
  foreignKey: 'assigneeId',
  as: 'assignee',
});
UserModel.hasMany(TaskModel, {
  foreignKey: 'createdBy',
  as: 'createdTasks',
});
TaskModel.belongsTo(UserModel, {
  foreignKey: 'createdBy',
  as: 'creator',
});

// One-to-Many: Task -> TaskActivities
TaskModel.hasMany(TaskActivityModel, {
  foreignKey: 'taskId',
  as: 'activities',
  onDelete: 'CASCADE',
});
TaskActivityModel.belongsTo(TaskModel, {
  foreignKey: 'taskId',
  as: 'task',
});

// One-to-Many: User -> TaskActivities
UserModel.hasMany(TaskActivityModel, {
  foreignKey: 'performedBy',
  as: 'taskActivities',
});
TaskActivityModel.belongsTo(UserModel, {
  foreignKey: 'performedBy',
  as: 'actor',
});

// One-to-Many: User -> Notifications, Task -> Notifications
UserModel.hasMany(NotificationModel, {
  foreignKey: 'userId',
  as: 'notifications',
  onDelete: 'CASCADE',
});
NotificationModel.belongsTo(UserModel, {
  foreignKey: 'userId',
  as: 'user',
});
TaskModel.hasMany(NotificationModel, {
  foreignKey: 'taskId',
  as: 'notifications',
  onDelete: 'SET NULL',
});
NotificationModel.belongsTo(TaskModel, {
  foreignKey: 'taskId',
  as: 'task',
});

export const models = {
  UserModel,
  UserProfileModel,
  ProjectModel,
  ProjectMemberModel,
  TaskModel,
  TaskActivityModel,
  NotificationModel,
  ProcessedEventModel,
  OutboxEventModel,
};
