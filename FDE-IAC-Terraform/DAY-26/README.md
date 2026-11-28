# Job Portal Layer 1 AWS VPC

This Terraform project provisions the Layer 1 AWS VPC for the Job Portal application.

## Architecture

The lab creates only one AWS VPC.

- Region: `ap-south-1`
- VPC CIDR: `10.0.0.0/16`
- DNS Support: Enabled
- DNS Hostnames: Enabled
- Provisioning Tool: Terraform

## Terraform Files

```text
job-portal-infra/
├── versions.tf
├── providers.tf
├── variables.tf
├── main.tf
├── outputs.tf
├── README.md
├── LAB.md
└── .gitignore
```

## VPC Naming

The VPC follows the required naming pattern:

```text
[Project/Org]-[Environment]-[Region]-[Purpose]-[Resource]
```

VPC name:

```text
jobportal-dev-ap-south-1-layer1-vpc
```

## Mandatory Tags

| Tag | Value |
|---|---|
| Name | `jobportal-dev-ap-south-1-layer1-vpc` |
| Owner / DL | `platform-jobportal@cloudbinary.in` |
| Application | `job portal` |
| Cost Center | `CC-2026` |
| ManagedBy | `Terraform` |

## CIDR Address Planning

The VPC uses:

```text
10.0.0.0/16
```

A `/16` private IPv4 network provides sufficient address space for the Job Portal environment and allows future infrastructure layers to divide the VPC into smaller subnets without changing the VPC CIDR.

The CIDR is configurable using the Terraform variable:

```hcl
variable "vpc_cidr" {
  description = "CIDR block for the Job Portal Layer 1 VPC"
  type        = string
  default     = "10.0.0.0/16"
}
```

## Terraform Workflow

```bash
terraform init
terraform fmt
terraform validate
terraform plan
terraform apply
```

## Output

Terraform exposes the VPC ID through:

```hcl
output "vpc_id" {
  description = "ID of the Job Portal Layer 1 VPC"
  value       = aws_vpc.job_portal.id
}
```

VPC created during the lab:

```text
vpc-0352dd9048d7f7da1
```

## Verification

The VPC was verified using AWS CLI:

```bash
aws ec2 describe-vpcs \
  --vpc-ids vpc-0352dd9048d7f7da1 \
  --region ap-south-1 \
  --query "Vpcs[0].{VpcId:VpcId,CidrBlock:CidrBlock,State:State}" \
  --output table
```

Verified values:

```text
CIDR:  10.0.0.0/16
State: available
VPC:   vpc-0352dd9048d7f7da1
```

## Variable Override Test

The `vpc_cidr` variable was tested without applying the change:

```bash
terraform plan -var="vpc_cidr=10.1.0.0/16"
```

Terraform correctly reported that changing the primary VPC CIDR would force VPC replacement.

The test plan was **not applied**.

A normal plan was then run:

```bash
terraform plan
```

Result:

```text
No changes. Your infrastructure matches the configuration.
```

## Cleanup

After completing the exercise:

```bash
terraform destroy
```

Always review the destroy plan before entering `yes`.