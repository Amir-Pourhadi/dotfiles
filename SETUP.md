# Initial Setup

This document covers cloning this repository and performing its first chezmoi deployment. It is not an operating-system installation guide.

## Prerequisites

- Fedora Linux with the required desktop and application packages installed.
- Git.
- chezmoi.

## Clone the Repository

### 1. Clone the repository into the configured source directory:

```bash
git clone https://github.com/Amir-Pourhadi/dotfiles.git ~/dotfiles
```

Ensure `~/.config/chezmoi/chezmoi.toml` configures `~/dotfiles` as chezmoi's `sourceDir`.

### 2. Verify the configured source directory:

```bash
chezmoi source-path
```

Confirm that the output resolves to `~/dotfiles` before proceeding.

## Review Before the First Deployment

Inspect the changes that chezmoi would make to the home directory:

```bash
chezmoi diff
```

Resolve conflicts and protect any existing files that must be preserved before proceeding.

## First Deployment

After reviewing the diff and confirming that the target changes are expected, perform the initial deployment:

```bash
chezmoi apply
```

This applies the repository's managed configuration to the home directory. Do not use `--force` to bypass conflicts without understanding their cause.

## Verify

Check the resulting chezmoi state:

```bash
chezmoi status
```

Then validate the relevant applications and services using the instructions in their project-specific documentation.

## After Setup

This first-deployment procedure is not the routine maintenance workflow. For later changes:

1. Inspect the source and target files.
2. Review `chezmoi diff`.
3. Validate the affected configuration.
4. Obtain explicit approval before running `chezmoi apply`.

The root `AGENTS.md` defines the repository-wide deployment safety policy.
