# Domain — Financial Business Logic

This directory contains Budgys core financial calculations and business rules.

## Responsibilities

- Balance and unallocated-funds calculations
- Budget allocation and overspending calculations
- Savings goal progress and required savings pace
- Recurring budget periods and funding calculations
- Financial consistency and accounting rules

## Current and planned modules

- `BudgetCalculations.js` — budget periods and limit variance.
- `LedgerCalculations.js` — balanced journal events and account balances.
- `MoneyCalculations.js` — integer-cent validation, parsing, formatting, and sums.
- `RecurrenceCalculations.js` — calendar recurrence and bill dates.
- `SavingsCalculations.js` — deadline-based savings progress and pace.
- `SpendingCalculations.js` — transaction classification and spending summaries.

Additional modules may be added when a distinct calculation responsibility is
implemented. Do not create placeholders to match the requirements document.

## Development Guidelines

- Store and calculate monetary values using integer cents.
- Follow BUDGY_REQUIREMENTS.md as the authoritative specification.
- Keep domain calculations independent of React components and Firebase.
- Prefer pure functions that can be tested independently.
- Create modules only when their functionality is implemented.
