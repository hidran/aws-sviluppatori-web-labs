/**
 * Config & Secrets loader per Node.js 22+ ESM (AWS Lambda, ECS Fargate, App Runner).
 * Combina SSM Parameter Store (/myapp/prod/) e AWS Secrets Manager (credenziali DB)
 * con cache in memoria a livello di modulo protetta da TTL.
 */
import { SSMClient, GetParametersByPathCommand } from '@aws-sdk/client-ssm';
import {
  SecretsManagerClient,
  GetSecretValueCommand
} from '@aws-sdk/client-secrets-manager';

const DEFAULT_TTL_MS = Number(process.env.CONFIG_CACHE_TTL_MS || 5 * 60 * 1000);
const DEFAULT_SSM_PREFIX = process.env.SSM_PREFIX || '/myapp/prod/';
const DEFAULT_DB_SECRET_ID = process.env.DB_SECRET_ID || 'myapp/prod/db';

// Client inizializzati a livello di modulo per riutilizzare connessioni HTTP tra invocazioni Lambda
const ssmClient = new SSMClient({});
const secretsClient = new SecretsManagerClient({});

let cachedConfig = null;
let cacheExpiresAt = 0;

/**
 * Legge ricorsivamente tutti i parametri sotto un prefisso SSM (es. /myapp/prod/),
 * decifrando automaticamente eventuali SecureString KMS e gestendo NextToken.
 */
async function fetchSsmParametersByPath(pathPrefix) {
  const normalizedPrefix = pathPrefix.endsWith('/') ? pathPrefix : `${pathPrefix}/`;
  const params = {};
  let nextToken;

  do {
    const response = await ssmClient.send(
      new GetParametersByPathCommand({
        Path: normalizedPrefix,
        Recursive: true,
        WithDecryption: true,
        NextToken: nextToken
      })
    );

    for (const item of response.Parameters ?? []) {
      if (!item.Name) continue;
      const shortKey = item.Name.startsWith(normalizedPrefix)
        ? item.Name.slice(normalizedPrefix.length)
        : item.Name;
      params[shortKey] = item.Value ?? '';
    }

    nextToken = response.NextToken;
  } while (nextToken);

  return params;
}

/**
 * Legge un segreto JSON da AWS Secrets Manager (es. credenziali RDS).
 */
async function fetchDbSecret(secretId) {
  const response = await secretsClient.send(
    new GetSecretValueCommand({
      SecretId: secretId
    })
  );

  if (!response.SecretString) {
    throw new Error(`Il segreto ${secretId} non contiene un payload SecretString valido.`);
  }

  return JSON.parse(response.SecretString);
}

/**
 * Restituisce configurazione SSM e credenziali DB usando la cache in memoria finché il TTL è valido.
 */
export async function loadConfig(options = {}) {
  const {
    ssmPrefix = DEFAULT_SSM_PREFIX,
    dbSecretId = DEFAULT_DB_SECRET_ID,
    ttlMs = DEFAULT_TTL_MS,
    forceRefresh = false
  } = options;

  const now = Date.now();
  if (!forceRefresh && cachedConfig && now < cacheExpiresAt) {
    return cachedConfig;
  }

  const [params, db] = await Promise.all([
    fetchSsmParametersByPath(ssmPrefix),
    fetchDbSecret(dbSecretId)
  ]);

  cachedConfig = Object.freeze({
    params: Object.freeze(params),
    db: Object.freeze(db),
    loadedAt: new Date(now).toISOString()
  });
  cacheExpiresAt = now + ttlMs;

  return cachedConfig;
}

/**
 * Svuota manualmente la cache in memoria (utile nei test o dopo un errore di autenticazione DB).
 */
export function clearConfigCache() {
  cachedConfig = null;
  cacheExpiresAt = 0;
}
