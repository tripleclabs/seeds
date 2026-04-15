import type { ZodType } from "zod";
import type { GqlClient } from "./client.js";
import { customerResource } from "./resources/customers.js";

export interface Resource<T> {
  name: string;
  file: string;
  schema: ZodType<T[]>;
  generate(existing: T[], targetCount: number): T[];
  seed(entry: T, client: GqlClient): Promise<void>;
}

export const resources: Resource<any>[] = [customerResource];

export function findResource(name: string): Resource<any> | undefined {
  return resources.find((r) => r.name === name);
}
