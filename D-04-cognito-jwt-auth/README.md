# Lab D.4: Autenticazione utenti con Amazon Cognito User Pools e API Gateway JWT Authorizer

Questo laboratorio mostra come proteggere un'API serverless con **Amazon Cognito User Pools** e il **JWT Authorizer nativo di API Gateway HTTP API**, senza dover validare manualmente i JWT dentro Lambda né pagare invocazioni Lambda per richieste non autorizzate.

## Struttura del lab

- `index.mjs`: handler Lambda Node.js 22/24 ESM senza dipendenze esterne. Legge `sub`, `email` e `cognito:username` direttamente da `event.requestContext.authorizer.jwt.claims`.
- `requests.http`: file di test per l'IDE che confronta una richiesta senza token (`401 Unauthorized` da API Gateway) e una richiesta autenticata con `Authorization: Bearer {{jwtToken}}` (`200 OK`).

## 1. Creare lo User Pool e l'App Client su Amazon Cognito

1. Aprite **AWS Console -> Amazon Cognito -> User pools -> Create user pool**.
2. Impostate il tipo di applicazione (**Single-page application (SPA)** o **Traditional web application**) e assegnate il nome dell'app client, ad esempio `course-web-client`.
3. Come identificatore di accesso scegliete **Email** (e opzionalmente abilitate la registrazione self-service per il Managed Login / Hosted UI).
4. Completate la creazione dello User Pool e annotate questi due valori:
   - **User pool ID** (es. `eu-south-1_AbCdEf123`) -> serve per l'Issuer URL:
     `https://cognito-idp.<REGIONE>.amazonaws.com/<USER_POOL_ID>`
   - **App client ID** (es. `4a8f9k2l...`) -> serve come **Audience** del JWT Authorizer.
5. Nella scheda **Applications -> App clients -> `course-web-client` -> Login pages / Authentication flows**:
   - Verificate che sia attivo **Managed Login / Hosted UI** (con un URL di callback, es. `http://localhost:4200/callback`) oppure abilitate `ALLOW_USER_PASSWORD_AUTH` se volete ottenere rapidamente un token di test via AWS CLI.

## 2. Creare un utente di test

1. Nel vostro User Pool aprite **User management -> Users -> Create user**.
2. Inserite email (es. `studente@esempio.it`), spuntate **Mark email address as verified** e impostate una password temporanea (oppure registratevi direttamente dalla schermata Managed Login di Cognito).
3. Se avete creato l'utente da console con password temporanea, impostate la password definitiva via AWS CLI:
   ```bash
   aws cognito-idp admin-set-user-password \
     --user-pool-id <USER_POOL_ID> \
     --username studente@esempio.it \
     --password 'PasswordSicura123!' \
     --permanent
   ```

## 3. Creare la Lambda e API Gateway HTTP API con JWT Authorizer

1. Create una funzione Lambda chiamata `course-cognito-profile` (runtime `Node.js 24.x` o `22.x`, architettura `arm64`), incollate `index.mjs` e cliccate **Deploy**.
2. In **API Gateway -> Create API -> HTTP API**, create `course-auth-api` con integrazione Lambda verso `course-cognito-profile` e due rotte:
   - `GET /public`
   - `GET /me`
3. Nel menu sinistro dell'API aprite **Authorization -> Manage authorizers -> Create**:
   - **Authorizer type:** `JWT`
   - **Name:** `CognitoJwtAuthorizer`
   - **Identity source:** `$request.header.Authorization`
   - **Issuer URL:** `https://cognito-idp.<REGIONE>.amazonaws.com/<USER_POOL_ID>`
   - **Audience:** incollate l'**App client ID** del vostro client Cognito.
   - Cliccate **Create**.
4. Nella scheda **Attach authorizers to routes**, selezionate **`GET /me`**, scegliete `CognitoJwtAuthorizer` e cliccate **Attach authorizer**. Lasciate `GET /public` senza authorizer.

## 4. Ottenere un JWT di test (ID Token)

Potete ottenere l'`IdToken` in due modi:

- **Via Managed Login / Hosted UI:** cliccate **View login page** nell'App Client, accedete con l'utente creato e recuperate il token restituito dopo il redirect.
- **Via AWS CLI (con `ALLOW_USER_PASSWORD_AUTH` attivo sull'App Client pubblico senza secret):**
  ```bash
  aws cognito-idp initiate-auth \
    --auth-flow USER_PASSWORD_AUTH \
    --client-id <APP_CLIENT_ID> \
    --auth-parameters USERNAME=studente@esempio.it,PASSWORD='PasswordSicura123!' \
    --query 'AuthenticationResult.IdToken' \
    --output text
  ```

> Nota: l'**ID Token** contiene `sub` ed `email` ed ha il claim `aud` uguale all'App client ID; l'**Access Token** invece usa `client_id` e serve per gli scope OAuth2. Il JWT Authorizer di API Gateway accetta entrambi quando `Audience` corrisponde al vostro App client ID, ma per leggere `claims.email` in questo lab passate l'**ID Token**.

## 5. Testare con `requests.http`

1. Aprite `requests.http` nell'IDE.
2. Impostate `@baseUrl` con l'Invoke URL dell'API e `@jwtToken` con l'`IdToken` ottenuto al punto 4.
3. Eseguite la richiesta 2 (`GET /me` senza token): ricevete **`401 Unauthorized`** istantaneo. Controllate CloudWatch Logs della Lambda: non è stata nemmeno invocata!
4. Eseguite la richiesta 4 (`GET /me` con `Authorization: Bearer {{jwtToken}}`): ricevete **`200 OK`** con i dati estratti da `event.requestContext.authorizer.jwt.claims`.

## Pulizia delle risorse (Cleanup)

- Eliminate l'API `course-auth-api` in **API Gateway**.
- Eliminate la funzione `course-cognito-profile` in **Lambda** e il Log Group in **CloudWatch Logs**.
- Eliminate lo User Pool di test in **Amazon Cognito -> User pools -> Delete** (nota: Cognito offre comunque un Always Free generoso fino a 10.000 utenti attivi mensili sul piano Lite).
