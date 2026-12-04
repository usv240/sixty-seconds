#!/usr/bin/env bash
# Reproduces data/verdicts.json source run: AWS IAM policy simulator (read-only).
# Allow-all baseline + the live AWS managed policy AWSCompromisedKeyQuarantineV3.
set -euo pipefail
export PATH="$PATH:/c/Program Files/Amazon/AWSCLIV2"
ARN=arn:aws:iam::aws:policy/AWSCompromisedKeyQuarantineV3
VER=$(aws iam get-policy --policy-arn "$ARN" --query Policy.DefaultVersionId --output text)
DOC=$(aws iam get-policy-version --policy-arn "$ARN" --version-id "$VER" --query PolicyVersion.Document --output json)
ALLOW='{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":"*","Resource":"*"}]}'
# --policy-input-list must be a JSON array of policy strings
LIST=$(python -c 'import json,sys; print(json.dumps([sys.argv[1], json.dumps(json.loads(sys.argv[2]))]))' "$ALLOW" "$DOC")
TMP=".policy-list.$$.json"
printf '%s' "$LIST" > "$TMP"
echo "policy version: $VER" >&2
aws iam simulate-custom-policy --region us-west-2 \
  --policy-input-list "file://$TMP" \
  --action-names sts:GetCallerIdentity s3:ListAllMyBuckets ec2:DescribeRegions ec2:RunInstances \
    iam:CreateUser iam:CreateAccessKey iam:AttachUserPolicy bedrock:InvokeModel lambda:CreateFunction \
    ce:GetCostAndUsage secretsmanager:GetSecretValue \
    iam:UpdateAccessKey iam:DeleteAccessKey iam:ListAccessKeys ec2:TerminateInstances iam:ListUsers \
  --output json
rm -f "$TMP"
