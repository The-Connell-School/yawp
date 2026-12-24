#!/usr/bin/env bash
set -euo pipefail

DEMO_HOST="${DEMO_HOST:?DEMO_HOST is required}"
BACKUP_S3_URI="${BACKUP_S3_URI:-s3://yawp-preview-videos/demo-backups}"
AWS_REGION="${AWS_REGION:-us-east-1}"
POLICY_NAME="yawp-demo-backup-deny-delete"
ACCESS_POLICY_NAME="yawp-demo-host-backup-access"
MANAGED_ROLE_NAME="${DEMO_INSTANCE_ROLE_NAME:-yawp-demo-role}"
MANAGED_PROFILE_NAME="${DEMO_INSTANCE_PROFILE_NAME:-yawp-demo}"
DEMO_ECR_WEB_REPOSITORY="${DEMO_ECR_WEB_REPOSITORY:-yawp-demo-web}"
DEMO_ECR_TOOLBOX_REPOSITORY="${DEMO_ECR_TOOLBOX_REPOSITORY:-yawp-demo-toolbox}"
DEMO_ECR_REGISTRY_ACCOUNT="${DEMO_ECR_REGISTRY_ACCOUNT:-422348803522}"

[[ "$DEMO_HOST" =~ ^[A-Za-z0-9.-]+$ ]] || {
  echo "Invalid DEMO_HOST" >&2
  exit 1
}
[[ "$BACKUP_S3_URI" =~ ^s3://[a-z0-9.-]+/[A-Za-z0-9._/-]+$ ]] || {
  echo "Invalid BACKUP_S3_URI" >&2
  exit 1
}
[[ "$AWS_REGION" =~ ^[a-z]{2}(-gov)?-[a-z]+-[0-9]+$ ]] || {
  echo "Invalid AWS_REGION" >&2
  exit 1
}
[[ "$MANAGED_ROLE_NAME" =~ ^[A-Za-z0-9+=,.@_-]{1,64}$ ]] || {
  echo "Invalid DEMO_INSTANCE_ROLE_NAME" >&2
  exit 1
}
[[ "$MANAGED_PROFILE_NAME" =~ ^[A-Za-z0-9+=,.@_-]{1,128}$ ]] || {
  echo "Invalid DEMO_INSTANCE_PROFILE_NAME" >&2
  exit 1
}
[[ "$DEMO_ECR_WEB_REPOSITORY" =~ ^[a-z0-9][a-z0-9._-]{1,255}$ ]] || {
  echo "Invalid DEMO_ECR_WEB_REPOSITORY" >&2
  exit 1
}
[[ "$DEMO_ECR_TOOLBOX_REPOSITORY" =~ ^[a-z0-9][a-z0-9._-]{1,255}$ ]] || {
  echo "Invalid DEMO_ECR_TOOLBOX_REPOSITORY" >&2
  exit 1
}
[[ "$DEMO_ECR_REGISTRY_ACCOUNT" =~ ^[0-9]{12}$ ]] || {
  echo "Invalid DEMO_ECR_REGISTRY_ACCOUNT" >&2
  exit 1
}
demo_ecr_web_arn="arn:aws:ecr:${AWS_REGION}:${DEMO_ECR_REGISTRY_ACCOUNT}:repository/${DEMO_ECR_WEB_REPOSITORY}"
demo_ecr_toolbox_arn="arn:aws:ecr:${AWS_REGION}:${DEMO_ECR_REGISTRY_ACCOUNT}:repository/${DEMO_ECR_TOOLBOX_REPOSITORY}"

destination="${BACKUP_S3_URI%/}"
bucket_and_prefix="${destination#s3://}"
bucket="${bucket_and_prefix%%/*}"
prefix="${bucket_and_prefix#*/}"
bucket_arn="arn:aws:s3:::${bucket}"
backup_resource_arn="${bucket_arn}/${prefix}/*"
dump_resource_arn="${bucket_arn}/sanitized-preview.dump"

instance_id="$(aws ec2 describe-instances \
  --region "$AWS_REGION" \
  --filters \
    "Name=ip-address,Values=$DEMO_HOST" \
    'Name=instance-state-name,Values=pending,running,stopping,stopped' \
  --query 'Reservations[].Instances[].InstanceId' \
  --output text)"
[[ "$instance_id" =~ ^i-[a-f0-9]+$ ]] || {
  echo "Expected exactly one EC2 instance for DEMO_HOST; received: ${instance_id:-none}" >&2
  exit 1
}

profile_arn="$(aws ec2 describe-instances \
  --region "$AWS_REGION" \
  --instance-ids "$instance_id" \
  --query 'Reservations[0].Instances[0].IamInstanceProfile.Arn' \
  --output text)"
profile_provisioned=false
if [[ "$profile_arn" =~ ^arn:[a-z0-9-]+:iam::[0-9]{12}:instance-profile/[A-Za-z0-9+=,.@_/-]+$ ]]; then
  profile_name="${profile_arn##*/}"
  role_name="$(aws iam get-instance-profile \
    --instance-profile-name "$profile_name" \
    --query 'InstanceProfile.Roles[].RoleName' \
    --output text)"
else
  profile_name="$MANAGED_PROFILE_NAME"
  role_name="$MANAGED_ROLE_NAME"
  trust_document='{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"ec2.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
  if ! aws iam get-role --role-name "$role_name" >/dev/null 2>&1; then
    aws iam create-role \
      --role-name "$role_name" \
      --assume-role-policy-document "$trust_document" >/dev/null
  fi
  if ! aws iam get-instance-profile --instance-profile-name "$profile_name" >/dev/null 2>&1; then
    aws iam create-instance-profile \
      --instance-profile-name "$profile_name" >/dev/null
  fi
  profile_roles="$(aws iam get-instance-profile \
    --instance-profile-name "$profile_name" \
    --query 'InstanceProfile.Roles[].RoleName' \
    --output text)"
  if [[ -z "$profile_roles" || "$profile_roles" == "None" ]]; then
    aws iam add-role-to-instance-profile \
      --instance-profile-name "$profile_name" \
      --role-name "$role_name"
  elif [[ "$profile_roles" != "$role_name" ]]; then
    echo "Managed demo instance profile contains an unexpected role: $profile_roles" >&2
    exit 1
  fi

  association_id=""
  for _ in $(seq 1 15); do
    if association_id="$(aws ec2 associate-iam-instance-profile \
      --region "$AWS_REGION" \
      --instance-id "$instance_id" \
      --iam-instance-profile "Name=$profile_name" \
      --query 'IamInstanceProfileAssociation.AssociationId' \
      --output text 2>/dev/null)" \
      && [[ "$association_id" =~ ^iip-assoc-[a-z0-9]+$ ]]; then
      break
    fi
    association_id=""
    sleep 2
  done
  [[ "$association_id" =~ ^iip-assoc-[a-z0-9]+$ ]] || {
    echo "Could not associate the managed IAM instance profile" >&2
    exit 1
  }
  for _ in $(seq 1 30); do
    association_state="$(aws ec2 describe-iam-instance-profile-associations \
      --region "$AWS_REGION" \
      --association-ids "$association_id" \
      --query 'IamInstanceProfileAssociations[0].State' \
      --output text)"
    [[ "$association_state" == "associated" ]] && break
    [[ "$association_state" == "associating" ]] || {
      echo "IAM instance profile association entered state: $association_state" >&2
      exit 1
    }
    sleep 2
  done
  [[ "$association_state" == "associated" ]] || {
    echo "Timed out associating the managed IAM instance profile" >&2
    exit 1
  }
  profile_provisioned=true
fi

[[ "$role_name" =~ ^[A-Za-z0-9+=,.@_-]{1,64}$ ]] || {
  echo "Expected exactly one IAM role on the demo instance profile" >&2
  exit 1
}
role_arn="$(aws iam get-role \
  --role-name "$role_name" \
  --query 'Role.Arn' \
  --output text)"
[[ "$role_arn" =~ ^arn:[a-z0-9-]+:iam::[0-9]{12}:role/.+$ ]] || {
  echo "Could not resolve the demo host IAM role ARN" >&2
  exit 1
}

access_policy_document="$(printf '{"Version":"2012-10-17","Statement":[{"Sid":"ReadProductionDump","Effect":"Allow","Action":"s3:GetObject","Resource":"%s"},{"Sid":"PublishDemoBackups","Effect":"Allow","Action":"s3:PutObject","Resource":"%s"},{"Sid":"InspectBackupBucket","Effect":"Allow","Action":["s3:GetBucketLocation","s3:GetBucketVersioning"],"Resource":"%s"},{"Sid":"PublishPreviewMetrics","Effect":"Allow","Action":"cloudwatch:PutMetricData","Resource":"*","Condition":{"StringEquals":{"cloudwatch:namespace":"Yawp/PreviewHost"}}},{"Sid":"PullDemoRegistryImages","Effect":"Allow","Action":["ecr:BatchGetImage","ecr:GetDownloadUrlForLayer","ecr:BatchCheckLayerAvailability"],"Resource":["%s","%s"]},{"Sid":"AuthorizeDemoRegistryPull","Effect":"Allow","Action":"ecr:GetAuthorizationToken","Resource":"*"}]}' "$dump_resource_arn" "$backup_resource_arn" "$bucket_arn" "$demo_ecr_web_arn" "$demo_ecr_toolbox_arn")"
deny_policy_document="$(printf '{"Version":"2012-10-17","Statement":[{"Sid":"DenyDemoBackupDeletion","Effect":"Deny","Action":["s3:DeleteObject","s3:DeleteObjectVersion"],"Resource":"%s"}]}' "$backup_resource_arn")"

aws iam put-role-policy \
  --role-name "$role_name" \
  --policy-name "$ACCESS_POLICY_NAME" \
  --policy-document "$access_policy_document"

aws iam put-role-policy \
  --role-name "$role_name" \
  --policy-name "$POLICY_NAME" \
  --policy-document "$deny_policy_document"

decisions="$(aws iam simulate-principal-policy \
  --policy-source-arn "$role_arn" \
  --action-names s3:DeleteObject s3:DeleteObjectVersion \
  --resource-arns "$backup_resource_arn" \
  --query 'EvaluationResults[].EvalDecision' \
  --output text)"
decision_count=0
for decision in $decisions; do
  [[ "$decision" == "explicitDeny" ]] || {
    echo "Demo role does not explicitly deny backup deletion: $decisions" >&2
    exit 1
  }
  decision_count=$((decision_count + 1))
done
[[ "$decision_count" == "2" ]] || {
  echo "AWS did not return both backup deletion decisions" >&2
  exit 1
}

echo "DEMO_INSTANCE_ID=$instance_id"
echo "DEMO_INSTANCE_ROLE=$role_name"
echo "DEMO_INSTANCE_PROFILE_PROVISIONED=$profile_provisioned"
echo "DEMO_BACKUP_DELETE_DECISION=explicitDeny"
