import { getPool, resetPool } from './db.mjs';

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

function extractRoute(event) {
  // Supporta sia API Gateway HTTP API v2 / Function URL sia REST API v1
  const method =
    event?.requestContext?.http?.method || event?.httpMethod || 'GET';
  const rawPath =
    event?.requestContext?.http?.path || event?.rawPath || event?.path || '/';
  const normalizedPath = rawPath.length > 1 ? rawPath.replace(/\/+$/, '') : rawPath;
  return { method: method.toUpperCase(), path: normalizedPath };
}

async function handleHealth() {
  const db = await getPool();
  const [rows] = await db.query('SELECT 1 AS ok, NOW() AS serverTime');
  return jsonResponse(200, {
    ok: true,
    database: 'connected',
    viaProxy: Boolean(process.env.RDS_PROXY_ENDPOINT),
    runtime: process.version,
    serverTime: rows[0]?.serverTime
  });
}

async function handleListUsers() {
  const db = await getPool();
  const [rows] = await db.query(
    'SELECT id, name, email, created_at AS createdAt FROM users ORDER BY id DESC LIMIT 50'
  );
  return jsonResponse(200, {
    ok: true,
    count: rows.length,
    users: rows
  });
}

async function handleCreateUser(event) {
  let body;
  try {
    body = parseJsonBody(event);
  } catch {
    return jsonResponse(400, {
      ok: false,
      error: 'Body JSON non valido.'
    });
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';

  if (!name || !email || !email.includes('@')) {
    return jsonResponse(400, {
      ok: false,
      error: 'I campi "name" e "email" validi sono obbligatori.'
    });
  }

  const db = await getPool();
  const [result] = await db.execute(
    'INSERT INTO users (name, email) VALUES (?, ?)',
    [name, email]
  );

  return jsonResponse(201, {
    ok: true,
    user: {
      id: result.insertId,
      name,
      email
    }
  });
}

export const handler = async (event) => {
  const { method, path } = extractRoute(event);

  try {
    if (method === 'GET' && path === '/health') {
      return await handleHealth();
    }

    if (method === 'GET' && path === '/users') {
      return await handleListUsers();
    }

    if (method === 'POST' && path === '/users') {
      return await handleCreateUser(event);
    }

    return jsonResponse(404, {
      ok: false,
      error: `Rotta non trovata: ${method} ${path}`
    });
  } catch (err) {
    console.error('Errore handler Lambda + RDS Proxy:', {
      code: err?.code,
      message: err?.message
    });

    if (err?.code === 'ER_DUP_ENTRY') {
      return jsonResponse(409, {
        ok: false,
        error: 'Esiste già un utente registrato con questa email.'
      });
    }

    // Se la password è stata ruotata o la connessione chiusa, svuota la cache per la prossima invocazione
    if (err?.code === 'ER_ACCESS_DENIED_ERROR' || err?.code === 'PROTOCOL_CONNECTION_LOST') {
      await resetPool();
    }

    return jsonResponse(500, {
      ok: false,
      error: 'Errore interno di connessione al database.'
    });
  }
};
