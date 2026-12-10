# Budgy financial data contract — foundation proposal

**Status:** Foundation contract implemented across shared/domain calculations and
Cloud Functions, with migration and production-readiness work still outstanding.
Review schema changes with the team before enabling or changing production writes.
The requirements document remains authoritative.

## Ownership and collections

New financial data belongs in authenticated per-user paths. Never use a UID passed from an untrusted screen as authorization.

```text
users/{uid}                             # profile and onboarding
users/{uid}/journal/{eventId}            # immutable financial event
users/{uid}/operations/{requestId}       # unique receipt, atomic with journal
users/{uid}/transactions/{transactionId} # query-friendly history
users/{uid}/categories/{categoryId}
users/{uid}/budgetRules/{budgetRuleId}
users/{uid}/budgetPeriods/{periodId}
users/{uid}/savingsGoals/{goalId}
users/{uid}/billRules/{billRuleId}
users/{uid}/billOccurrences/{occurrenceId}
users/{uid}/fundingRules/{fundingRuleId}
users/{uid}/summaries/{summaryId}        # optional, derived from journal
```

The repository currently contains both legacy/client-facing top-level paths and
the newer authenticated-user subtree used by the trusted backend. These paths
are not interchangeable. **Do not silently repoint them**: inventory existing
data, define a migration or compatibility adapter, and preserve historical
entries and IDs as appropriate.

## Money and events

- Monetary fields are **signed safe-integer cents**, USD for MVP. Positive magnitude fields (such as `amountCents`) reject negative numbers; postings can be negative.
- `effectiveDate` is `YYYY-MM-DD` in the user's configured time zone; `createdAt` is a Firestore server timestamp.
- Each event carries stable `eventId`, `requestId`, `eventType`, `schemaVersion: 1`, `amountCents`, `effectiveDate`, optional related IDs, and balanced `postings`.
- Allowed internal posting keys: `unallocated`, `budget:{id}`, `bill:{id}`, `goal:{id}`. The `external` account balances money entering/leaving tracked funds.
- Posting sums must equal **zero including external**. `trackedTotalCents` equals the sum of *internal* account balances: unallocated + budget + bill + goal reserves.
- Event types include `opening_balance`, `income`, `expense`, `allocate`, `release`, `transfer`, `adjustment`, and `reversal`. Shared calculations and backend services implement the accounting foundation plus correction and recurrence workflows; frontend integration and migration remain follow-up work.
- `budgetLimitCents - spentCents` is **variance**, not the funded reserve. The journal's reserve is separate from the budget limit. The initial domain module models reserve movement, **not** a complete budget-period variance engine.
- A budget expense exhausts its reserve then consumes unallocated funds (which may go negative). Goal/bill purchases require explicit adequate reserves in the initial module; changes to this policy require team review.

### Example journal record

```json
{
  "schemaVersion": 1,
  "eventType": "allocate",
  "amountCents": 2000,
  "effectiveDate": "2026-11-06",
  "requestId": "stable-client-generated-id",
  "postings": [
    { "accountKey": "unallocated", "deltaCents": -2000 },
    { "accountKey": "goal:emergency_fund", "deltaCents": 2000 }
  ]
}
```

This is illustrative; real records also need the event's stable ID, ownership context, server timestamp, and relevant entity IDs.

## Trusted write boundary

Pure JavaScript functions validate shape and perform deterministic calculations; **they are not an authorization mechanism**. Before live persistence:

1. Firebase Auth registration/login/logout derives UID from the authenticated session and fails closed without one; keep this boundary consistent across client and backend paths.
2. Financial commands use trusted Cloud Functions for invariant enforcement, while narrowly constrained client writes remain for selected metadata/compatibility paths. Firestore rules alone cannot generally establish arbitrary balanced journal posting correctness.
3. Cloud Functions use `runTransaction` to atomically read authoritative state, verify ownership, validate command/preconditions, create journal entries and `operations/{requestId}` receipts, and update allowed summaries. A repeated identical request returns its recorded result; conflicting reuses fail.
4. Continue deploying and emulator-testing Firestore rules. Deny cross-user read/write and reject untrusted arbitrary journal/posting writes.
5. Confirm migration policy for existing top-level data; do not execute the repository's current `npm run seed` against production.
6. Test offline failures, concurrent funds allocation, race conditions, and exactly-once behavior before claiming financial persistence complete.

## Scope of this foundation

- Pure, testable cents and journal modules under `src/domain/` and `functions/shared/`.
- Native Node test runner and emulator coverage for accounting, persistence, and security examples.
- This shared contract for implementation teams.
- This contract does not by itself claim complete frontend integration,
  production deployment, authentication migration, or MVP completion. Those
  remain separate integration and release milestones.
