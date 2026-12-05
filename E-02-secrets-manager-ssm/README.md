# Lab E-02: SSM Parameter Store vs AWS Secrets Manager

Questo laboratorio accompagna la **Lezione E.2** (*Gestire segreti e configurazioni: SSM Parameter Store vs AWS Secrets Manager*) e mostra come caricare in modo sicuro configurazioni applicative e credenziali database in Node.js 22+ ESM con caching TTL e permessi IAM minimi.

---

## Confronto rapido: SSM Parameter Store vs AWS Secrets Manager

| Caratteristica | SSM Parameter Store (Standard) | AWS Secrets Manager |
| :--- | :--- | :--- |
| **Costo base** | **Gratuito** fino a 10.000 parametri | **$0,40 / segreto / mese** + $0,05 per 10.000 API call |
| **Crittografia KMS** | Sì (`SecureString`, gratis con chiave gestita AWS) | Sì (sempre cifrato con KMS) |
| **Rotazione automatica RDS** | Non nativa (richiede codice custom) | **Nativa e automatica** per RDS (MySQL, MariaDB, PostgreSQL, Aurora) |
| **Dimensione massima valore** | 4 KB (Standard) / 8 KB (Advanced, a pagamento) | 64 KB |
| **Condivisione cross-account** | Solo tier Advanced | **Supportata nativamente** via resource policy |
| **Replica multi-regione** | No | **Sì**, integrata |
| **Uso consigliato** | URL, feature flag, config per ambiente, API key statiche | Credenziali database RDS, segreti che ruotano spesso |

---

## Contenuto del laboratorio

- `package.json`: progetto ESM con `@aws-sdk/client-ssm` e `@aws-sdk/client-secrets-manager`.
- `config.mjs`: loader di configurazione con cache in memoria a livello di modulo (TTL di default 5 minuti), supporto paginazione `NextToken` su SSM e lettura JSON da Secrets Manager.
- `iam/config-read-policy.json`: policy IAM a privilegio minimo (`ssm:GetParametersByPath` + `secretsmanager:GetSecretValue`) con segnaposto `123456789012`.

---

## 1. Creare i parametri di prova in SSM Parameter Store

```bash
aws ssm put-parameter --name "/myapp/prod/app-url" --type "String" --value "https://api.esempio.it" --overwrite
aws ssm put-parameter --name "/myapp/prod/log-level" --type "String" --value "INFO" --overwrite
aws ssm put-parameter --name "/myapp/prod/stripe-api-key" --type "SecureString" --value "sk_test_demo_placeholder_12345" --overwrite
```

## 2. Creare il segreto database in AWS Secrets Manager

```bash
aws secretsmanager create-secret \
  --name "myapp/prod/db" \
  --description "Credenziali database demo per Lab E-02" \
  --secret-string '{"host":"db.esempio.internal","port":5432,"dbname":"orders_prod","username":"app_user","password":"DemoP@ssw0rd!2026"}'
```

## 3. Installare le dipendenze e testare `config.mjs`

```bash
npm install

SSM_PREFIX="/myapp/prod/" DB_SECRET_ID="myapp/prod/db" node --input-type=module -e "
import { loadConfig } from './config.mjs';

const first = await loadConfig();
const second = await loadConfig();

console.log({
  sameCachedReference: first === second,
  appUrl: first.params['app-url'],
  logLevel: first.params['log-level'],
  hasStripeKey: Boolean(first.params['stripe-api-key']),
  dbHost: first.db.host,
  dbPort: first.db.port,
  dbName: first.db.dbname,
  loadedAt: first.loadedAt
});
"
```

Nota di sicurezza: non stampare mai in console o in CloudWatch i valori grezzi di `password` o `stripe-api-key`.

---

## 4. Applicare la policy IAM a privilegio minimo

Prima di allegare `iam/config-read-policy.json` al ruolo IAM della vostra funzione Lambda o del task ECS:
1. Sostituite `123456789012` con il vostro **AWS Account ID** reale.
2. Sostituite `eu-south-1` con la vostra regione AWS (es. `eu-central-1` o `eu-west-1`).
3. Se cifrate i parametri o il segreto con una **Customer Managed Key (CMK)** KMS personalizzata invece delle chiavi gestite AWS (`alias/aws/ssm`, `alias/aws/secretsmanager`), aggiungete anche `kms:Decrypt` limitato all'ARN della vostra chiave KMS.

---

## 5. Pulizia delle risorse (Cleanup)

Eliminate subito il segreto di test su Secrets Manager al termine del laboratorio per evitare addebiti mensili ($0,40/mese):

```bash
aws ssm delete-parameters --names "/myapp/prod/app-url" "/myapp/prod/log-level" "/myapp/prod/stripe-api-key"
aws secretsmanager delete-secret --secret-id "myapp/prod/db" --force-delete-without-recovery
```
