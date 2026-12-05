# Lab E-03: Infrastructure as Code con AWS SAM (e panoramica CDK)

Questo laboratorio accompagna la **Lezione E.3** (*Infrastructure as Code per sviluppatori: deploy ripetibile con AWS SAM e panoramica CDK*) e distribuisce un'intera API serverless (**HTTP API Gateway + Lambda Node.js 22 + DynamoDB On-Demand + Log Group con retention 14 giorni**) da un singolo file `template.yaml`.

---

## Contenuto del laboratorio

- `template.yaml`: template AWS SAM completo (~70 righe) con `AWS::Serverless::HttpApi`, `AWS::Serverless::Function`, `AWS::DynamoDB::Table` (`PAY_PER_REQUEST`), `AWS::Logs::LogGroup` e `Outputs`.
- `src/package.json`: dipendenze ESM con AWS SDK v3 (`@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb`).
- `src/index.mjs`: handler Lambda Node.js 22 per `GET /items` e `POST /items` con log strutturati JSON.
- `requests.http`: richieste pronte per testare l'API pubblicata direttamente dall'IDE (VS Code *REST Client* o JetBrains HTTP Client).

---

## 1. Installare AWS SAM CLI

Verificate se `sam` è già installato:

```bash
sam --version
```

Se manca:
- **macOS (Homebrew):** `brew install aws-sam-cli`
- **Windows (winget):** `winget install Amazon.SAM-CLI` (oppure installer MSI ufficiale AWS)
- **Linux:** seguite il pacchetto zip ufficiale dalla documentazione AWS SAM CLI.

Assicuratevi inoltre che AWS CLI sia autenticata:

```bash
aws sts get-caller-identity
```

---

## 2. Validare, compilare e distribuire lo stack

Dalla cartella `labs/E-03-iac-sam-cdk-intro/`:

```bash
# Controlla la correttezza del template YAML
sam validate

# Installa le dipendenze Node.js in src/ e prepara gli artefatti in .aws-sam/
sam build

# Primo deploy guidato (salva le scelte in samconfig.toml)
sam deploy --guided
```

Valori consigliati durante il wizard guidato:
- **Stack Name:** `aws-corso-sam-items`
- **AWS Region:** la vostra regione (es. `eu-south-1` o `eu-central-1`)
- **Confirm changes before deploy:** `Y`
- **Allow SAM CLI IAM role creation:** `Y`
- **ItemsFunction has no authentication. Is this okay?:** `y` (demo didattica; in produzione proteggete l'API con Cognito JWT Authorizer)
- **Save arguments to configuration file:** `Y`

Al termine del deploy, copiate il valore `ApiUrl` dalla sezione **Outputs** del terminale.

*(Opzionale, con Docker attivo)* Potete testare l'API localmente prima del deploy con:

```bash
sam local start-api
```

---

## 3. Testare l'API con `requests.http`

Aprite [`requests.http`](./requests.http) nel vostro IDE, sostituite `@baseUrl` con `ApiUrl` ed eseguite le richieste `GET /items` e `POST /items`.

---

## 4. Eliminazione completa e atomica dello stack

Per smontare **tutte** le risorse create (HTTP API, Lambda, ruolo IAM, Log Group e tabella DynamoDB) senza lasciare residui:

```bash
sam delete --stack-name aws-corso-sam-items
```

---

## Confronto rapido: CloudFormation vs SAM vs CDK vs Terraform

| Strumento | Sintassi | Ideale per | Punti di forza |
| :--- | :--- | :--- | :--- |
| **AWS CloudFormation** | YAML / JSON | Motore sottostante AWS | Zero dipendenze esterne, gestione stato nativa, rollback automatico |
| **AWS SAM** | YAML conciso | API serverless (Lambda, API Gateway, DynamoDB) | Pochissime righe, policy template (`DynamoDBCrudPolicy`), test locale con `sam local` |
| **AWS CDK** | TypeScript, Java, Python, C#, Go | Architetture AWS complesse (VPC, ECS, RDS, multi-stack) | Tipizzazione forte, riuso tramite classi/costrutti, compila in CloudFormation |
| **Terraform** | HCL | Ambienti multi-cloud (AWS + Azure/GCP + SaaS) | Ecosistema enorme di provider, standard de facto nei team platform |
