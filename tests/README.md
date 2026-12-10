# Tests — Automated Verification

This directory contains automated tests for Budgys financial logic,
data services, and application behavior.

## Testing Priorities

1. Financial balance consistency
2. Income and expense calculations
3. Budget allocation and overspending
4. Savings goal calculations and deadlines
5. Recurring budget funding and period resets
6. Data validation and error handling
7. Firebase service behavior

## Current test coverage

The repository currently contains domain, persistence, backend-service,
recurrence, correction, integration, and Firestore security tests. Test files
use `.test.js`, `.test.cjs`, and `.test.mjs` according to the module/runtime
boundary. Run the relevant test file or suite after each change; keep this
document descriptive rather than treating the list below as an exhaustive
inventory.

Backend tests can be run from `functions/` with:

```bash
npm test
```
- BalanceCalculations.test.js
- BudgetCalculations.test.js
- SavingsCalculations.test.js
- GoalsRequirements.test.js
- GoalsPersistenceRequirements.test.cjs
- AllocationCalculations.test.js
- TransactionService.test.js

## Development Guidelines

- Follow the acceptance criteria in BUDGY_REQUIREMENTS.md.
- Test monetary calculations using integer cents.
- Include edge cases and invalid inputs.
- Keep unit tests independent of production Firebase.
- Add or update tests alongside the functionality being implemented. Keep
  financial calculations independent of Firebase where possible, and use the
  emulator for persistence, callable-function, and security-rule behavior.
