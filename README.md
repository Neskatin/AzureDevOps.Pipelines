# AzureDevOps.Pipelines

[![PR Validation](https://github.com/Neskatin/AzureDevOps.Pipelines/actions/workflows/pr.yml/badge.svg)](https://github.com/Neskatin/AzureDevOps.Pipelines/actions/workflows/pr.yml)
[![Deployment](https://github.com/Neskatin/AzureDevOps.Pipelines/actions/workflows/deployment.yml/badge.svg)](https://github.com/Neskatin/AzureDevOps.Pipelines/actions/workflows/deployment.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Reusable Azure DevOps pipeline templates for .NET and JavaScript projects.

## Repository Layout

```text
src/
  steps/
    setup-corepack.yml           # Prepare pinned pnpm or Yarn on Linux
  build/
    version.yml                 # Calculate run-name or GitVersion values for downstream jobs
    dotnet.yml                  # Build, lint, test, audit, and publish .NET artifacts
    javascript.yml              # Build, lint, test, audit, and publish JavaScript artifacts
    renovate.yml                # Run self-hosted Renovate for the current Azure DevOps repository
  publish/
    nuget-azure-artifacts.yml   # Publish NuGet packages to Azure Artifacts
    npm-azure-artifacts.yml     # Publish NPM packages to Azure Artifacts
    promot-azure-artifacts.yml   # Promote Azure Artifacts packages to feed views
    docker-registry.yml         # Push Docker image artifacts to a container registry
  deploy/
    tag-repository.yml          # Create and push Git tags
    run-version-check.yml       # Verify a deployed version endpoint or version file
    run-dotnet.yml              # Run a published .NET console app artifact
    run-efbundle.yml            # Run an EF Core migration bundle artifact
    run-javascript.yml          # Run JavaScript deployment, smoke-test, or verification commands
```

## Prerequisites

- Azure DevOps Pipelines.
- Git history available to the build job (`fetchDepth: 0` is handled by the templates where needed).
- GitVersion configuration, usually `GitVersion.yml`, when `versionSource: semver` is selected.
- For .NET builds: a solution or project files under the configured `rootDirectory`. `global.json` and `dotnet-tools.json` are supported when present. Microsoft Testing Platform test runs require a .NET 10 SDK, MTP-enabled test projects, and `global.json` with `test.runner` set to `Microsoft.Testing.Platform`.
- For JavaScript builds: `package.json` under the configured `rootDirectory`. The JavaScript template supports `pnpm`, `npm`, `yarn`, and `bun`.
- Azure Artifacts feeds or registry service connections when using the publish templates.

### `src/steps/setup-corepack.yml`

Prepares pnpm or Yarn for JavaScript build, Renovate, publish, and command jobs. The step installs Corepack 0.34.7, which supports Node 20.10+, Node 22.11+, and Node 24+. Pass `packageManager` to select the runner and optionally set `packageManagerSpec` to an exact version. The defaults are pnpm 10.32.0 and Yarn 4.12.0. Build and Renovate jobs honor a version pinned in `package.json`.

## Azure Artifacts Feed Scope

Feed identifiers use the same format in every build, publish, and promotion template:

- Organization-scoped: `FeedName`, for example `MyFeed`
- Project-scoped: `ProjectName/FeedName`, for example `MyProject/MyFeed`

Omit the feed parameter to use the repository-named feed in the current project. This default only works for Azure Repos. If the repository that runs the pipeline is hosted on GitHub, its name is `owner/repo`, so set the feed explicitly.

These resolve to the following protocol URLs:

```text
https://pkgs.dev.azure.com/{Organization}/_packaging/{FeedName}/nuget/v3/index.json
https://pkgs.dev.azure.com/{Organization}/_packaging/{FeedName}/npm/registry/
https://pkgs.dev.azure.com/{Organization}/{ProjectName}/_packaging/{FeedName}/nuget/v3/index.json
https://pkgs.dev.azure.com/{Organization}/{ProjectName}/_packaging/{FeedName}/npm/registry/
```

## Optional Azure DevOps Environments

Publish and deploy templates run as Azure DevOps `deployment` jobs and accept an optional `environment` parameter. Leave it empty to run without targeting an environment. Set it to an Azure DevOps environment name, such as `Production`, to record deployment history against that environment. You can use Azure DevOps shorthand for a specific resource, for example `Production.web-01`, or pass the full environment object.

```yaml
- template: src/deploy/run-javascript.yml@templates
  parameters:
    artifactName: 'smoke-tests'
    commands:
      - 'npm run smoke'
    environment: 'Production'
```

```yaml
- template: src/deploy/run-efbundle.yml@templates
  parameters:
    artifactName: 'efbundle_ci'
    connectionString: $(DatabaseConnectionString)
    environment:
      name: 'Production'
      resourceType: virtualMachine
      resourceName: 'db-01'
```

Deployment jobs use Azure DevOps deployment-job output variable syntax. For example, a same-stage output reference is prefixed with the job name: `dependencies.job_run_efbundle_prod.outputs['job_run_efbundle_prod.migrationState.efBundleCurrentMigration']`.

## Using The Templates

Reference this repository as an Azure Pipelines template repository, then call the files by their actual paths. `endpoint` is the name of a GitHub service connection in your Azure DevOps project. Azure Pipelines requires one even though this repository is public. Pin `ref` to a [release tag](https://github.com/Neskatin/AzureDevOps.Pipelines/tags).

```yaml
resources:
  repositories:
    - repository: templates
      type: github
      name: Neskatin/AzureDevOps.Pipelines
      endpoint: my-github-connection # GitHub service connection
      ref: refs/tags/v1.0.0

stages:
  - stage: build
    jobs:
      - template: src/build/version.yml@templates
        parameters:
          rootDirectory: '.'

      - template: src/build/dotnet.yml@templates
        parameters:
          rootDirectory: '.'
          lint: true
          test: true
          testRunner: vstest
          publishTargets:
            - projects: 'src/MyApi/*.csproj'
              mode: standard
          version:
            core: $[ dependencies.job_calculate_version.outputs['version.VERSION_CORE'] ]
            semver: $[ dependencies.job_calculate_version.outputs['version.VERSION_SEMVER'] ]
            fullSemver: $[ dependencies.job_calculate_version.outputs['version.VERSION_FULLSEMVER'] ]
            sha: $[ dependencies.job_calculate_version.outputs['version.VERSION_SHA'] ]
            shortSha: $[ dependencies.job_calculate_version.outputs['version.VERSION_SHORTSHA'] ]
            assembly: $[ dependencies.job_calculate_version.outputs['version.VERSION_ASSEMBLY'] ]
          dependsOn:
            - job_calculate_version
```

## Build Templates

### `src/build/version.yml`

Calculates version values from the Azure DevOps run name by default. Set `versionSource: semver` to use GitVersion. The `version` step in `job_calculate_version` exposes:

- `VERSION_CORE`
- `VERSION_SEMVER`
- `VERSION_FULLSEMVER`
- `VERSION_SHA`
- `VERSION_SHORTSHA`
- `VERSION_ASSEMBLY`
- `VERSION_SEMVER_RELEASE`

Key parameters:

| Parameter       | Default          | Description                                            |
|-----------------|------------------|--------------------------------------------------------|
| `rootDirectory` | `.`              | Directory where versioning is evaluated.               |
| `versionSource` | `runName`        | `runName` or `semver`.                                 |
| `config`        | `GitVersion.yml` | GitVersion configuration file.                         |
| `dependsOn`     | `[]`             | Jobs this version job depends on.                      |
| `jobNameSuffix` | `''`             | Optional suffix for using the template more than once. |

### `src/build/dotnet.yml`

Builds .NET projects, optionally runs linting and tests, validates licenses, audits NuGet packages, and publishes artifacts.
The local tool manifest must include `nuget-license` when `lint: true` and `reportgenerator` when `test: true`. Build-only jobs with neither option enabled can run without a tool manifest, unless they need to restore a local `dotnet-ef` tool for an EF Core bundle.
When `version.core` is supplied, the build stamps `Version` with the package-safe core and `AssemblyVersion` and `FileVersion` with `version.assembly`. It stamps `AssemblyInformationalVersion` with `version.fullSemver`. PR builds without publish targets can omit the version object. Read the versions in code from a type in the assembly:

```csharp
using System.Reflection;

var assembly = typeof(MyType).Assembly;
var assemblyVersion = assembly.GetName().Version; // 1.2.3.0
var fullSemver = assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion; // 1.2.3-beta.1+42
```

On `main` and `master`, the template overwrites `NuGet.config` files so packages resolve only from `artifactsFeed`. Other branches retain their existing NuGet source configuration.

The template supports both classic VSTest execution and Microsoft Testing Platform (MTP) execution through the `testRunner` parameter. `vstest` is the default for backward compatibility. Use `mtp` for .NET 10 SDK projects that opt into MTP in `global.json`; MTP projects must reference the report and coverage extensions needed by the template, such as `Microsoft.Testing.Extensions.TrxReport` and `Microsoft.Testing.Extensions.CodeCoverage`, with package versions aligned to the same MTP major version used by the test framework.

Supported publish modes:

- `standard`
- `zip`
- `docker`
- `nuget`
- `efbundle`

Use `efbundle` to create EF Core migration bundles with `dotnet ef migrations bundle`. The build agent must have `dotnet ef` available, preferably through the repo's local tool manifest. Optional target keys include `startupProject`, `context`, `framework`, `runtime`, `selfContained`, `noBuild`, and `outputName`.
When uploaded, EF Core migration bundles use the artifact name `efbundle${jobNameSuffix}`.
Targets with the same mode share one artifact. Use distinct project output names and distinct EF bundle filenames to keep their outputs from overlapping.

```yaml
publishTargets:
  - projects: 'src/MyApi/*.csproj'
    mode: efbundle
    startupProject: 'src/MyApi/MyApi.csproj'
    context: 'AppDbContext'
    runtime: 'linux-x64'
    selfContained: true
```

`publishTargets` defaults to `[]`. For nightly audits or validation without packaging, set `publishTargets: []` (or omit it) and omit `version`. Restore, auditing, build, and enabled lint/test steps still run; no publish artifacts are created or uploaded. For PR validation that also exercises packaging, use the same targets and `version` wiring as CI, and set `publishArtifacts: false`. This runs version stamping, publish, pack, zip, and container creation for the configured targets; only Azure DevOps pipeline artifact uploads are disabled.

You can omit `version` when `publishArtifacts: false`. The template keeps project versions, and uses `$(Build.BuildId)` for zip, EF bundle, and Docker image names when no version is supplied.

Use `additionalDotnetVersions` to build, test, and pack multi-target libraries. The SDK from `global.json` still runs the build, so it must support the highest target framework. The additional SDKs provide the runtimes that tests need for the other target frameworks:

```yaml
# <TargetFrameworks>net8.0;net9.0;net10.0</TargetFrameworks>, global.json pins a .NET 10 SDK
additionalDotnetVersions: ['8.x', '9.x']
publishTargets:
  - projects: 'src/MyLib/*.csproj'
    mode: nuget
```

Use `preBuildArtifacts` when a build needs files produced by an earlier job or stage. Each item downloads a pipeline artifact and copies selected files before version stamping, restore, test, build, or publish steps run.

Key parameters:

| Parameter                  | Default                            | Description                                                                                                                                                        |
|----------------------------|------------------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `rootDirectory`            | `.`                                | Directory containing the .NET solution or projects.                                                                                                                |
| `additionalDotnetVersions` | `[]`                               | More .NET SDK versions to install next to the one from `global.json`, for example `['8.x', '9.x']`.                                                                |
| `artifactsFeed`            | current project/repository         | Optional override: `FeedName` for organization scope or `ProjectName/FeedName` for project scope.                                                                  |
| `lint`                     | `true`                             | Run formatting and license validation.                                                                                                                             |
| `test`                     | `true`                             | Run unit tests and publish test results.                                                                                                                           |
| `testRunner`               | `vstest`                           | Test platform: `vstest` or `mtp`.                                                                                                                                  |
| `nugetLockFile`            | `false`                            | Restore with `--locked-mode`.                                                                                                                                      |
| `nugetAudit`               | enabled, direct, non-failing, high | NuGet vulnerability audit settings.                                                                                                                                |
| `preBuildArtifacts`        | `[]`                               | Pipeline artifacts to download and copy before build steps. Supports `artifactName`, `sourcePath`, `targetPath`, `contents`, `cleanTargetFolder`, and `overWrite`. |
| `publishTargets`           | `[]`                               | List of project globs and publish modes. Empty skips packaging and artifact uploads, suitable for nightly audits.                                                   |
| `publishArtifacts`         | `true`                             | Upload created artifacts as pipeline artifacts.                                                                                                                    |
| `version`                  | empty object                       | Required when `publishTargets` is not empty and `publishArtifacts` is `true`; includes `assembly` for .NET.                                                         |
| `dependsOn`                | `[]`                               | Jobs this build job depends on.                                                                                                                                    |
| `jobNameSuffix`            | `''`                               | Optional suffix for the job name and artifacts.                                                                                                                    |

### `src/build/javascript.yml`

Builds JavaScript projects, installs dependencies with the configured package manager, optionally runs linting and tests, audits dependencies, stamps version files, and publishes artifacts.
On `main` and `master`, the template overwrites `.npmrc` files so packages resolve only from `artifactsFeed`. Other branches retain their existing NPM source configuration. A root `.npmrc` is authenticated with Azure Artifacts when present.

Supported package managers:

- `pnpm`
- `npm`
- `yarn`
- `bun`

The audit uses the package manager's own command: `pnpm audit`, `npm audit`, `yarn npm audit` (`yarn audit` for yarn 1), or `bun audit`. Versions without one (bun before 1.2.15, yarn 2.0 to 2.3) fall back to `npm audit` on the installed `node_modules`. If the audit cannot run, the step logs a warning, or fails when `audit.failBuild` is `true`.

Supported publish modes:

- `standard`
- `zip`
- `docker`
- `npm`

`publishTargets` defaults to `[]`. For nightly audits or validation without packaging, set `publishTargets: []` (or omit it) and omit `version`. Install, auditing, build, and enabled lint/test steps still run; no publish artifacts are created or uploaded. For PR validation that also exercises packaging, use the same targets and `version` wiring as CI, and set `publishArtifacts: false`. This runs version stamping, build, npm pack, zip, and Docker creation for the configured targets; only Azure DevOps pipeline artifact uploads are disabled.

Targets with the same mode share one artifact. Standard targets copy their contents into the root of `spa${jobNameSuffix}` in target order, so a later target replaces any file at the same relative path. Use distinct output directory basenames for ZIP targets, image names for Docker targets, and package names or versions for npm targets.

You can omit `version` when `publishArtifacts: false`. The template keeps package versions, and uses `$(Build.BuildId)` for zip and Docker image names when no version is supplied.

Use `preBuildArtifacts` when a build needs files produced by an earlier job or stage. Each item downloads a pipeline artifact and copies selected files before version stamping, dependency installation, test, build, or publish steps run.

Key parameters:

| Parameter           | Default                            | Description                                                                                                                                                        |
|---------------------|------------------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `rootDirectory`     | `.`                                | Directory containing `package.json`.                                                                                                                               |
| `artifactsFeed`     | current project/repository         | Optional override: `FeedName` for organization scope or `ProjectName/FeedName` for project scope.                                                                  |
| `packageManager`    | `pnpm`                             | Package manager to use unless `package.json` defines `packageManager`.                                                                                             |
| `lint`              | `true`                             | Run linting and license validation.                                                                                                                                |
| `test`              | `true`                             | Run unit tests and publish test results.                                                                                                                           |
| `audit`             | enabled, direct, non-failing, high | Vulnerability audit settings: `enabled`, `mode`, `failBuild`, and `level`.                                                                                         |
| `preBuildArtifacts` | `[]`                               | Pipeline artifacts to download and copy before build steps. Supports `artifactName`, `sourcePath`, `targetPath`, `contents`, `cleanTargetFolder`, and `overWrite`. |
| `publishTargets`    | `[]`                               | List of artifact publish targets. Empty skips packaging and artifact uploads, suitable for nightly audits.                                                         |
| `publishArtifacts`  | `true`                             | Upload created artifacts as pipeline artifacts.                                                                                                                    |
| `version`           | empty object                       | Required when `publishTargets` is not empty and `publishArtifacts` is `true`.                                                                                       |
| `dependsOn`         | `[]`                               | Jobs this build job depends on.                                                                                                                                    |
| `jobNameSuffix`     | `''`                               | Optional suffix for the job name and artifacts.                                                                                                                    |

### `src/build/renovate.yml`

Runs self-hosted Renovate for the current Azure DevOps repository. The template is intended for each project's own nightly pipeline, creates the Renovate bot/admin config at runtime, authenticates with `$(System.AccessToken)` by default, and expects repository-level Renovate rules in a file such as `renovate.json`.

Example scheduled consumer pipeline:

```yaml
schedules:
  - cron: '0 3 * * *'
    displayName: 'Daily Renovate run'
    branches:
      include:
        - main
    always: true

trigger: none
pr: none

resources:
  repositories:
    - repository: templates
      type: github
      name: Neskatin/AzureDevOps.Pipelines
      endpoint: my-github-connection # GitHub service connection
      ref: refs/tags/v1.0.0

stages:
  - stage: stage_renovate
    displayName: 'Renovate'
    jobs:
      - template: src/build/renovate.yml@templates
        parameters:
          nodeVersion: '22.x'
          packageManager: 'npm'
          renovateVersion: 'latest'
          configFileNames: 'renovate.json'
          onboarding: false
          requireConfig: 'required'
          logLevel: 'info'
          token: $(System.AccessToken)
          githubToken: $(RenovateGitHubToken)
```

The Azure DevOps pipeline must allow scripts to access the OAuth token. The build service identity needs repository permissions to read, create branches, contribute, and contribute to pull requests.

To retrieve GitHub-hosted release notes and changelogs, create a secret Azure DevOps pipeline variable named `RenovateGitHubToken` containing a GitHub.com personal access token and pass its reference through `githubToken` as shown above. The template maps it to Renovate's `RENOVATE_GITHUB_COM_TOKEN` environment variable. This token is separate from the Azure DevOps `token` parameter and is optional; omit `githubToken` if it is not needed. See [Renovate's self-hosted setup documentation](https://docs.renovatebot.com/getting-started/running/).

For `https://dev.azure.com/ORG/` endpoints, the template also uses the configured token to authenticate NuGet package lookups and lockfile restores against `https://pkgs.dev.azure.com/ORG/`. Keep feed URLs and package source mappings in the consumer repository's `NuGet.config`. The token's identity needs Feed Reader permission on private feeds, or Feed and Upstream Reader (Collaborator) when saving packages from upstream sources. Both organization-scoped and project-scoped feeds in that organization are covered.

Key parameters:

| Parameter         | Default                     | Description                                                                              |
|-------------------|-----------------------------|------------------------------------------------------------------------------------------|
| `nodeVersion`     | `22.x`                      | Node.js version used to run Renovate.                                                    |
| `packageManager`  | `npm`                       | Package manager used to execute Renovate unless `package.json` defines `packageManager`. |
| `renovateVersion` | `latest`                    | Renovate package version executed through the resolved package manager.                  |
| `configFileNames` | `renovate.json`             | Comma-separated repository-level Renovate config file names.                             |
| `onboarding`      | `false`                     | Create onboarding PRs when repository config is missing.                                 |
| `requireConfig`   | `required`                  | Renovate `requireConfig` behavior: `required`, `optional`, or `ignored`.                 |
| `logLevel`        | `info`                      | Renovate log level.                                                                      |
| `gitUserName`     | `Renovate Bot`              | Git user name used by Renovate commits.                                                  |
| `gitUserEmail`    | `renovate@noreply.local`    | Git user email used by Renovate commits.                                                 |
| `endpoint`        | `$(System.CollectionUri)`   | Azure DevOps organization/collection endpoint.                                           |
| `token`           | `$(System.AccessToken)`     | Azure DevOps token used by Renovate.                                                     |
| `githubToken`     | `''`                        | Optional GitHub.com token for release notes and changelogs; pass a secret variable reference. |
| `dependsOn`       | `[]`                        | Jobs this Renovate job depends on.                                                       |
| `jobNameSuffix`   | `''`                        | Optional suffix for the job name.                                                        |

## Publish Templates

### `src/publish/nuget-azure-artifacts.yml`

Downloads `.nupkg` and `.snupkg` artifacts from a previous job and publishes them to Azure Artifacts.

Key parameters:

| Parameter       | Default                    | Description                                                                                       |
|-----------------|----------------------------|---------------------------------------------------------------------------------------------------|
| `artifactName`  | `nuget-packages`           | Pipeline artifact containing NuGet packages.                                                      |
| `skipDuplicate` | `true`                     | Skip packages that already exist in the feed.                                                     |
| `feedName`      | current project/repository | Optional override: `FeedName` for organization scope or `ProjectName/FeedName` for project scope. |
| `dotnetVersion` | `8.x`                      | .NET SDK version used by the publish job.                                                         |
| `dependsOn`     | `[]`                       | Jobs this publish job depends on.                                                                 |
| `environment`   | `''`                       | Optional Azure DevOps environment; when set, this runs as a deployment job.                       |
| `jobNameSuffix` | `''`                       | Optional suffix for the job name.                                                                 |

### `src/publish/npm-azure-artifacts.yml`

Downloads NPM package tarballs and publishes them to an Azure Artifacts NPM feed.
With `packageManager: yarn`, the job reports the selected Yarn version and uses npm to upload the downloaded tarballs.

Key parameters:

| Parameter        | Default                    | Description                                                                                       |
|------------------|----------------------------|---------------------------------------------------------------------------------------------------|
| `artifactName`   | `npm-packages`             | Pipeline artifact containing NPM package tarballs.                                                |
| `artifactsFeed`  | current project/repository | Optional override: `FeedName` for organization scope or `ProjectName/FeedName` for project scope. |
| `packageManager` | `pnpm`                     | Package manager used for publishing.                                                              |
| `nodeVersion`    | `20.x`                     | Node.js version used by the publish job.                                                          |
| `dependsOn`      | `[]`                       | Jobs this publish job depends on.                                                                 |
| `environment`    | `''`                       | Optional Azure DevOps environment; when set, this runs as a deployment job.                       |
| `jobNameSuffix`  | `''`                       | Optional suffix for the job name.                                                                 |

### `src/publish/promot-azure-artifacts.yml`

Promotes existing NuGet or NPM package versions in Azure Artifacts to another feed view.

Example:

```yaml
- template: src/publish/promot-azure-artifacts.yml@templates
  parameters:
    viewName: 'Release'
    packages:
      - type: nuget
        name: 'My.Library'
        version: $(semverCore)
      - type: npm
        name: '@myorg/my-lib'
        version: $(semverCore)
```

Key parameters:

| Parameter       | Default                    | Description                                                                                       |
|-----------------|----------------------------|---------------------------------------------------------------------------------------------------|
| `feedName`      | current project/repository | Optional override: `FeedName` for organization scope or `ProjectName/FeedName` for project scope. |
| `viewName`      | `Release`                  | Target Azure Artifacts feed view.                                                                 |
| `packages`      | `[]`                       | Package versions to promote.                                                                      |
| `dependsOn`     | `[]`                       | Jobs this publish job depends on.                                                                 |
| `environment`   | `''`                       | Optional Azure DevOps environment; when set, this runs as a deployment job.                       |
| `jobNameSuffix` | `''`                       | Optional suffix for the job name.                                                                 |

### `src/publish/docker-registry.yml`

Downloads Docker image tar artifacts, loads them, retags them with semantic version metadata, and pushes them to a registry.

Key parameters:

| Parameter                   | Default      | Description                                                                 |
|-----------------------------|--------------|-----------------------------------------------------------------------------|
| `images`                    | `[]`         | Docker image artifacts to load and push.                                    |
| `registry`                  | `ghcr.io`    | Container registry URL.                                                     |
| `registryServiceConnection` | required     | Azure DevOps Docker registry service connection.                            |
| `version`                   | empty object | Version object used for Docker tags and labels.                             |
| `defaultBranch`             | `main`       | Branch that receives the `latest` tag.                                      |
| `dependsOn`                 | `[]`         | Jobs this publish job depends on.                                           |
| `environment`               | `''`         | Optional Azure DevOps environment; when set, this runs as a deployment job. |
| `jobNameSuffix`             | `''`         | Optional suffix for the job name.                                           |

## Deploy And Utility Templates

### `src/deploy/tag-repository.yml`

Creates and pushes one or more Git tags. Tags can be version-based or static custom tags.

Key parameters:

| Parameter       | Default                     | Description                                                                 |
|-----------------|-----------------------------|-----------------------------------------------------------------------------|
| `tags`          | version tag with `v` prefix | List of version-based or custom tags to create.                             |
| `version`       | empty object                | Version object used for version-based tags.                                 |
| `dependsOn`     | `[]`                        | Jobs this tag job depends on.                                               |
| `environment`   | `''`                        | Optional Azure DevOps environment; when set, this runs as a deployment job. |
| `jobNameSuffix` | `''`                        | Optional suffix for the job name.                                           |

### `src/deploy/run-version-check.yml`

Checks that a deployed application reports the expected version from an API endpoint or JSON file.

Key parameters:

| Parameter         | Default  | Description                                                                 |
|-------------------|----------|-----------------------------------------------------------------------------|
| `expectedVersion` | required | Version expected from the deployed application.                             |
| `versionUrl`      | required | API endpoint or JSON file URL to check.                                     |
| `mode`            | `api`    | Retrieval mode: `api` or `file`.                                            |
| `jqExpression`    | `''`     | Optional jq expression for extracting a version from JSON.                  |
| `retryCount`      | `3`      | Number of retry attempts before failing.                                    |
| `retryDelay`      | `10`     | Seconds to wait between retries.                                            |
| `dependsOn`       | `[]`     | Jobs this check job depends on.                                             |
| `environment`     | `''`     | Optional Azure DevOps environment; when set, this runs as a deployment job. |
| `jobNameSuffix`   | `''`     | Optional suffix for the job name.                                           |

### `src/deploy/run-dotnet.yml`

Downloads a published .NET console app artifact and runs it with configurable arguments.

Key parameters:

| Parameter       | Default  | Description                                                                 |
|-----------------|----------|-----------------------------------------------------------------------------|
| `artifactName`  | `dotnet` | Pipeline artifact containing the published console app.                     |
| `projectName`   | required | Project folder and DLL name inside the artifact.                            |
| `arguments`     | `''`     | Arguments passed to the console app.                                        |
| `dotnetVersion` | `8.x`    | .NET SDK version used by the run job.                                       |
| `dependsOn`     | `[]`     | Jobs this run job depends on.                                               |
| `environment`   | `''`     | Optional Azure DevOps environment; when set, this runs as a deployment job. |
| `jobNameSuffix` | `''`     | Optional suffix for the job name.                                           |

### `src/deploy/run-efbundle.yml`

Downloads a published EF Core migration bundle artifact and runs it against a database. The template passes the full connection string to the bundle unchanged, so provider-specific options for SQL Server, PostgreSQL, MySQL, identity-based authentication, passwords, certificates, pooling, timeouts, and other database settings stay in the connection string where they belong. Set `azureSubscription` only when the connection string needs Azure CLI credentials from an Azure service connection.

Examples:

```yaml
- template: src/deploy/run-efbundle.yml@templates
  parameters:
    artifactName: 'efbundle_ci'
    connectionString: $(DatabaseConnectionString)
    additionalArguments: '--verbose'
    jobNameSuffix: '_prod'
```

The template always reads the latest value from EF Core's standard `__EFMigrationsHistory.MigrationId` before running the bundle and exports it from the `migrationState` step as `efBundleCurrentMigration`. If the table has no rows, it exports `0`, which EF Core uses as the rollback target for removing all applied migrations. SQL Server is the default provider; set `databaseProvider` only for PostgreSQL or MySQL.

Use `targetMigration` to run the same template as a rollback job:

```yaml
- stage: stage_rollback_database_prod
  dependsOn:
    - stage_deploy_database_prod
    - stage_deploy_api_prod
  condition: failed('stage_deploy_api_prod')
  variables:
    rollbackMigration: $[ stageDependencies.stage_deploy_database_prod.job_run_efbundle_prod.outputs['migrationState.efBundleCurrentMigration'] ]
  jobs:
    - template: src/deploy/run-efbundle.yml@templates
      parameters:
        artifactName: 'efbundle_ci'
        connectionString: $(DatabaseConnectionString)
        targetMigration: $(rollbackMigration)
        additionalArguments: '--verbose'
        jobNameSuffix: '_rollback_prod'
```

```yaml
- template: src/deploy/run-efbundle.yml@templates
  parameters:
    artifactName: 'efbundle_ci'
    azureSubscription: 'my-service-connection'
    connectionString: 'Host=my-postgres.postgres.database.azure.com;Database=my_database;Username=my_user;SSL Mode=Require'
    jobNameSuffix: '_prod'
```

Key parameters:

| Parameter             | Default     | Description                                                                                                |
|-----------------------|-------------|------------------------------------------------------------------------------------------------------------|
| `artifactName`        | `efbundle`  | Pipeline artifact containing the EF Core migration bundle.                                                 |
| `bundlePath`          | `''`        | Bundle path inside the artifact; auto-detects when the artifact has one bundle.                            |
| `connectionString`    | required    | Full provider connection string passed to the bundle unchanged.                                            |
| `targetMigration`     | `''`        | Optional EF Core migration target. Leave empty for latest; set to a migration id/name or `0` for rollback. |
| `azureSubscription`   | `''`        | Optional Azure service connection; when set, runs the bundle inside AzureCLI@2.                            |
| `additionalArguments` | `''`        | Extra arguments passed to the EF Core migration bundle.                                                    |
| `databaseProvider`    | `sqlserver` | Provider used for migration capture. Only set this for non-SQL Server databases.                           |
| `dependsOn`           | `[]`        | Jobs this run job depends on.                                                                              |
| `environment`         | `''`        | Optional Azure DevOps environment; when set, this runs as a deployment job.                                |
| `jobNameSuffix`       | `''`        | Optional suffix for the job name.                                                                          |

### `src/deploy/run-javascript.yml`

Downloads a pipeline artifact, sets up Node.js and a package manager command runner, and runs JavaScript-based deploy, smoke-test, or verification commands from the downloaded artifact. No repository checkout is performed, and project dependencies are not installed automatically.

Example:

```yaml
- template: src/deploy/run-javascript.yml@templates
  parameters:
    artifactName: 'load-tests'
    rootDirectory: '.'
    nodeVersion: '20.x'
    packageManager: 'npm'
    commands:
      - 'npx k6 run smoke.js --env BASE_URL=$(appUrl)'
    jobNameSuffix: '_smoke'
```

Key parameters:

| Parameter        | Default      | Description                                                                 |
|------------------|--------------|-----------------------------------------------------------------------------|
| `artifactName`   | `javascript` | Pipeline artifact containing the JavaScript files or scripts.               |
| `rootDirectory`  | `.`          | Directory inside the downloaded artifact to run commands from.              |
| `nodeVersion`    | `20.x`       | Node.js version used by the run job.                                        |
| `packageManager` | `npm`        | Command runner to prepare: `npm`, `pnpm`, `yarn`, or `bun`.                 |
| `commands`       | `[]`         | Commands to run from the downloaded artifact directory.                     |
| `dependsOn`      | `[]`         | Jobs this run job depends on.                                               |
| `environment`    | `''`         | Optional Azure DevOps environment; when set, this runs as a deployment job. |
| `jobNameSuffix`  | `''`         | Optional suffix for the job name.                                           |

## Pipeline Versioning

`src/build/version.yml` defaults to Azure DevOps' `yyyyMMdd.revision` run name. It validates the run name once and emits package-safe and .NET assembly-safe versions plus the source SHA. Set `versionSource: semver` on this job to use GitVersion; both modes expose the same outputs, so consumers do not choose a mode. A custom top-level `name` must still use `yyyyMMdd.revision` in run-name mode.

For GitVersion, configure only the version job:

```yaml
- template: src/build/version.yml@templates
  parameters:
    versionSource: semver
    rootDirectory: '.'
    config: 'GitVersion.yml'
```

```yaml
stages:
  - stage: build
    jobs:
      - template: src/build/version.yml@templates

      - template: src/build/dotnet.yml@templates
        parameters:
          rootDirectory: '.'
          publishTargets:
            - projects: 'src/MyApi/*.csproj'
              mode: standard
          version:
            core: $[ dependencies.job_calculate_version.outputs['version.VERSION_CORE'] ]
            semver: $[ dependencies.job_calculate_version.outputs['version.VERSION_SEMVER'] ]
            fullSemver: $[ dependencies.job_calculate_version.outputs['version.VERSION_FULLSEMVER'] ]
            sha: $[ dependencies.job_calculate_version.outputs['version.VERSION_SHA'] ]
            shortSha: $[ dependencies.job_calculate_version.outputs['version.VERSION_SHORTSHA'] ]
            assembly: $[ dependencies.job_calculate_version.outputs['version.VERSION_ASSEMBLY'] ]
          dependsOn: [job_calculate_version]

# For JavaScript, use the same version object without `assembly`.
# For downstream stages, use stageDependencies instead of dependencies.
```

For run name `20260925.2`, `VERSION_CORE` is `20260925.2.0` (valid for NuGet and npm), `VERSION_SEMVER` and `VERSION_FULLSEMVER` are `20260925.2` (used for display, zip names, and Docker tags), and `VERSION_ASSEMBLY` is `2026.9.25.2`. With GitVersion, these values are its core, SemVer, FullSemVer, and core with a `.0` assembly component. Pass the five common values to Docker publishing or repository tagging; package promotion uses `VERSION_CORE`.

Build jobs always require non-empty `publishTargets` and validate the version fields when `publishArtifacts: true`. With `publishArtifacts: false`, `version` is optional; supplied values still stamp the build.

## Development

```bash
make restore   # install the lint tools
make format    # format the templates
make lint      # check the templates
make check     # run all checks before you open a pull request
```

You need Node.js 24 (run `nvm use`) and [pnpm](https://pnpm.io). `make lint` checks:

- formatting, with [oxfmt](https://oxc.rs/docs/guide/usage/formatter)
- YAML syntax, keys, task names, and task inputs, with Microsoft's Azure Pipelines schema
- parameters that are used but not declared, or declared but not used
- inline Bash scripts, with [ShellCheck](https://www.shellcheck.net), downloaded on the first run

`lint/service-schema.json` is a copy from
[azure-pipelines-vscode](https://github.com/microsoft/azure-pipelines-vscode/blob/main/service-schema.json).
Replace it with the current version if the linter rejects a new task or input.

Run `make help` to list all targets. The templates themselves only run in Azure DevOps, so test
changes there with a pipeline that references your branch.

## CI/CD

| Workflow                                       | Trigger                              | What it does                             |
|------------------------------------------------|--------------------------------------|------------------------------------------|
| [PR Validation](.github/workflows/pr.yml)      | Pull requests to `main`, manual      | Runs `make check`                        |
| [Deployment](.github/workflows/deployment.yml) | Push to `main` (except docs), manual | Version, tag `v<version>` and `latest`   |

Deployment uses the reusable workflows from
[Neskatin/Workflows](https://github.com/Neskatin/Workflows). Tagging runs in the GitHub
Environment `AzureDevOps.Pipelines`. Add protection rules there if releases need an approval.

## Releases

Versions are calculated by [GitVersion](https://gitversion.net) from git history and
`v`-prefixed tags. By default, each release increments the patch version. To bump a
different part, add one of these to a commit message (the
[pull request template](.github/pull_request_template.md) has a block for it):

```text
+semver: major
+semver: minor
+semver: patch
```

Run `make version` to see the version for the current commit (needs the
[.NET SDK](https://dotnet.microsoft.com/download), because GitVersion is a .NET tool).

## Dependency updates

[Renovate](https://docs.renovatebot.com) opens pull requests for outdated dependencies
once a month. Minor and patch updates are grouped, major updates get their own pull
request. Security updates ignore the schedule. Nothing is merged automatically.

This includes the Azure Pipelines tasks, Corepack, pnpm, and Yarn versions, and default Node.js and
.NET versions in `src/`, and ShellCheck in `lint/`. `customManagers` in `renovate.json5` finds these
versions; extend it when you add a version in a new place. Updates to the default Node.js or .NET
version affect consumers, so review them as possible breaking changes.

## AI coding agents

`AGENTS.md` contains the rules for security and pull requests.
`CLAUDE.md` and `GEMINI.md` reference it, so all agents follow the same rules.
Update `AGENTS.md` when your project's conventions change.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Record notable changes in
[CHANGELOG.md](CHANGELOG.md).

## License

This project is licensed under the [MIT License](LICENSE).
