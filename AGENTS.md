# AGENTS.md

## Repository

Reusable Azure DevOps pipeline templates in `src/`.
`README.md` documents all templates, parameters, and outputs.

## Template Rules

- Start each template with the header comment: purpose, supported agents, features, parameters, usage example.
- Put a comment above every parameter and a section comment above every step. Provide defaults where possible.
- Use Bash only, no PowerShell. Templates must run on Microsoft-hosted and self-hosted Linux agents.
- Start Bash blocks with `set -e` or `set -euo pipefail`.
- When you change parameters, output variables, artifact names, or required consumer files, update `README.md` too.
- Check exact job and artifact names before wiring dependent stages.
- Run `make format` and `make lint` after changing a template. Fix findings instead of disabling checks.
- Full template validation only happens in Azure DevOps.

## Security Guidelines

* Never commit secrets, tokens, certificates, or connection strings.
* Use configuration providers, environment variables, or secret stores.
* Validate external input.
* Avoid logging sensitive data.

## Pull Request Template

- When I ask for a PR Template, use the template in `.github/pull_request_template.md`
- Look at `GitVersion.yml` if it exists, for the Version bump commit message
- Keep yourself as short as possible
- Remove unnecessary parts and do not add unnecessary details
- Do NOT remove the checkbox list items which are not checked
- Do NOT run the tests to generate the template, if I have tests which cover it then I run it before I asked to generate it
- Print me the template as Markdown so I can copy it into my PR

## Pull Request Expectations

Before completing work:

```bash
make check
```

Summarize what changed, what was tested, and any risks or follow-up work.
