import { loadYaml } from "../store.js";
import { createClient } from "../client.js";
import type { Resource } from "../registry.js";

export async function runSeed(resources: Resource<any>[]): Promise<void> {
  const client = createClient();
  for (const resource of resources) {
    const entries = loadYaml(resource.file, resource.schema);
    if (entries.length === 0) {
      console.log(`[${resource.name}] no entries in ${resource.file}, skipping`);
      continue;
    }
    console.log(`[${resource.name}] seeding ${entries.length} entries...`);
    for (const entry of entries) {
      await resource.seed(entry, client);
    }
    console.log(`[${resource.name}] done`);
  }
}
