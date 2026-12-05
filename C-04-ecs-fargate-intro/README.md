# Lab C-04: Introduzione a Amazon ECS con AWS Fargate (Task Definition, Service e ALB)

In questo laboratorio distribuiamo la stessa immagine Docker `corso-container-api:1.0.0` da Amazon ECR su **Amazon ECS con AWS Fargate** dietro un **Application Load Balancer (ALB)**, imparando i 4 mattoni fondamentali di ECS:
1. **Cluster** (raggruppamento logico senza server EC2 da gestire)
2. **Task Definition** (CPU, RAM, immagine ECR, driver log `awslogs`, **Task Execution Role** vs **Task Role**)
3. **Service** (desired count, self-healing, rolling update)
4. **Application Load Balancer (ALB)** + Target Group con health check su `/health`

## Prerequisiti

- Immagine `corso-container-api:1.0.0` (`linux/amd64`) già presente nel vostro repository privato Amazon ECR.
- VPC di default (con almeno 2 subnet pubbliche in 2 Availability Zone per questo laboratorio).
- AWS CLI v2 configurata e IDE con supporto ai file `.http`.

## 1. Differenza cruciale: Task Execution Role vs Task Role

Prima di registrare la Task Definition, chiariamo la differenza più richiesta sia nei progetti reali sia agli esami di certificazione AWS:

- **Task Execution Role (`executionRoleArn`):** usato dall'**agente ECS/Fargate** per avviare il container. Serve per scaricare l'immagine privata da **Amazon ECR**, inviare i log a **CloudWatch Logs** (`awslogs`) e leggere eventuali segreti iniettati all'avvio da Secrets Manager o Parameter Store. Usa la policy gestita `AmazonECSTaskExecutionRolePolicy`.
- **Task Role (`taskRoleArn`):** usato dal **codice della vostra applicazione** (Node.js, Spring Boot, Laravel) quando chiama AWS SDK a runtime, ad esempio per scrivere su S3, interrogare DynamoDB o inviare messaggi a SQS. Segue il principio del minimo privilegio.

Potete creare entrambi i ruoli usando `iam/ecs-task-trust-policy.json` (trust policy su `ecs-tasks.amazonaws.com`):

```bash
# 1. Task Execution Role (se non esiste già nel vostro account)
aws iam create-role \
  --role-name ecsTaskExecutionRole \
  --assume-role-policy-document file://iam/ecs-task-trust-policy.json

aws iam attach-role-policy \
  --role-name ecsTaskExecutionRole \
  --policy-arn arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy

# 2. Task Role applicativo (vuoto in questo lab, pronto per policy S3/DynamoDB in produzione)
aws iam create-role \
  --role-name corsoContainerApiTaskRole \
  --assume-role-policy-document file://iam/ecs-task-trust-policy.json
```

## 2. Preparare e registrare la Task Definition

Aprite `task-definition.json` e sostituite:
- `123456789012` con il vostro reale AWS Account ID (`aws sts get-caller-identity --query Account --output text`).
- `eu-south-1` con la vostra regione AWS (sia nell'URI dell'immagine ECR sia in `awslogs-region`).

Registrate la Task Definition su ECS (oppure createla dalla Console in **ECS -> Task definitions -> Create new task definition**):

```bash
aws ecs register-task-definition \
  --cli-input-json file://task-definition.json \
  --region eu-south-1
```

## 3. Creare il Cluster Fargate e il Service con ALB dalla Console AWS

1. **Cluster:** andate in **Amazon ECS -> Clusters -> Create cluster**.
   - **Cluster name:** `corso-web-cluster`
   - **Infrastructure:** lasciate selezionato solo **AWS Fargate (serverless)** (nessuna istanza EC2).
   - Cliccate **Create**.
2. **Security Group (consigliato per chiarezza):**
   - `sg-corso-alb`: consente traffico in ingresso TCP `80` (e `443` in produzione) da `0.0.0.0/0`.
   - `sg-corso-ecs-tasks`: consente traffico in ingresso TCP `3000` **solo** dal Security Group `sg-corso-alb` (Security Group chaining, best practice AWS).
3. **Service + ALB:** dentro `corso-web-cluster`, scheda **Services -> Create**:
   - **Compute options:** `Launch type` -> `FARGATE`
   - **Application type:** `Service`
   - **Family:** `corso-container-api-task` (ultima revisione)
   - **Service name:** `corso-api-service`
   - **Desired tasks:** `2` (alta disponibilità su 2 Availability Zone)
   - **Networking:** selezionate la VPC di default, almeno 2 subnet pubbliche, il Security Group `sg-corso-ecs-tasks` e **Public IP: Turned on** (necessario in questo lab se usate subnet pubbliche senza NAT Gateway per raggiungere ECR e CloudWatch).
   - **Load balancing:** selezionate **Application Load Balancer**:
     - Create un nuovo ALB `corso-ecs-alb` (internet-facing, listener HTTP porta `80`, Security Group `sg-corso-alb`).
     - Create un nuovo Target Group `corso-ecs-tg` con **Target type: IP** (obbligatorio in modalità `awsvpc` di Fargate), porta `3000`, e **Health check path:** `/health`.
4. Cliccate **Create** e attendete 2-3 minuti: ECS crea l'ALB, avvia i 2 task Fargate, verifica `GET /health` su entrambi e li porta in stato `Healthy`.

## 4. Verifica degli endpoint e osservabilità su CloudWatch

1. Copiate il **DNS name** dell'ALB dalla scheda **EC2 -> Load Balancers** (o direttamente dalla pagina del Service ECS -> *Networking*).
2. Aprite `requests.http`, aggiornate `@baseUrl` con `http://<alb-dns-name>` ed eseguite:
   - `GET /health`
   - `GET /api/info` due o tre volte di seguito: noterete cambiare il campo `hostname`, prova concreta che l'ALB sta bilanciando le richieste sui 2 task Fargate!
   - `GET /api/courses`
3. In **Amazon ECS -> Service -> Logs** (o **CloudWatch Logs -> `/ecs/corso-container-api-task`**) ispezionate i log JSON di avvio e spegnimento controllato.
4. *(Test self-healing opzionale)*: nella scheda **Tasks** selezionate un task e cliccate **Stop**. Osservate il Service ECS rilevare subito che il numero reale è sceso sotto `Desired count = 2` e avviare automaticamente un nuovo task sano!

## 5. Pulizia completa delle risorse (OBBLIGATORIA)

Un Application Load Balancer e i task Fargate in esecuzione hanno un costo orario continuo. Al termine del laboratorio eseguite sempre questi passaggi in ordine:

1. **ECS Service:** aggiornate `Desired tasks` a `0`, oppure cliccate **Delete service** (con *Force delete* se necessario) dentro `corso-web-cluster`.
2. **ECS Cluster:** quando non ci sono più task attivi, eliminate il cluster `corso-web-cluster`.
3. **Application Load Balancer e Target Group:** in **EC2 -> Load Balancers** eliminate `corso-ecs-alb`, poi in **EC2 -> Target Groups** eliminate `corso-ecs-tg`.
4. **Security Group:** eliminate `sg-corso-ecs-tasks` e `sg-corso-alb` se non servono più.
5. **CloudWatch Logs:** eliminate il log group `/ecs/corso-container-api-task`.
6. **Amazon ECR:** se avete concluso tutti i lab della Sezione C, svuotate ed eliminate il repository `corso-container-api`:
   ```bash
   aws ecr delete-repository --repository-name corso-container-api --region eu-south-1 --force
   ```
