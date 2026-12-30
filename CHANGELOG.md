# Change Log - AzureDevOps.Pipelines

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/)
and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.0.0] - 2026-12-30

First release: reusable Azure DevOps pipeline templates for .NET and JavaScript projects, for
Microsoft-hosted and self-hosted Linux agents.

### Added

- **Build**
  - `src/build/version.yml` calculates the version from GitVersion or the pipeline run name.
  - `src/build/dotnet.yml` builds, lints, tests, audits, and publishes .NET projects, including multi-target projects.
  - `src/build/javascript.yml` builds, lints, tests, audits, and publishes JavaScript projects with pnpm, npm, Yarn, or Bun.
  - `src/build/renovate.yml` runs self-hosted Renovate for the current repository.
- **Publish**
  - `src/publish/nuget-azure-artifacts.yml` publishes NuGet packages to Azure Artifacts.
  - `src/publish/npm-azure-artifacts.yml` publishes NPM packages to Azure Artifacts.
  - `src/publish/promot-azure-artifacts.yml` promotes NuGet and NPM packages to a feed view.
  - `src/publish/docker-registry.yml` tags Docker images and pushes them to a container registry.
- **Deploy**
  - `src/deploy/tag-repository.yml` creates and pushes Git tags.
  - `src/deploy/run-version-check.yml` checks that a deployed application reports the expected version.
  - `src/deploy/run-dotnet.yml` runs a published .NET console app.
  - `src/deploy/run-efbundle.yml` runs an EF Core migration bundle.
  - `src/deploy/run-javascript.yml` runs JavaScript deployment, smoke-test, or verification commands.
- **Steps**
  - `src/steps/setup-corepack.yml` prepares pnpm or Yarn through Corepack.
