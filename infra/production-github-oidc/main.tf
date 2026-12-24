terraform {
  required_version = ">= 1.7"
  backend "s3" {
    bucket  = "422348803522-yawp-terraform-preview-state"
    key     = "yawp/production/github-oidc/terraform.tfstate"
    region  = "us-east-1"
    encrypt = true
  }
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = ">= 5.0, < 7.0"
    }
    tls = {
      source  = "hashicorp/tls"
      version = ">= 4.0"
    }
  }
}

variable "aws_region" {
  type    = string
  default = "us-east-1"
}

variable "github_repository" {
  type    = string
  default = "The-Connell-School/yawp"
}

variable "github_oidc_production_environment_subjects" {
  type = list(string)
  default = [
    "repo:The-Connell-School/yawp:environment:production",
    "repo:The-Connell-School@157837314/yawp@989330947:environment:production",
  ]
  description = "Exact GitHub Actions OIDC sub claims for the production environment (legacy slug and immutable subject forms)."
}

variable "create_github_oidc_provider" {
  type        = bool
  default     = false
  description = "Set true only when this account has no token.actions.githubusercontent.com OIDC provider yet."
}

variable "production_web_repository_name" {
  type    = string
  default = "yawp-production-web-app"
}

provider "aws" {
  region              = var.aws_region
  allowed_account_ids = ["422348803522"]
  default_tags {
    tags = {
      Environment = "production"
      Project     = "yawp"
      Purpose     = "github-actions-production-deploy"
    }
  }
}

data "aws_caller_identity" "current" {}

data "aws_iam_openid_connect_provider" "github" {
  count = var.create_github_oidc_provider ? 0 : 1
  url   = "https://token.actions.githubusercontent.com"
}

data "tls_certificate" "github" {
  count = var.create_github_oidc_provider ? 1 : 0
  url   = "https://token.actions.githubusercontent.com"
}

resource "aws_iam_openid_connect_provider" "github" {
  count           = var.create_github_oidc_provider ? 1 : 0
  url             = "https://token.actions.githubusercontent.com"
  client_id_list  = ["sts.amazonaws.com"]
  thumbprint_list = [data.tls_certificate.github[0].certificates[0].sha1_fingerprint]
}

data "aws_ecr_repository" "production_web" {
  name = var.production_web_repository_name
}

locals {
  github_oidc_provider_arn = (
    var.create_github_oidc_provider
    ? aws_iam_openid_connect_provider.github[0].arn
    : data.aws_iam_openid_connect_provider.github[0].arn
  )
}

resource "aws_iam_role" "production_deploy" {
  name = "yawp-production-github-deploy"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Principal = {
        Federated = local.github_oidc_provider_arn
      }
      Action = "sts:AssumeRoleWithWebIdentity"
      Condition = {
        StringEquals = {
          "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
          "token.actions.githubusercontent.com:sub" = var.github_oidc_production_environment_subjects
        }
      }
    }]
  })
}

resource "aws_iam_role_policy" "production_deploy" {
  name = "yawp-production-ecr-push"
  role = aws_iam_role.production_deploy.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "AuthorizeRegistry"
        Effect   = "Allow"
        Action   = ["ecr:GetAuthorizationToken"]
        Resource = "*"
      },
      {
        Sid    = "PushProductionWebImage"
        Effect = "Allow"
        Action = [
          "ecr:BatchCheckLayerAvailability",
          "ecr:BatchGetImage",
          "ecr:CompleteLayerUpload",
          "ecr:GetDownloadUrlForLayer",
          "ecr:InitiateLayerUpload",
          "ecr:PutImage",
          "ecr:UploadLayerPart",
          "ecr:DescribeRepositories",
          "ecr:DescribeImages",
          "ecr:ListImages",
        ]
        Resource = [data.aws_ecr_repository.production_web.arn]
      },
    ]
  })
}

output "production_deploy_role_arn" {
  value       = aws_iam_role.production_deploy.arn
  description = "GitHub Actions production environment OIDC role for pushing the production web image"
}
