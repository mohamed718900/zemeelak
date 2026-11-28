# Zemeelak (زميلك)

AI employees for growing businesses in the Gulf and Egypt. Multi-tenant SaaS built with Next.js, Supabase and Claude.

This is development stage 1. What works today:

| Area | Status |
| --- | --- |
| Public website in Arabic (RTL) and English, light and dark mode | Done |
| Sign-up (creates a workspace, owner account and 14-day trial) and sign-in | Done (needs Supabase) |
| Database schema for all modules, with row level security | Done, tested |
| AI customer service: website chat widget, knowledge-base answers, escalation, lead capture | Done, tested |
| Live inbox: search, filters, manual replies, assignment, resolve and reopen | Done, tested |
| Overview dashboard with real counts, activity log and honest channel status | Done |
| Knowledge-base upload screen, agent settings editor | Stage 2 |
| WhatsApp, Instagram and email channels | Stage 2 (shown as "Not connected" until then) |
| Accountant, Sales, HR, Receptionist, Procurement, Inventory, Marketing | Stage 3 |
| AI Business Manager | Stage 4 |
| Super-admin console, plans and payments | Stage 5 |

Modules that aren't built yet appear in the sidebar and open a page that says so. Nothing pretends to work.

## Try it in 2 minutes (demo mode)

```bash
npm install
npm run demo          # works on Mac and Windows
```

Open http://localhost:3000. Go to "Watch it answer a customer" and chat with the sample coffee shop, then sign in with the demo owner account to see the conversation in the inbox. Demo mode keeps data in memory and uses a built-in test model that only quotes the sample documents. Add `ANTHROPIC_API_KEY` to get real Claude replies in demo mode.

There are two demo businesses so you can check that one never sees the other's data.

## Production setup

1. Create a Supabase project. In the SQL editor, run `supabase/migrations/0001_core.sql`, then `0002_functions.sql` (or use `supabase db push` with the Supabase CLI).
2. In Supabase Auth, enable email sign-up. Email confirmation can stay on: the workspace is created on first sign-in.
3. Copy `.env.example` to `.env.local` and fill in the Supabase URL, anon key, service role key and `ANTHROPIC_API_KEY`.
4. `npm run build && npm start`, or deploy to Vercel and add the same environment variables there.
5. To make yourself platform owner, insert your user id into `platform_admins`.

If the Supabase keys are missing and `DEMO_MODE` is not `true`, the app shows a setup notice instead of running on sample data.

## Installing the chat widget on a client's website

Each business finds its snippet under Customer Service:

```html
<script src="https://YOUR-DOMAIN/widget.js" data-workspace="ws_..." data-lang="ar" async></script>
```

## How it's built

- `src/lib/cs/engine.ts` handles every customer message: validates it, saves it, checks escalation rules, searches the business's approved knowledge, asks the model to answer only from those snippets, and hands over to a person when the model can't answer, the AI is down, or the customer asks.
- `src/lib/ai/` is the provider layer. The app only talks to the `LLMProvider` interface, so another vendor can be added without touching the rest. API keys stay on the server.
- `src/lib/data/` has one repository interface with two implementations: Supabase (production) and in-memory (demo and tests). Every call takes the organisation id explicitly.
- Tenant isolation is enforced twice: in code, and with Postgres row level security (`supabase/migrations`). Role permissions live in the database and can be overridden per organisation.
- Financial and sensitive actions are written to an append-only `audit_logs` table that users can read but not write.

## Tests

```bash
npm test              # unit, acceptance and row level security tests (34)
npm run build && DEMO_MODE=true npx next start -p 3100
npm run test:e2e      # 29 HTTP checks against the running server
```

The row level security tests run the real migrations in an embedded Postgres (PGlite) and check that one business can't read or change another's data, that roles are respected, and that users can't write the audit log.

## Known limits of stage 1

- The rate limiter is in memory. On serverless or multi-instance hosting, back it with Redis (for example Upstash). See `src/lib/security/rate-limit.ts`.
- Knowledge search uses Postgres full-text search with Arabic letter normalisation. A `vector(1024)` column is ready for embeddings once an embeddings provider is chosen.
- The inbox refreshes every 4 seconds. Supabase Realtime can replace polling later.
- Activity log entries are written in English.
- Plan prices are placeholders (`[PRICE]`) until you set them.
