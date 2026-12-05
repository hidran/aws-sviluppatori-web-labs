# AWS per Sviluppatori Web (Edizione 2026) - Laboratori Pratici

Benvenuti nel repository ufficiale dei laboratori pratici del corso **AWS per Sviluppatori Web: Guida al Cloud Computing da zero** su Udemy.

Qui trovate il codice sorgente Node.js (AWS SDK v3), i file `requests.http` per testare gli endpoint direttamente dal vostro IDE, le policy IAM JSON, i Dockerfile, le Task Definition ECS, le configurazioni CI/CD (CodePipeline e GitHub Actions con OIDC) e i template AWS SAM usati nelle lezioni.

## Prerequisiti

- Node.js 22 o 24 LTS
- AWS CLI v2 configurata con un profilo IAM dedicato (non l'utente Root)
- Un editor/IDE con supporto ai file `.http` (VS Code con REST Client, PhpStorm, WebStorm o IntelliJ)
- Docker Desktop (per i laboratori sui container nella Sezione C)
- AWS SAM CLI (per il laboratorio IaC E.3)

## Indice dei Laboratori

### Fondamentali, IAM e AWS CLI
| Cartella | Argomento | Contenuto principale |
| --- | --- | --- |
| [`03-06-aws-cli-setup`](./03-06-aws-cli-setup) | AWS CLI v2, profili IAM e sicurezza credenziali | `config.example`, `.gitignore.aws-snippet`, guida profili |

### Sezione A - Rete e Scalabilità: VPC, ALB, Auto Scaling e Storage
| Cartella | Argomento | Contenuto principale |
| --- | --- | --- |
| [`A-02-alb-target-group`](./A-02-alb-target-group) | Application Load Balancer, Target Group e Health Check | `user-data.sh` (Node.js + IMDSv2), `requests.http` |
| [`A-03-launch-template-asg`](./A-03-launch-template-asg) | Launch Template e Auto Scaling Group (ASG) | Guida passo passo e comandi CLI di verifica |
| [`A-04-ebs-efs-storage`](./A-04-ebs-efs-storage) | Storage EC2: volumi EBS gp3, snapshot ed EFS | Comandi mount NFS/EFS e snapshot |

### Sezione B - CloudFront, Route 53, ACM HTTPS e S3 Presigned URLs
| Cartella | Argomento | Contenuto principale |
| --- | --- | --- |
| [`B-01-cloudfront-oac-s3`](./B-01-cloudfront-oac-s3) | S3 privato + CloudFront con OAC (HTTPS per SPA) | `s3-oac-bucket-policy.json` |
| [`B-03-s3-presigned-urls`](./B-03-s3-presigned-urls) | Upload diretto dal browser a S3 con Presigned URLs | `server.mjs`, `upload.html`, `s3-cors.json`, `requests.http`, IAM policy |
| [`B-04-cloudfront-cache-invalidation`](./B-04-cloudfront-cache-invalidation) | Cache CloudFront e invalidazione automatica CI/CD | Workflow GitHub Actions, IAM policy |

### Sezione C - Container su AWS: Docker, ECR, App Runner ed ECS Fargate
| Cartella | Argomento | Contenuto principale |
| --- | --- | --- |
| [`C-02-ecr-push-image`](./C-02-ecr-push-image) | Containerizzare un'app Node.js e push su Amazon ECR | `Dockerfile`, `.dockerignore`, `server.mjs`, `requests.http` |
| [`C-03-aws-app-runner`](./C-03-aws-app-runner) | Deploy container gestito con AWS App Runner | `iam/apprunner-ecr-access-trust.json`, `requests.http` |
| [`C-04-ecs-fargate-intro`](./C-04-ecs-fargate-intro) | Amazon ECS con AWS Fargate (Cluster, Task, Service) | `task-definition.json`, IAM trust policy, `requests.http` |

### Sezione D - Serverless Moderno: DynamoDB, Lambda, SQS/SNS e Cognito
| Cartella | Argomento | Contenuto principale |
| --- | --- | --- |
| [`D-02-lambda-dynamodb-crud`](./D-02-lambda-dynamodb-crud) | API CRUD Serverless: Lambda + DynamoDB + HTTP API | `index.mjs`, `requests.http`, IAM policy |
| [`D-03-sqs-sns-async`](./D-03-sqs-sns-async) | Disaccoppiamento asincrono con Amazon SQS, DLQ e SNS | `producer.mjs`, `worker.mjs`, `requests.http` |
| [`D-04-cognito-jwt-auth`](./D-04-cognito-jwt-auth) | Autenticazione utenti con Cognito User Pools e JWT | `index.mjs`, `requests.http` |

### Sezione E - Produzione: CloudWatch, Secrets Manager e IaC (SAM)
| Cartella | Argomento | Contenuto principale |
| --- | --- | --- |
| [`E-01-cloudwatch-logs-insights`](./E-01-cloudwatch-logs-insights) | Logging JSON strutturato, CloudWatch Logs Insights e Alarms | `logger.mjs`, `queries.md` |
| [`E-02-secrets-manager-ssm`](./E-02-secrets-manager-ssm) | Gestione segreti con Secrets Manager e SSM Parameter Store | `config.mjs`, IAM policy |
| [`E-03-iac-sam-cdk-intro`](./E-03-iac-sam-cdk-intro) | Infrastructure as Code con AWS SAM | `template.yaml`, `src/index.mjs`, `requests.http` |

### CI/CD, Lambda Node.js 24, RDS Proxy e Pulizia Risorse
| Cartella | Argomento | Contenuto principale |
| --- | --- | --- |
| [`12-12-codepipeline-github`](./12-12-codepipeline-github) | CI/CD su AWS con CodePipeline, CodeBuild e GitHub | `buildspec.yml` |
| [`12-13-github-actions-s3`](./12-13-github-actions-s3) | Deploy automatico con GitHub Actions e OIDC (senza chiavi statiche) | Workflow GitHub Actions, IAM OIDC trust & deploy policies |
| [`13-07-lambda-node24-sdkv3`](./13-07-lambda-node24-sdkv3) | AWS Lambda moderne con Node.js 24, ESM e AWS SDK v3 | `index.mjs`, `requests.http` |
| [`14-06-lambda-rds-proxy-secrets`](./14-06-lambda-rds-proxy-secrets) | Lambda + Amazon RDS Proxy + Secrets Manager | `db.mjs`, `index.mjs`, `requests.http`, IAM policy |
| [`15-00-pulizia-risorse-aws`](./15-00-pulizia-risorse-aws) | Audit completo e pulizia risorse AWS a fine corso | `audit-commands.md` |

## Sicurezza e gestione costi

- Non inserite mai chiavi AWS (`AKIA...`), file `.env`, file `.pem` o segreti nei vostri commit Git.
- Al termine di ogni laboratorio con risorse a consumo orario (EC2, ALB, NAT Gateway, RDS, ECS Fargate, App Runner), seguite la sezione di pulizia nel `README.md` del laboratorio oppure usate i comandi in [`15-00-pulizia-risorse-aws/audit-commands.md`](./15-00-pulizia-risorse-aws/audit-commands.md).

## Licenza

Distribuito con licenza [MIT](./LICENSE).
