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