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