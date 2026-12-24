mock_provider "aws" {
  mock_data "aws_caller_identity" {
    defaults = {
      account_id = "422348803522"
    }
  }

  mock_data "aws_iam_openid_connect_provider" {
    defaults = {
      arn = "arn:aws:iam::422348803522:oidc-provider/token.actions.githubusercontent.com"
    }
  }

  mock_data "aws_ecr_repository" {
    defaults = {
      arn = "arn:aws:ecr:us-east-1:422348803522:repository/yawp-production-web-app"
    }
  }
}

run "production_deploy_oidc_trust" {
  command = plan

  variables {
    create_github_oidc_provider = false
  }

  assert {
    condition     = jsondecode(aws_iam_role.production_deploy.assume_role_policy).Statement[0].Action == "sts:AssumeRoleWithWebIdentity"
    error_message = "Production deploy role must use GitHub OIDC web identity."
  }

  assert {
    condition     = jsondecode(aws_iam_role.production_deploy.assume_role_policy).Statement[0].Condition.StringEquals["token.actions.githubusercontent.com:aud"] == "sts.amazonaws.com"
    error_message = "OIDC audience must remain sts.amazonaws.com."
  }

  assert {
    condition     = tolist(jsondecode(aws_iam_role.production_deploy.assume_role_policy).Statement[0].Condition.StringEquals["token.actions.githubusercontent.com:sub"])[0] == "repo:The-Connell-School/yawp:environment:production"
    error_message = "First production OIDC sub must be the legacy slug form."
  }

  assert {
    condition     = tolist(jsondecode(aws_iam_role.production_deploy.assume_role_policy).Statement[0].Condition.StringEquals["token.actions.githubusercontent.com:sub"])[1] == "repo:The-Connell-School@157837314/yawp@989330947:environment:production"
    error_message = "Second production OIDC sub must be the immutable subject form."
  }

  assert {
    condition = sort(tolist(keys(jsondecode(aws_iam_role.production_deploy.assume_role_policy).Statement[0].Condition.StringEquals))) == tolist([
      "token.actions.githubusercontent.com:aud",
      "token.actions.githubusercontent.com:sub",
    ])
    error_message = "Trust policy must use StringEquals on aud and sub only."
  }
}
