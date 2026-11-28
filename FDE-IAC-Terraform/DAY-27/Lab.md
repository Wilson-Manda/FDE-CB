# Terraform Day-27 Lab Guide

## Objective

Build, validate, deploy, verify, and destroy a Job Portal three-tier AWS network using Terraform.

The completed lab creates 22 Terraform-managed AWS resources across `us-east-1a` and `us-east-1b`.

---

## Step 1: Create the project files

Create a working directory and the Terraform files:

```bash
mkdir job-portal-network
cd job-portal-network

touch versions.tf provider.tf variables.tf locals.tf main.tf outputs.tf
```

Confirm the files:

```bash
ls
```

---

## Step 2: Configure Terraform versions

Add to `versions.tf`:

```hcl
terraform {
  required_version = ">= 1.5.0, < 1.17.2"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}
```

---

## Step 3: Verify AWS authentication

List available AWS CLI profiles:

```bash
aws configure list-profiles
```

The lab machine had the `default` profile configured.

Verify authentication:

```bash
aws sts get-caller-identity
```

Do not put access keys or secret keys inside Terraform files.

---

## Step 4: Configure the AWS provider

Add to `provider.tf`:

```hcl
provider "aws" {
  region  = "us-east-1"
  profile = "default"
}
```

---

## Step 5: Define the variables

Add to `variables.tf`:

```hcl
variable "cidr_block" {
  description = "IPv4 CIDR block for the VPC"
  type        = string
  default     = "10.0.0.0/16"
}

variable "availability_zones" {
  description = "Availability Zones for the Job Portal network"
  type        = list(string)
  default     = ["us-east-1a", "us-east-1b"]
}

variable "public_subnet_cidrs" {
  description = "CIDR blocks for the two public subnets"
  type        = list(string)
  default     = ["10.0.1.0/28", "10.0.2.0/28"]
}

variable "private_subnets" {
  description = "Configuration for the six private Job Portal subnets"

  type = map(object({
    cidr = string
    az   = string
    tier = string
  }))

  default = {
    "web-1a" = {
      cidr = "10.0.11.0/24"
      az   = "us-east-1a"
      tier = "web"
    }
    "web-1b" = {
      cidr = "10.0.12.0/24"
      az   = "us-east-1b"
      tier = "web"
    }
    "app-1a" = {
      cidr = "10.0.21.0/24"
      az   = "us-east-1a"
      tier = "app"
    }
    "app-1b" = {
      cidr = "10.0.22.0/24"
      az   = "us-east-1b"
      tier = "app"
    }
    "db-1a" = {
      cidr = "10.0.31.0/24"
      az   = "us-east-1a"
      tier = "db"
    }
    "db-1b" = {
      cidr = "10.0.32.0/24"
      az   = "us-east-1b"
      tier = "db"
    }
  }
}
```

---

## Step 6: Define locals

Add to `locals.tf`:

```hcl
locals {
  private_subnet_keys  = keys(var.private_subnets)
  private_subnet_count = length(var.private_subnets)
}
```

This demonstrates `locals`, `keys()`, and `length()`.

---

## Step 7: Create the VPC

Add to `main.tf`:

```hcl
resource "aws_vpc" "jobportal" {
  cidr_block       = var.cidr_block
  instance_tenancy = "default"

  enable_dns_hostnames = true
  enable_dns_support   = true

  tags = {
    Name        = "cloudbinary-dev-us-east-1-jobportal-vpc"
    Environment = "dev"
    Owner       = "platform-jobportal@cloudbinary.in"
    Application = "Job Portal"
    CostCenter  = "CC-2026"
    ManagedBy   = "terraform"
  }
}
```

---

## Step 8: Create two public subnets with `count`

Add below the VPC:

```hcl
resource "aws_subnet" "public" {
  count = 2

  vpc_id                  = aws_vpc.jobportal.id
  cidr_block              = var.public_subnet_cidrs[count.index]
  availability_zone       = var.availability_zones[count.index]
  map_public_ip_on_launch = true

  tags = {
    Name        = "cloudbinary-dev-${var.availability_zones[count.index]}-jobportal-public-subnet"
    Environment = "dev"
    Application = "Job Portal"
    ManagedBy   = "terraform"
  }
}
```

Terraform creates:

```text
aws_subnet.public[0] -> us-east-1a -> 10.0.1.0/28
aws_subnet.public[1] -> us-east-1b -> 10.0.2.0/28
```

---

## Step 9: Create six private subnets with `for_each`

Add:

```hcl
resource "aws_subnet" "private" {
  for_each = var.private_subnets

  vpc_id            = aws_vpc.jobportal.id
  cidr_block        = each.value.cidr
  availability_zone = each.value.az

  tags = {
    Name        = "cloudbinary-dev-${each.value.az}-jobportal-${each.value.tier}-private-subnet"
    Environment = "dev"
    Application = "Job Portal"
    Tier        = each.value.tier
    ManagedBy   = "terraform"
  }
}
```

The private subnets do not enable automatic public IP assignment.

---

## Step 10: Create the Internet Gateway

Add:

```hcl
resource "aws_internet_gateway" "jobportal" {
  vpc_id = aws_vpc.jobportal.id

  tags = {
    Name        = "cloudbinary-dev-us-east-1-jobportal-igw"
    Environment = "dev"
    Application = "Job Portal"
    ManagedBy   = "terraform"
  }
}
```

---

## Step 11: Create the public route table

Add:

```hcl
resource "aws_route_table" "public" {
  vpc_id = aws_vpc.jobportal.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.jobportal.id
  }

  tags = {
    Name        = "cloudbinary-dev-us-east-1-jobportal-public-rt"
    Environment = "dev"
    Application = "Job Portal"
    ManagedBy   = "terraform"
  }
}
```

Associate both public subnets:

```hcl
resource "aws_route_table_association" "public" {
  count = length(aws_subnet.public)

  subnet_id      = aws_subnet.public[count.index].id
  route_table_id = aws_route_table.public.id
}
```

---

## Step 12: Create an Elastic IP and NAT Gateway

Add:

```hcl
resource "aws_eip" "nat" {
  domain = "vpc"

  tags = {
    Name        = "cloudbinary-dev-us-east-1-jobportal-nat-eip"
    Environment = "dev"
    Application = "Job Portal"
    ManagedBy   = "terraform"
  }
}
```

Then create the NAT Gateway in the first public subnet:

```hcl
resource "aws_nat_gateway" "jobportal" {
  allocation_id = aws_eip.nat.id
  subnet_id     = aws_subnet.public[0].id

  depends_on = [aws_internet_gateway.jobportal]

  tags = {
    Name        = "cloudbinary-dev-us-east-1-jobportal-nat"
    Environment = "dev"
    Application = "Job Portal"
    ManagedBy   = "terraform"
  }
}
```

---

## Step 13: Create the private route table

Add:

```hcl
resource "aws_route_table" "private" {
  vpc_id = aws_vpc.jobportal.id

  route {
    cidr_block     = "0.0.0.0/0"
    nat_gateway_id = aws_nat_gateway.jobportal.id
  }

  tags = {
    Name        = "cloudbinary-dev-us-east-1-jobportal-private-rt"
    Environment = "dev"
    Application = "Job Portal"
    ManagedBy   = "terraform"
  }
}
```

Associate all six private subnets:

```hcl
resource "aws_route_table_association" "private" {
  for_each = aws_subnet.private

  subnet_id      = each.value.id
  route_table_id = aws_route_table.private.id
}
```

---

## Step 14: Configure outputs

Add to `outputs.tf`:

```hcl
output "vpc_id" {
  description = "The ID of the Job Portal VPC"
  value       = aws_vpc.jobportal.id
}

output "cidr_block" {
  description = "The CIDR block of the Job Portal VPC"
  value       = aws_vpc.jobportal.cidr_block
}

output "public_subnet_ids" {
  description = "IDs of the public subnets"
  value       = aws_subnet.public[*].id
}

output "private_subnet_ids" {
  description = "IDs of the private subnets"

  value = {
    for name, subnet in aws_subnet.private :
    name => subnet.id
  }
}

output "private_subnet_count" {
  description = "Total number of private subnets"
  value       = local.private_subnet_count
}

output "internet_gateway_id" {
  description = "ID of the Internet Gateway"
  value       = aws_internet_gateway.jobportal.id
}

output "public_route_table_id" {
  description = "ID of the public route table"
  value       = aws_route_table.public.id
}

output "nat_gateway_id" {
  description = "ID of the NAT Gateway"
  value       = aws_nat_gateway.jobportal.id
}

output "private_route_table_id" {
  description = "ID of the private route table"
  value       = aws_route_table.private.id
}
```

---

## Step 15: Initialize, format, and validate

Run:

```bash
terraform init
terraform fmt
terraform validate
```

Expected validation result:

```text
Success! The configuration is valid.
```

---

## Step 16: Review the plan

Run:

```bash
terraform plan
```

The complete lab produced:

```text
Plan: 22 to add, 0 to change, 0 to destroy.
```

For a saved plan:

```bash
terraform plan -out=tfplan
```

---

## Step 17: Apply

Apply the saved plan:

```bash
terraform apply tfplan
```

Successful lab result:

```text
Apply complete! Resources: 22 added, 0 changed, 0 destroyed.
```

---

## Step 18: Verify the VPC

```bash
aws ec2 describe-vpcs \
  --vpc-ids <VPC_ID> \
  --region us-east-1 \
  --query "Vpcs[*].[VpcId,CidrBlock,State]" \
  --output table
```

Confirm:

```text
CIDR  = 10.0.0.0/16
State = available
```

---

## Step 19: Verify all eight subnets

```bash
aws ec2 describe-subnets \
  --filters "Name=vpc-id,Values=<VPC_ID>" \
  --region us-east-1 \
  --query "Subnets[*].[Tags[?Key=='Name']|[0].Value,SubnetId,CidrBlock,AvailabilityZone,MapPublicIpOnLaunch]" \
  --output table
```

Verify:

- 8 total subnets
- 2 public subnets
- 6 private subnets
- public subnets have `MapPublicIpOnLaunch = True`
- private subnets have `MapPublicIpOnLaunch = False`
- resources span `us-east-1a` and `us-east-1b`

---

## Step 20: Verify the Internet Gateway

```bash
aws ec2 describe-internet-gateways \
  --internet-gateway-ids <IGW_ID> \
  --region us-east-1 \
  --query "InternetGateways[*].[InternetGatewayId,Attachments[0].VpcId,Attachments[0].State]" \
  --output table
```

Confirm the IGW is attached to the Job Portal VPC and is `available`.

---

## Step 21: Verify the NAT Gateway

```bash
aws ec2 describe-nat-gateways \
  --nat-gateway-ids <NAT_GATEWAY_ID> \
  --region us-east-1 \
  --query "NatGateways[*].[NatGatewayId,State,SubnetId,NatGatewayAddresses[0].PublicIp]" \
  --output table
```

Confirm:

- NAT Gateway state is `available`
- NAT Gateway is in a public subnet
- NAT Gateway has a public Elastic IP

---

## Step 22: Verify the public route table

```bash
aws ec2 describe-route-tables \
  --route-table-ids <PUBLIC_ROUTE_TABLE_ID> \
  --region us-east-1 \
  --query "RouteTables[*].Routes[*].[DestinationCidrBlock,GatewayId,NatGatewayId,State]" \
  --output table
```

Expected routing:

```text
10.0.0.0/16 -> local
0.0.0.0/0   -> Internet Gateway
```

---

## Step 23: Verify the private route table

```bash
aws ec2 describe-route-tables \
  --route-table-ids <PRIVATE_ROUTE_TABLE_ID> \
  --region us-east-1 \
  --query "RouteTables[*].Routes[*].[DestinationCidrBlock,GatewayId,NatGatewayId,State]" \
  --output table
```

Expected routing:

```text
10.0.0.0/16 -> local
0.0.0.0/0   -> NAT Gateway
```

---

## Step 24: Verify route-table associations

Public route-table associations:

```bash
aws ec2 describe-route-tables \
  --route-table-ids <PUBLIC_ROUTE_TABLE_ID> \
  --region us-east-1 \
  --query "RouteTables[0].Associations[*].[SubnetId,RouteTableAssociationId]" \
  --output table
```

Expected: **2 subnet associations**.

Private route-table associations:

```bash
aws ec2 describe-route-tables \
  --route-table-ids <PRIVATE_ROUTE_TABLE_ID> \
  --region us-east-1 \
  --query "RouteTables[0].Associations[*].[SubnetId,RouteTableAssociationId]" \
  --output table
```

Expected: **6 subnet associations**.

---

## Step 25: Verify Terraform state and outputs

Count resources:

```bash
terraform state list | wc -l
```

Expected after deployment:

```text
22
```

Display outputs:

```bash
terraform output
```

---

## Step 26: Perform the drift/idempotency check

Run:

```bash
terraform plan
```

Successful result:

```text
No changes. Your infrastructure matches the configuration.
```

---

## Step 27: Add `.gitignore`

Create `.gitignore` with:

```gitignore
.terraform/
*.tfstate
*.tfstate.*
tfplan
*.tfplan
crash.log
crash.*.log
*.tfvars
*.tfvars.json
override.tf
override.tf.json
*_override.tf
*_override.tf.json
```

Do not ignore `.terraform.lock.hcl`.

Useful Git checks:

```bash
git status
git add .gitignore versions.tf provider.tf variables.tf locals.tf main.tf outputs.tf README.md Lab.md .terraform.lock.hcl
git status
```

Commit when ready:

```bash
git commit -m "Complete Day-27 Job Portal network Terraform lab"
```

---

## Step 28: Destroy the infrastructure

Because NAT Gateway and public IPv4 resources can incur AWS charges, clean up after capturing the required lab evidence.

Review destruction:

```bash
terraform plan -destroy
```

Destroy:

```bash
terraform destroy
```

Enter `yes` when prompted.

Successful result from this lab:

```text
Destroy complete! Resources: 22 destroyed.
```

---

## Step 29: Verify cleanup

Check Terraform state:

```bash
terraform state list | wc -l
```

Expected:

```text
0
```

The lab also verified the NAT Gateway status after destruction:

```bash
aws ec2 describe-nat-gateways \
  --nat-gateway-ids <NAT_GATEWAY_ID> \
  --region us-east-1 \
  --query "NatGateways[*].[NatGatewayId,State]" \
  --output table
```

Expected final state:

```text
deleted
```

---

# Final Result

The Day-27 lab successfully demonstrated:

- VPC creation with `10.0.0.0/16`
- Two Availability Zones
- Two public `/28` subnets using `count` and `count.index`
- Six private `/24` Web/App/DB subnets using `for_each` and a map
- `locals`, `keys()`, and `length()`
- Internet Gateway
- Elastic IP and NAT Gateway
- Public and private route tables
- Eight route-table associations
- Terraform outputs
- `terraform init`, `fmt`, `validate`, `plan`, `apply`, and `destroy`
- AWS CLI infrastructure verification
- Terraform drift/idempotency verification
- Complete resource cleanup

**Final deployment result:** `22 added, 0 changed, 0 destroyed`  
**Final cleanup result:** `22 destroyed`  
**Final Terraform state count:** `0`
