# Lab B.3: Upload sicuro dal browser a S3 con Presigned URLs (Node.js / Laravel)

Questo laboratorio mostra come caricare file direttamente dal browser verso un bucket Amazon S3 completamente privato (**Block all public access ON**) usando **S3 Presigned URLs** firmate da un backend Node.js 22+ in ES Modules con AWS SDK v3.

## Flusso architetturale

```text
1. Browser -> POST /uploads/presign (metadati JSON) -> Backend Node.js
2. Backend valida MIME/dimensione, genera chiave uploads/... e firma PUT URL (120s)
3. Browser -> PUT diretto su Amazon S3 (nessun file transita dal backend)
4. Browser -> GET /uploads/download-url?key=uploads/... -> URL firmato GET (120s)
```

## File inclusi

- `package.json`: progetto ESM (`"type": "module"`) con `@aws-sdk/client-s3` e `@aws-sdk/s3-request-presigner`.
- `server.mjs`: server HTTP nativo Node.js 22+ (`node:http`) senza framework esterni, con:
  - `GET /`: serve la pagina demo `upload.html`.
  - `GET /health`: verifica stato e configurazione.
  - `POST /uploads/presign`: valida `contentType` (whitelist) e `sizeBytes` (max 10 MB), genera una chiave sicura sotto `uploads/YYYY-MM-DD/<uuid>-<filename>` e restituisce un Presigned PUT URL con scadenza 120 secondi.
  - `GET /uploads/download-url?key=uploads/...`: restituisce un Presigned GET URL temporaneo (120 secondi) per scaricare o visualizzare file privati.
- `upload.html`: pagina HTML/JS minimale che richiama l'API di firma ed esegue `fetch(uploadUrl, { method: 'PUT', ... })` direttamente verso S3.
- `s3-cors.json`: configurazione CORS da incollare nel bucket S3 per consentire i `PUT` dal browser.
- `iam/presigner-policy.json`: policy IAM a privilegio minimo limitata a `s3:PutObject` e `s3:GetObject` sul prefisso `uploads/*`.
- `requests.http`: richieste pronte per l'HTTP Client dell'IDE (VS Code REST Client o JetBrains).

## Setup rapido

### 1. Configurate il bucket S3 privato
1. Create un bucket S3 (es. `corso-aws-uploads-privati-<vostro-id>`) con **Block all public access ON**.
2. In **S3 -> Permissions -> Cross-origin resource sharing (CORS) -> Edit**, incollate `s3-cors.json` e salvate.
3. Assicuratevi che le credenziali AWS locali (o il ruolo IAM del server) includano i permessi di `iam/presigner-policy.json` aggiornati con il nome reale del vostro bucket.

### 2. Installate dipendenze e avviate il server

```bash
npm install
S3_BUCKET_NAME=corso-aws-uploads-privati-<vostro-id> AWS_REGION=eu-south-1 npm start
```

### 3. Testate con `requests.http` e dal browser
- Aprite `requests.http` nell'IDE e lanciate le richieste di firma `POST /uploads/presign` (caso valido e caso rifiutato) e `GET /uploads/download-url`.
- Aprite [http://localhost:3001](http://localhost:3001) nel browser, selezionate un'immagine PNG/JPEG/WebP o un PDF (max 10 MB) e caricate il file osservando la richiesta `PUT` diretta verso S3 nel tab Network.

## Equivalente rapido in Laravel (PHP)

Se il vostro backend è scritto in Laravel con il pacchetto `league/flysystem-aws-s3-v3`, il meccanismo è identico:

```php
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

// 1. Upload diretto dal browser (PUT firmato valido 2 minuti)
$path = 'uploads/' . now()->format('Y-m-d') . '/' . Str::uuid() . '.jpg';

['url' => $uploadUrl, 'headers' => $headers] = Storage::disk('s3')->temporaryUploadUrl(
    $path,
    now()->addMinutes(2),
    ['ContentType' => 'image/jpeg']
);

// 2. Download privato temporaneo (GET firmato valido 2 minuti)
$downloadUrl = Storage::disk('s3')->temporaryUrl(
    $path,
    now()->addMinutes(2)
);
```

Anche con Laravel restano obbligatori: validazione lato Controller prima della firma, bucket privato e configurazione `s3-cors.json` su S3.

## Pulizia

- Interrompete il server locale (`Ctrl+C`).
- Eliminate gli oggetti caricati sotto `uploads/` (o l'intero bucket S3 di test).
