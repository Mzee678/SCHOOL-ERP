This is the React + TypeScript + Tailwind rebuild of the CodezAfrica front end. It talks to the same Supabase project as the current `index.html`, so no database change is needed.

## Run it

```
npm install
npm run dev        # http://localhost:5173
npm test           # unit and component tests
npm run build      # type check, then a production build in dist/
```

Settings live in `src/lib/config.ts`. To override them without editing code, copy `.env.example` to `.env`. The Supabase publishable key is meant to be public. Never put the service role key here.

## What is in this version

| Area | Status |
|---|---|
| Login, class code join, forced password change, dark and light mode, collapsible side panel | Done, tested |
| Learner: home, class page, courses and lessons, coding space with the tutor's rules, assignments with grades and feedback, quizzes, attendance | Done, tested |
| Tutor: classes and codes, settings, notes and file uploads, courses and lessons, assignments and grading, quizzes, attendance, learner projects | Done, tested |
| School administrator: overview, accounts (create, bulk, grades, password reset), classes, reports, parent requests | Done, tested |
| Platform admin: everything above plus schools and suspending accounts | Done, tested |
| Parent: link a child, then see progress, grades, attendance, badges and projects | Done, tested |
| Notification bell (new assignments, grades, absences, link decisions) | Done, tested |
| Timed CATs and timed assignments (server-enforced clock, attempts, tutor retries) | Done, tested |
| Hand-ins by file (Scratch .sb3, Arduino .ino, Java .java, zip, PDF) or link (Tinkercad, Scratch share) | Done, tested |
| Course types: HTML, CSS, JavaScript, Java, Python, Scratch, Arduino | Done |
| Coding spaces per class: Web space with a real code editor, plus Java, Python, C++ and any language (embedded), Scratch, TurboWarp, Wokwi and Tinkercad (own tab) | Done, tested |
| Preview of handed-in Scratch, TurboWarp and OneCompiler links | Done, tested |

Not built yet: our own runner for Java, Scratch or Arduino (for now these use outside tools, and learners hand in a file or link), auto-checked coding challenges, timetables, editing a quiz after it is saved, an admin activity log, and automated backups.

The database needs these files run in Supabase, in order: `001`, `003`, `004`, `005`, `006`, `007`, `008` and `009`. The file `009_class_tools.sql` adds the per-class choice of coding spaces. The file `008_timers_and_submissions.sql` adds timed CATs and assignments, file and link hand-ins, and the Java and Arduino course types. Run it before using this version. The file `007_parents_attendance_notifications.sql` adds the parent, attendance and notification features.

## How it is organised

```
src/lib/        plain logic with unit tests (usernames, class codes, passwords, progress)
src/hooks/      useTheme, useAsync
src/auth/       AuthProvider: session, profile, sign in and out
src/components/ Shell (side panel), Icon
src/pages/      one file per screen
```

Security does not depend on this code. Row level security in Supabase decides what each person can see and change.

## Deploy

The workflow in `.github/workflows/deploy.yml` runs the tests, builds, and publishes to GitHub Pages. In the repository, set Settings, Pages, Source to GitHub Actions. Use a separate repository (or branch) for this version until it replaces the current site, so the live site keeps working meanwhile.

## Outside coding tools

Java, Python, C++ and the any-language option are shown inside the page using OneCompiler's embeddable editor. Scratch, TurboWarp, Wokwi and Tinkercad cannot be framed by other websites, so they open in their own tab. Everything the system puts in a frame is on a fixed list in `src/lib/tools.ts`, and every frame runs in a sandbox. These are other companies' services: check their terms and privacy policies before using them with children, and tell learners not to type personal details into them.
