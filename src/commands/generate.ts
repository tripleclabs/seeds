import { loadYaml, saveYaml } from "../store.js";
import type { Resource } from "../registry.js";

export function runGenerate(resources: Resource<any>[], count: number): void {
  for (const resource of resources) {
    const existing = loadYaml(resource.file, resource.schema);
    const next = resource.generate(existing, count);
    if (next === existing || next.length === existing.length) {
      console.log(`[${resource.name}] no change (have ${existing.length}, target ${count})`);
    } else {
      saveYaml(resource.file, next);
      console.log(`[${resource.name}] wrote ${next.length} entries (was ${existing.length})`);
    }
  }
}
