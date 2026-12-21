'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('processed_events', {
      event_id: {
        type: Sequelize.STRING(255),
        primaryKey: true,
        allowNull: false,
      },
      event_type: {
        type: Sequelize.STRING(120),
        allowNull: false,
      },
      consumer_name: {
        type: Sequelize.STRING(120),
        allowNull: false,
      },
      processed_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn('NOW'),
      },
    });

    await queryInterface.addIndex('processed_events', ['processed_at'], {
      name: 'idx_processed_events_processed_at',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('processed_events');
  },
};
