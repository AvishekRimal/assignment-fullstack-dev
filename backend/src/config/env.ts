import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'http', 'debug']).default('info'),

  DATABASE_URL: z.string().optional(),
  POSTGRES_HOST: z.string().default('localhost'),
  POSTGRES_PORT: z.coerce.number().int().positive().default(5432),
  POSTGRES_DB: z.string().default('taskflow'),
  POSTGRES_USER: z.string().default('taskflow_user'),
  POSTGRES_PASSWORD: z.string().default('taskflow_password'),

  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters').default('dev-only-change-me-taskflow-secret-key'),
  JWT_EXPIRES_IN: z.string().default('1d'),

  RABBITMQ_URL: z.string().default('amqp://taskflow_mq:taskflow_mq_password@localhost:5672'),
  RABBITMQ_MAX_RETRIES: z.coerce.number().int().min(1).max(10).default(3),
  RABBITMQ_RETRY_DELAY_MS: z.coerce.number().int().min(500).default(5000),
  RABBITMQ_RUN_CONSUMER_IN_PROCESS: z
    .string()
    .transform((v) => v === 'true')
    .default('true'),

  DUE_REMINDER_INTERVAL_MS: z.coerce.number().int().min(10000).default(300000),
  DUE_REMINDER_WINDOW_HOURS: z.coerce.number().int().min(1).default(24),

  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().default('TaskFlow <noreply@taskflow.local>'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

if (env.NODE_ENV === 'production' && env.JWT_SECRET.startsWith('dev-only-')) {
  throw new Error('JWT_SECRET must be explicitly configured in production');
}

export const isProd = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
