# Lab D.2: CRUD Serverless con Lambda (Node.js SDK v3), DynamoDB e API Gateway

Questo laboratorio implementa una REST API serverless completa per gestire i task di un utente (`GET /tasks`, `POST /tasks`, `GET /tasks/{id}`, `DELETE /tasks/{id}`) usando:

- **Amazon DynamoDB** (tabella `CourseTasks` con chiave composta `userId` + `taskId`)
- **AWS Lambda** su runtime **Node.js 22 o 24 LTS** in formato **ES Modules** (`index.mjs`)
- **AWS SDK v3** (`@aws-sdk/client-dynamodb` + `@aws-sdk/lib-dynamodb`, entrambi già inclusi nei runtime Lambda Node.js 22/24)
- **Amazon API Gateway (HTTP API)**
- **IAM Least Privilege** limitato esclusivamente all'ARN della tabella `CourseTasks`

## Struttura del lab

- `package.json`: configurazione ESM (`"type": "module"`) e dipendenze SDK v3 per sviluppo locale.
- `index.mjs`: handler Lambda con `DynamoDBDocumentClient` (`QueryCommand`, `PutCommand`, `GetCommand`, `DeleteCommand`, mai `Scan`).
- `iam/dynamodb-table-policy.json`: policy IAM con i soli quattro permessi necessari sulla singola tabella `CourseTasks`.
- `requests.http`: suite di test HTTP eseguibile direttamente da VS Code (estensione *REST Client*) o JetBrains HTTP Client.

## 1. Creare la tabella DynamoDB `CourseTasks`

Se non l'avete già creata nella Lezione D.1:

1. Aprite **AWS Console -> DynamoDB -> Tables -> Create table**.
2. Impostate:
   - **Table name:** `CourseTasks`
   - **Partition key:** `userId` (`String`)
   - **Sort key:** `taskId` (`String`)
   - **Capacity mode:** `On-demand`
3. Cliccate **Create table** e copiate l'**ARN** della tabella dalla scheda *Overview -> Additional info* (esempio: `arn:aws:dynamodb:eu-south-1:123456789012:table/CourseTasks`).

## 2. Creare la funzione Lambda

1. Aprite **AWS Console -> Lambda -> Functions -> Create function -> Author from scratch**.
2. Impostate:
   - **Function name:** `course-tasks-crud`
   - **Runtime:** `Node.js 24.x` (o `Node.js 22.x`)
   - **Architecture:** `arm64` (Graviton) oppure `x86_64`
3. Copiate il contenuto di `index.mjs` dentro il file `index.mjs` dell'editor Lambda e cliccate **Deploy**.
4. In **Configuration -> Environment variables -> Edit**, aggiungete:
   - `TABLE_NAME` = `CourseTasks`

## 3. Applicare la policy IAM con privilegi minimi

1. Aprite **Configuration -> Permissions** della funzione Lambda e cliccate sul nome del ruolo di esecuzione.
2. In IAM, cliccate **Add permissions -> Create inline policy -> JSON**.
3. Incollate il contenuto di `iam/dynamodb-table-policy.json` sostituendo `REGION` e `ACCOUNT_ID` con i valori reali dell'ARN della vostra tabella `CourseTasks`.
4. Date un nome alla policy (es. `CourseTasksCrudLeastPrivilege`) e salvate.
5. Notate che **non** abbiamo concesso `dynamodb:Scan` né `dynamodb:*` su `*`: la funzione può operare solo sulla tabella `CourseTasks` con le 4 azioni esatte.

## 4. Esporre le rotte con API Gateway HTTP API

1. Aprite **AWS Console -> API Gateway -> Create API -> HTTP API -> Build**.
2. **Integrations:** cliccate **Add integration -> Lambda**, scegliete la funzione `course-tasks-crud` e assegnate come **API name** `course-tasks-api`.
3. **Configure routes:** create le 4 rotte tutte puntate a `course-tasks-crud`:
   - `GET /tasks`
   - `POST /tasks`
   - `GET /tasks/{id}`
   - `DELETE /tasks/{id}`
4. **Define stages:** lasciate lo stage `$default` con **Auto-deploy** attivo e cliccate **Create**.
5. Copiate l'**Invoke URL** generato (es. `https://abc123xyz.execute-api.eu-south-1.amazonaws.com`).

## 5. Testare la API con `requests.http`

1. Aprite `requests.http` nel vostro IDE.
2. Aggiornate `@baseUrl` con il vostro Invoke URL.
3. Eseguite in sequenza `POST /tasks`, copiate il `taskId` restituito nella variabile `@taskId`, poi eseguite `GET /tasks`, `GET /tasks/{id}`, `DELETE /tasks/{id}` e di nuovo `GET /tasks/{id}` per verificare il `404 Not Found`.

## Pulizia delle risorse (Cleanup)

- Eliminate l'API `course-tasks-api` in **API Gateway**.
- Eliminate la funzione `course-tasks-crud` in **Lambda** e il relativo Log Group `/aws/lambda/course-tasks-crud` in **CloudWatch Logs**.
- Eliminate la tabella `CourseTasks` in **DynamoDB** se non vi serve per ulteriori test.
