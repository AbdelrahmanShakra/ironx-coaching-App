# IRONX feature update package

This package contains the first implementation pass for the requested IRONX changes:

- Gender is collected during signup and saved on `profiles.gender`; Gym Model selects the matching male/female 3D avatar automatically.
- The Gym Model now has gender-specific silhouette/hair styling and elbow-pivoted curl motion instead of swinging the entire arm from the shoulder.
- Coach plan assignment uses a searchable local exercise catalogue and a searchable food catalogue (common foods plus Open Food Facts online results). The coach can add days/meals and configure sets, reps, rest, quantities, and nutrition values before assigning the plan.
- A coach/admin can generate a non-expiring, one-use `IXS-...` code. Redemption grants persistent full-app access and Personal Space access to the first account that redeems it. Only a SHA-256 hash is stored.
- Personal Space contains private notes, tasks with in-app due-date reminders, daily check-ins, and scheduled coach messages. Coach messages appear when their `visible_at` time is reached; the coach does not need to stay online.
- The AI Edge Function checks the special grant server-side as well as paid membership/trial access.

## Database migration

`supabase/migrations/202612200001_ironx_special_access_and_personal_space.sql` is additive and must be applied to the intended Supabase project before relying on gender persistence, special-code generation/redemption, or Personal Space. It has **not** been applied by this package. No live database schema was changed during this implementation pass.

## Verification

- `npm test`: 113/113 passing.
- TypeScript/TSX transpile syntax scan: 22 files, 0 syntax errors.
- Full `npm run typecheck` was not completed in this environment because dependency installation timed out and the extracted workspace did not have the full Expo type packages. Run it after `npm ci` in Termux.

## Build note

An EAS build already started before this package was prepared will contain the previous committed source. Apply this package to the Termux project and create a new commit/build to include these features.
