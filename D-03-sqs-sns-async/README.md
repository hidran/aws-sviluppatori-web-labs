# Lab D.3: Disaccoppiamento asincrono con Amazon SQS, DLQ, Lambda e SNS Fan-Out

Questo laboratorio dimostra come disaccoppiare un'API web da lavori lenti o soggetti a errori (invio email, generazione PDF, chiamate webhook) usando:

- **Amazon SQS** (coda principale + **Dead Letter Queue** con `maxReceiveCount`)
- **Producer Lambda** esposta via **API Gateway HTTP API** (`POST /orders` -> `202 Accepted` immediato)
- **Worker Lambda** collegata tramite **SQS Event Source Mapping** con **Partial Batch Failure Reporting** (`ReportBatchItemFailures`)
- **Amazon SNS + SQS Fan-Out** per distribuire lo stesso evento a più microservizi indipendenti (es. Email + Analytics)

## Struttura del lab

- `package.json`: configurazione ESM (`"type": "module"`) con `@aws-sdk/client-sqs`.
- `producer.mjs`: valida il payload HTTP, accoda il messaggio su `QUEUE_URL` tramite `SendMessageCommand` e risponde subito `202 Accepted`.
- `worker.mjs`: elabora ogni record del batch SQS in modo isolato e restituisce `{ batchItemFailures }` per far ritentare solo i messaggi falliti.
- `requests.http`: richieste pronte per testare sia un ordine valido sia un errore simulato che finisce nella DLQ.

## 1. Creare la Dead Letter Queue (DLQ) e la coda principale SQS

1. Aprite **AWS Console -> Amazon SQS -> Create queue**.
2. Create prima la **DLQ**:
   - **Type:** `Standard`
   - **Name:** `course-orders-dlq`
   - Lasciate i default e cliccate **Create queue**. Copiate l'ARN della DLQ.
3. Create la **coda principale**:
   - **Type:** `Standard`
   - **Name:** `course-orders-queue`
   - **Visibility timeout:** impostate **`180` secondi** (regola AWS: almeno 6 volte il timeout della Lambda Worker, che impostiamo a 30 secondi; deve sempre essere strettamente maggiore del timeout Lambda!).
   - Aprite la sezione **Dead-letter queue**: selezionate **Enabled**, scegliete `course-orders-dlq` e impostate **Maximum receives** = **`3`**.
   - Cliccate **Create queue** e copiate **URL** e **ARN** di `course-orders-queue`.

## 2. Creare la Lambda Producer e l'endpoint `POST /orders`

1. Aprite **AWS Console -> Lambda -> Create function**:
   - **Function name:** `course-orders-producer`
   - **Runtime:** `Node.js 24.x` (o `Node.js 22.x`), **Architecture:** `arm64`
2. Copiate `producer.mjs` dentro `index.mjs` e cliccate **Deploy**.
3. In **Configuration -> Environment variables**, aggiungete:
   - `QUEUE_URL` = URL di `course-orders-queue`
4. In **Configuration -> Permissions**, aggiungete una inline policy IAM che consenta `sqs:SendMessage` solo sull'ARN di `course-orders-queue`.
5. In **API Gateway -> Create API -> HTTP API**, create `course-orders-api` con rotta `POST /orders` collegata a `course-orders-producer` e copiate l'Invoke URL.

## 3. Creare la Lambda Worker con `ReportBatchItemFailures`

1. Create una seconda funzione Lambda:
   - **Function name:** `course-orders-worker`
   - **Runtime:** `Node.js 24.x` (o `Node.js 22.x`), **Architecture:** `arm64`
2. Copiate `worker.mjs` dentro `index.mjs` e cliccate **Deploy**.
3. In **Configuration -> General configuration -> Edit**, impostate **Timeout** = **`30` secondi** (coerente con Visibility Timeout 180s sulla coda SQS).
4. In **Configuration -> Permissions**, aggiungete al ruolo IAM i permessi `sqs:ReceiveMessage`, `sqs:DeleteMessage` e `sqs:GetQueueAttributes` sull'ARN di `course-orders-queue` (oppure collegate la policy gestita `AWSLambdaSQSQueueExecutionRole`).
5. Nella pagina della Lambda cliccate **Add trigger**:
   - **Source:** `SQS`
   - **SQS queue:** `course-orders-queue`
   - **Batch size:** `5`
   - Espandete **Additional settings** e spuntate **Report batch item failures** (obbligatorio affinché `{ batchItemFailures }` venga rispettato!).
   - Cliccate **Add**.

## 4. Pattern Fan-Out (SNS + SQS)

Per inviare lo stesso evento d'ordine sia al servizio Email sia al servizio Analytics senza accoppiarli:

1. Aprite **Amazon SNS -> Topics -> Create topic** (`Standard`, nome `course-order-events`).
2. Create due code SQS: `course-email-queue` e `course-analytics-queue`.
3. In **Amazon SQS**, aprite ciascuna coda -> scheda **SNS subscriptions -> Subscribe to Amazon SNS topic** -> scegliete `course-order-events` (la console aggiorna automaticamente l'Access Policy della coda per accettare messaggi dal topic SNS).
4. Pubblicate un messaggio di prova dal topic SNS e verificate che entrambe le code SQS ricevano una copia indipendente del messaggio.

## 5. Testare con `requests.http`

1. Aprite `requests.http`, impostate `@baseUrl` con l'Invoke URL dell'API Producer.
2. Inviate la richiesta 1 (ordine normale): riceverete subito `202 Accepted`. Controllate i log di `course-orders-worker` su CloudWatch Logs per vedere `ORDER_PROCESSED`.
3. Inviate la richiesta 2 (`simulateFailure: true`): dopo 3 tentativi (impostati in `maxReceiveCount`), il messaggio viene spostato automaticamente in `course-orders-dlq`. Aprite la DLQ in SQS -> **Send and receive messages -> Poll for messages** per ispezionarlo (e vedere come si fa il redrive dopo il bugfix).

## Pulizia delle risorse (Cleanup)

- Eliminate l'API `course-orders-api` in **API Gateway**.
- Eliminate il trigger SQS e le funzioni `course-orders-producer` e `course-orders-worker` in **Lambda**.
- Eliminate le code `course-orders-queue`, `course-orders-dlq`, `course-email-queue`, `course-analytics-queue` in **SQS** e il topic `course-order-events` in **SNS**.
- Eliminate i Log Group in **CloudWatch Logs**.
