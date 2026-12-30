export interface Env {
  ALLOWED_ORIGINS: string;
  MEDIA_URL: string;
  SITE_URL?: string;
  CATALOG: KVNamespace;
  MEDIA: R2Bucket;
  FIREBASE_PROJECT_ID: string;
  FIREBASE_CLIENT_EMAIL: string;
  FIREBASE_PRIVATE_KEY: string;
  AUTH_SECRET: string;
  META_CAPI_TOKEN?: string;
  TIKTOK_EVENTS_TOKEN?: string;
  YALIDINE_API_ID?: string;
  YALIDINE_API_TOKEN?: string;
  TURNSTILE_SITEKEY?: string;
  TURNSTILE_SECRET?: string;
  WHATSAPP_TOKEN?: string;
  WHATSAPP_PHONE_ID?: string;
  WHATSAPP_TO?: string;
  SITE_CONTROL_SECRET?: string;
}

const REQUIRED = ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY', 'AUTH_SECRET', 'ALLOWED_ORIGINS'] as const;

const isPlaceholder = (v: unknown) => typeof v !== 'string' || !v.trim() || v.includes('REPLACE');

export function missingSettings(env: Env): string[] {
  const missing: string[] = REQUIRED.filter((k) => isPlaceholder(env[k]));
  if (env.AUTH_SECRET && !isPlaceholder(env.AUTH_SECRET) && env.AUTH_SECRET.length < 32) missing.push('AUTH_SECRET (needs 32+ characters)');
  if (!env.CATALOG) missing.push('CATALOG (KV binding)');
  if (!env.MEDIA) missing.push('MEDIA (R2 binding)');
  if (isPlaceholder(env.MEDIA_URL)) missing.push('MEDIA_URL');
  return missing;
}

export const hasValue = (v: string | undefined): v is string => !isPlaceholder(v);
