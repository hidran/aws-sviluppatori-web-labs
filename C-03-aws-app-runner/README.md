# Lab C-03: Deploy rapido di container con AWS App Runner

In questo laboratorio portiamo online l'immagine Docker pubblicata su Amazon ECR nel lab `C-02` usando **AWS App Runner**: HTTPS gestito, bilanciamento del carico, auto-scaling basato sulla concorrenza delle richieste e log su CloudWatch senza dover configurare VPC, ALB o istanze EC2.

> **Nota sulla regione AWS:** AWS App Runner è disponibile nelle principali regioni europee come **Irlanda (`eu-west-1`)** e **Francoforte (`eu-central-1`)**. Assicuratevi che il repository ECR `corso-container-api` si trovi nella **stessa regione** del servizio App Runner.

## Prerequisiti

- Immagine `corso-container-api:1.0.0` (compilata per `linux/amd64`) già presente nel vostro repository privato Amazon ECR.
- Permessi IAM per creare un servizio App Runner e il ruolo di accesso ECR.
- IDE con supporto ai file `.http` (VS Code *REST Client* o JetBrains HTTP Client).

## 1. Ruolo IAM di accesso a ECR (opzionale via CLI o automatico da Console)

Nella Console AWS App Runner potete cliccare su **Create new service role** e lasciare che AWS crei automaticamente `AppRunnerECRAccessRole`.

Se preferite crearlo prima via AWS CLI per capire esattamente cosa fa dietro le quinte, usate il file `iam/apprunner-ecr-access-trust.json` incluso in questo lab:

```bash
aws iam create-role \
  --role-name AppRunnerECRAccessRole-Corso \
  --assume-role-policy-document file://iam/apprunner-ecr-access-trust.json

aws iam attach-role-policy \
  --role-name AppRunnerECRAccessRole-Corso \
  --policy-arn arn:aws:iam::aws:policy/service-role/AWSAppRunnerServicePolicyForECRAccess
```

Notate il principal nella trust policy: **`build.apprunner.amazonaws.com`**. Serve ad App Runner solo per scaricare l'immagine dal vostro repository ECR privato. Se in futuro l'app dovrà leggere da S3 o DynamoDB, assegnerete un **Instance Role** separato nella sezione *Security* del servizio.

## 2. Configurazione del servizio nella Console AWS App Runner

1. Aprite **AWS Console -> App Runner -> Create service**.
2. **Source and deployment:**
   - **Repository type:** `Container registry`
   - **Provider:** `Amazon ECR`
   - **Container image URI:** cliccate **Browse** e selezionate `corso-container-api` con tag `1.0.0`.
   - **Deployment trigger:** `Manual` per immagini con tag immutabile (oppure `Automatic` se scegliete un tag mobile come `prod` su un repository mutabile per testare il deploy automatico a ogni push).
   - **ECR access role:** selezionate **Create new service role** (o il ruolo `AppRunnerECRAccessRole-Corso`).
3. **Configure service:**
   - **Service name:** `corso-container-api`
   - **Virtual CPU & memory:** `0.25 vCPU` e `0.5 GB` (taglio più economico, più che sufficiente per la nostra API Node.js 22)
   - **Environment variables:**
     - `APP_ENV` = `apprunner-prod`
     - `APP_VERSION` = `1.0.0`
   - **Port:** `3000`
4. **Auto scaling:**
   - Create una configurazione personalizzata (o lasciate default) con:
     - **Concurrency:** `100` richieste simultanee per istanza
     - **Minimum size:** `1` istanza attiva
     - **Maximum size:** `3` istanze (tetto di sicurezza per il lab)
5. **Health check:**
   - **Protocol:** `HTTP`
   - **Path:** `/health`
   - **Interval:** `10` secondi, **Timeout:** `5` secondi, **Healthy threshold:** `1`, **Unhealthy threshold:** `5`
6. Cliccate **Next -> Create & deploy** e attendete 2-3 minuti che lo stato passi da `Operation in progress` a **`Running`**.

## 3. Test dell'API live e verifica log su CloudWatch

1. Copiate il **Default domain** HTTPS dalla dashboard del servizio App Runner (es. `https://abcd1234.eu-west-1.awsapprunner.com`).
2. Aprite `requests.http` nell'IDE, incollate l'URL nella variabile `@baseUrl` ed eseguite:
   - `GET /health`
   - `GET /api/info` (verificate `"environment": "apprunner-prod"`, `"architecture": "x64"` e HTTPS attivo di default)
   - `GET /api/courses`
3. Tornate nella Console App Runner -> scheda **Logs**:
   - **Event log:** mostra la cronologia dei deploy e degli health check.
   - **Application logs:** mostra i log JSON strutturati prodotti da `server.mjs`, salvati automaticamente in **Amazon CloudWatch Logs** (`/aws/apprunner/corso-container-api/.../application`).

## 4. Testare un aggiornamento di versione (1.0.0 -> 1.1.0)

Per vedere il deploy senza downtime di App Runner:
1. Modificate `APP_VERSION` nelle variabili d'ambiente del servizio a `1.1.0` (oppure pubblicate una nuova immagine `1.1.0` su ECR e selezionatela in *Configuration -> Source*).
2. App Runner avvia il nuovo container, verifica che `GET /health` risponda `200 OK`, sposta il traffico e invia `SIGTERM` al vecchio container.

## 5. Pulizia delle risorse (Importante per evitare addebiti)

App Runner addebita la memoria riservata delle istanze attive finché il servizio è in esecuzione (anche senza richieste in arrivo). Quando terminate il laboratorio:

1. Aprite il servizio `corso-container-api` in **AWS App Runner**.
2. Cliccate su **Actions -> Pause** (se volete congelarlo temporaneamente) oppure **Actions -> Delete** e confermate digitando `delete`.
3. Se avete creato il ruolo IAM `AppRunnerECRAccessRole-Corso` solo per questo test, potete eliminarlo da **IAM -> Roles**.
