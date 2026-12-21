const dotenv = require('dotenv');
dotenv.config();

const buildConfig = (override = {}) => {
  const base = process.env.DATABASE_URL
    ? {
        use_env_variable: 'DATABASE_URL',
        dialect: 'postgres',
      }
    : {
        username: process.env.POSTGRES_USER || 'taskflow_user',
        password: process.env.POSTGRES_PASSWORD || 'taskflow_password',
        database: process.env.POSTGRES_DB || 'taskflow',
        host: process.env.POSTGRES_HOST || 'localhost',
        port: Number(process.env.POSTGRES_PORT || 5432),
        dialect: 'postgres',
      };

  return {
    ...base,
    migrationStorageTableName: 'sequelize_meta',
    seederStorage: 'sequelize',
    seederStorageTableName: 'sequelize_data',
    ...override,
  };
};

module.exports = {
  development: buildConfig({ logging: console.log }),
  test: buildConfig({ logging: false }),
  production: buildConfig({
    logging: false,
    dialectOptions:
      process.env.POSTGRES_SSL === 'true'
        ? { ssl: { require: true, rejectUnauthorized: false } }
        : undefined,
  }),
};
