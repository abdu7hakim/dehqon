import path from 'node:path'
import 'dotenv/config'
import { z } from 'zod'

const backendRoot = path.resolve(import.meta.dirname, '../..')

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(8000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_PATH: z.string().min(1).default('./data/dehqon.db'),
  JWT_SECRET: z.string().min(16).default('dev-only-dehqon-ai-secret-key-change-in-prod'),
  ACCESS_TOKEN_EXPIRES_IN: z.string().default('1d'),
  REFRESH_TOKEN_EXPIRES_IN: z.string().default('30d'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  GEMINI_API_KEY: z.string().default(''),
  PAYME_MERCHANT_ID: z.string().default(''),
  PAYME_SECRET_KEY: z.string().default(''),
  CLICK_MERCHANT_ID: z.string().default(''),
  CLICK_SECRET_KEY: z.string().default(''),
  CLICK_SERVICE_ID: z.string().default(''),
})

const parsed = envSchema.parse(process.env)

export const env = {
  ...parsed,
  DATABASE_PATH:
    parsed.DATABASE_PATH === ':memory:'
      ? ':memory:'
      : path.isAbsolute(parsed.DATABASE_PATH)
        ? parsed.DATABASE_PATH
        : path.resolve(backendRoot, parsed.DATABASE_PATH),
}
