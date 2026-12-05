# Lab 15.0: Checklist completa di pulizia delle risorse AWS

Usate questa checklist alla fine del corso (o al termine di qualsiasi ciclo di esercitazioni) per eliminare in modo ordinato tutte le risorse fatturabili ed evitare addebiti imprevisti o consumo inutile dei crediti AWS Free Plan.

---

## Prima di iniziare: controllo regioni

AWS isola quasi tutti i servizi per **Regione**. Prima di procedere, verificate in quali regioni avete creato risorse durante il corso (ad esempio `eu-south-1` Milano, `eu-west-1` Irlanda, `eu-central-1` Francoforte, `us-east-1` N. Virginia) e ripetete i controlli principali in ciascuna.

---

## Checklist di pulizia per servizio (in ordine consigliato)

### 1. Elastic Beanstalk (Sezioni 8 e 9)
Eliminate **prima** gli ambienti Beanstalk: se terminate manualmente le EC2 sottostanti, l'Auto Scaling Group le ricrea subito.
- [ ] Aprite **Elastic Beanstalk -> Environments**.
- [ ] Terminate l'ambiente Java Spring Boot e l'ambiente NestJS (`Actions -> Terminate environment`).
- [ ] Attendete che lo stato risulti **Terminated** e rimuovete le applicazioni se non servono più.

### 2. Amazon EC2, EBS ed Elastic IP (Sezioni 4, 5, 6 e 7)
- [ ] **EC2 -> Instances**: selezionate le istanze di prova (Apache/PHP, Angular/Node.js, Laravel) e usate **Terminate (delete) instance** (non limitatevi a *Stop*, altrimenti continuate a pagare volumi EBS e IPv4 pubblici).
- [ ] **EC2 -> Volumes (EBS)**: eliminate tutti i volumi in stato **Available** (non più collegati a nessuna istanza).
- [ ] **EC2 -> Snapshots**: eliminate eventuali snapshot manuali di test.
- [ ] **EC2 -> Elastic IPs**: rilasciate eventuali Elastic IP (`Actions -> Release Elastic IP addresses`).

### 3. Rete VPC: NAT Gateway e VPC Endpoints (costi orari alti!)
- [ ] **VPC -> NAT gateways**: eliminate qualsiasi NAT Gateway attivo (costa oltre $32/mese anche a traffico zero).
- [ ] **VPC -> Endpoints**: eliminate eventuali Interface VPC Endpoint creati nei laboratori (es. per Secrets Manager).

### 4. Amazon RDS, RDS Proxy e Secrets Manager (Sezioni 5 e 14)
- [ ] **RDS -> Proxies**: eliminate prima eventuali **RDS Proxy** (fatturati a ore anche senza traffico).
- [ ] **RDS -> Databases**: eliminate tutte le istanze MariaDB/MySQL di test (`Actions -> Delete`).
  - **Attenzione:** togliete la spunta da **Create final snapshot** e da **Retain automated backups** per non pagare spazio snapshot residuo.
- [ ] **RDS -> Snapshots**: eliminate eventuali snapshot manuali rimasti.
- [ ] **Secrets Manager -> Secrets**: eliminate i segreti di test ($0.40/mese per segreto attivo).

### 5. AWS Lightsail (Sezione 11, console separata!)
Lightsail ha una propria console dedicata (`lightsail.aws.amazon.com`) separata da EC2 e RDS:
- [ ] **Instances**: eliminate le istanze Node.js / NestJS.
- [ ] **Databases**: eliminate i database MySQL gestiti.
- [ ] **Networking**: eliminate eventuali Static IPs non utilizzati.

### 6. Amazon S3 (Sezioni 10, 12 e 13)
Un bucket S3 deve essere svuotato prima di poter essere eliminato:
- [ ] **S3 -> Buckets**: controllate tutti i bucket di prova, inclusi quelli creati automaticamente da **Elastic Beanstalk** (`elasticbeanstalk-...`) e da **CodePipeline** (`codepipeline-...`).
- [ ] Per ciascun bucket di prova: cliccate **Empty** (svuotando anche eventuali versioni precedenti) e poi **Delete**.

### 7. CI/CD: CodePipeline, CodeBuild, CodeCommit (Sezione 12)
- [ ] **CodePipeline -> Pipelines**: eliminate le pipeline di esercitazione (evitate addebiti mensili su pipeline attive).
- [ ] **CodeBuild -> Build projects**: eliminate i progetti di build non più usati.
- [ ] **CodeCommit -> Repositories**: eliminate eventuali repository di prova (se creati).

### 8. Serverless: API Gateway, Lambda e CloudWatch Logs (Sezioni 13 e 14)
- [ ] **API Gateway -> APIs**: eliminate le API REST o HTTP create nel lab.
- [ ] **Lambda -> Functions**: eliminate le funzioni di test (e disabilitate/eliminate eventuali Function URLs).
- [ ] **Lambda -> Layers**: eliminate eventuali layer di test (es. `sharp`).
- [ ] **CloudWatch -> Logs -> Log groups**: eliminate i log group `/aws/lambda/...`, `/aws/codebuild/...` e `/aws/elasticbeanstalk/...` di prova per non accumulare storage log nel tempo.

---

## Controllo finale su AWS Billing & Budgets

1. **Billing and Cost Management -> Bills**: controllate le spese del mese corrente raggruppate per servizio.
2. **Cost Explorer**: impostate la vista **Daily** sugli ultimi 7-14 giorni e ricontrollate 24-48 ore dopo la pulizia per verificare che la spesa giornaliera sia tornata a `$0.00`.
3. **AWS Free Plan / Credits**: verificate il saldo dei crediti residui e la data di scadenza del periodo Free Plan.
4. **AWS Budgets**: assicuratevi che il vostro budget **Zero-Spend** (o la soglia mensile di sicurezza) resti attivo con notifica email funzionante.

---

## Verifica rapida da terminale (sola lettura)

Consultate [audit-commands.md](audit-commands.md) per eseguire i comandi AWS CLI v2 di controllo in sola lettura nella vostra regione attiva.
