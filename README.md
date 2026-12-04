# Landlord repair backend

API for a self-managing landlord to keep a repair inbox and a monthly rent-status ledger. It records what the landlord already does in chat and a notebook. It does not collect money, issue tax documents, or run a lease workflow.

Amounts are whole rupees. The current month follows the Asia/Kolkata calendar. A repair status is only **Open**, **In progress**, or **Closed**.

## Run

Copy `.env.example` to `.env`, start MongoDB (`docker compose up -d`), then:

```bash
npm install
npm run start:dev
```

Tests use an in-memory MongoDB and do not need that database:

```bash
npm test
```

The process listens on `0.0.0.0`. `GET /health` needs no login and returns `{ "status": "ok" }`.

## Landlord

`POST /auth/register` creates an account with name, phone, email, and password. `POST /auth/login` opens the book with `{ "name", "phone" }` and creates that landlord the first time. The same path still accepts `{ "email", "password" }` for an account that registered with an email. Both return a bearer token. Send `Authorization: Bearer <token>` on every route below.

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/units` | Add a unit. Occupied units include the current tenancy. Vacant units do not. |
| `GET` | `/units` | List units. |
| `GET` | `/units/:id` | Unit record: tenancy, repairs (photo, notes, status history), and rent lines. |
| `PATCH` | `/units/:id` | Change the label or mark the unit vacant. Vacating ends the tenancy and its link. |
| `PUT` | `/units/:id/tenancy` | Set the tenant name, phone, monthly rent, due day, and optional lease end date. |
| `GET` | `/units/:id/tenant-link` | Copy the tenant path. The API does not send it. |
| `POST` | `/units/:unitId/repairs` | Open a repair with one photo. Status starts at Open. |
| `GET` | `/repairs?openWork=true` | Repairs still Open or In progress. |
| `PATCH` | `/repairs/:id/status` | Set Open, In progress, or Closed. Stores who changed it and when. An optional photo on Close is the finished-work photo. |
| `POST` | `/repairs/:id/notes` | Add a note and an optional follow-up photo. |
| `GET` | `/rent?unpaid=true` | This month's rent lines. `year` and `month` select another calendar month. |
| `POST` | `/units/:unitId/rent/:year/:month/receipts` | Add what arrived: amount, date, a method the landlord types, and an optional reference. |

The due day defaults to the 1st. It does not change the rent period: each line is one calendar month, from the 1st through the last day. Further receipts in that month add to the same line. The unit stays unpaid while received is below due. An amount above due is kept on that line and is not carried forward.

A photo is metadata (`fileName`, `contentType`, `byteSize`). This version does not store image bytes.

## Tenant link

`GET /tenant/:token` needs no account and no app. The token is the tenancy's link. It returns that unit's repairs only. It does not return rent lines, and it cannot change status or record money.

`POST /tenant/:token/repairs` creates a repair with one opening photo. `POST /tenant/:token/repairs/:id/notes` adds a follow-up.

## Left out on purpose

No payment collection, UPI intent, gateway, bank connection, payout, or matching a bank credit. A method such as `UPI` or `bank` is text. No tax invoice, GST, TDS, or government filing. A lease end date is only a date. No late fee, deposit ledger, vendor assignment, staff login, message campaign, or accounting export.
