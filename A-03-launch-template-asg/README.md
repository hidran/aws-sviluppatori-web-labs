# Lab A.3: Launch Template, Auto Scaling Group (ASG) e Self-Healing

In questo laboratorio automatizzate il ciclo di vita delle istanze EC2 della Lezione A.2 tramite un **EC2 Launch Template** versionato e un **Auto Scaling Group (ASG)** multi-AZ collegato all'Application Load Balancer, configurando una **Target Tracking Scaling Policy** e testando il **self-healing** dal vivo.

## Prerequisiti

- Risorse del Lab A.2 pronte nella stessa regione:
  - Security Group `alb-sg` e `app-ec2-sg`
  - Target Group `tg-web-api` (HTTP:3000, health check `/health`)
  - Application Load Balancer `alb-web-demo`
- File riutilizzati dal Lab A.2:
  - `../A-02-alb-target-group/user-data.sh`
  - `../A-02-alb-target-group/requests.http`

---

## Step 1: Creare il Launch Template (`lt-web-api-demo`)

1. Aprite **EC2 -> Launch Templates -> Create launch template**:
   - **Launch template name:** `lt-web-api-demo`
   - **Template version description:** `v1 AL2023 Node 22 IMDSv2`
   - Spuntate **Provide guidance to help me set up a template that I can use with EC2 Auto Scaling**.
2. **Application and OS Images (AMI):** `Amazon Linux 2023 AMI` (64-bit x86).
3. **Instance type:** `t3.micro`.
4. **Network settings:**
   - **Subnet:** `Don't include in launch template` (la scelta delle AZ viene delegata all'ASG).
   - **Security groups:** selezionate **`app-ec2-sg`**.
   - **Advanced network configuration -> Network interface 1 -> Auto-assign public IP:** `Enable` (necessario nella Default VPC senza NAT Gateway).
5. **Advanced details:**
   - **Metadata accessible:** `Enabled`
   - **Metadata version:** `V2 only (token required)`
   - **User data:** incollate il contenuto di `../A-02-alb-target-group/user-data.sh`.
6. Cliccate **Create launch template**.

---

## Step 2: Creare l'Auto Scaling Group (`asg-web-api-demo`)

1. Aprite **EC2 -> Auto Scaling Groups -> Create Auto Scaling group**:
   - **Name:** `asg-web-api-demo`
   - **Launch template:** `lt-web-api-demo` (versione `Latest`)
2. **Network:**
   - **VPC:** Default VPC
   - **Availability Zones and subnets:** selezionate almeno **2 subnet in AZ diverse** (es. `eu-south-1a` e `eu-south-1b`).
3. **Load balancing e Health checks:**
   - **Attach to an existing load balancer:** `Choose from your load balancer target groups` -> **`tg-web-api`**.
   - **Health checks:** spuntate **Turn on Elastic Load Balancing health checks** (fondamentale affinché l'ASG rimpiazzi un'istanza anche se il solo processo Node.js va in crash!).
   - **Health check grace period:** `180` secondi.
4. **Group size e Scaling:**
   - **Desired capacity:** `2`
   - **Min desired capacity:** `2`
   - **Max desired capacity:** `4`
   - **Scaling policy:** scegliete **Target tracking scaling policy**:
     - **Scaling policy name:** `cpu-target-60`
     - **Metric type:** `Average CPU utilization` (in produzione valutate anche `Application Load Balancer request count per target`)
     - **Target value:** `60`
     - **Instance warmup:** `180` secondi
5. **Tags:** aggiungete `Key: Name`, `Value: web-api-asg` (con *Tag new instances* attivo) e cliccate **Create Auto Scaling group**.
6. Quando le 2 istanze `web-api-asg` diventano `Healthy` in `tg-web-api`, deregistrate e terminate le eventuali istanze manuali `web-api-az-a` e `web-api-az-b` rimaste dal Lab A.2.

---

## Step 3: Demo Self-Healing senza downtime

1. Aprite `../A-02-alb-target-group/requests.http` e lanciate 4 volte `GET {{albBaseUrl}}/api/whoami`. Annotate i due `instanceId` attivi nelle due AZ.
2. Aprite **EC2 -> Instances**, selezionate una delle due istanze `web-api-asg` e cliccate **Instance state -> Terminate (delete) instance**.
3. Tornate subito su `requests.http` e continuate a lanciare `GET {{albBaseUrl}}/health` e `GET {{albBaseUrl}}/api/whoami`:
   - L'ALB continua a rispondere **`200 OK`** instradando tutto sull'istanza sana rimasta.
4. Aprite **Auto Scaling Groups -> asg-web-api-demo -> Activity**:
   - Osservate l'evento automatico che rileva il calo sotto `Min=2` e avvia una nuova istanza EC2 dal Launch Template.
5. Attendete circa 2 minuti e rilanciate `GET {{albBaseUrl}}/api/whoami` più volte:
   - Vedrete tornare il bilanciamento tra le due AZ con il **nuovo `instanceId`** creato in automatico dall'ASG!

---

## Pulizia obbligatoria (Teardown completo)

Seguite **sempre questo ordine** per evitare che l'ASG ricrei le istanze mentre provate a eliminarle e per azzerare i costi orari:

1. **EC2 -> Auto Scaling Groups:** selezionate `asg-web-api-demo` -> **Delete** (digitate `delete`). Attendete la terminazione di tutte le istanze EC2 gestite.
2. **EC2 -> Load Balancers:** selezionate `alb-web-demo` -> **Actions -> Delete load balancer**.
3. **EC2 -> Target Groups:** selezionate `tg-web-api` -> **Actions -> Delete**.
4. **EC2 -> Launch Templates:** selezionate `lt-web-api-demo` -> **Actions -> Delete template**.
5. **EC2 -> Security Groups:** una volta rilasciate tutte le interfacce di rete, eliminate `app-ec2-sg` e `alb-sg`.
