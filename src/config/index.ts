import dotenv from "dotenv";

dotenv.config();

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function parseTimeout(value: string | undefined, defaultMs = 10000): number {
  if (value === undefined) return defaultMs;
  const parsed = parseInt(value, 10);
  if (isNaN(parsed) || parsed <= 0) return defaultMs;
  return parsed;
}

export const config = {
  ups: {
    clientId: requireEnv("UPS_CLIENT_ID"),
    clientSecret: requireEnv("UPS_CLIENT_SECRET"),
    baseUrl: process.env.UPS_BASE_URL ?? "https://onlinetools.ups.com",
    timeoutMs: parseTimeout(process.env.UPS_TIMEOUT_MS),
  },
} as const;
