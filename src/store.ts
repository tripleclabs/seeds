import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parse, stringify } from "yaml";
import type { ZodType } from "zod";

const DATA_DIR = resolve(import.meta.dir, "..", "data");

function pathFor(file: string): string {
  return resolve(DATA_DIR, file);
}

export function loadYaml<T>(file: string, schema: ZodType<T[]>): T[] {
  const full = pathFor(file);
  if (!existsSync(full)) return [];
  const text = readFileSync(full, "utf8");
  const raw = parse(text);
  if (raw == null) return [];
  return schema.parse(raw);
}

export function saveYaml<T>(file: string, data: T[]): void {
  const full = pathFor(file);
  mkdirSync(dirname(full), { recursive: true });
  const text = stringify(data, { indent: 2, lineWidth: 0 });
  writeFileSync(full, text, "utf8");
}

export function dataPath(file: string): string {
  return pathFor(file);
}
