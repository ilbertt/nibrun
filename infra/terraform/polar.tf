variable "api_polar_server" {
  type        = string
  default     = ""
  description = "Leave empty for the API's sandbox default. Only production enables live billing."

  validation {
    condition     = contains(["", "sandbox", "production"], var.api_polar_server)
    error_message = "API_POLAR_SERVER must be empty, sandbox or production."
  }

  validation {
    condition = local.polar_enabled ? (
      alltrue([for id in local.polar_product_ids : can(regex("^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$", id))]) &&
      length(distinct(local.polar_product_ids)) == length(local.polar_product_ids) &&
      alltrue([for secret in local.polar_secrets : can(regex("^[^'[:space:]]+$", secret))])
      ) : (
      var.api_polar_server == "" && var.api_polar_pro_product_id == "" && var.api_polar_free_product_id == "" &&
      alltrue([for secret in local.polar_secrets : secret == ""])
    )
    error_message = "Leave all Polar settings empty, or supply Hobby and Pro product UUIDs, an access token and a webhook secret. All product UUIDs, including Free when supplied, must be distinct. Secrets must not contain whitespace or single quotes."
  }
}

variable "api_polar_free_product_id" {
  type        = string
  default     = ""
  description = "Optional Free product for purchasing extras without a paid base plan."
}

variable "api_polar_hobby_product_id" {
  type    = string
  default = ""
}

variable "api_polar_pro_product_id" {
  type    = string
  default = ""
}

variable "api_polar_access_token" {
  type      = string
  sensitive = true
  default   = ""
}

variable "api_polar_webhook_secret" {
  type      = string
  sensitive = true
  default   = ""
}

locals {
  polar_enabled = var.api_polar_hobby_product_id != ""
  polar_product_ids = concat(
    [lower(var.api_polar_hobby_product_id), lower(var.api_polar_pro_product_id)],
    var.api_polar_free_product_id == "" ? [] : [lower(var.api_polar_free_product_id)]
  )
  polar_secrets = [var.api_polar_access_token, var.api_polar_webhook_secret]
}

resource "aws_ssm_parameter" "api_polar_access_token" {
  count = local.polar_enabled ? 1 : 0
  name  = "${var.ssm_secret_prefix}/api_polar_access_token"
  type  = "SecureString"
  value = var.api_polar_access_token

  tags = {
    Name = "${local.resource_name_prefix}-api-polar-access-token"
  }
}

resource "aws_ssm_parameter" "api_polar_webhook_secret" {
  count = local.polar_enabled ? 1 : 0
  name  = "${var.ssm_secret_prefix}/api_polar_webhook_secret"
  type  = "SecureString"
  value = var.api_polar_webhook_secret

  tags = {
    Name = "${local.resource_name_prefix}-api-polar-webhook-secret"
  }
}

output "api_polar_server" {
  value = var.api_polar_server
}

output "api_polar_free_product_id" {
  value = var.api_polar_free_product_id
}

output "api_polar_hobby_product_id" {
  value = var.api_polar_hobby_product_id
}

output "api_polar_pro_product_id" {
  value = var.api_polar_pro_product_id
}
