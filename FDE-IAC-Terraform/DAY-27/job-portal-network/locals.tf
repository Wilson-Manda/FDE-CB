locals {
  private_subnet_keys  = keys(var.private_subnets)
  private_subnet_count = length(var.private_subnets)
}