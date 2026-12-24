'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('notifications', 'email_sent_at', {
      type: Sequelize.DATE,
      allowNull: true,
      defaultValue: null,
    });

    // Backfill historical rows so previously delivered notifications are not re-emailed on replay
    await queryInterface.sequelize.query(
      'UPDATE notifications SET email_sent_at = created_at WHERE email_sent_at IS NULL;'
    );
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('notifications', 'email_sent_at');
  },
};
