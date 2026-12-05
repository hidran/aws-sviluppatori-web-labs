# Lab A.2: Application Load Balancer (ALB), Target Group e Security Group Chaining

In questo laboratorio distribuite un'API Node.js 22 su **due istanze EC2 Amazon Linux 2023 in due Availability Zone diverse**, protette tramite **Security Group Chaining** e servite da un **Application Load Balancer (ALB)** con health check su `/health` e regola path-based `/api/*`.

## File del laboratorio

- `user-data.sh`: script di bootstrap per Amazon Linux 2023 che installa Node.js 22, avvia il server HTTP sulla porta `3000` come servizio `systemd` ed espone `/health` e `/api/whoami` leggendo Instance ID e Availability Zone tramite **IMDSv2**.
- `requests.http`: richieste HTTP pronte per VS Code (REST Client) o JetBrains HTTP Client per verificare il bilanciamento round-robin tra le due AZ.

---

## Step 1: Security Group Chaining

1. Create il Security Group **`alb-sg`** nella vostra Default VPC:
   - **Inbound:** `HTTP` (TCP `80`) da `0.0.0.0/0` (in produzione aggiungete `HTTPS` TCP `443` con certificato ACM).
   - **Outbound:** lasciate tutto consentito (default).
2. Create il Security Group **`app-ec2-sg`** nella stessa VPC:
   - **Inbound:** `Custom TCP`, porta **`3000`**, **Source:** selezionate l'ID del Security Group **`alb-sg`** (`sg-...`).
   - Non aggiungete alcuna regola `0.0.0.0/0` sulla porta `3000`: le EC2 devono accettare traffico applicativo solo dall'ALB.

---

## Step 2: Lanciare due istanze EC2 in due Availability Zone

Ripetete la procedura due volte per creare `web-api-az-a` (nella prima AZ, es. `eu-south-1a`) e `web-api-az-b` (nella seconda AZ, es. `eu-south-1b`):

1. **EC2 -> Instances -> Launch instances**:
   - **AMI:** `Amazon Linux 2023 AMI` (64-bit x86)
   - **Instance type:** `t3.micro`
   - **Network settings -> Edit:** scegliete una subnet in AZ-a (poi AZ-b per la seconda istanza), `Auto-assign public IP: Enable`, Security Group esistente **`app-ec2-sg`**.
   - **Advanced details:**
     - **Metadata accessible:** `Enabled`
     - **Metadata version:** `V2 only (token required)`
     - **User data:** incollate il contenuto completo di `user-data.sh`.
2. Cliccate **Launch instance** e attendete circa 60-90 secondi che il bootstrap installi Node.js 22 e avvii `web-api-demo.service`.

---

## Step 3: Creare Target Group (`tg-web-api`)

1. **EC2 -> Load Balancing -> Target Groups -> Create target group**:
   - **Target type:** `Instances`
   - **Name:** `tg-web-api`
   - **Protocol / Port:** `HTTP` / `3000`
   - **Health check path:** `/health`
   - **Advanced health check settings:** `Healthy threshold: 2`, `Interval: 15`, `Success codes: 200`
2. Registrate `web-api-az-a` e `web-api-az-b` sulla porta `3000` (**Include as pending below**) e create il Target Group.

---

## Step 4: Creare Application Load Balancer (`alb-web-demo`) e regola `/api/*`

1. **EC2 -> Load Balancing -> Load Balancers -> Create load balancer -> Application Load Balancer**:
   - **Name:** `alb-web-demo`
   - **Scheme:** `Internet-facing`
   - **Network mapping:** selezionate la VPC e almeno **due Availability Zone** (quelle dove girano le EC2).
   - **Security groups:** rimuovete `default` e scegliete **`alb-sg`**.
   - **Listener HTTP:80:** `Forward to` -> `tg-web-api`.
2. Quando l'ALB diventa **Active** ed entrambi i target risultano **Healthy**, aprite **Listener HTTP:80 -> Manage rules -> Add rule**:
   - **Condition:** `Path` -> `/api/*`
   - **Action:** `Forward to` -> `tg-web-api`
   - **Priority:** `10`

---

## Step 5: Verifica con `requests.http`

1. Copiate il **DNS name** di `alb-web-demo` e incollatelo nella variabile `@albBaseUrl` in `requests.http`.
2. Lanciate `GET {{albBaseUrl}}/health`: ottenete `200 OK` con `status: "healthy"`.
3. Lanciate `GET {{albBaseUrl}}/api/whoami` 4 volte consecutive: osservate `instanceId` e `availabilityZone` alternarsi tra le due AZ.
4. Verifica sicurezza: provando a raggiungere `http://<ip-pubblico-ec2>:3000/health` la connessione va in timeout perché `app-ec2-sg` blocca tutto ciò che non proviene da `alb-sg`.

---

## Pulizia obbligatoria (per evitare costi orari)

Un Application Load Balancer genera costi orari anche senza traffico. Se non state proseguendo immediatamente con il Lab A.3, eliminate tutte le risorse in questo ordine:

1. **EC2 -> Load Balancers:** eliminate `alb-web-demo`.
2. **EC2 -> Target Groups:** eliminate `tg-web-api`.
3. **EC2 -> Instances:** terminate `web-api-az-a` e `web-api-az-b`.
4. **EC2 -> Security Groups:** dopo la terminazione delle EC2 e dell'ALB, eliminate `app-ec2-sg` e `alb-sg`.
