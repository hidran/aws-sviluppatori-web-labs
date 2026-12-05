import {
  SecretsManagerClient,
  GetSecretValueCommand
} from '@aws-sdk/client-secrets-manager';
import mysql from 'mysql2/promise';

const secretsClient = new SecretsManagerClient({});

// Cache a livello di modulo: sopravvive tra invocazioni warm dello stesso container Lambda
const SECRET_TTL_MS = Number(process.env.SECRET_TTL_MS || 5 * 60 * 1000);
let cachedSecret = null;
let secretExpiresAt = 0;
let pool = null;

/**
 * Carica e memorizza in cache le credenziali DB da AWS Secrets Manager.
 */
export async function loadDbSecret() {
  const now = Date.now();
  if (cachedSecret && now < secretExpiresAt) {
    return cachedSecret;
  }

  const secretArn = process.env.SECRET_ARN;
  if (!secretArn) {
    throw new Error('Variabile di ambiente SECRET_ARN non configurata.');
  }

  const response = await secretsClient.send(
    new GetSecretValueCommand({ SecretId: secretArn })
  );

  if (!response.SecretString) {
    throw new Error('Il segreto recuperato non contiene una SecretString JSON.');
  }

  cachedSecret = JSON.parse(response.SecretString);
  secretExpiresAt = now + SECRET_TTL_MS;
  return cachedSecret;
}

/**
 * Restituisce un pool mysql2 riutilizzabile puntato su Amazon RDS Proxy.
 * Il numero di connessioni locali per container resta basso (default 2)
 * perché il multiplexing e il pooling su larga scala sono gestiti da RDS Proxy.
 */
export async function getPool() {
  if (pool) {
    return pool;
  }

  const secret = await loadDbSecret();
  const host = process.env.RDS_PROXY_ENDPOINT || secret.host;
  const port = Number(process.env.DB_PORT || secret.port || 3306);
  const database = process.env.DB_NAME || secret.dbname || 'corso_app';
  const useSsl = process.env.DB_SSL !== 'false';

  if (!host) {
    throw new Error('Variabile RDS_PROXY_ENDPOINT (o secret.host) non configurata.');
  }

  pool = mysql.createPool({
    host,
    port,
    user: secret.username,
    password: secret.password,
    database,
    waitForConnections: true,
    connectionLimit: Number(process.env.DB_POOL_LIMIT || 2),
    queueLimit: 0,
    connectTimeout: 5000,
    ssl: useSsl ? { rejectUnauthorized: true } : undefined
  });

  return pool;
}

/**
 * Invalida il pool locale in caso di rotazione password o reset connessione.
 */
export async function resetPool() {
  cachedSecret = null;
  secretExpiresAt = 0;
  if (pool) {
    const oldPool = pool;
    pool = null;
    await oldPool.end().catch(() => {});
  }
}
