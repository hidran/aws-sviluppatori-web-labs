# Comandi di verifica in sola lettura (AWS CLI v2)

Tutti i comandi in questo file sono **strettamente in sola lettura**: non modificano né eliminano alcuna risorsa. Servono per verificare velocemente che nella vostra regione attiva non siano rimaste risorse dimenticate dopo la pulizia in console.

## 0. Verifica account e regione attiva

```bash
aws sts get-caller-identity
aws configure get region
```

Se avete lavorato in più regioni (es. `eu-south-1`, `eu-west-1`, `us-east-1`), aggiungete `--region <nome-regione>` ai comandi seguenti oppure impostate `export AWS_REGION=eu-south-1`.

---

## 1. Elastic Beanstalk

```bash
aws elasticbeanstalk describe-environments \
  --no-include-deleted \
  --query "Environments[].{App:ApplicationName,Env:EnvironmentName,Status:Status}" \
  --output table
```

---

## 2. EC2: istanze attive/ferme, volumi EBS liberi ed Elastic IP

```bash
# Istanze non terminate (running, stopped, pending)
aws ec2 describe-instances \
  --filters "Name=instance-state-name,Values=pending,running,stopping,stopped" \
  --query "Reservations[].Instances[].{ID:InstanceId,State:State.Name,Type:InstanceType,Name:Tags[?Key=='Name']|[0].Value}" \
  --output table

# Volumi EBS sganciati (stato available)
aws ec2 describe-volumes \
  --filters "Name=status,Values=available" \
  --query "Volumes[].{ID:VolumeId,SizeGB:Size,Type:VolumeType,AZ:AvailabilityZone}" \
  --output table

# Elastic IP allocati
aws ec2 describe-addresses \
  --query "Addresses[].{PublicIP:PublicIp,AllocID:AllocationId,Instance:InstanceId}" \
  --output table
```

---

## 3. Rete VPC: NAT Gateway e VPC Interface Endpoints

```bash
# NAT Gateway non ancora eliminati
aws ec2 describe-nat-gateways \
  --filter "Name=state,Values=pending,available" \
  --query "NatGateways[].{ID:NatGatewayId,State:State,VPC:VpcId}" \
  --output table

# VPC Endpoints (attenzione a quelli di tipo Interface)
aws ec2 describe-vpc-endpoints \
  --query "VpcEndpoints[].{ID:VpcEndpointId,Type:VpcEndpointType,Service:ServiceName,State:State}" \
  --output table
```

---

## 4. Amazon RDS, RDS Proxy e Secrets Manager

```bash
# Istanze DB RDS
aws rds describe-db-instances \
  --query "DBInstances[].{ID:DBInstanceIdentifier,Engine:Engine,Class:DBInstanceClass,Status:DBInstanceStatus}" \
  --output table

# Snapshot manuali RDS
aws rds describe-db-snapshots \
  --snapshot-type manual \
  --query "DBSnapshots[].{ID:DBSnapshotIdentifier,DB:DBInstanceIdentifier,SizeGB:AllocatedStorage}" \
  --output table

# RDS Proxies attivi
aws rds describe-db-proxies \
  --query "DBProxies[].{Name:DBProxyName,Engine:EngineFamily,Status:Status}" \
  --output table

# Segreti attivi in Secrets Manager
aws secretsmanager list-secrets \
  --query "SecretList[].{Name:Name,ARN:ARN}" \
  --output table
```

---

## 5. AWS Lightsail

```bash
# Istanze Lightsail
aws lightsail get-instances \
  --query "instances[].{Name:name,State:state.name,Blueprint:blueprintId,Bundle:bundleId}" \
  --output table

# Database gestiti Lightsail
aws lightsail get-relational-databases \
  --query "relationalDatabases[].{Name:name,Engine:engine,State:state}" \
  --output table

# Static IP Lightsail
aws lightsail get-static-ips \
  --query "staticIps[].{Name:name,IP:ipAddress,Attached:isAttached}" \
  --output table
```

---

## 6. Amazon S3 (globale)

```bash
aws s3api list-buckets \
  --query "Buckets[].{Name:Name,Created:CreationDate}" \
  --output table
```

---

## 7. CI/CD: CodePipeline e CodeBuild

```bash
aws codepipeline list-pipelines \
  --query "pipelines[].{Name:name,Created:created}" \
  --output table

aws codebuild list-projects --output table
```

---

## 8. Serverless: AWS Lambda, API Gateway e CloudWatch Log Groups

```bash
# Funzioni Lambda
aws lambda list-functions \
  --query "Functions[].{Name:FunctionName,Runtime:Runtime,Arch:Architectures[0]}" \
  --output table

# API Gateway HTTP API (v2)
aws apigatewayv2 get-apis \
  --query "Items[].{Name:Name,Protocol:ProtocolType,ID:ApiId}" \
  --output table

# CloudWatch Log Groups (mostra anche lo spazio occupato in byte)
aws logs describe-log-groups \
  --query "logGroups[].{LogGroup:logGroupName,Bytes:storedBytes}" \
  --output table
```
