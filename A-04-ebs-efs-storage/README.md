# Lab A.4: Storage su EC2: EBS gp3, Snapshot, Amazon EFS e confronto con S3

In questo laboratorio imparate quando usare **Amazon EBS (`gp3`)**, come creare **EBS Snapshot** incrementali, come montare un file system condiviso **Amazon EFS** su più istanze EC2 in Availability Zone diverse e quando invece **Amazon S3** è la scelta superiore per web app moderne stateless.

---

## Confronto rapido: EBS vs EFS vs Amazon S3

| Caratteristica | Amazon EBS (`gp3`) | Amazon EFS (Regional) | Amazon S3 |
| :--- | :--- | :--- | :--- |
| **Tipo di storage** | Volume a blocchi (disco locale di rete) | File system condiviso POSIX (NFSv4) | Object storage via HTTP/API |
| **Ambito** | Singola Availability Zone | Multi-AZ nella Regione | Multi-AZ nella Regione (11 nove durabilità) |
| **Accesso simultaneo** | 1 istanza EC2 (uso standard) | Decine o migliaia di EC2 Linux contemporaneamente | Illimitati client, server e browser |
| **Capacità** | Dimensione fissa (espandibile) | Elastica automatica (pagate solo ciò che usate) | Illimitata (pagate solo ciò che usate) |
| **Costo indicativo Standard** | ~$0,08 / GB-mese (`gp3`) | ~$0,30 / GB-mese | ~$0,023 / GB-mese |
| **Caso d'uso ideale** | Disco OS, log locali, DB su singola EC2 | CMS legacy / app che richiedono directory condivisa (es. WordPress `wp-content/uploads`) | Upload utenti, immagini, PDF, video e asset statici di web app moderne stateless |

---

## Parte 1: Volume EBS `gp3` ed EBS Snapshot

1. Aprite **EC2 -> Elastic Block Store -> Volumes**:
   - Verificate che i volumi root delle vostre EC2 Amazon Linux 2023 siano di tipo **`gp3`** (più conveniente e performante rispetto al vecchio `gp2`) e notate che ogni volume è legato a una singola Availability Zone.
2. Selezionate un volume -> **Actions -> Create snapshot**:
   - **Description:** `snapshot-demo-lezione-a4`
   - Cliccate **Create snapshot**.
3. Verificate lo snapshot in **EC2 -> Elastic Block Store -> Snapshots** (archiviato in modo incrementale su Amazon S3).

---

## Parte 2: Amazon EFS con Security Group Chaining

### Step 1: Security Group `efs-sg`
1. Create un nuovo Security Group chiamato **`efs-sg`** nella stessa VPC delle vostre EC2:
   - **Inbound rule:** Type `NFS` (TCP **`2049`**), **Source:** ID del Security Group **`app-ec2-sg`** (`sg-...`).

### Step 2: Creare il File System EFS
1. Aprite **Amazon EFS -> File systems -> Create file system -> Customize**:
   - **Name:** `efs-web-shared-demo`
   - **Storage class:** `Regional` (replica automatica su più AZ)
   - Lasciate attiva la crittografia a riposo -> **Next**.
   - **Network access:** selezionate la Default VPC e assegnate **`efs-sg`** (rimuovendo `default`) a tutti i **Mount targets** delle Availability Zone usate dalle vostre EC2 -> **Next -> Next -> Create**.
2. Attendete che i Mount Target risultino **Available** e annotate il **File system ID** (es. `fs-0123456789abcdef0`).

### Step 3: Montare EFS su Amazon Linux 2023 con `amazon-efs-utils` e TLS

Eseguite questi comandi su **entrambe** le istanze EC2 (una in AZ-a e una in AZ-b), sostituendo `fs-0123456789abcdef0` con il vostro File System ID reale:

```bash
# Installa il client ufficiale AWS per EFS (include supporto TLS e helper mount.efs)
sudo dnf install -y amazon-efs-utils

# Crea la directory di mount
sudo mkdir -p /mnt/efs

# Monta EFS con cifratura TLS in transito
sudo mount -t efs -o tls fs-0123456789abcdef0:/ /mnt/efs

# Verifica il mount attivo
df -h /mnt/efs
```

### Step 4: Mount persistente al riavvio (`/etc/fstab`)

Per fare in modo che EFS venga rimontato automaticamente dopo un riavvio (o inserito in uno script User Data di un Launch Template), aggiungete questa riga a `/etc/fstab`:

```text
fs-0123456789abcdef0:/ /mnt/efs efs _netdev,noresvport,tls 0 0
```

Verificate che `/etc/fstab` sia privo di errori senza riavviare:

```bash
sudo mount -a
```

### Step 5: Test condivisione Multi-AZ

- Su **EC2-A (AZ-a)**:
  ```bash
  echo "Caricato da $(hostname) in data $(date)" | sudo tee /mnt/efs/benvenuto.txt
  ```
- Su **EC2-B (AZ-b)**:
  ```bash
  cat /mnt/efs/benvenuto.txt
  ```
  Il file scritto nella Zona A è immediatamente disponibile anche nella Zona B!

---

## Pulizia obbligatoria finale della Sezione A (zero costi residui)

Eseguite tutti i passaggi nell'ordine indicato prima di chiudere il vostro ambiente di studio:

1. Su entrambe le EC2 (opzionale): `sudo umount /mnt/efs`.
2. **Amazon EFS -> File systems:** eliminate `efs-web-shared-demo` (rimuove anche i Mount Target).
3. **EC2 -> Auto Scaling Groups:** eliminate `asg-web-api-demo` (se ancora attivo) e attendete la terminazione delle EC2.
4. **EC2 -> Instances:** verificate che non restino istanze `running`.
5. **EC2 -> Load Balancers:** eliminate `alb-web-demo`.
6. **EC2 -> Target Groups:** eliminate `tg-web-api`.
7. **EC2 -> Launch Templates:** eliminate `lt-web-api-demo`.
8. **EC2 -> Elastic Block Store -> Snapshots:** eliminate `snapshot-demo-lezione-a4`.
9. **EC2 -> Security Groups:** eliminate `efs-sg`, poi `app-ec2-sg`, poi `alb-sg`.
10. **VPC -> NAT gateways & Elastic IPs:** verificate che non siano presenti risorse attive o IP non associati.
