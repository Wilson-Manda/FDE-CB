output "vpc_id" {
  description = "ID of the Job Portal Layer 1 VPC"
  value       = aws_vpc.job_portal.id
}