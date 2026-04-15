import { GraphQLClient } from "graphql-request";

export interface GqlClient {
  request<T>(query: string, variables?: Record<string, unknown>): Promise<T>;
}

export function createClient(): GqlClient {
  const url = process.env.GRAPHQL_URL;
  const token = process.env.BEARER_TOKEN;
  if (!url) throw new Error("GRAPHQL_URL is not set");
  if (!token) throw new Error("BEARER_TOKEN is not set");

  const client = new GraphQLClient(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  return {
    request: (query, variables) => client.request(query, variables),
  };
}

export function unwrap<T>(
  payload: { errors?: Array<{ message: string }> | null } & Record<string, unknown>,
  entityKey: string,
  mutationName: string,
): T {
  if (payload.errors?.length) {
    throw new Error(`${mutationName}: ${payload.errors.map((e) => e.message).join(", ")}`);
  }
  const entity = payload[entityKey];
  if (!entity) {
    throw new Error(`${mutationName}: no ${entityKey} returned and no errors`);
  }
  return entity as T;
}
