# Terraform Day-27: Job Portal 3-Tier AWS Network

## Overview

This project demonstrates how to build a Job Portal three-tier network on AWS using Terraform. The lab uses Terraform iteration features such as `count`, `count.index`, `for_each`, maps, `locals`, and `length()`.

The infrastructure is deployed in `us-east-1` and contains one VPC spanning two Availability Zones.

## Architecture

```text
                         Internet
                            |
                     Internet Gateway
                            |
                     Public Route Table
                  0.0.0.0/0 -> IGW
                     /             \
             Public Subnet      Public Subnet
              us-east-1a         us-east-1b
            10.0.1.0/28        10.0.2.0/28
                  |
             NAT Gateway
             + Elastic IP
                  |
             Private Route Table
             0.0.0.0/0 -> NAT
                  |
        +---------+----------+
        |                    |
    us-east-1a           us-east-1b
        |                    |
 Web 10.0.11.0/24    Web 10.0.12.0/24
 App 10.0.21.0/24    App 10.0.22.0/24
 DB  10.0.31.0/24    DB  10.0.32.0/24
```

## Resources Created

| Resource | Count |
|---|---:|
| VPC | 1 |
| Public subnets | 2 |
| Private subnets | 6 |
| Internet Gateway | 1 |
| Elastic IP | 1 |
| NAT Gateway | 1 |
| Public route table | 1 |
| Private route table | 1 |
| Public route-table associations | 2 |
| Private route-table associations | 6 |
| **Total Terraform resources** | **22** |

## Network Plan

| Tier | Availability Zone | CIDR | Public IP on launch |
|---|---|---|---|
| Public | us-east-1a | 10.0.1.0/28 | Yes |
| Public | us-east-1b | 10.0.2.0/28 | Yes |
| Web | us-east-1a | 10.0.11.0/24 | No |
| Web | us-east-1b | 10.0.12.0/24 | No |
| App | us-east-1a | 10.0.21.0/24 | No |
| App | us-east-1b | 10.0.22.0/24 | No |
| DB | us-east-1a | 10.0.31.0/24 | No |
| DB | us-east-1b | 10.0.32.0/24 | No |

VPC CIDR: `10.0.0.0/16`

## Terraform Concepts Practiced

- Input variables
- Lists
- Maps and objects
- `count = 2`
- `count.index`
- `for_each`
- `each.value`
- `locals`
- `keys()`
- `length()`
- Resource references
- Attribute references
- Outputs
- Explicit dependencies with `depends_on`

## Project Files

```text
job-portal-network/
├── versions.tf
├── provider.tf
├── variables.tf
├── locals.tf
├── main.tf
├── outputs.tf
├── .terraform.lock.hcl
├── .gitignore
├── README.md
└── Lab.md
```

## Prerequisites

- Terraform CLI
- AWS CLI
- An AWS account with permissions to create VPC networking resources
- AWS CLI credentials configured locally
- Git

The lab used the AWS CLI `default` profile and `us-east-1` region. Credentials are not hardcoded in Terraform.

## Standard Terraform Workflow

```bash
terraform init
terraform fmt
terraform validate
terraform plan
terraform apply
```

After deployment, verify infrastructure and check for drift:

```bash
terraform state list
terraform output
terraform plan
```

The completed lab produced:

```text
Apply complete! Resources: 22 added, 0 changed, 0 destroyed.
```

The post-deployment Terraform plan reported:

```text
No changes. Your infrastructure matches the configuration.
```

## Routing Design

### Public route table

```text
10.0.0.0/16 -> local
0.0.0.0/0   -> Internet Gateway
```

The two public subnets are associated with the public route table.

### Private route table

```text
10.0.0.0/16 -> local
0.0.0.0/0   -> NAT Gateway
```

All six private Web, App, and DB subnets are associated with the private route table.

## Cleanup

The NAT Gateway and public IPv4 resources may incur AWS charges. After completing verification and capturing the required evidence, remove the lab infrastructure:

```bash
terraform destroy
```

The completed lab cleanup returned:

```text
Destroy complete! Resources: 22 destroyed.
```

The state was then verified:

```bash
terraform state list | wc -l
```

Result:

```text
0
```

The NAT Gateway was also verified as `deleted`.

## Security Notes

- Do not hardcode AWS access keys or secret keys in `.tf` files.
- Do not commit `terraform.tfstate` or plan files to Git.
- Keep `.terraform.lock.hcl` in version control.
- Private subnets do not enable automatic public IPv4 assignment.

## Lab Guide

For the full hands-on procedure, see [Lab.md](Lab.md).
