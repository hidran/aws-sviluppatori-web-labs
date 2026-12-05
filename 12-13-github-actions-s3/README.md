# Lab 12.13: Deploy automatico su S3 con GitHub Actions e OIDC (senza chiavi statiche)

Questo laboratorio configura un flusso CI/CD moderno per compilare una Single Page Application (Angular, React o Vite) su **GitHub Actions** e pubblicarla automaticamente su **Amazon S3** usando **IAM OpenID Connect (OIDC)** con credenziali temporanee emesse da AWS STS. Nessuna `AWS_ACCESS_KEY_ID` o `AWS_SECRET_ACCESS_KEY` viene salvata su GitHub.

## Prerequisiti

- Un account AWS con permessi per gestire **IAM** e **Amazon S3**.
- Un bucket S3 di destinazione già creato per ospitare l'app statica (es. `my-angular-spa-prod-2026`).
- Un repository GitHub contenente il vostro progetto frontend (Angular/SPA) con branch principale `main`.
- Conoscenza base della struttura delle policy IAM (Sezione 3).

## File inclusi nel lab

- [`iam/oidc-trust-policy.json`](./iam/oidc-trust-policy.json): Trust Policy del ruolo IAM vincolata strettamente al singolo repository e al solo branch `main` (`repo:OWNER/REPO:ref:refs/heads/main`).
- [`iam/s3-deploy-policy.json`](./iam/s3-deploy-policy.json): Policy IAM a minimo privilegio (`s3:ListBucket`, `s3:PutObject`, `s3:DeleteObject`) sul solo bucket di destinazione.
- [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml): Workflow GitHub Actions pronto per la produzione con `permissions: id-token: write`, `aws-actions/configure-aws-credentials@v4`, `npm ci && npm run build` e `aws s3 sync dist/ ... --delete`.

## Procedura passo passo

### 1. Configurate il provider OIDC di GitHub in AWS IAM

1. Aprite la Console AWS -> **IAM** -> **Access management** -> **Identity providers**.
2. Fate clic su **Add provider**.
3. Selezionate **OpenID Connect**.
4. Compilate i campi:
   - **Provider URL:** `https://token.actions.githubusercontent.com`
   - **Audience:** `sts.amazonaws.com`
5. Confermate con **Add provider**. (Se la console chiede di verificare il thumbprint, fate clic su **Get thumbprint** prima di salvare.)

> Nota: il provider OIDC di GitHub va creato **una sola volta per account AWS** e può essere riutilizzato da tutti i vostri repository.

### 2. Create la policy IAM a minimo privilegio per S3

1. Andate su **IAM** -> **Policies** -> **Create policy** -> scheda **JSON**.
2. Copiate il contenuto di [`iam/s3-deploy-policy.json`](./iam/s3-deploy-policy.json).
3. Sostituite entrambe le occorrenze di `NOME-DEL-VOSTRO-BUCKET` con il nome reale del vostro bucket S3.
4. Fate clic su **Next**, chiamate la policy `S3DeployFrontendLeastPrivilege` e salvate con **Create policy**.

### 3. Create il ruolo IAM per GitHub Actions

1. Andate su **IAM** -> **Roles** -> **Create role**.
2. Selezionate **Custom trust policy**.
3. Incollate il contenuto di [`iam/oidc-trust-policy.json`](./iam/oidc-trust-policy.json) e sostituite:
   - `123456789012` con il vostro **AWS Account ID** a 12 cifre;
   - `OWNER/REPO` con il vostro username/organizzazione GitHub e il nome del repository (rispettando maiuscole e minuscole, es. `hidran/ums-angular-aws`).
4. Fate clic su **Next**, cercate e selezionate la policy `S3DeployFrontendLeastPrivilege`.
5. Fate clic su **Next**, assegnate il nome `GitHubActions-S3Deploy-Role` e concludete con **Create role**.
6. Aprite il ruolo appena creato e copiate il suo **ARN** (es. `arn:aws:iam::123456789012:role/GitHubActions-S3Deploy-Role`).

### 4. Configurate Secret e Variables nel repository GitHub

Nel vostro repository GitHub andate su **Settings** -> **Secrets and variables** -> **Actions**:

- Scheda **Secrets** -> **New repository secret**:
  - `AWS_DEPLOY_ROLE_ARN`: incollate l'ARN del ruolo `GitHubActions-S3Deploy-Role` (salvarlo come secret maschera l'Account ID nei log pubblici/condivisi).
- Scheda **Variables** -> **New repository variable**:
  - `AWS_REGION`: la regione del vostro bucket S3 (es. `eu-south-1`).
  - `S3_BUCKET_NAME`: il nome esatto del bucket S3 (es. `my-angular-spa-prod-2026`).

### 5. Aggiungete il workflow e verificate il deploy live

1. Copiate `.github/workflows/deploy.yml` nella cartella `.github/workflows/` del vostro progetto frontend.
2. Verificate la cartella di output della build nel vostro `angular.json` o `package.json`: se Angular genera i file in `dist/<nome-app>/browser/`, aggiornate il percorso `dist/` nell'ultimo step del workflow.
3. Eseguite commit e push sul branch `main`:

```bash
mkdir -p .github/workflows
cp .github/workflows/deploy.yml /percorso/del/vostro-progetto/.github/workflows/
cd /percorso/del/vostro-progetto
git add .github/workflows/deploy.yml
git commit -m "Aggiunge workflow GitHub Actions con OIDC per deploy su S3"
git push origin main
```

4. Aprite la scheda **Actions** del repository GitHub e osservate il job **Build e Deploy su S3**:
   - nello step **Autenticazione su AWS via OIDC**, `aws-actions/configure-aws-credentials@v4` scambia il JWT di GitHub con credenziali temporanee STS;
   - nello step **Verifica identità temporanea AWS STS**, `aws sts get-caller-identity` mostra l'ARN della sessione `assumed-role/GitHubActions-S3Deploy-Role/github-actions-s3-deploy`;
   - nello step **Sincronizza artefatti su Amazon S3**, `aws s3 sync --delete` carica i nuovi file e rimuove eventuali bundle obsoleti.
5. Aprite il sito nel browser e verificate la nuova versione pubblicata.

## Risoluzione problemi comuni

- **`Not authorized to perform sts:AssumeRoleWithWebIdentity`**: controllate tre punti nella Trust Policy del ruolo:
  1. `OWNER/REPO` rispetta esattamente maiuscole e minuscole del repository GitHub;
  2. il push è avvenuto sul branch `main` (un altro branch o una Pull Request viene bloccato di proposito dal vincolo `ref:refs/heads/main`);
  3. il workflow include `permissions: id-token: write`.
- **`AccessDenied` su `s3:ListBucket` o `s3:DeleteObject`**: verificate che nella policy S3 `s3:ListBucket` punti a `arn:aws:s3:::VOSTRO-BUCKET` (senza `/*`) mentre `s3:PutObject` e `s3:DeleteObject` puntino a `arn:aws:s3:::VOSTRO-BUCKET/*` (con `/*`).

## Pulizia delle risorse (fine laboratorio)

Il provider OIDC e i ruoli IAM sono gratuiti e non generano costi. Se volete comunque ripulire il laboratorio:

1. Eliminate il ruolo `GitHubActions-S3Deploy-Role` e la policy `S3DeployFrontendLeastPrivilege` da **IAM**.
2. Svuotate ed eliminate il bucket S3 di test se non vi serve più.
3. Rimuovete il provider OIDC `token.actions.githubusercontent.com` solo se nessun altro repository del vostro account lo utilizza.
