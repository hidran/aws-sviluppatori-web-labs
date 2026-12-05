# Lab E-01: CloudWatch Logs, Log Insights e Metric Alarms

Questo laboratorio accompagna la **Lezione E.1** (*Debugging in produzione: CloudWatch Logs, Log Insights e Metric Alarms*) e fornisce:

- `logger.mjs`: logger JSON strutturato a zero dipendenze per Node.js 22+ (pronto per AWS Lambda, ECS Fargate ed EC2).
- `queries.md`: 5 query pronte all'uso per **CloudWatch Log Insights** (errori 5xx, richieste lente, percentili p95, cold start Lambda e breakdown per endpoint).

---

## 1. Provare il logger strutturato in locale

Richiede **Node.js 22+** (nessun `npm install` necessario):

```bash
node --input-type=module -e "
import { createLogger } from './logger.mjs';

const log = createLogger({ service: 'orders-api', requestId: 'req-001' });
log.info('request_completed', {
  route: '/orders',
  method: 'GET',
  statusCode: 200,
  durationMs: 38
});
log.error('checkout_failed', {
  route: '/checkout',
  method: 'POST',
  statusCode: 503,
  durationMs: 2840,
  error: new Error('Database connection timeout')
});
"
```

Ogni riga stampata è un oggetto JSON compatto su singola linea, riconosciuto automaticamente da CloudWatch Log Insights senza dover scrivere espressioni regolari.

### Uso rapido dentro un handler AWS Lambda

```javascript
import { withRequestLogging } from './logger.mjs';

export const handler = withRequestLogging('orders-api', async (event, context, log) => {
  log.info('fetching_orders', { userId: 'usr-42' });

  return {
    statusCode: 200,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ok: true })
  };
});
```

---

## 2. Impostare la Log Retention Policy (evitare costi nascosti)

Di default ogni Log Group creato da Lambda o ECS usa `Never expire`. Impostate sempre una scadenza esplicita (14 giorni in dev, 30 giorni in prod):

- **Da Console:** `CloudWatch -> Logs -> Log groups -> selezionate Log Group -> Actions -> Edit retention setting -> 14 days (o 30 days) -> Save`.
- **Da AWS CLI:**

```bash
aws logs put-retention-policy \
  --log-group-name /aws/lambda/<nome-vostra-funzione> \
  --retention-in-days 14
```

---

## 3. Eseguire le query in CloudWatch Log Insights

1. Aprite **CloudWatch -> Logs -> Logs Insights**.
2. Selezionate il Log Group della vostra funzione Lambda o del servizio ECS.
3. Impostate la finestra temporale (es. `1h` o `24h`).
4. Copiate e incollate una delle 5 query dal file [`queries.md`](./queries.md) e cliccate **Run query**.

---

## 4. Creare un CloudWatch Metric Alarm con notifica SNS

1. Andate in **CloudWatch -> Alarms -> All alarms -> Create alarm**.
2. Cliccate **Select metric -> Lambda -> By Function Name -> Errors** (oppure `ApiGateway -> 5XXError`).
3. Impostate **Statistic:** `Sum`, **Period:** `1 minute` (o `5 minutes`), **Threshold:** `Static`, `Greater than 0`.
4. In **Additional configuration**, impostate **Missing data treatment:** `Treat missing data as good (not breaching)`.
5. Nella pagina **Notification**, create un nuovo topic **SNS** (es. `corso-aws-prod-alerts`), inserite la vostra email e confermate il link ricevuto via posta.
6. Date un nome all'allarme (es. `corso-lambda-errors-gt-0`) e cliccate **Create alarm**.

---

## 5. Pulizia delle risorse (Cleanup)

```bash
# Eliminate l'allarme di prova
aws cloudwatch delete-alarms --alarm-names corso-lambda-errors-gt-0

# Trovate l'ARN del topic SNS e rimuovetelo
aws sns list-topics --query "Topics[?contains(TopicArn, 'corso-aws-prod-alerts')].TopicArn" --output text
# aws sns delete-topic --topic-arn <ARN-DEL-TOPIC>
```
