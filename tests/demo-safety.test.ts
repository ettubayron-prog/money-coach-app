// Nothing the demo build can reach may talk to a real service or read a secret.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import aliases from "../demo/aliases.json";

const root = resolve(__dirname, "..");
const SECRETS = /process\.env\.(SUPABASE_SERVICE_ROLE_KEY|NEXT_PUBLIC_SUPABASE|ANTHROPIC|PLAID|TOKEN_ENCRYPTION_KEY|RESEND|CRON_SECRET)/;
const FORBIDDEN_PACKAGES = /^(@supabase\/|@anthropic-ai\/|plaid|resend)/;

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? files(join(dir, name)) : [join(dir, name)]));

function find(path: string) {
  return [path, `${path}.ts`, `${path}.tsx`, join(path, "index.ts")].find((p) => existsSync(p) && statSync(p).isFile());
}

// The imports that exist when the code runs (type-only ones are erased).
function imports(file: string) {
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      const typeOnly = ts.isImportDeclaration(node) ? node.importClause?.phaseModifier === ts.SyntaxKind.TypeKeyword : node.isTypeOnly;
      if (!typeOnly && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) found.push(node.moduleSpecifier.text);
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && ts.isStringLiteral(node.arguments[0])) {
      found.push(node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true));
  return found;
}

function reachable(swaps: Record<string, string>) {
  const seen = new Set<string>();
  const packages = new Set<string>();
  const queue = [...files(join(root, "app")).filter((f) => /\.tsx?$/.test(f)), join(root, "proxy.ts"), join(root, "instrumentation.ts")];
  while (queue.length) {
    const file = queue.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    for (const spec of imports(file)) {
      const swapped = swaps[spec];
      const path = swapped ? join(root, swapped) : spec.startsWith("@/") ? join(root, spec.slice(2)) : spec.startsWith(".") ? resolve(dirname(file), spec) : null;
      if (path === null) packages.add(spec);
      else if (!/\.(css|json)$/.test(path)) {
        const target = find(path);
        if (!target) throw new Error(`Can't follow ${spec} from ${relative(root, file)}`);
        queue.push(target);
      }
    }
  }
  return { files: [...seen].map((f) => relative(root, f)), packages: [...packages] };
}

describe("the demo build", () => {
  const demo = reachable(aliases);
  const swappedOut = Object.keys(aliases).map((a) => a.slice(2));

  it("never reaches a module it is meant to replace", () => {
    expect(demo.files.filter((f) => swappedOut.includes(f.replace(/\.tsx?$/, "")))).toEqual([]);
  });

  it("imports no Supabase, Anthropic, Plaid or Resend package", () => {
    // react-plaid-link is the browser widget; the demo never renders its button (see below).
    expect(demo.packages.filter((p) => FORBIDDEN_PACKAGES.test(p))).toEqual([]);
  });

  it("reads no secret", () => {
    expect(demo.files.filter((f) => SECRETS.test(readFileSync(join(root, f), "utf8")))).toEqual([]);
  });

  it("makes no network call of its own", () => {
    expect(demo.files.filter((f) => /\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon/.test(readFileSync(join(root, f), "utf8")))).toEqual([]);
  });

  it("would catch a real client (the check itself works)", () => {
    expect(reachable({}).packages.some((p) => FORBIDDEN_PACKAGES.test(p))).toBe(true);
  });
});
