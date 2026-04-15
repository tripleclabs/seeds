# seeds

A small CLI for producing a **canonical set of seed customers** for the
platform and pushing them to any GraphQL endpoint.

Every seed customer has:

- A company name, email, and phone number.
- One primary contact (first name, last name, email, phone, job title).
- One default shipping address.

All generated emails use the `@example.com` domain (RFC 2606 reserved) so no
real inboxes are ever touched.

## Prerequisites

- [Bun](https://bun.sh) 1.1 or newer
- A GraphQL endpoint for the platform and a bearer token with permission to
  upsert customers, contacts, and addresses

## Install

```sh
cd seeds
bun install
```

## The two-step workflow

Seeding is split into two commands so that the generated data can be reviewed
and committed to source control before it's ever pushed to a server:

1. **`generate`** — creates fake customer data using Faker and writes it to
   `data/customers.yaml`. No network calls. Safe to run anytime.
2. **`seed`** — reads `data/customers.yaml` and pushes each entry to a
   GraphQL endpoint. Idempotent; safe to re-run.

This means the YAML file in `data/` is the **canonical source of truth**.
Commit it. Review it. Share it between environments.

## Step 1: Generate

```sh
bun run generate                 # generate 10 customers (default)
bun run generate --count 25      # target 25 customers
```

On the first run this creates `data/customers.yaml` with the requested number
of entries. On subsequent runs:

- If the file already has **at least** the target count, nothing changes.
- If it has fewer, new entries are appended until the target is reached.
  Existing entries are never re-rolled.

This "top-up to target count" behaviour means you can grow the canonical set
over time without churning entries already committed to git.

### Inspecting the output

`data/customers.yaml` is human-readable. Each entry looks like:

```yaml
- externalId: seed-customer-001
  name: O'Reilly - Anderson
  email: Joesph85@example.com
  phone: 798.399.2365 x5299
  contact:
    firstName: Ottilie
    lastName: Waters
    email: Ottilie_Waters27@example.com
    phone: 551.604.2711 x3325
    jobTitle: Dynamic Group Architect
  deliveryAddress:
    street1: 5480 The Maltings
    city: Pflugerville
    state: MA
    postalCode: 76335-2229
    country: US
```

`externalId` is the stable identifier used for idempotent upserts on the
server. Don't edit it by hand unless you know what you're doing.

### Committing the canonical set

Once you're happy with the generated customers, commit
`seeds/data/customers.yaml`. Everyone on the team — and every environment you
seed against — will then share the same deterministic set of test customers.

## Step 2: Seed

Seeding pushes the YAML to the platform's GraphQL endpoint. It needs two
environment variables:

| Variable       | Description                                |
|----------------|--------------------------------------------|
| `GRAPHQL_URL`  | The GraphQL endpoint to send mutations to  |
| `BEARER_TOKEN` | A token with permission to upsert data     |

```sh
GRAPHQL_URL=https://api.example.com/graphql \
BEARER_TOKEN=your-token-here \
bun run seed
```

For each entry in `data/customers.yaml` the command runs three mutations in
sequence: `upsertCustomer`, `upsertContact`, `upsertAddress`. You'll see one
log line per resource describing progress.

### Idempotency

Seeding is safe to re-run. Each customer has a stable `externalId`, so
re-running against the same endpoint updates the existing records in place
instead of creating duplicates. You can also seed the same YAML file against
multiple environments (dev, staging, a fresh demo tenant) and end up with the
same set of customers in each.

### Seeding a subset

```sh
bun run seed                            # seed everything in data/
```

(Resource filtering is available via `--resource <name>` but with only one
resource today this has no practical effect.)

## Troubleshooting

**`GRAPHQL_URL is not set` / `BEARER_TOKEN is not set`**
Export both variables or pass them inline on the command, as shown above.

**`401` or `403` responses during seed**
Your bearer token doesn't have the required permissions. You need write
access to customers, contacts, and addresses.

**Customers appear duplicated on the platform after seeding**
Check that the `externalId` on existing records matches the ones in the
YAML. If someone created these customers by hand without setting an
`externalId`, the seeder can't recognise them as the same record.

**I want to start over**
Delete `data/customers.yaml` and run `bun run generate` again. Note that any
customers already pushed to a server by a previous run will still be there —
the seeder never deletes.
