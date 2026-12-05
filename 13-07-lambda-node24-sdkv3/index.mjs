import {
  S3Client,
  ListObjectsV2Command,
  PutObjectCommand
} from '@aws-sdk/client-s3';
import { randomUUID } from 'node:crypto';

// Client inizializzato fuori dall'handler per riutilizzare connessioni tra invocazioni warm
const s3 = new S3Client({});

const BUCKET_NAME = process.env.BUCKET_NAME || '';
const KEY_PREFIX = process.env.KEY_PREFIX || 'demo-notes/';

function jsonResponse(statusCode, payload) {
  return {
    statusCode,
    headers: {
      'content-type': 'application/json; charset=utf-8'
    },
    body: JSON.stringify(payload)
  };
}

function parseJsonBody(event) {
  if (!event.body) {
    return {};
  }
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;
  return JSON.parse(raw);
}

async function handleS3Trigger(records) {
  const processed = records.map((record) => ({
    bucket: record.s3?.bucket?.name,
    key: decodeURIComponent((record.s3?.object?.key || '').replace(/\+/g, ' ')),
    size: record.s3?.object?.size ?? 0
  }));

  console.log('Evento S3 ricevuto:', JSON.stringify(processed));
  return { ok: true, source: 's3-trigger', processed };
}

async function handleListNotes() {
  const result = await s3.send(
    new ListObjectsV2Command({
      Bucket: BUCKET_NAME,
      Prefix: KEY_PREFIX,
      MaxKeys: 20
    })
  );

  const items = (result.Contents || []).map((obj) => ({
    key: obj.Key,
    size: obj.Size,
    lastModified: obj.LastModified
  }));

  return jsonResponse(200, {
    ok: true,
    runtime: process.version,
    architecture: process.arch,
    bucket: BUCKET_NAME,
    count: items.length,
    items
  });
}

async function handleCreateNote(event) {
  let body;
  try {
    body = parseJsonBody(event);
  } catch {
    return jsonResponse(400, {
      ok: false,
      error: 'Body JSON non valido.'
    });
  }

  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const message = typeof body.message === 'string' ? body.message.trim() : '';

  if (!title || !message) {
    return jsonResponse(400, {
      ok: false,
      error: 'I campi "title" e "message" sono obbligatori.'
    });
  }

  const id = randomUUID();
  const key = `${KEY_PREFIX}${id}.json`;
  const document = {
    id,
    title,
    message,
    createdAt: new Date().toISOString()
  };

  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key,
      ContentType: 'application/json; charset=utf-8',
      Body: JSON.stringify(document, null, 2)
    })
  );

  return jsonResponse(201, {
    ok: true,
    key,
    note: document
  });
}

export const handler = async (event) => {
  // 1. Supporto per trigger diretto da evento Amazon S3
  if (Array.isArray(event?.Records) && event.Records[0]?.eventSource === 'aws:s3') {
    return handleS3Trigger(event.Records);
  }

  if (!BUCKET_NAME) {
    return jsonResponse(500, {
      ok: false,
      error: 'Variabile di ambiente BUCKET_NAME non configurata.'
    });
  }

  // 2. Supporto per Lambda Function URL (Payload format v2)
  const method = event?.requestContext?.http?.method || 'GET';
  const path = event?.requestContext?.http?.path || '/';

  try {
    if (method === 'GET' && (path === '/' || path === '/notes')) {
      return await handleListNotes();
    }

    if (method === 'POST' && (path === '/' || path === '/notes')) {
      return await handleCreateNote(event);
    }

    return jsonResponse(404, {
      ok: false,
      error: `Rotta non trovata: ${method} ${path}`
    });
  } catch (err) {
    console.error('Errore esecuzione Lambda:', err);
    return jsonResponse(500, {
      ok: false,
      error: 'Errore interno durante l\'accesso a S3.'
    });
  }
};
