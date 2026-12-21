'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('task_activities', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false,
      },
      task_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: {
          model: 'tasks',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      performed_by: {
        type: Sequelize.UUID,
        allowNull: false,
        references: {
          model: 'users',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      action: {
        type: Sequelize.ENUM(
          'CREATED',
          'ASSIGNED',
          'UNASSIGNED',
          'STATUS_CHANGED',
          'PRIORITY_CHANGED',
          'DETAILS_UPDATED'
        ),
        allowNull: false,
      },
      previous_value: {
        type: Sequelize.JSONB,
        allowNull: true,
      },
      new_value: {
        type: Sequelize.JSONB,
        allowNull: true,
      },
      description: {
        type: Sequelize.STRING(500),
        allowNull: false,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn('NOW'),
      },
    });

    await queryInterface.addIndex('task_activities', ['task_id', 'created_at'], {
      name: 'idx_task_activities_task_created_at',
    });
    await queryInterface.addIndex('task_activities', ['performed_by'], {
      name: 'idx_task_activities_performed_by',
    });
    await queryInterface.addIndex('task_activities', ['action'], {
      name: 'idx_task_activities_action',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('task_activities');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_task_activities_action";');
  },
};
