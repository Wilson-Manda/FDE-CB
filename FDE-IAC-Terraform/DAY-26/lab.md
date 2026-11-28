# Job Portal Layer 1 VPC - Step-by-Step Lab

## Objective

Provision the Job Portal Layer 1 AWS VPC using Terraform.

This lab creates only the VPC required by the Layer 1 exercise.

---

## Step 1 - Create the Terraform Project

Create and enter the project directory.

```bash
mkdir job-portal-infra
cd job-portal-infra
```

Create the required files:

```bash
touch versions.tf providers.tf variables.tf main.tf outputs.tf README.md LAB.md .gitignore
```

---

## Step 2 - Verify AWS Credentials

Check available AWS profiles:

```bash
aws configure list-profiles
```

Verify the authenticated AWS identity:

```bash
aws sts get-caller-identity
```

Do not store AWS access keys or secret keys inside Terraform files.

---

## Step 3 - Configure Terraform Version and AWS Provider

Add to `versions.tf`:

```hcl
terraform {
  required_version = ">= 1.5.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}
```

---

## Step 4 - Configure the AWS Provider

Add to `providers.tf`:

```hcl
provider "aws" {
  region  = "ap-south-1"
  profile = "default"
}
```

---

## Step 5 - Define the VPC CIDR Variable

Add to `variables.tf`:

```hcl
variable "vpc_cidr" {
  description = "CIDR block for the Job Portal Layer 1 VPC"
  type        = string
  default     = "10.0.0.0/16"
}
```

The CIDR is stored as a variable rather than being hardcoded in the VPC resource.

---

## Step 6 - Create the Job Portal VPC

Add to `main.tf`:

```hcl
resource "aws_vpc" "job_portal" {
  cidr_block           = var.vpc_cidr
  enable_dns_support   = true
  enable_dns_hostnames = true

  tags = {
    Name          = "jobportal-dev-ap-south-1-layer1-vpc"
    "Owner / DL"  = "platform-jobportal@cloudbinary.in"
    Application   = "job portal"
    "Cost Center" = "CC-2026"
    ManagedBy     = "Terraform"
  }
}
```

The VPC uses the naming pattern:

```text
[Project/Org]-[Environment]-[Region]-[Purpose]-[Resource]
```

Result:

```text
jobportal-dev-ap-south-1-layer1-vpc
```

---

## Step 7 - Configure Terraform Output

Add to `outputs.tf`:

```hcl
output "vpc_id" {
  description = "ID of the Job Portal Layer 1 VPC"
  value       = aws_vpc.job_portal.id
}
```

This displays the AWS-generated VPC ID after deployment.

---

## Step 8 - Configure `.gitignore`

Add:

```gitignore
.terraform/
*.tfstate
*.tfstate.*
*.tfplan
*.tfvars
crash.log
crash.*.log
.terraform.tfstate.lock.info
```

Do not ignore:

```text
.terraform.lock.hcl
```

The provider lock file should normally be committed to Git.

---

## Step 9 - Initialize Terraform

Run:

```bash
terraform init
```

Terraform downloads the required AWS provider and initializes the working directory.

---

## Step 10 - Format the Configuration

Run:

```bash
terraform fmt
```

This formats Terraform files into the standard HCL style.

---

## Step 11 - Validate the Configuration

Run:

```bash
terraform validate
```

Expected:

```text
Success! The configuration is valid.
```

---

## Step 12 - Review the Terraform Plan

Run:

```bash
terraform plan
```

Expected:

```text
# aws_vpc.job_portal will be created

Plan: 1 to add, 0 to change, 0 to destroy.
```

Verify:

- CIDR is `10.0.0.0/16`
- DNS support is `true`
- DNS hostnames are `true`
- Mandatory tags are present
- Only one VPC is being created

---

## Step 13 - Create the VPC

Run:

```bash
terraform apply
```

Review the plan and enter:

```text
yes
```

Lab result:

```text
Apply complete! Resources: 1 added, 0 changed, 0 destroyed.
```

Terraform output:

```text
vpc_id = "vpc-0352dd9048d7f7da1"
```

---

## Step 14 - Verify the VPC in AWS

Run:

```bash
aws ec2 describe-vpcs \
  --vpc-ids vpc-0352dd9048d7f7da1 \
  --region ap-south-1 \
  --query "Vpcs[0].{VpcId:VpcId,CidrBlock:CidrBlock,State:State}" \
  --output table
```

Verified:

```text
CIDR:  10.0.0.0/16
State: available
VPC:   vpc-0352dd9048d7f7da1
```

---

## Step 15 - Test the `vpc_cidr` Variable Override

Test another CIDR without applying it:

```bash
terraform plan -var="vpc_cidr=10.1.0.0/16"
```

Terraform reports:

```text
-/+ destroy and then create replacement
```

And:

```text
Plan: 1 to add, 0 to change, 1 to destroy.
```

This demonstrates that the variable override works and that modifying the primary VPC CIDR requires VPC replacement.

**Do not apply this test plan.**

---

## Step 16 - Return to the Default Configuration

Run:

```bash
terraform plan
```

Expected:

```text
No changes. Your infrastructure matches the configuration.
```

This confirms that the actual VPC still uses:

```text
10.0.0.0/16
```

---

## Step 17 - Review Terraform State

Run:

```bash
terraform state list
```

For this Layer 1 lab, the expected Terraform-managed resource is:

```text
aws_vpc.job_portal
```

---

## Step 18 - Review Git Files

Run:

```bash
git status
```

Source files such as these can be committed:

```text
.gitignore
.terraform.lock.hcl
versions.tf
providers.tf
variables.tf
main.tf
outputs.tf
README.md
LAB.md
```

Do not commit:

```text
.terraform/
terraform.tfstate
terraform.tfstate.backup
credentials
secret keys
```

---

## Step 19 - Commit the Lab

Example:

```bash
git add .gitignore .terraform.lock.hcl versions.tf providers.tf variables.tf main.tf outputs.tf README.md LAB.md
```

Review:

```bash
git status
```

Then commit:

```bash
git commit -m "Add Job Portal Layer 1 VPC Terraform lab"
```

---

## Step 20 - Clean Up the Lab

When the exercise is fully complete, run:

```bash
terraform destroy
```

Review the plan carefully.

Expected:

```text
Plan: 0 to add, 0 to change, 1 to destroy.
```

Enter:

```text
yes
```

Then confirm:

```bash
terraform state list
```

The command should return no Terraform-managed resources.

---

## Final Architecture

```text
AWS Region: ap-south-1

┌──────────────────────────────────────────┐
│ Job Portal Layer 1 VPC                   │
│                                          │
│ Name: jobportal-dev-ap-south-1-layer1-vpc│
│ CIDR: 10.0.0.0/16                       │
│ DNS Support: Enabled                     │
│ DNS Hostnames: Enabled                   │
└──────────────────────────────────────────┘
```

## Lab Complete

The Job Portal Layer 1 AWS VPC has been provisioned, validated, verified, documented, and can be safely removed using Terraform.