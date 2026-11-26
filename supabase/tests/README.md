# Database tests

`schema.test.sql` checks the security rules and constraints in `supabase/migrations`:

| Test | What it proves |
|---|---|
| T1 | Registering creates the profile and settings rows (name trimmed, empty company stored as null) |
| T2 | A BOM line that would make a product its own component (indirectly) is rejected |
| T3 | Units to start = ⌈required ÷ (1 − scrap rate)⌉ → 100 @ 10% = 112, 90 @ 10% = 100, 50 @ 0% = 50 |
| T4 | Batch counts must be consistent: produced ≤ started, second pass + scrapped ≤ defective |
| T5 | Weeks start on Monday; no negative costs; breaks + maintenance < shift time |
| T6 | A user cannot see or change another user's rows, or create rows in their name |
| T7 | A user cannot link to another user's product, even when they know its id |
| T8 | Anonymous visitors have no access to any table |
| T9 | Deleting your account removes you and all your data, and nothing of anyone else |
| T10 | Anonymous visitors cannot call account deletion |

Run against a throwaway local Postgres (never against the live project):

```bash
createdb lineplan_test
psql -d lineplan_test -f supabase/tests/auth-stub.sql
psql -d lineplan_test -f supabase/migrations/20261126000000_initial_schema.sql
psql -d lineplan_test -f supabase/migrations/20261127000000_eoq_cap_and_account_deletion.sql
psql -d lineplan_test -v ON_ERROR_STOP=1 -f supabase/tests/schema.test.sql
psql -d lineplan_test -v ON_ERROR_STOP=1 -f supabase/tests/account-deletion.test.sql
```

Every test prints `PASS`; any failure stops the run with an error.
