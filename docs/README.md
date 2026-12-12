# Budgy documentation index

This directory is reserved for **supporting** development documents as they
become necessary. Do not add empty placeholder guides or duplicate the
requirements in competing documents.

## Read these first

1. [Project README](../README.md) — project overview and quick start.
2. [BUDGY_REQUIREMENTS.md](../BUDGY_REQUIREMENTS.md) — **authoritative**
   product requirements, acceptance criteria, and proposed architecture.
3. [AGENTS.md](../AGENTS.md) — coding-agent and contributor workflow.
4. [CLAUDE.md](../CLAUDE.md) — Claude entrypoint that loads shared instructions.

## Existing focused guidance

- [Financial domain](../src/domain/README.md)
- [Validation](../src/validation/README.md)
- [Tests](../tests/README.md)
- [Backend callable API](BACKEND_API.md) — current backend operations and known integration gaps.
- [Financial data contract](DATA_CONTRACT.md) — foundation schema and accounting boundaries.
- [Tamagotchi integration plan](TAMAGOTCHI_PLAN.md) — future/post-MVP pet planning.
- [Add Transactions implementation](../ADD_TRANSACTIONS_IMPLEMENTATION.md) — current transaction-entry flow and runtime assumptions.

Future supporting guides such as development setup or architecture decisions can
live here **when they contain real content**.
Always defer to `BUDGY_REQUIREMENTS.md` if supporting documentation conflicts.
