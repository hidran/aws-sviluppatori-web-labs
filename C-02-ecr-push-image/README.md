# Lab C-02: Creare un repository Amazon ECR e fare push di un'immagine Docker

Questo laboratorio contiene una REST API Node.js 22 senza dipendenze esterne (`server.mjs`), confezionata con un `Dockerfile` multi-stage leggero (`node:22-alpine`), utente non-root `node`, gestione controllata di `SIGTERM` e endpoint `/health`.

L'immagine che pubblicherete su Amazon ECR in questo lab verrà poi distribuita in produzione nei lab successivi con **AWS App Runner** (`labs/C-03-aws-app-runner/`) e **Amazon ECS Fargate** (`labs/C-04-ecs-fargate-intro/`).

## Prerequisiti

- Docker Desktop (o Colima / OrbStack) attivo in locale.
- AWS CLI v2 configurata (`aws sts get-caller-identity` deve rispondere con il vostro account).
- Permessi IAM su Amazon ECR (ad esempio `AmazonEC2ContainerRegistryPowerUser` o policy dedicata sul repository).
- Un IDE con supporto ai file `.http` (VS Code con estensione *REST Client*, oppure JetBrains WebStorm/IntelliJ).

## 1. Test rapido in locale con Docker

Aprite il terminale in questa cartella (`labs/C-02-ecr-push-image/`) ed eseguite la build locale:

```bash
docker build -t corso-container-api:1.0.0 .
docker run --rm -p 3000:3000 --name corso-api corso-container-api:1.0.0
```

Aprite `requests.http` nell'IDE e lanciate le richieste verso `http://localhost:3000`:
- `GET /health` -> verificate `200 OK` e `"status": "ok"`.
- `GET /api/info` -> controllate `nodeVersion`, `architecture` e `version`.
- `GET /api/courses` -> verificate la lista JSON dei moduli.

Quando premete `Ctrl+C` nel terminale, osservate nei log JSON gli eventi `shutdown_started` e `shutdown_complete`: il container riceve `SIGTERM` in modo pulito grazie a `CMD ["node", "server.mjs"]`.

## 2. Creare il repository privato su Amazon ECR

Impostate regione, ID account AWS e nome repository (sostituite la regione se non usate `eu-south-1`):

```bash
export AWS_REGION=eu-south-1
export AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
export ECR_REPO=corso-container-api
export IMAGE_TAG=1.0.0
```

Create il repository con **tag immutabili** e **scansione vulnerabilità al push** (best practice di produzione):

```bash
aws ecr create-repository \
  --repository-name "$ECR_REPO" \
  --region "$AWS_REGION" \
  --image-tag-mutability IMMUTABLE \
  --image-scanning-configuration scanOnPush=true
```

> **Perché `IMMUTABLE`?** Evita che un nuovo push sovrascriva per errore una versione già distribuita (come accade quando tutti usano il tag mobile `latest`), garantendo rollback affidabili.

## 3. Nota fondamentale per chi usa Mac Apple Silicon (M1/M2/M3/M4)

Se lavorate su un Mac con processore Apple Silicon (`arm64`), una normale `docker build` genera un'immagine `linux/arm64`.
Se caricate quell'immagine su AWS App Runner o su un task ECS Fargate configurato su `X86_64`, il container andrà subito in crash all'avvio con:

```text
exec /usr/local/bin/docker-entrypoint.sh: exec format error
```

Per evitare questo errore, compilate esplicitamente per `linux/amd64` usando `docker buildx`:

```bash
docker buildx build \
  --platform linux/amd64 \
  -t "${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com/${ECR_REPO}:${IMAGE_TAG}" \
  --load .
```

> Nota: su ECS Fargate potete anche scegliere l'architettura `ARM64` (AWS Graviton) nella Task Definition per eseguire immagini `linux/arm64` a costi inferiori. Per compatibilità immediata sia con App Runner sia con Fargate `X86_64`, in questo lab usiamo `linux/amd64`.

## 4. Login su Amazon ECR e push dell'immagine

Autenticate Docker su Amazon ECR tramite password temporanea (valida 12 ore):

```bash
aws ecr get-login-password --region "$AWS_REGION" \
  | docker login --username AWS --password-stdin "${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"
```

Caricate l'immagine taggata con versione semantica (`1.0.0`, oppure in CI/CD lo SHA del commit Git):

```bash
docker push "${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com/${ECR_REPO}:${IMAGE_TAG}"
```

Verificate che l'immagine sia visibile nel repository:

```bash
aws ecr list-images --repository-name "$ECR_REPO" --region "$AWS_REGION"
```

## 5. Nota su progetti Java Spring Boot o Laravel

Lo stesso identico flusso vale per qualunque stack web:
- **Spring Boot:** Stage 1 con `gradle:8-jdk21-alpine` (o Maven) che genera `app.jar`; Stage 2 con `eclipse-temurin:21-jre-alpine` che esegue `java -jar app.jar` come utente non-root.
- **Laravel:** Stage 1 per `composer install --no-dev` e build asset Vite; Stage 2 con immagine PHP-FPM + Nginx (o FrankenPHP/Octane) e file `.dockerignore` che esclude `.env` e `vendor/` locale.

## 6. Pulizia (al termine dell'intera Sezione C)

Mantenete questa immagine su ECR finché non completate i lab `C-03` (App Runner) e `C-04` (ECS Fargate). Al termine della sezione potrete rimuovere il repository completo con:

```bash
aws ecr delete-repository \
  --repository-name "$ECR_REPO" \
  --region "$AWS_REGION" \
  --force
```
