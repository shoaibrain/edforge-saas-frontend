# People — Add staff (`/people/staff/new`)

One task page (`AddStaffPage`): Who is joining → What they do → How to reach
them → Sign-in (organization admin only), beside the ID card they make. One
button, which names the result. Same remote + active-school gating as the rest
of People.

## Load
- `GET /api/staff`, `GET /api/academics/sections` and `GET /api/schools/:id`
  (the card's colours). Leaving the email field reads
  `GET /api/staff/by-email` and `GET /api/users`.
- Saving fires ONE of:
  - `POST /api/staff/with-user` while the login is given (the default), or
  - `POST /api/staff` when it is left for later,
  - then `PATCH /api/academics/sections/:id` per class handed to a teacher.

## Cases
1. **A teacher without a login** (@smoke): name, job, subject, work email,
   Sign-in "Later"; the create carries them and the new profile opens.
2. **With the login**: the default; the page says the invite goes on save.

## Stable chrome
- `heading` "Add staff" (page header, desktop).
- Labels "Full name", "Joins on", "Subject", "Mobile", "Work email".
- Job and sign-in choices are radios.
- The commit button reads "Add <first name> as <job>".
