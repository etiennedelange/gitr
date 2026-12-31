---
okf_version: "0.3"
title: Gitr docs
description: Architecture, bug ledger, release process, decisions and plans for Gitr, the Windows Git client for many repositories.
---

# Gitr docs

## Reference

* [Architecture](architecture.md) - How the UI, the Tauri backend and the git crates work together: commands and events, write locking, refreshes, and running git safely.
* [Bug ledger](bug-ledger.md) - One row per bug fix, newest first: symptom, root cause, fix and the regression test that keeps it fixed.

## Process

* [Branches and releases](releasing.md) - How work lands on main, how a release is cut and built, and how the in-app updater and its signing key work.

## Decisions and plans

* [History](history.md) - Dated log of investigations, fixes and decisions too long for the bug ledger or a commit message.
* [Plan: Gitr on macOS](macos-plan.md) - What it would take to run, release and update Gitr on macOS; written 2026-10-11, with nothing started then.

## Outside this bundle

* [README](../README.md) - Features, installing, development, layout and keyboard shortcuts.
* [Product](../ui/PRODUCT.md) - Who Gitr is for, what it promises and its terminology.
* [Design](../ui/DESIGN.md) - The visual design system.
* [Changelog](../CHANGELOG.md) - User-visible changes per version.
* [Handoff: updater and Microsoft Store](../HANDOFF.md) - The updater work, done, and the shelved Store package plan.
* [Security policy](../SECURITY.md) - How to report a vulnerability.
