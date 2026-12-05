# Lab B.4: Cache CloudFront a due livelli e invalidazione CI/CD con GitHub Actions

Questo laboratorio mostra come ottimizzare la cache di **Amazon CloudFront** per applicazioni SPA (Angular, React, Vite) caricando gli asset con hash e `index.html` con header `Cache-Control` differenti e automatizzando l'invalidazione mirata in **GitHub Actions** tramite autenticazione **OIDC** (senza chiavi AWS statiche).

## Perché una strategia di cache a due livelli

| Tipo di file | Esempio | Header `Cache-Control` consigliato | Motivo |
| :--- | :--- | :--- | :--- |
| Asset con hash nel filename | `main.9f4a2c.js`, `styles.a1b2c3.css` | `public, max-age=31536000, immutable` | Se il contenuto cambia, il bundler genera un nuovo nome file. Massima velocità e cache hit quasi al 100%. |
| Entrypoint HTML | `index.html` | `no-cache, no-store, must-revalidate` | Il nome non cambia mai e contiene i riferimenti ai bundle aggiornati; va servito sempre fresco. |

## File inclusi

- `.github/workflows/deploy-cloudfront.yml`: workflow GitHub Actions completo con autenticazione OIDC, caricamento su S3 in due passi e invalidazione CloudFront su `/index.html`.
- `iam/cloudfront-invalidation-policy.json`: policy IAM a privilegio minimo che concede solo `cloudfront:CreateInvalidation` sull'ARN esatto della singola distribuzione.

## Setup rapido

1. Aggiungete la policy `iam/cloudfront-invalidation-policy.json` (aggiornata con Account ID e Distribution ID reali) al vostro ruolo IAM OIDC per GitHub Actions (che dispone già dei permessi S3 sul bucket di deploy).
2. Nel repository GitHub impostate sotto **Settings -> Secrets and variables -> Actions**:
   - **Secret:** `AWS_DEPLOY_ROLE_ARN`
   - **Variables:** `AWS_REGION`, `S3_BUCKET_NAME`, `CLOUDFRONT_DISTRIBUTION_ID`
3. Copiate `.github/workflows/deploy-cloudfront.yml` nel vostro progetto frontend (se usate Angular 17+ con `application` builder, aggiornate `BUILD_DIR` con `dist/<nome-app>/browser`).
4. Eseguite un push su `main` (o avviate manualmente il workflow con **Run workflow**).

## Consapevolezza sui costi delle invalidazioni

- I primi **1.000 percorsi di invalidazione al mese** sono **gratuiti** per ogni account AWS.
- Oltre 1.000 percorsi/mese il costo è di **$0,005 per percorso**.
- Invalidare `"/index.html"` conta come **1 solo percorso** per deploy e preserva in cache tutti gli asset immutabili già distribuiti nelle Edge Location.

## Pulizia

- Se eliminate la distribuzione CloudFront di test, rimuovete anche la policy inline `cloudfront:CreateInvalidation` e le variabili del repository di prova.
