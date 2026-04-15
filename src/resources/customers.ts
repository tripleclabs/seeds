import { z } from "zod";
import { faker } from "@faker-js/faker";
import type { Resource } from "../registry.js";
import type { GqlClient } from "../client.js";
import { unwrap } from "../client.js";

const CustomerSchema = z.object({
  externalId: z.string(),
  name: z.string(),
  email: z.string(),
  phone: z.string(),
  contact: z.object({
    firstName: z.string(),
    lastName: z.string(),
    email: z.string(),
    phone: z.string(),
    jobTitle: z.string(),
  }),
  deliveryAddress: z.object({
    street1: z.string(),
    city: z.string(),
    state: z.string(),
    postalCode: z.string(),
    country: z.string(),
  }),
});

export type Customer = z.infer<typeof CustomerSchema>;

const EXTERNAL_ID_PREFIX = "seed-customer-";

function nextIndex(existing: Customer[]): number {
  let max = 0;
  for (const c of existing) {
    const m = c.externalId.match(/(\d+)$/);
    if (m) max = Math.max(max, parseInt(m[1]!, 10));
  }
  return max + 1;
}

function makeCustomer(index: number): Customer {
  const firstName = faker.person.firstName();
  const lastName = faker.person.lastName();
  return {
    externalId: `${EXTERNAL_ID_PREFIX}${String(index).padStart(3, "0")}`,
    name: faker.company.name(),
    email: faker.internet.email({ provider: "example.com" }),
    phone: faker.phone.number(),
    contact: {
      firstName,
      lastName,
      email: faker.internet.email({ firstName, lastName, provider: "example.com" }),
      phone: faker.phone.number(),
      jobTitle: faker.person.jobTitle(),
    },
    deliveryAddress: {
      street1: faker.location.streetAddress(),
      city: faker.location.city(),
      state: faker.location.state({ abbreviated: true }),
      postalCode: faker.location.zipCode(),
      country: "US",
    },
  };
}

function generate(existing: Customer[], target: number): Customer[] {
  if (existing.length >= target) return existing;
  const toAdd = target - existing.length;
  const start = nextIndex(existing);
  const created: Customer[] = [];
  for (let i = 0; i < toAdd; i++) created.push(makeCustomer(start + i));
  return [...existing, ...created].sort((a, b) => a.externalId.localeCompare(b.externalId));
}

const UPSERT_CUSTOMER = `mutation($input: UpsertCustomerInput!) {
  upsertCustomer(input: $input) { customer { id } errors { message } }
}`;

const UPSERT_CONTACT = `mutation($input: UpsertContactInput!) {
  upsertContact(input: $input) { contact { id } errors { message } }
}`;

const UPSERT_ADDRESS = `mutation($input: UpsertAddressInput!) {
  upsertAddress(input: $input) { address { id } errors { message } }
}`;

type Id = { id: string };

async function seed(entry: Customer, client: GqlClient): Promise<void> {
  const customerResp = await client.request<{
    upsertCustomer: { customer: Id | null; errors: Array<{ message: string }> | null };
  }>(UPSERT_CUSTOMER, {
    input: {
      name: entry.name,
      externalId: entry.externalId,
      email: entry.email,
      phone: entry.phone,
    },
  });
  const customer = unwrap<Id>(customerResp.upsertCustomer, "customer", "upsertCustomer");

  const contactResp = await client.request<{
    upsertContact: { contact: Id | null; errors: Array<{ message: string }> | null };
  }>(UPSERT_CONTACT, {
    input: {
      customerId: customer.id,
      firstName: entry.contact.firstName,
      lastName: entry.contact.lastName,
      email: entry.contact.email,
      phone: entry.contact.phone,
      jobTitle: entry.contact.jobTitle,
      isPrimary: true,
    },
  });
  unwrap<Id>(contactResp.upsertContact, "contact", "upsertContact");

  const addressResp = await client.request<{
    upsertAddress: { address: Id | null; errors: Array<{ message: string }> | null };
  }>(UPSERT_ADDRESS, {
    input: {
      customerId: customer.id,
      addressType: "shipping",
      street1: entry.deliveryAddress.street1,
      city: entry.deliveryAddress.city,
      state: entry.deliveryAddress.state,
      postalCode: entry.deliveryAddress.postalCode,
      country: entry.deliveryAddress.country,
      isDefault: true,
    },
  });
  unwrap<Id>(addressResp.upsertAddress, "address", "upsertAddress");
}

export const customerResource: Resource<Customer> = {
  name: "customers",
  file: "customers.yaml",
  schema: z.array(CustomerSchema),
  generate,
  seed,
};
