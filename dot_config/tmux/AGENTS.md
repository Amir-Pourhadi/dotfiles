# tmux Configuration Guidelines

## Scope

This directory contains the chezmoi source for the tmux configuration.

Read `PROJECT.md` before making changes.

## Principles

- Keep the configuration minimal and maintainable.
- Preserve existing behavior unless a change is explicitly discussed.
- Avoid unnecessary plugins and abstractions.
- Do not introduce automatic session-management plugins; a declarative,
  idempotent layout script restored at login is allowed.
- Keep plugin installations outside the repository.

## Window Management

- Window names must remain manually controlled.
- Keep both `allow-rename` and `automatic-rename` disabled.
- Window icons are declared in `sessions.conf` and stored as a per-window `@icon`.
- Unknown or ad-hoc windows use the oct-terminal glyph as a fallback.
- `Prefix+c` creates a window named `shell`; declared window names are preserved.

## Scripts

- Use clear variable names and meaningful comments.
- Quote shell expansions appropriately.
- Handle missing `@icon` values and unavailable Git repositories gracefully.
- Preserve executable permissions through chezmoi's `executable_` prefix.
- Avoid unnecessary dependencies.

## Session Layout

- `sessions.conf` declares sessions and windows; only window names are mandatory.
- The layout script only creates what is missing and never deletes anything.
- Missing directories fall back to HOME with a warning instead of aborting.

## Theme

- Use Catppuccin Mocha.
- Preserve rounded window indicators.
- Keep the directory module as the only active status module.
- Preserve the transparent status background and Catppuccin's two-tone window tabs.

## Changes & Validation

Before editing:

1. Inspect the existing configuration and scripts.
2. Check plugin compatibility before using plugin options.
3. Explain meaningful architectural changes.

Before committing:

1. Validate tmux configuration syntax.
2. Run shell syntax checks.
3. Test custom scripts.
4. Inspect the staged diff.
5. Review root README.md and TODO.md.
6. Review shared and project-specific documentation.
7. Ask for approval before committing.

Follow the deployment safety policy in the root `AGENTS.md`. Project validation does not authorize deployment.
