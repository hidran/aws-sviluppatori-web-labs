// Worker Lambda attivato da SQS Event Source Mapping con "Report batch item failures" abilitato.
// Elabora ogni record in modo indipendente e restituisce solo gli ID falliti in batchItemFailures,
// così i messaggi elaborati con successo vengono cancellati dalla coda e non vengono riprocessati.

async function processOrderJob(job, messageId) {
  if (job.simulateFailure) {
    throw new Error(`Errore simulato durante la generazione ricevuta per ordine ${job.orderId}`);
  }

  // Qui in produzione: generazione fattura PDF su S3, invio email SES, chiamata webhook esterno
  console.log(
    JSON.stringify({
      level: "INFO",
      event: "ORDER_PROCESSED",
      messageId,
      orderId: job.orderId,
      customerEmail: job.customerEmail,
      amount: job.amount,
      processedAt: new Date().toISOString(),
    }),
  );
}

export const handler = async (event) => {
  const records = event.Records ?? [];
  const batchItemFailures = [];

  for (const record of records) {
    try {
      const job = JSON.parse(record.body);
      await processOrderJob(job, record.messageId);
    } catch (err) {
      console.error(
        JSON.stringify({
          level: "ERROR",
          event: "ORDER_PROCESSING_FAILED",
          messageId: record.messageId,
          approximateReceiveCount: record.attributes?.ApproximateReceiveCount,
          error: err instanceof Error ? err.message : String(err),
        }),
      );

      // Segnala a SQS che solo questo messaggio è fallito (verrà ritentato fino a maxReceiveCount -> DLQ)
      batchItemFailures.push({
        itemIdentifier: record.messageId,
      });
    }
  }

  return { batchItemFailures };
};
