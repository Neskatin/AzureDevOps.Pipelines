# Change Log - AzureDevOps.Pipelines

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](http://keepachangelog.com/)
and this project adheres to [Semantic Versioning](http://semver.org/).

## [Unreleased]

### Added

- Azure DevOps templates for versioning, .NET and JavaScript builds, Renovate, package and Docker publishing,
  package promotion, repository tagging, and deployment, migrated from the previous Azure DevOps repository.
- `make format` and `make lint` for formatting and checking the templates.
- `additionalDotnetVersions` in `src/build/dotnet.yml` installs more .NET SDKs for multi-target libraries.

### Changed

- Templates are referenced with `type: github` and a GitHub service connection.
- VSTest runs in `src/build/dotnet.yml` write one TRX file per test project and target framework.
- The default `gitUserEmail` in `src/build/renovate.yml` is `renovate@noreply.local`.
