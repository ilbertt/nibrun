import { type PolarConfig, type PolarEnvironment, polarConfig } from '#lib/polar/config.ts';

interface CustomProcessEnv extends PolarEnvironment {
  // Entries here must match the .env.example file
  readonly PORT?: string;
  readonly BILLING_METRICS_PORT?: string;
  readonly AGENT_SOCKET?: string;
  readonly BASE_URL?: string;
  readonly DATABASE_URL: string;
  readonly BETTER_AUTH_SECRET: string;
  readonly TENANT_SECRETS_KEY: string;
  readonly GITHUB_CLIENT_ID: string;
  readonly GITHUB_CLIENT_SECRET: string;
  readonly GOOGLE_CLIENT_ID: string;
  readonly GOOGLE_CLIENT_SECRET: string;
  readonly AGENTID_CLIENT_ID: string;
  readonly AGENTID_CLIENT_SECRET: string;
  readonly S3_ENDPOINT: string;
  readonly VICTORIALOGS_ENDPOINT: string;
  readonly ARTIFACTS_BUCKET: string;
  readonly EXPORTS_BUCKET: string;
  readonly IMPORTS_BUCKET: string;
  readonly EXPORT_RETENTION_DAYS?: string;
  readonly S3_ACCESS_KEY_ID: string;
  readonly S3_SECRET_ACCESS_KEY: string;
  readonly S3_REGION: string;
  readonly APP_HOST_DOMAIN: string;
  readonly CLOUDFLARE_API_TOKEN?: string;
  readonly CLOUDFLARE_ZONE_ID?: string;
}

const DEFAULT_PORT = '3000';
const DEFAULT_BASE_URL = `http://localhost:${DEFAULT_PORT}`;

// Matches the exports bucket's own lifecycle rule, which is what actually removes the object;
// this end only decides how long it is willing to promise. Deployed from the same terraform
// variable, so the two move together rather than this one drifting past the rule.
const DEFAULT_EXPORT_RETENTION_DAYS = '1';

function required(name: keyof CustomProcessEnv): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function optional({
  name,
  defaultValue,
}: {
  name: keyof CustomProcessEnv;
  defaultValue: string;
}): string {
  return process.env[name] || defaultValue;
}

type Env = {
  polar: PolarConfig | null;
  PORT: number;
  BILLING_METRICS_PORT: number | undefined;
  AGENT_SOCKET: string | undefined;
  BASE_URL: URL;
  DATABASE_URL: string;
  BETTER_AUTH_SECRET: string;
  TENANT_SECRETS_KEY: string;
  GITHUB_CLIENT_ID: string;
  GITHUB_CLIENT_SECRET: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  AGENTID_CLIENT_ID: string;
  AGENTID_CLIENT_SECRET: string;
  S3_ENDPOINT: URL;
  VICTORIALOGS_ENDPOINT: URL;
  ARTIFACTS_BUCKET: string;
  EXPORTS_BUCKET: string;
  IMPORTS_BUCKET: string;
  EXPORT_RETENTION_DAYS: number;
  S3_ACCESS_KEY_ID: string;
  S3_SECRET_ACCESS_KEY: string;
  S3_REGION: string;
  APP_HOST_DOMAIN: string;
  CLOUDFLARE_API_TOKEN: string;
  CLOUDFLARE_ZONE_ID: string;
};

function loadEnv(): Env {
  return {
    polar: polarConfig({
      POLAR_SERVER: process.env.POLAR_SERVER,
      POLAR_ACCESS_TOKEN: process.env.POLAR_ACCESS_TOKEN,
      POLAR_WEBHOOK_SECRET: process.env.POLAR_WEBHOOK_SECRET,
      POLAR_FREE_PRODUCT_ID: process.env.POLAR_FREE_PRODUCT_ID,
      POLAR_HOBBY_PRODUCT_ID: process.env.POLAR_HOBBY_PRODUCT_ID,
      POLAR_PRO_PRODUCT_ID: process.env.POLAR_PRO_PRODUCT_ID,
    }),
    AGENT_SOCKET: process.env.AGENT_SOCKET,
    BILLING_METRICS_PORT: process.env.BILLING_METRICS_PORT
      ? Number(process.env.BILLING_METRICS_PORT)
      : undefined,
    PORT: Number(optional({ name: 'PORT', defaultValue: DEFAULT_PORT })),
    BASE_URL: new URL(optional({ name: 'BASE_URL', defaultValue: DEFAULT_BASE_URL })),
    DATABASE_URL: required('DATABASE_URL'),
    BETTER_AUTH_SECRET: required('BETTER_AUTH_SECRET'),
    TENANT_SECRETS_KEY: required('TENANT_SECRETS_KEY'),
    GITHUB_CLIENT_ID: required('GITHUB_CLIENT_ID'),
    GITHUB_CLIENT_SECRET: required('GITHUB_CLIENT_SECRET'),
    GOOGLE_CLIENT_ID: required('GOOGLE_CLIENT_ID'),
    GOOGLE_CLIENT_SECRET: required('GOOGLE_CLIENT_SECRET'),
    AGENTID_CLIENT_ID: required('AGENTID_CLIENT_ID'),
    AGENTID_CLIENT_SECRET: required('AGENTID_CLIENT_SECRET'),
    S3_ENDPOINT: new URL(required('S3_ENDPOINT')),
    VICTORIALOGS_ENDPOINT: new URL(required('VICTORIALOGS_ENDPOINT')),
    ARTIFACTS_BUCKET: required('ARTIFACTS_BUCKET'),
    EXPORTS_BUCKET: required('EXPORTS_BUCKET'),
    IMPORTS_BUCKET: required('IMPORTS_BUCKET'),
    EXPORT_RETENTION_DAYS: Number(
      optional({ name: 'EXPORT_RETENTION_DAYS', defaultValue: DEFAULT_EXPORT_RETENTION_DAYS }),
    ),
    S3_ACCESS_KEY_ID: required('S3_ACCESS_KEY_ID'),
    S3_SECRET_ACCESS_KEY: required('S3_SECRET_ACCESS_KEY'),
    S3_REGION: required('S3_REGION'),
    APP_HOST_DOMAIN: required('APP_HOST_DOMAIN'),
    CLOUDFLARE_API_TOKEN: optional({ name: 'CLOUDFLARE_API_TOKEN', defaultValue: '' }),
    CLOUDFLARE_ZONE_ID: optional({ name: 'CLOUDFLARE_ZONE_ID', defaultValue: '' }),
  };
}

export const env = loadEnv();
