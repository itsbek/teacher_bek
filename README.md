# Teacher Bek

The website of Teacher Bek, who teaches English to children and teens aged 5–17 in Phú Nhuận, Ho Chi Minh City. The home page tells one story: a student's English notebook, from age 5 to 17. English and Vietnamese.

Live: https://teacherbek.com

## Stack

Next.js 15 (App Router), React 19, TypeScript, next-intl, plain CSS and a small vanilla animation runtime in `lib/notebook/`. Leads go to a Google Sheet and Telegram.

## Run it

```bash
npm install
cp .env.local.example .env.local   # then fill it in: docs/setup/leads-setup.md
npm run dev                        # http://localhost:3000
```

## Check it

```bash
npm run lint && npm run type-check && npm run build
npm run start                      # then, in a second terminal:
npm run qa:mobile                  # phones, tablets and desktop, in both languages
```

GitHub runs the same checks on every pull request.

## Where things are

| Path | What |
|---|---|
| `CLAUDE.md` | How the code works, and the rules for changing it |
| `UIUXaudit.md` | Task tracker with measured results |
| `docs/setup/` | Leads, Google Sheet and launch checklist |
| `docs/telegram/` | The Telegram bot |
| `docs/v4/` | Brand, plan and the original prototype |
| `docs/phase-1/` | Owner kits: consent form, shoot plan, testimonials |

Private and proprietary. Font licences are in `public/fonts/`.
