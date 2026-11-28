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
