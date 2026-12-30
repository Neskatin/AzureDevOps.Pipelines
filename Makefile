# =============================================================================
# Makefile for AzureDevOps.Pipelines
#
# Shortcuts for the common development commands. Run `make` or `make help`
# to list all targets.
#
# CI runs `make check`.
# =============================================================================

.DEFAULT_GOAL := help

.PHONY: help
help: ## Show this help
	@awk 'BEGIN {FS = ":.*##"; printf "Usage: make \033[36m<target>\033[0m\n\nTargets:\n"} \
		/^[a-zA-Z_-]+:.*##/ { printf "  \033[36m%-15s\033[0m %s\n", $$1, $$2 }' $(MAKEFILE_LIST)

.PHONY: restore
restore: ## Install the lint tools
	pnpm install --frozen-lockfile

.PHONY: format
format: ## Format the templates
	pnpm run format

.PHONY: lint
lint: ## Check formatting, Azure Pipelines schema, parameters, and Bash scripts
	pnpm run lint

.PHONY: version
version: ## Show the GitVersion-calculated version (needs the .NET SDK)
	dotnet tool restore
	dotnet tool run dotnet-gitversion -- --show-variable SemVer

.PHONY: check
check: restore lint ## Run all pre-PR checks (restore, lint)
