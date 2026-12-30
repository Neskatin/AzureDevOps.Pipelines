# Change Log - AzureDevOps.Pipelines

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](http://keepachangelog.com/)
and this project adheres to [Semantic Versioning](http://semver.org/).

## [Unreleased]

### Added

- Azure DevOps templates for versioning, .NET and JavaScript builds, Renovate, package and Docker publishing,
  package promotion, repository tagging, and deployment, migrated from the previous Azure DevOps repository.
- `make format` and `make lint` for formatting and checking the templates.

### Changed

- Templates are referenced with `type: github` and a GitHub service connection.
- The default `gitUserEmail` in `src/build/renovate.yml` is `renovate@noreply.local`.
