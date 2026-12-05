# Lab 14.6: Lambda + Database con AWS Secrets Manager e Amazon RDS Proxy

Questo laboratorio evolve la configurazione della Sezione 14 verso le best practice di produzione su AWS:

- **Zero password in chiaro** nelle variabili d'ambiente della Lambda.
- **AWS Secrets Manager** con policy IAM a privilegio minimo (`secretsmanager:GetSecretValue` su un singolo ARN).
- **Caching a livello di modulo** (TTL configurabile) per riutilizzare segreto e pool `mysql2` tra invocazioni warm.
- **Amazon RDS Proxy** tra Lambda e Amazon RDS per prevenire l'esaurimento di `max_connections` durante i picchi di traffico.

---

## 1. Struttura del laboratorio

- `package.json`: progetto ES Modules (`"type": "module"`) con `mysql2` e `@aws-sdk/client-secrets-manager`.
- `db.mjs`: loader con cache in memoria per Secrets Manager + creazione pool `mysql2/promise` verso `RDS_PROXY_ENDPOINT`.
- `index.mjs`: handler Lambda con rotte `GET /health`, `GET /users` e `POST /users`.
- `iam/lambda-secrets-policy.json`: policy IAM minima da allegare al ruolo di esecuzione della Lambda.
- `requests.http`: file HTTP Client dell'IDE per testare `/health` e `/users`.

---

## 2. Tabella SQL di esempio su RDS

Prima del test, create la tabella `users` nel vostro database MySQL o MariaDB:

```sql
CREATE DATABASE IF NOT EXISTS corso_app;
USE corso_app;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

---

## 3. Setup su AWS Console

### Passo A: Create il segreto in AWS Secrets Manager
1. Aprite **AWS Secrets Manager -> Store a new secret**.
2. Scegliete **Credentials for Amazon RDS database**.
3. Inserite `username`, `password` e selezionate l'istanza RDS del lab.
4. Salvate il segreto (es. `corso-aws/prod/rds-app`) e copiate il suo **Secret ARN**.

### Passo B: Policy IAM a privilegio minimo
1. Aprite `iam/lambda-secrets-policy.json` e sostituite il valore in `Resource` con il vostro **Secret ARN** reale.
2. In **IAM -> Roles**, aprite il ruolo di esecuzione della funzione Lambda e aggiungete questa policy inline (assicuratevi che abbia anche `AWSLambdaVPCAccessExecutionRole` per operare dentro la VPC).

### Passo C: Create Amazon RDS Proxy
1. Aprite **Amazon RDS -> Proxies -> Create proxy**.
2. Impostate:
   - **Engine family:** `MySQL`
   - **Proxy identifier:** `corso-rds-proxy`
   - **Database:** la vostra istanza RDS
   - **Secrets Manager secret:** il segreto creato al Passo A
   - **Connectivity:** stesse subnet VPC della vostra Lambda e un Security Group dedicato (`rds-proxy-sg`)
3. Verificate il chaining dei Security Group:
   - `rds-proxy-sg` accetta porta `3306` in ingresso da `lambda-sg`.
   - `rds-db-sg` accetta porta `3306` in ingresso da `rds-proxy-sg`.
4. Quando lo stato diventa **Available**, copiate il **Proxy endpoint**.

### Passo D: Deploy della funzione Lambda
1. Installate le dipendenze per Linux e create lo zip:

```bash
npm install --omit=dev
npm run check
npm run package
```

2. Caricate `function.zip` sulla funzione Lambda (**Node.js 22.x** o **24.x**, nella stessa VPC del proxy).
3. Impostate le variabili d'ambiente:
   - `SECRET_ARN`: ARN del segreto in Secrets Manager
   - `RDS_PROXY_ENDPOINT`: endpoint del vostro RDS Proxy
   - `DB_NAME`: `corso_app`
   - `DB_SSL`: `true`
4. **Nota di rete VPC:** una Lambda dentro una VPC ha bisogno di raggiungere l'API di Secrets Manager tramite un **VPC Interface Endpoint** (`com.amazonaws.<regione>.secretsmanager`) oppure tramite una subnet privata con NAT Gateway.

---

## 4. Test degli endpoint dall'IDE

1. Aprite `requests.http` nel vostro IDE.
2. Impostate `@baseUrl` con l'URL del vostro API Gateway HTTP API (o Function URL).
3. Lanciate in ordine `GET /health`, `POST /users` e `GET /users`.

---

## 5. Pulizia obbligatoria (evitate costi ricorrenti!)

Amazon RDS Proxy e AWS Secrets Manager **non sono Always Free**:
- Eliminate il proxy in **RDS -> Proxies** subito dopo il laboratorio (tariffa oraria anche a traffico zero).
- Eliminate il segreto in **Secrets Manager** ($0.40/mese per segreto).
- Eliminate eventuale **VPC Interface Endpoint** o **NAT Gateway** creati per il test (fatturati a ore).
