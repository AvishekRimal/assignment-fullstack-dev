import { Sequelize, Transaction } from 'sequelize';
import { env, isProd } from './env';
import { logger } from './logger';

const commonOptions = {
  dialect: 'postgres' as const,
  logging: env.NODE_ENV === 'development' ? (sql: string) => logger.debug(sql) : false,
  pool: {
    max: isProd ? 20 : 10,
    min: isProd ? 2 : 0,
    acquire: 30000,
    idle: 10000,
  },
  define: {
    underscored: true,
    timestamps: true,
  },
};

export const sequelize = env.DATABASE_URL
  ? new Sequelize(env.DATABASE_URL, commonOptions)
  : new Sequelize(env.POSTGRES_DB, env.POSTGRES_USER, env.POSTGRES_PASSWORD, {
      ...commonOptions,
      host: env.POSTGRES_HOST,
      port: env.POSTGRES_PORT,
    });

export async function connectDatabase(): Promise<void> {
  await sequelize.authenticate();
  logger.info('PostgreSQL connection established successfully');
}

export async function disconnectDatabase(): Promise<void> {
  await sequelize.close();
  logger.info('PostgreSQL connection closed');
}

export interface TransactionManager {
  runInTransaction<T>(work: (transaction: Transaction) => Promise<T>): Promise<T>;
}

export const sequelizeTransactionManager: TransactionManager = {
  async runInTransaction<T>(work: (transaction: Transaction) => Promise<T>): Promise<T> {
    return sequelize.transaction(async (transaction) => work(transaction));
  },
};
