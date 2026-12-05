/**
 * Handler Lambda Node.js 22 ESM per Lab E-03 (AWS SAM + HTTP API + DynamoDB).
 * Supporta GET /items e POST /items con log JSON strutturati compatibili con CloudWatch Log Insights.
 */
import crypto from 'node:crypto';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand, ScanCommand } from '@aws-sdk/lib-dynamodb';

const TABLE_NAME = process.env.TABLE_NAME;
const docClient = DynamoDBDocumentClient.from(new DynamoDBClient({}));

function jsonResponse(statusCode, payload) {
  return {
    statusCode,
    headers: {
      'content-type': 'application/json; charset=utf-8'
    },
    body: JSON.stringify(payload)
  };
}

function logEvent(level, message, details = {}) {
  const line = JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    message,
    ...details
  });
  if (level === 'ERROR') {
    console.error(line);
  } else {
    console.log(line);
  }
}

export async function handler(event, context = {}) {
  const startMs = Date.now();
  const method = event?.requestContext?.http?.method || 'GET';
  const route = event?.rawPath || '/items';
  const requestId = context?.awsRequestId || 'local';

  if (!TABLE_NAME) {
    logEvent('ERROR', 'missing_table_name', { requestId, method, route, statusCode: 500 });
    return jsonResponse(500, { error: 'Variabile di ambiente TABLE_NAME non configurata' });
  }

  try {
    if (method === 'GET' && route === '/items') {
      // Nota: in questa demo usiamo Scan con Limit per semplicità; su tabelle grandi usate Query con chiave partizione.
      const result = await docClient.send(
        new ScanCommand({
          TableName: TABLE_NAME,
          Limit: 50
        })
      );

      const items = result.Items ?? [];
      logEvent('INFO', 'items_listed', {
        requestId,
        method,
        route,
        statusCode: 200,
        count: items.length,
        durationMs: Date.now() - startMs
      });

      return jsonResponse(200, { count: items.length, items });
    }

    if (method === 'POST' && route === '/items') {
      let body;
      try {
        body = event.body ? JSON.parse(event.body) : {};
      } catch {
        logEvent('WARN', 'invalid_json_body', {
          requestId,
          method,
          route,
          statusCode: 400,
          durationMs: Date.now() - startMs
        });
        return jsonResponse(400, { error: 'Il corpo della richiesta deve essere JSON valido' });
      }

      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const notes = typeof body.notes === 'string' ? body.notes.trim() : '';

      if (!title) {
        logEvent('WARN', 'missing_title', {
          requestId,
          method,
          route,
          statusCode: 400,
          durationMs: Date.now() - startMs
        });
        return jsonResponse(400, { error: 'Il campo obbligatorio "title" è mancante o vuoto' });
      }

      const item = {
        id: crypto.randomUUID(),
        title,
        notes,
        createdAt: new Date().toISOString()
      };

      await docClient.send(
        new PutCommand({
          TableName: TABLE_NAME,
          Item: item
        })
      );

      logEvent('INFO', 'item_created', {
        requestId,
        method,
        route,
        statusCode: 201,
        itemId: item.id,
        durationMs: Date.now() - startMs
      });

      return jsonResponse(201, item);
    }

    logEvent('WARN', 'route_not_found', {
      requestId,
      method,
      route,
      statusCode: 404,
      durationMs: Date.now() - startMs
    });
    return jsonResponse(404, { error: `Rotta non trovata: ${method} ${route}` });
  } catch (error) {
    logEvent('ERROR', 'unhandled_error', {
      requestId,
      method,
      route,
      statusCode: 500,
      durationMs: Date.now() - startMs,
      error: {
        name: error?.name || 'Error',
        message: error?.message || String(error)
      }
    });
    return jsonResponse(500, { error: 'Errore interno del server' });
  }
}
