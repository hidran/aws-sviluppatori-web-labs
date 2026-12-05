import { randomUUID } from "node:crypto";
import { SQSClient, SendMessageCommand } from "@aws-sdk/client-sqs";

const QUEUE_URL = process.env.QUEUE_URL;
const sqs = new SQSClient({});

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
  if (!QUEUE_URL) {
    console.error("Variabile d'ambiente QUEUE_URL mancante");
    return response(500, { error: "Configurazione QUEUE_URL mancante" });
  }

  let payload;
  try {
    payload = parseJsonBody(event);
  } catch {
    return response(400, { error: "Body JSON non valido" });
  }

  if (!payload || typeof payload.customerEmail !== "string" || !payload.customerEmail.includes("@")) {
    return response(400, { error: "Il campo 'customerEmail' è obbligatorio e deve essere valido" });
  }

  const amount = Number(payload.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return response(400, { error: "Il campo 'amount' deve essere un numero maggiore di zero" });
  }

  const job = {
    orderId: payload.orderId ? String(payload.orderId) : `ord-${randomUUID().slice(0, 8)}`,
    customerEmail: payload.customerEmail.trim(),
    amount,
    items: Array.isArray(payload.items) ? payload.items : [],
    simulateFailure: Boolean(payload.simulateFailure),
    queuedAt: new Date().toISOString(),
  };

  try {
    const result = await sqs.send(
      new SendMessageCommand({
        QueueUrl: QUEUE_URL,
        MessageBody: JSON.stringify(job),
        MessageAttributes: {
          eventType: {
            DataType: "String",
            StringValue: "ORDER_CREATED",
          },
        },
      }),
    );

    // Restituiamo subito 202 Accepted senza attendere la generazione PDF o l'invio email
    return response(202, {
      status: "ACCEPTED",
      message: "Ordine preso in carico per l'elaborazione asincrona",
      orderId: job.orderId,
      sqsMessageId: result.MessageId,
    });
  } catch (err) {
    console.error("Errore invio messaggio a SQS:", err);
    return response(500, {
      error: "Impossibile accodare l'ordine in questo momento",
    });
  }
};
