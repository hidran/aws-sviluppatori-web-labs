# Lab 3.6 - Guida rapida AWS CLI v2, Profili IAM e Sicurezza Credenziali

Riferimento pratico collegato alle lezioni **3.6 (Installare e configurare AWS CLI v2 con profili IAM)** e **3.7 (Sicurezza credenziali locali e introduzione a IAM Identity Center)**.

## 1. Installazione AWS CLI v2

- **macOS (Homebrew):**
  ```bash
  brew install awscli
  ```
- **Windows (winget):**
  ```powershell
  winget install Amazon.AWSCLI
  ```
- **Linux (x86_64):**
  ```bash
  curl "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o "awscliv2.zip"
  unzip awscliv2.zip
  sudo ./aws/install
  ```
- **Verifica installazione:**
  ```bash
  aws --version
  ```
  Assicuratevi che l'output inizi con `aws-cli/2.`.

## 2. Configurare un profilo IAM nominato

Create le Access Key solo su un utente IAM dedicato (es. `dev-corso`), **mai** sull'utente Root.

```bash
aws configure --profile dev-corso
```

Valori di esempio (sostituite con le vostre credenziali reali):
- `AWS Access Key ID`: `<LA-VOSTRA-ACCESS-KEY-ID>`
- `AWS Secret Access Key`: `<LA-VOSTRA-SECRET-ACCESS-KEY>`
- `Default region name`: `eu-south-1` (Milano) oppure `eu-central-1` (Francoforte)
- `Default output format`: `json`

## 3. Verificare identità e permessi

```bash
# Verifica account e ARN dell'utente autenticato (chiamata gratuita)
aws sts get-caller-identity --profile dev-corso

# Verifica elencazione bucket S3
aws s3 ls --profile dev-corso

# Elenca tutti i profili configurati sul computer
aws configure list-profiles
```

Output atteso di `aws sts get-caller-identity`:

```json
{
    "UserId": "AIDACKCEVSQ6C2EXAMPLE",
    "Account": "123456789012",
    "Arn": "arn:aws:iam::123456789012:user/dev-corso"
}
```

## 4. Impostare il profilo attivo nella sessione corrente

Per evitare di ripetere `--profile dev-corso` in ogni comando:

- **macOS / Linux (bash / zsh):**
  ```bash
  export AWS_PROFILE=dev-corso
  aws sts get-caller-identity
  ```
- **Windows (PowerShell):**
  ```powershell
  $env:AWS_PROFILE = "dev-corso"
  aws sts get-caller-identity
  ```

Per tornare allo stato pulito nella sessione corrente: `unset AWS_PROFILE` (macOS/Linux) oppure `Remove-Item Env:AWS_PROFILE` (PowerShell).

## 5. File locali di AWS CLI

- `~/.aws/config`: contiene impostazioni non segrete (Region, output, sessioni SSO). Vedete [config.example](./config.example).
- `~/.aws/credentials`: contiene le chiavi segrete (`aws_access_key_id` e `aws_secret_access_key`). **Non condividere e non committare mai questo file.**

## 6. Accesso moderno con IAM Identity Center (SSO)

Nei team aziendali e ambienti multi-account preferite credenziali temporanee al posto delle Access Key statiche:

```bash
# Configurazione guidata una tantum
aws configure sso

# Rinnovo sessione temporanea via browser + MFA
aws sso login --profile dev-sso

# Verifica identità temporanea
aws sts get-caller-identity --profile dev-sso
```

## 7. Proteggere i repository Git

Copiate le regole presenti in [.gitignore.aws-snippet](./.gitignore.aws-snippet) nel file `.gitignore` di ogni progetto web per evitare di inviare accidentalmente `.env`, cartelle `.aws/` o chiavi `.pem` su GitHub.
