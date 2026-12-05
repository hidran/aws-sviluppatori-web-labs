# Lab B.1: S3 Privato + Amazon CloudFront con OAC (SPA Angular/React)

In questo laboratorio pubblicate una Single Page Application (Angular, React o Vue) mantenendo il bucket Amazon S3 completamente privato (**Block all public access ON**) e distribuendo i file in HTTPS globale tramite **Amazon CloudFront** con **Origin Access Control (OAC)**.

## Architettura

```text
Browser (HTTPS) -> Amazon CloudFront Edge -> OAC (firma SigV4) -> Bucket S3 privato
```

## File inclusi

- `s3-oac-bucket-policy.json`: esempio di Bucket Policy che autorizza `s3:GetObject` esclusivamente alla vostra distribuzione CloudFront tramite la condizione `AWS:SourceArn`.

## Passaggi rapidi

1. Create un bucket S3 (es. `corso-aws-spa-prod-<vostro-id>`) lasciando **Block all public access** attivo e **Static website hosting** disabilitato.
2. Caricate la build del vostro frontend nel bucket:
   ```bash
   aws s3 sync dist/ s3://corso-aws-spa-prod-<vostro-id> --delete
   ```
3. Create una distribuzione CloudFront selezionando:
   - **Origin domain:** l'endpoint REST del bucket (`<bucket>.s3.<regione>.amazonaws.com`).
   - **Origin access:** *Origin access control settings (recommended)* -> create un nuovo OAC.
   - **Viewer protocol policy:** *Redirect HTTP to HTTPS*.
   - **Default root object:** `index.html`.
4. Copiate la policy generata da CloudFront (oppure adattate `s3-oac-bucket-policy.json` sostituendo nome bucket, Account ID e Distribution ID) e incollatela in **S3 -> Permissions -> Bucket policy**.
5. Configurate le **Custom Error Responses** nella scheda **Error pages** di CloudFront per far funzionare il refresh (`F5`) sulle rotte client-side della SPA.

## Tabella Custom Error Responses per SPA

Quando un utente ricarica una rotta come `/dashboard` o `/prodotti/42`, S3 privato non trova un oggetto con quella chiave e restituisce `403 Forbidden` (perché CloudFront ha `s3:GetObject` ma non `s3:ListBucket`) oppure `404 Not Found`.

| HTTP Error Code | Error Caching Minimum TTL (s) | Customize Error Response | Response Page Path | HTTP Response Code |
| :---: | :---: | :---: | :--- | :---: |
| `403` (Forbidden) | `10` | Yes | `/index.html` | `200` (OK) |
| `404` (Not Found) | `10` | Yes | `/index.html` | `200` (OK) |

> **Nota importante:** se il vostro frontend e le vostre API condividono la stessa distribuzione CloudFront tramite due origin distinti (ad esempio `/api/*` verso un ALB o API Gateway), fate attenzione: le Custom Error Responses di CloudFront si applicano a livello di distribuzione. In quel caso conviene usare una CloudFront Function sul behavior S3 per riscrivere le rotte SPA verso `/index.html` senza mascherare i veri `403`/`404` delle API.

## Pulizia

1. Disabilitate e poi eliminate la distribuzione CloudFront.
2. Eliminate l'OAC inutilizzato da **CloudFront -> Origin access**.
3. Svuotate ed eliminate il bucket S3 di test se non proseguite con le lezioni B.2 e B.4.
