'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('project_members', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false,
      },
      project_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: {
          model: 'projects',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      user_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: {
          model: 'users',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      project_role: {
        type: Sequelize.ENUM('OWNER', 'MEMBER'),
        allowNull: false,
        defaultValue: 'MEMBER',
      },
      joined_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn('NOW'),
      },
    });

    await queryInterface.addIndex('project_members', ['project_id', 'user_id'], {
      name: 'uq_project_members_project_user',
      unique: true,
    });
    await queryInterface.addIndex('project_members', ['user_id'], {
      name: 'idx_project_members_user_id',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('project_members');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_project_members_project_role";');
  },
};
