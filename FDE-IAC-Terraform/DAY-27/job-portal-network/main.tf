# Creating Job Portal VPC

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
# Creating Public Subnets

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
# Creating Private Subnets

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
# Creating Internet Gateway

resource "aws_internet_gateway" "jobportal" {
  vpc_id = aws_vpc.jobportal.id

  tags = {
    Name        = "cloudbinary-dev-us-east-1-jobportal-igw"
    Environment = "dev"
    Application = "Job Portal"
    ManagedBy   = "terraform"
  }
}
# Creating Public Route Table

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
# Associating Public Subnets with Public Route Table

resource "aws_route_table_association" "public" {
  count = length(aws_subnet.public)

  subnet_id      = aws_subnet.public[count.index].id
  route_table_id = aws_route_table.public.id
}
# Creating Elastic IP for NAT Gateway

resource "aws_eip" "nat" {
  domain = "vpc"

  tags = {
    Name        = "cloudbinary-dev-us-east-1-jobportal-nat-eip"
    Environment = "dev"
    Application = "Job Portal"
    ManagedBy   = "terraform"
  }
}
# Creating NAT Gateway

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
# Creating Private Route Table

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
# Associating Private Subnets with Private Route Table

resource "aws_route_table_association" "private" {
  for_each = aws_subnet.private

  subnet_id      = each.value.id
  route_table_id = aws_route_table.private.id
}
