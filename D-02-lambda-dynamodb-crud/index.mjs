import { randomUUID } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
} from "@aws-sdk/lib-dynamodb";

const TABLE_NAME = process.env.TABLE_NAME || "CourseTasks";

// Client inizializzato fuori dall'handler per riutilizzare le connessioni tra invocazioni warm
const rawClient = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(rawClient, {
  marshallOptions: {
    removeUndefinedValues: true,
  },
});

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
};

function response(statusCode, body) {
  return {
    statusCode,
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  };
}

function getUserId(event) {
  // Se protetta da Cognito JWT Authorizer (Lezione D.4), usa il claim sub verificato
  const jwtSub = event.requestContext?.authorizer?.jwt?.claims?.sub;
  if (jwtSub) {
    return String(jwtSub);
  }
  const headerUser = event.headers?.["x-user-id"] || event.headers?.["X-User-Id"];
  return headerUser ? String(headerUser).trim() : "demo-user";
}

function parseJsonBody(event) {
  if (!event.body) {
    return null;
  }
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, "base64").toString("utf8")
    : event.body;
  return JSON.parse(raw);
}

export const handler = async (event) => {
  const method = event.requestContext?.http?.method || event.httpMethod || "GET";
  const rawPath = event.rawPath || event.path || "/tasks";
  const path = rawPath.replace(/\/+$/, "") || "/";
  const routeKey = event.routeKey || `${method} ${path}`;
  const userId = getUserId(event);

  try {
    // GET /tasks: elenca tutti i task dell'utente usando QueryCommand (mai Scan!)
    if (routeKey === "GET /tasks" || (method === "GET" && path === "/tasks")) {
      const result = await docClient.send(
        new QueryCommand({
          TableName: TABLE_NAME,
          KeyConditionExpression: "userId = :uid",
          ExpressionAttributeValues: {
            ":uid": userId,
          },
          ScanIndexForward: false,
        }),
      );

      return response(200, {
        userId,
        count: result.Items?.length ?? 0,
        items: result.Items ?? [],
      });
    }

    // POST /tasks: crea un nuovo task nella partizione dell'utente
    if (routeKey === "POST /tasks" || (method === "POST" && path === "/tasks")) {
      let payload;
      try {
        payload = parseJsonBody(event);
      } catch {
        return response(400, { error: "Body JSON non valido" });
      }

      if (!payload || typeof payload.title !== "string" || !payload.title.trim()) {
        return response(400, { error: "Il campo 'title' è obbligatorio" });
      }

      const now = new Date().toISOString();
      const item = {
        userId,
        taskId: `task-${randomUUID().slice(0, 8)}`,
        title: payload.title.trim(),
        notes: typeof payload.notes === "string" ? payload.notes.trim() : "",
        status: payload.status === "DONE" ? "DONE" : "OPEN",
        createdAt: now,
      };

      await docClient.send(
        new PutCommand({
          TableName: TABLE_NAME,
          Item: item,
        }),
      );

      return response(201, {
        message: "Task creato con successo",
        item,
      });
    }

    // Estrazione taskId da pathParameters (API Gateway HTTP API) o dal path
    const taskId =
      event.pathParameters?.id ||
      (path.startsWith("/tasks/") ? decodeURIComponent(path.slice("/tasks/".length)) : null);

    // GET /tasks/{id}: legge un singolo task per chiave composta (userId + taskId)
    if (
      taskId &&
      (routeKey === "GET /tasks/{id}" || (method === "GET" && path.startsWith("/tasks/")))
    ) {
      const result = await docClient.send(
        new GetCommand({
          TableName: TABLE_NAME,
          Key: { userId, taskId },
        }),
      );

      if (!result.Item) {
        return response(404, { error: "Task non trovato", taskId });
      }

      return response(200, { item: result.Item });
    }

    // DELETE /tasks/{id}: elimina un singolo task verificando che esista
    if (
      taskId &&
      (routeKey === "DELETE /tasks/{id}" || (method === "DELETE" && path.startsWith("/tasks/")))
    ) {
      try {
        await docClient.send(
          new DeleteCommand({
            TableName: TABLE_NAME,
            Key: { userId, taskId },
            ConditionExpression: "attribute_exists(taskId)",
          }),
        );
      } catch (err) {
        if (err?.name === "ConditionalCheckFailedException") {
          return response(404, { error: "Task non trovato", taskId });
        }
        throw err;
      }

      return response(200, {
        message: "Task eliminato con successo",
        userId,
        taskId,
      });
    }

    return response(404, {
      error: "Rotta non supportata",
      routeKey,
    });
  } catch (err) {
    console.error("Errore CRUD DynamoDB:", err);
    return response(500, {
      error: "Errore interno durante l'accesso a DynamoDB",
    });
  }
};
