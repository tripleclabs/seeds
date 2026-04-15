import { resources, findResource, type Resource } from "./registry.js";
import { runGenerate } from "./commands/generate.js";
import { runSeed } from "./commands/seed.js";

interface ParsedArgs {
  command: string;
  count: number;
  resource?: string;
}

function parseArgs(argv: string[]): ParsedArgs {
  const [command, ...rest] = argv;
  if (!command) throw new Error("usage: cli.ts <generate|seed> [--count N] [--resource NAME]");

  let count = 10;
  let resource: string | undefined;
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i]!;
    if (arg === "--count") {
      const v = rest[++i];
      if (!v) throw new Error("--count requires a value");
      count = parseInt(v, 10);
      if (Number.isNaN(count) || count < 0) throw new Error(`--count must be a non-negative integer, got ${v}`);
    } else if (arg === "--resource") {
      resource = rest[++i];
      if (!resource) throw new Error("--resource requires a value");
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }
  return { command, count, resource };
}

function selectResources(name?: string): Resource<any>[] {
  if (!name) return resources;
  const r = findResource(name);
  if (!r) throw new Error(`unknown resource: ${name} (known: ${resources.map((x) => x.name).join(", ")})`);
  return [r];
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const selected = selectResources(args.resource);

  switch (args.command) {
    case "generate":
      runGenerate(selected, args.count);
      break;
    case "seed":
      await runSeed(selected);
      break;
    default:
      throw new Error(`unknown command: ${args.command}`);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
