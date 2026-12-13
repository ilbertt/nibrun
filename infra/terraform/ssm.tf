# Secrets the instance reads at deploy time. Generated once and kept in state
# (the S3 backend is encrypted + access-controlled), so a deploy never carries a
# credential through CI. Each parameter is named exactly like the environment
# variable it becomes.

resource "random_password" "api_db_password" {
  length  = 32
  special = false # used inside a postgres:// URL, keep it URL-safe
}

resource "random_password" "api_better_auth_secret" {
  length  = 48
  special = false
}

# 32 bytes of key material, carried as base64 so it survives an .env file intact.
# AES-256 is what the api seals a tenant's environment variables with, and the
# length is the cipher's, not a taste.
resource "random_bytes" "api_tenant_secrets_key" {
  length = 32
}

resource "aws_ssm_parameter" "api_db_password" {
  name  = "${var.ssm_secret_prefix}/api_db_password"
  type  = "SecureString"
  value = random_password.api_db_password.result

  tags = {
    Name = "${local.resource_name_prefix}-api-db-password"
  }
}

resource "aws_ssm_parameter" "api_better_auth_secret" {
  name  = "${var.ssm_secret_prefix}/api_better_auth_secret"
  type  = "SecureString"
  value = random_password.api_better_auth_secret.result

  tags = {
    Name = "${local.resource_name_prefix}-api-better-auth-secret"
  }
}

resource "aws_ssm_parameter" "api_tenant_secrets_key" {
  name  = "${var.ssm_secret_prefix}/api_tenant_secrets_key"
  type  = "SecureString"
  value = random_bytes.api_tenant_secrets_key.base64

  tags = {
    Name = "${local.resource_name_prefix}-api-tenant-secrets-key"
  }
}

# Hosts read OAuth secrets directly from Parameter Store because RunCommand retains
# its parameters in plaintext in command history.
resource "aws_ssm_parameter" "api_github_client_secret" {
  name  = "${var.ssm_secret_prefix}/api_github_client_secret"
  type  = "SecureString"
  value = var.api_github_client_secret

  tags = {
    Name = "${local.resource_name_prefix}-api-github-client-secret"
  }
}

resource "aws_ssm_parameter" "api_google_client_secret" {
  name  = "${var.ssm_secret_prefix}/api_google_client_secret"
  type  = "SecureString"
  value = var.api_google_client_secret

  tags = {
    Name = "${local.resource_name_prefix}-api-google-client-secret"
  }
}

resource "aws_ssm_parameter" "api_agentid_client_secret" {
  count = var.api_agentid_client_id == "" ? 0 : 1
  name  = "${var.ssm_secret_prefix}/api_agentid_client_secret"
  type  = "SecureString"
  value = var.api_agentid_client_secret

  tags = {
    Name = "${local.resource_name_prefix}-api-agentid-client-secret"
  }
}

# The token the api registers custom hostnames with. Here rather than in the
# deploy's environment for the same reason the OAuth App secret is: RunCommand
# keeps its parameters in command history, in the clear, for 30 days.
#
# The zone id it is used against is not secret and rides through the workflow
# environment with the other non-secret config.
resource "aws_ssm_parameter" "api_cloudflare_api_token" {
  name  = "${var.ssm_secret_prefix}/api_cloudflare_api_token"
  type  = "SecureString"
  value = cloudflare_account_token.api_custom_hostnames.value

  tags = {
    Name = "${local.resource_name_prefix}-api-cloudflare-api-token"
  }
}

# pgweb's login includes an unguessable username as well as a password:
# nothing publishes this console — an SSM port-forward is the only way to it — so
# the username is a second unguessable value rather than a name to remember, and
# an admin who is already looking up one parameter pays nothing to look up two.
#
# pgweb compares basic auth input directly, so what the box reads is what the
# container is given.
resource "random_password" "pgweb_auth_user" {
  length  = 16
  special = false
}

resource "random_password" "pgweb_auth_pass" {
  length  = 32
  special = false
}

resource "aws_ssm_parameter" "pgweb_auth_user" {
  name  = "${var.ssm_secret_prefix}/pgweb_auth_user"
  type  = "SecureString"
  value = random_password.pgweb_auth_user.result

  tags = {
    Name = "${local.resource_name_prefix}-pgweb-auth-user"
  }
}

resource "aws_ssm_parameter" "pgweb_auth_pass" {
  name  = "${var.ssm_secret_prefix}/pgweb_auth_pass"
  type  = "SecureString"
  value = random_password.pgweb_auth_pass.result

  tags = {
    Name = "${local.resource_name_prefix}-pgweb-auth-pass"
  }
}

# ZeroFS encrypts everything it writes to the filesystems bucket under this. It
# is generated once and never rotated in place: changing it does not re-encrypt
# anything, it makes every existing tenant filesystem unreadable. Treat it as
# permanent for the life of the bucket.
resource "random_password" "filesystems_encryption_password" {
  length  = 48
  special = false
}

resource "aws_ssm_parameter" "filesystems_encryption_password" {
  name  = "${var.ssm_secret_prefix}/filesystems_encryption_password"
  type  = "SecureString"
  value = random_password.filesystems_encryption_password.result

  tags = {
    Name = "${local.resource_name_prefix}-filesystems-encryption-password"
  }

  lifecycle {
    prevent_destroy = true
  }
}

# Credentials of the api's own IAM user (iam_api.tf), not generated here.
resource "aws_ssm_parameter" "api_s3_access_key_id" {
  name  = "${var.ssm_secret_prefix}/api_s3_access_key_id"
  type  = "SecureString"
  value = aws_iam_access_key.api.id

  tags = {
    Name = "${local.resource_name_prefix}-api-s3-access-key-id"
  }
}

resource "aws_ssm_parameter" "api_s3_secret_access_key" {
  name  = "${var.ssm_secret_prefix}/api_s3_secret_access_key"
  type  = "SecureString"
  value = aws_iam_access_key.api.secret

  tags = {
    Name = "${local.resource_name_prefix}-api-s3-secret-access-key"
  }
}
