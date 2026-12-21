'use strict';

const bcrypt = require('bcryptjs');

const IDS = {
  admin: '11111111-1111-4111-8111-111111111101',
  alice: '11111111-1111-4111-8111-111111111102',
  bob: '11111111-1111-4111-8111-111111111103',
  carol: '11111111-1111-4111-8111-111111111104',

  projPlatform: '22222222-2222-4222-8222-222222222201',
  projMobile: '22222222-2222-4222-8222-222222222202',

  task1: '33333333-3333-4333-8333-333333333301',
  task2: '33333333-3333-4333-8333-333333333302',
  task3: '33333333-3333-4333-8333-333333333303',
  task4: '33333333-3333-4333-8333-333333333304',
  task5: '33333333-3333-4333-8333-333333333305',
};

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 18 * 60 * 60 * 1000);
    const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const passwordHash = await bcrypt.hash('Password123!', 10);

    await queryInterface.bulkInsert(
      'users',
      [
        {
          id: IDS.admin,
          name: 'Admin User',
          email: 'admin@taskflow.local',
          password_hash: passwordHash,
          role: 'ADMIN',
          created_at: now,
          updated_at: now,
        },
        {
          id: IDS.alice,
          name: 'Alice Johnson',
          email: 'alice@taskflow.local',
          password_hash: passwordHash,
          role: 'MEMBER',
          created_at: now,
          updated_at: now,
        },
        {
          id: IDS.bob,
          name: 'Bob Smith',
          email: 'bob@taskflow.local',
          password_hash: passwordHash,
          role: 'MEMBER',
          created_at: now,
          updated_at: now,
        },
        {
          id: IDS.carol,
          name: 'Carol Davis',
          email: 'carol@taskflow.local',
          password_hash: passwordHash,
          role: 'MEMBER',
          created_at: now,
          updated_at: now,
        },
      ],
      { ignoreDuplicates: true }
    );

    await queryInterface.bulkInsert(
      'user_profiles',
      [
        {
          id: '44444444-4444-4444-8444-444444444401',
          user_id: IDS.admin,
          job_title: 'Engineering Manager',
          bio: 'Platform administrator overseeing TaskFlow projects and infrastructure.',
          avatar_url: null,
          email_notifications_enabled: true,
          created_at: now,
          updated_at: now,
        },
        {
          id: '44444444-4444-4444-8444-444444444402',
          user_id: IDS.alice,
          job_title: 'Backend Engineer',
          bio: 'Focused on distributed systems, PostgreSQL optimization, and RabbitMQ.',
          avatar_url: null,
          email_notifications_enabled: true,
          created_at: now,
          updated_at: now,
        },
        {
          id: '44444444-4444-4444-8444-444444444403',
          user_id: IDS.bob,
          job_title: 'Frontend Engineer',
          bio: 'Building clean and responsive React + TypeScript experiences.',
          avatar_url: null,
          email_notifications_enabled: true,
          created_at: now,
          updated_at: now,
        },
        {
          id: '44444444-4444-4444-8444-444444444404',
          user_id: IDS.carol,
          job_title: 'QA Engineer',
          bio: 'Quality assurance and automated end-to-end verification.',
          avatar_url: null,
          email_notifications_enabled: true,
          created_at: now,
          updated_at: now,
        },
      ],
      { ignoreDuplicates: true }
    );

    await queryInterface.bulkInsert(
      'projects',
      [
        {
          id: IDS.projPlatform,
          name: 'TaskFlow Core Platform',
          description: 'Backend API, PostgreSQL schema optimization, and RabbitMQ async notification pipeline.',
          status: 'ACTIVE',
          created_by: IDS.admin,
          created_at: now,
          updated_at: now,
        },
        {
          id: IDS.projMobile,
          name: 'Customer Portal Refresh',
          description: 'Redesigning the responsive dashboard, task board, and member collaboration workflows.',
          status: 'ACTIVE',
          created_by: IDS.alice,
          created_at: now,
          updated_at: now,
        },
      ],
      { ignoreDuplicates: true }
    );

    await queryInterface.bulkInsert(
      'project_members',
      [
        { id: '55555555-5555-4555-8555-555555555501', project_id: IDS.projPlatform, user_id: IDS.admin, project_role: 'OWNER', joined_at: now },
        { id: '55555555-5555-4555-8555-555555555502', project_id: IDS.projPlatform, user_id: IDS.alice, project_role: 'MEMBER', joined_at: now },
        { id: '55555555-5555-4555-8555-555555555503', project_id: IDS.projPlatform, user_id: IDS.bob, project_role: 'MEMBER', joined_at: now },
        { id: '55555555-5555-4555-8555-555555555504', project_id: IDS.projMobile, user_id: IDS.alice, project_role: 'OWNER', joined_at: now },
        { id: '55555555-5555-4555-8555-555555555505', project_id: IDS.projMobile, user_id: IDS.carol, project_role: 'MEMBER', joined_at: now },
      ],
      { ignoreDuplicates: true }
    );

    await queryInterface.bulkInsert(
      'tasks',
      [
        {
          id: IDS.task1,
          project_id: IDS.projPlatform,
          title: 'Design PostgreSQL indexes for task queries',
          description: 'Add composite indexes on (project_id, status, priority) and (due_date, status) to keep filtered listings fast.',
          status: 'COMPLETED',
          priority: 'HIGH',
          assignee_id: IDS.alice,
          created_by: IDS.admin,
          due_date: yesterday,
          created_at: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
          updated_at: yesterday,
        },
        {
          id: IDS.task2,
          project_id: IDS.projPlatform,
          title: 'Configure RabbitMQ retry queue and DLQ',
          description: 'Set up durable topic exchange, TTL retry queue, dead-letter queue, and idempotent consumer.',
          status: 'IN_PROGRESS',
          priority: 'HIGH',
          assignee_id: IDS.alice,
          created_by: IDS.admin,
          due_date: tomorrow,
          created_at: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
          updated_at: now,
        },
        {
          id: IDS.task3,
          project_id: IDS.projPlatform,
          title: 'Build responsive dashboard statistics view',
          description: 'Display project counts, tasks grouped by status, and recently updated tasks.',
          status: 'TODO',
          priority: 'MEDIUM',
          assignee_id: IDS.bob,
          created_by: IDS.admin,
          due_date: nextWeek,
          created_at: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
          updated_at: now,
        },
        {
          id: IDS.task4,
          project_id: IDS.projMobile,
          title: 'Write QA checklist for role-based access',
          description: 'Verify non-members cannot access or assign tasks outside their assigned projects.',
          status: 'IN_PROGRESS',
          priority: 'MEDIUM',
          assignee_id: IDS.carol,
          created_by: IDS.alice,
          due_date: tomorrow,
          created_at: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000),
          updated_at: now,
        },
        {
          id: IDS.task5,
          project_id: IDS.projMobile,
          title: 'Document OpenAPI Swagger schemas',
          description: 'Ensure all auth, project, member, task, activity, and notification endpoints include examples.',
          status: 'TODO',
          priority: 'LOW',
          assignee_id: null,
          created_by: IDS.alice,
          due_date: nextWeek,
          created_at: now,
          updated_at: now,
        },
      ],
      { ignoreDuplicates: true }
    );

    await queryInterface.bulkInsert(
      'task_activities',
      [
        {
          id: '66666666-6666-4666-8666-666666666601',
          task_id: IDS.task1,
          performed_by: IDS.admin,
          action: 'CREATED',
          previous_value: null,
          new_value: JSON.stringify({ title: 'Design PostgreSQL indexes for task queries', status: 'TODO', priority: 'HIGH' }),
          description: 'Task created by Admin User',
          created_at: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
        },
        {
          id: '66666666-6666-4666-8666-666666666602',
          task_id: IDS.task1,
          performed_by: IDS.admin,
          action: 'ASSIGNED',
          previous_value: JSON.stringify({ assigneeId: null }),
          new_value: JSON.stringify({ assigneeId: IDS.alice }),
          description: 'Assigned to Alice Johnson',
          created_at: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000 + 60000),
        },
        {
          id: '66666666-6666-4666-8666-666666666603',
          task_id: IDS.task1,
          performed_by: IDS.alice,
          action: 'STATUS_CHANGED',
          previous_value: JSON.stringify({ status: 'TODO' }),
          new_value: JSON.stringify({ status: 'COMPLETED' }),
          description: 'Status changed from TODO to COMPLETED',
          created_at: yesterday,
        },
        {
          id: '66666666-6666-4666-8666-666666666604',
          task_id: IDS.task2,
          performed_by: IDS.admin,
          action: 'CREATED',
          previous_value: null,
          new_value: JSON.stringify({ title: 'Configure RabbitMQ retry queue and DLQ', status: 'TODO', priority: 'HIGH' }),
          description: 'Task created by Admin User',
          created_at: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
        },
        {
          id: '66666666-6666-4666-8666-666666666605',
          task_id: IDS.task2,
          performed_by: IDS.alice,
          action: 'STATUS_CHANGED',
          previous_value: JSON.stringify({ status: 'TODO' }),
          new_value: JSON.stringify({ status: 'IN_PROGRESS' }),
          description: 'Status changed from TODO to IN_PROGRESS',
          created_at: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
        },
        {
          id: '66666666-6666-4666-8666-666666666606',
          task_id: IDS.task3,
          performed_by: IDS.admin,
          action: 'CREATED',
          previous_value: null,
          new_value: JSON.stringify({ title: 'Build responsive dashboard statistics view', status: 'TODO', priority: 'MEDIUM' }),
          description: 'Task created by Admin User',
          created_at: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
        },
        {
          id: '66666666-6666-4666-8666-666666666607',
          task_id: IDS.task4,
          performed_by: IDS.alice,
          action: 'CREATED',
          previous_value: null,
          new_value: JSON.stringify({ title: 'Write QA checklist for role-based access', status: 'IN_PROGRESS', priority: 'MEDIUM' }),
          description: 'Task created by Alice Johnson',
          created_at: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000),
        },
        {
          id: '66666666-6666-4666-8666-666666666608',
          task_id: IDS.task5,
          performed_by: IDS.alice,
          action: 'CREATED',
          previous_value: null,
          new_value: JSON.stringify({ title: 'Document OpenAPI Swagger schemas', status: 'TODO', priority: 'LOW' }),
          description: 'Task created by Alice Johnson',
          created_at: now,
        },
      ],
      { ignoreDuplicates: true }
    );

    await queryInterface.bulkInsert(
      'notifications',
      [
        {
          id: '77777777-7777-4777-8777-777777777701',
          user_id: IDS.alice,
          task_id: IDS.task2,
          type: 'TASK_ASSIGNED',
          title: 'New task assigned',
          message: 'You were assigned "Configure RabbitMQ retry queue and DLQ" in TaskFlow Core Platform.',
          is_read: false,
          event_id: 'seed-event-task2-assigned',
          created_at: now,
          updated_at: now,
        },
        {
          id: '77777777-7777-4777-8777-777777777702',
          user_id: IDS.bob,
          task_id: IDS.task3,
          type: 'TASK_ASSIGNED',
          title: 'New task assigned',
          message: 'You were assigned "Build responsive dashboard statistics view" in TaskFlow Core Platform.',
          is_read: false,
          event_id: 'seed-event-task3-assigned',
          created_at: now,
          updated_at: now,
        },
      ],
      { ignoreDuplicates: true }
    );
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('notifications', null, {});
    await queryInterface.bulkDelete('task_activities', null, {});
    await queryInterface.bulkDelete('tasks', null, {});
    await queryInterface.bulkDelete('project_members', null, {});
    await queryInterface.bulkDelete('projects', null, {});
    await queryInterface.bulkDelete('user_profiles', null, {});
    await queryInterface.bulkDelete('users', null, {});
  },
};
