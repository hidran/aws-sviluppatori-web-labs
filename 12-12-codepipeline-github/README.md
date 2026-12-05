# Lab 12.12: Collegare GitHub a AWS CodePipeline tramite AWS CodeConnections

Questo laboratorio sostituisce la sorgente CodeCommit di una pipeline CI/CD AWS con un repository **GitHub**, utilizzando **AWS CodeConnections** e l'app ufficiale **AWS Connector for GitHub**. Gli stage di **CodeBuild** e **Deploy su Amazon S3** restano intatti.

## Prerequisiti

- Un account AWS attivo nella stessa regione in cui avete creato il bucket S3 e il progetto CodeBuild (es. `eu-south-1` Milano o `eu-west-1` Irlanda).
- Un account GitHub con chiavi SSH o accesso HTTPS configurato (lezione precedente).
- Un repository GitHub contenente il vostro progetto Angular (es. `ums-angular-aws`) con il branch principale `main`.
- Il file [`buildspec.yml`](./buildspec.yml) committato nella root del repository GitHub.
- Un bucket Amazon S3 già configurato per l'hosting statico (oppure servito dietro CloudFront) e un progetto AWS CodeBuild esistente.

## File inclusi nel lab

- [`buildspec.yml`](./buildspec.yml): configurazione AWS CodeBuild aggiornata a **Node.js 22 LTS** con `npm ci`, build di produzione Angular e pubblicazione della cartella `dist/` come artefatto per lo stage di deploy S3.

## Procedura passo passo

### 1. Preparate il repository GitHub

Copiate `buildspec.yml` nella cartella principale del vostro progetto Angular (adattando `base-directory` se Angular genera i file in `dist/<nome-progetto>/browser`) e fate push su GitHub:

```bash
cp buildspec.yml /percorso/del/vostro-progetto-angular/
cd /percorso/del/vostro-progetto-angular
git add buildspec.yml
git commit -m "Aggiunge buildspec.yml Node.js 22 per CodeBuild"
git push origin main
```

### 2. Create una connessione GitHub con AWS CodeConnections

1. Aprite la Console AWS nella regione della vostra pipeline.
2. Andate su **Developer Tools** -> **Settings** -> **Connections** (raggiungibile anche dal menu laterale di **CodePipeline** sotto **Settings -> Connections**).
3. Fate clic su **Create connection**.
4. In **Select a provider** scegliete **GitHub**.
5. Inserite un nome parlante, ad esempio `github-aws-web-corso`, e fate clic su **Connect to GitHub**.
6. Nella schermata **Connect to GitHub**, fate clic su **Install a new app**.
7. Su GitHub, accedete e autorizzate **AWS Connector for GitHub**.
8. Alla voce **Repository access**, scegliete **Only select repositories** e selezionate solo il repository del progetto (principio del minimo privilegio).
9. Fate clic su **Install & Authorize**: verrete reindirizzati sulla Console AWS con il campo **GitHub Apps** popolato.
10. Fate clic su **Connect** e verificate che lo stato della connessione diventi **Available**.

### 3. Aggiornate lo stage Source di CodePipeline

1. Aprite **CodePipeline** -> **Pipelines** e selezionate la pipeline esistente (oppure createne una nuova di tipo **V2**).
2. Fate clic su **Edit** in alto a destra.
3. Nello stage **Source**, fate clic su **Edit stage** e poi sull'icona di modifica dell'azione esistente (CodeCommit).
4. Cambiate **Action provider** in **GitHub (via GitHub App)**.
5. In **Connection**, selezionate `github-aws-web-corso`.
6. In **Repository name**, scegliete `<vostro-utente>/ums-angular-aws`.
7. In **Default branch**, selezionate `main`.
8. Verificate che l'opzione **Start the pipeline on source code change** sia attiva e che **Output artifact format** sia impostato su **CodePipeline default**.
9. Confermate con **Done**, verificate che gli stage **Build** (CodeBuild) e **Deploy** (Amazon S3 con **Extract file before deploy** attivo) siano rimasti collegati agli stessi artefatti (`SourceArtifact` -> `BuildArtifact`), quindi fate clic su **Save**.

### 4. Verificate il trigger automatico con `git push`

1. Aprite un componente della vostra app Angular (es. `src/app/app.component.html`) e modificate un titolo visibile.
2. Eseguite commit e push sul branch `main`:

```bash
git add src/app/app.component.html
git commit -m "Test trigger automatico CodePipeline da GitHub"
git push origin main
```

3. Tornate nella Console AWS su **CodePipeline**: entro pochi secondi la pipeline passerà a **In progress** nello stage **Source**, mostrerà l'hash e il messaggio del vostro commit GitHub, eseguirà **CodeBuild** con Node.js 22 e aggiornerà automaticamente i file nel bucket **Amazon S3**.
4. Aprite l'endpoint del sito statico S3 nel browser e ricaricate la pagina (hard refresh) per confermare la modifica live.

## Verifica e risoluzione problemi comuni

- **Build fallita per percorso `dist/` errato:** controllate l'output di `ls -la dist/` nei log di CodeBuild e aggiornate `base-directory` in `buildspec.yml` (es. `dist/ums/browser` su Angular 17+).
- **La pipeline non parte al push:** verificate che la connessione risulti **Available** in CodeConnections e che il branch configurato nello stage Source coincida con quello su cui state facendo `git push` (`main` vs `master`).
- **Errore di permessi IAM su CodeConnections:** il ruolo di servizio della pipeline deve includere l'azione `codestar-connections:UseConnection` (o `codeconnections:UseConnection`) sull'ARN della connessione. Se aggiornate una vecchia pipeline creata solo per CodeCommit, aggiungete questo permesso al ruolo IAM della pipeline.

## Pulizia delle risorse (fine laboratorio)

Se non mantenete attiva la pipeline per la lezione successiva:

1. Eliminate la pipeline da **CodePipeline** (ricordate di svuotare/eliminare il bucket artefatti `codepipeline-*` se non serve più).
2. Se non riutilizzate la connessione, eliminatela da **Developer Tools -> Connections** e rimuovete l'accesso del repository nelle impostazioni GitHub (**Settings -> Applications -> Installed GitHub Apps -> AWS Connector for GitHub**).
