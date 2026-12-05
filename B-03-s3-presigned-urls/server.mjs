import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const PORT = Number(process.env.PORT || 3001);
const AWS_REGION = process.env.AWS_REGION || 'eu-south-1';
const S3_BUCKET_NAME = process.env.S3_BUCKET_NAME || '';
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '*';
const PRESIGN_EXPIRES_SECONDS = Number(process.env.PRESIGN_EXPIRES_SECONDS || 120);
const UPLOAD_PREFIX = 'uploads/';
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_CONTENT_TYPES = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['application/pdf', '.pdf'],
]);

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const s3 = new S3Client({ region: AWS_REGION });

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  });
  res.end(body);
}

async function readJsonBody(req) {
  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > 64 * 1024) {
      throw Object.assign(new Error('Payload JSON troppo grande'), { statusCode: 413 });
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf-8').trim();
  if (!raw) {
    throw Object.assign(new Error('Body JSON mancante'), { statusCode: 400 });
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw Object.assign(new Error('Body JSON non valido'), { statusCode: 400 });
  }
}

function sanitizeBaseName(filename) {
  const onlyName = basename(String(filename || 'file'));
  const ext = extname(onlyName);
  const stem = onlyName.slice(0, onlyName.length - ext.length);
  const safeStem = stem
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return safeStem || 'file';
}

function buildSafeObjectKey(filename, contentType) {
  const today = new Date().toISOString().slice(0, 10);
  const ext = ALLOWED_CONTENT_TYPES.get(contentType);
  const safeStem = sanitizeBaseName(filename);
  return `${UPLOAD_PREFIX}${today}/${randomUUID()}-${safeStem}${ext}`;
}

function validateDownloadKey(key) {
  if (!key || typeof key !== 'string') {
    return 'Parametro query "key" obbligatorio';
  }
  if (!key.startsWith(UPLOAD_PREFIX)) {
    return `La chiave deve iniziare con "${UPLOAD_PREFIX}"`;
  }
  if (key.includes('..') || key.includes('\\') || key.startsWith('/')) {
    return 'Chiave S3 non valida';
  }
  return null;
}

function ensureBucketConfigured(res) {
  if (!S3_BUCKET_NAME) {
    sendJson(res, 500, {
      error: 'Configurazione incompleta',
      details: 'Imposta la variabile di ambiente S3_BUCKET_NAME prima di avviare il server.',
    });
    return false;
  }
  return true;
}

async function handlePresignUpload(req, res) {
  if (!ensureBucketConfigured(res)) return;

  const body = await readJsonBody(req);
  const { filename, contentType, sizeBytes } = body;

  if (!filename || typeof filename !== 'string') {
    return sendJson(res, 400, { error: 'Il campo "filename" è obbligatorio' });
  }

  if (!ALLOWED_CONTENT_TYPES.has(contentType)) {
    return sendJson(res, 400, {
      error: 'Content-Type non consentito',
      allowedContentTypes: Array.from(ALLOWED_CONTENT_TYPES.keys()),
    });
  }

  const parsedSize = Number(sizeBytes);
  if (!Number.isInteger(parsedSize) || parsedSize <= 0 || parsedSize > MAX_FILE_SIZE_BYTES) {
    return sendJson(res, 400, {
      error: `Dimensione file non valida: consenti da 1 byte a ${MAX_FILE_SIZE_BYTES} byte (10 MB)`,
    });
  }

  const key = buildSafeObjectKey(filename, contentType);
  const command = new PutObjectCommand({
    Bucket: S3_BUCKET_NAME,
    Key: key,
    ContentType: contentType,
    ContentLength: parsedSize,
  });

  const uploadUrl = await getSignedUrl(s3, command, {
    expiresIn: PRESIGN_EXPIRES_SECONDS,
  });

  return sendJson(res, 200, {
    uploadUrl,
    method: 'PUT',
    bucket: S3_BUCKET_NAME,
    key,
    expiresInSeconds: PRESIGN_EXPIRES_SECONDS,
    requiredHeaders: {
      'Content-Type': contentType,
    },
  });
}

async function handleDownloadUrl(req, res, requestUrl) {
  if (!ensureBucketConfigured(res)) return;

  const key = requestUrl.searchParams.get('key');
  const keyError = validateDownloadKey(key);
  if (keyError) {
    return sendJson(res, 400, { error: keyError });
  }

  const command = new GetObjectCommand({
    Bucket: S3_BUCKET_NAME,
    Key: key,
  });

  const downloadUrl = await getSignedUrl(s3, command, {
    expiresIn: PRESIGN_EXPIRES_SECONDS,
  });

  return sendJson(res, 200, {
    downloadUrl,
    bucket: S3_BUCKET_NAME,
    key,
    expiresInSeconds: PRESIGN_EXPIRES_SECONDS,
  });
}

const server = http.createServer(async (req, res) => {
  const requestUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    });
    return res.end();
  }

  try {
    if (req.method === 'GET' && requestUrl.pathname === '/') {
      const html = await readFile(join(__dirname, 'upload.html'), 'utf-8');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(html);
    }

    if (req.method === 'GET' && requestUrl.pathname === '/health') {
      return sendJson(res, 200, {
        status: 'ok',
        region: AWS_REGION,
        bucketConfigured: Boolean(S3_BUCKET_NAME),
        expiresInSeconds: PRESIGN_EXPIRES_SECONDS,
      });
    }

    if (req.method === 'POST' && requestUrl.pathname === '/uploads/presign') {
      return await handlePresignUpload(req, res);
    }

    if (req.method === 'GET' && requestUrl.pathname === '/uploads/download-url') {
      return await handleDownloadUrl(req, res, requestUrl);
    }

    return sendJson(res, 404, { error: 'Endpoint non trovato' });
  } catch (err) {
    const statusCode = err?.statusCode || 500;
    return sendJson(res, statusCode, {
      error: statusCode === 500 ? 'Errore interno durante la firma S3' : err.message,
    });
  }
});

server.listen(PORT, () => {
  console.log(`Server S3 Presigned URLs attivo su http://localhost:${PORT}`);
  console.log(`Regione AWS: ${AWS_REGION} | Bucket: ${S3_BUCKET_NAME || '(non configurato)'}`);
});
