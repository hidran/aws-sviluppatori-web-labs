# Lab 13.7: AWS Lambda Node.js 22/24, AWS SDK v3 e Function URLs

Questo laboratorio aggiorna le funzioni Lambda della Sezione 13 agli standard AWS 2026:

- **Runtime:** Node.js 22 LTS o Node.js 24 LTS.
- **Formato moduli:** ES Modules (`index.mjs` e `"type": "module"`).
- **SDK:** AWS SDK v3 (`@aws-sdk/client-s3`), già preinstallato nei runtime Node.js 22/24 di Lambda.
- **Esposizione HTTP:** Lambda Function URL con CORS integrato, testata tramite file `.http` nell'IDE.
- **Dipendenze native:** build cross-platform del Lambda Layer per `sharp` su Linux `x64` o `arm64`.

---

## 1. Struttura del laboratorio

- `package.json`: configura `"type": "module"` e lo script di controllo sintassi (`npm run check`).
- `index.mjs`: handler Lambda che supporta sia eventi S3 sia richieste `GET /notes` e `POST /notes` da Lambda Function URL.
- `requests.http`: file per l'HTTP Client dell'IDE (VS Code con estensione *REST Client*, oppure WebStorm / IntelliJ IDEA).

Nota: `@aws-sdk/client-s3` è elencato in `devDependencies` solo per comodità in locale (autocompletamento e test). Nel runtime Lambda Node.js 22/24 è già incluso da AWS, quindi potete fare deploy anche del solo `index.mjs`.

---

## 2. Configurazione su AWS Lambda

1. Create una nuova funzione in **AWS Lambda -> Create function**:
   - **Runtime:** `Node.js 24.x` (o `Node.js 22.x`).
   - **Architecture:** `arm64` (Graviton, più economico) oppure `x86_64`.
2. Incollate `index.mjs` nell'editor oppure caricate il pacchetto creato con `npm run package`.
3. In **Configuration -> Environment variables**, aggiungete:
   - `BUCKET_NAME`: nome del vostro bucket S3 di test.
   - `KEY_PREFIX`: `demo-notes/` (opzionale, è già il valore predefinito).
4. In **Configuration -> Permissions**, aggiungete al ruolo di esecuzione della Lambda una policy inline con privilegi minimi:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ListDemoBucket",
      "Effect": "Allow",
      "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::NOME-DEL-VOSTRO-BUCKET",
      "Condition": {
        "StringLike": {
          "s3:prefix": ["demo-notes/*"]
        }
      }
    },
    {
      "Sid": "ReadWriteDemoNotes",
      "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:PutObject"],
      "Resource": "arn:aws:s3:::NOME-DEL-VOSTRO-BUCKET/demo-notes/*"
    }
  ]
}
```

5. In **Configuration -> Function URL -> Create function URL**:
   - **Auth type:** `NONE` (per test pubblico; usate `AWS_IAM` per chiamate autenticate tra servizi).
   - Abilitate **CORS** con `Allow origin: *` (in produzione impostate il dominio del vostro frontend), `Allow methods: GET, POST`, `Allow headers: content-type`.

---

## 3. Testare la Function URL dall'IDE

1. Aprite `requests.http` nel vostro IDE.
2. Sostituite `@baseUrl` con la Function URL copiata dalla console AWS.
3. Eseguite in sequenza le richieste `GET`, `POST` e `OPTIONS` direttamente dall'editor.

---

## 4. Creare un Lambda Layer per `sharp` (Linux x64 o arm64)

Se sviluppate su macOS o Windows, un semplice `npm install sharp` scarica i binari del vostro sistema locale e fallisce su Lambda Linux. Usate i flag target di npm dentro la cartella `nodejs/` richiesta dai Lambda Layers:

### Per funzioni Lambda `x86_64`

```bash
mkdir -p build-sharp-x64/nodejs
cd build-sharp-x64/nodejs
npm init -y
npm install --os=linux --cpu=x64 --libc=glibc sharp
cd ..
zip -r ../sharp-layer-x64.zip nodejs
```

### Per funzioni Lambda `arm64` (AWS Graviton)

```bash
mkdir -p build-sharp-arm64/nodejs
cd build-sharp-arm64/nodejs
npm init -y
npm install --os=linux --cpu=arm64 --libc=glibc sharp
cd ..
zip -r ../sharp-layer-arm64.zip nodejs
```

Caricate il file `.zip` in **AWS Lambda -> Layers -> Create layer**, scegliendo l'architettura corrispondente (`x86_64` o `arm64`) e i runtime compatibili (`Node.js 22.x`, `Node.js 24.x`), poi collegatelo alla vostra funzione.

---

## 5. Pulizia finale

Quando avete finito il test:
- Eliminate la Function URL o l'intera funzione Lambda.
- Rimuovete gli oggetti di prova in `demo-notes/` dal bucket S3.
- Eliminate eventuali Lambda Layer di prova non più utilizzati.
