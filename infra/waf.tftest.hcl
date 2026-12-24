mock_provider "aws" {
  override_during = plan
  mock_resource "aws_iam_role" {
    defaults = { arn = "arn:aws:iam::422348803522:role/test-role" }
  }
  mock_resource "aws_wafv2_web_acl" {
    defaults = { arn = "arn:aws:wafv2:us-east-1:422348803522:global/webacl/test-yawp-production-edge/fixture" }
  }
  mock_data "aws_availability_zones" {
    defaults = { names = ["us-east-1a", "us-east-1b"] }
  }
  mock_data "aws_caller_identity" {
    defaults = { account_id = "422348803522" }
  }
  mock_data "aws_partition" {
    defaults = { partition = "aws" }
  }
  mock_data "aws_iam_policy_document" {
    defaults = { json = "{\"Version\":\"2012-10-17\",\"Statement\":[]}" }
  }
  mock_data "aws_route53_zone" {
    defaults = { zone_id = "ZTESTZONE" }
  }
  mock_data "aws_cloudfront_cache_policy" {
    defaults = { id = "cache-disabled" }
  }
  mock_data "aws_cloudfront_origin_request_policy" {
    defaults = { id = "all-viewer" }
  }
  mock_resource "aws_secretsmanager_secret" {
    defaults = { arn = "arn:aws:secretsmanager:us-east-1:422348803522:secret:fixture-abcdef" }
  }
  mock_resource "aws_acm_certificate" {
    defaults = {
      arn = "arn:aws:acm:us-east-1:422348803522:certificate/fixture"
      domain_validation_options = [
        {
          domain_name           = "yawp.school"
          resource_record_name  = "_acm.yawp.school"
          resource_record_type  = "CNAME"
          resource_record_value = "_acm.acm-validations.aws"
        },
        {
          domain_name           = "ua.yawp.school"
          resource_record_name  = "_acm.ua.yawp.school"
          resource_record_type  = "CNAME"
          resource_record_value = "_acm.acm-validations.aws"
        }
      ]
    }
  }
}
mock_provider "random" {}

variables {
  aws_tf_state_s3_key     = "test-only"
  env                     = "test"
  app_name                = "test-yawp"
  session_secret          = "fixture"
  ai_usage_ip_hmac_secret = "fixture"
  internal_command_token  = "fixture"
  honeypot_secret         = "fixture"
  openai_org_id           = "fixture"
  openai_api_key          = "fixture"
  anthropic_api_key       = "fixture"
  bastion_public_key      = "fixture"
  resend_api_key          = "fixture"
  resend_from_email       = "fixture@example.test"
  sentry_dsn              = "fixture"
  posthog_api_key         = "fixture"
  posthog_host            = "https://example.test"
  production_domain_name  = ""
  cloudtrail_enabled      = false
}

run "waf_disabled_outside_production_edge" {
  command = plan

  assert {
    condition     = length(aws_wafv2_web_acl.production_edge) == 0
    error_message = "Production CloudFront WAF must stay disabled when the production edge is off."
  }
}

run "production_cloudfront_uses_count_mode_managed_waf" {
  command = plan

  variables {
    env                    = "production"
    production_domain_name = "yawp.school"
  }

  assert {
    condition     = length(aws_wafv2_web_acl.production_edge) == 1
    error_message = "Production CloudFront must have a WAFv2 web ACL."
  }

  assert {
    condition     = aws_wafv2_web_acl.production_edge[0].scope == "CLOUDFRONT"
    error_message = "CloudFront WAF ACLs must use CLOUDFRONT scope."
  }

  assert {
    condition     = aws_cloudfront_distribution.web_edge[0].web_acl_id == aws_wafv2_web_acl.production_edge[0].arn
    error_message = "Production CloudFront must attach the WAF web ACL."
  }

  assert {
    condition = alltrue([
      for rule in aws_wafv2_web_acl.production_edge[0].rule :
      length(rule.override_action) == 1 && length(rule.override_action[0].count) == 1
    ])
    error_message = "Managed WAF rules must run in count mode so teacher, student, LTI, and webhook traffic is not blocked during rollout."
  }
}
