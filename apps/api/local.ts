import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { $ } from "bun";

const localSecret = async (name: string, bytes: number) => {
  const file = `apps/api/.env.${name}`;
  if (!(await Bun.file(file).exists())) {
    writeFileSync(file, randomBytes(bytes).toString("hex"), {
      mode: 0o600,
      flag: "wx",
    });
  }
  return readFileSync(file, "utf8").trim();
};

const port = process.env.AGRAT_POSTGRES_PORT || "5432";
const env = {
  ...process.env,
  SQLX_OFFLINE: "true",
  DATABASE_URL: `postgres://agrat:agrat@127.0.0.1:${port}/agrat`,
  AUTH_SECRET: await localSecret("auth-secret", 32),
  S3_ENDPOINT: "http://127.0.0.1:8333",
  S3_BUCKET: "agrat-files",
  S3_REGION: "us-east-1",
  S3_ACCESS_KEY_ID: "agrat-local",
  S3_SECRET_ACCESS_KEY: await localSecret("s3-secret", 24),
};

if (Bun.argv[2] === "down") {
  await $`docker compose down`.env(env);
  process.exit(0);
}

const prepare = Bun.argv[2] === "prepare";
const services = prepare ? ["postgres"] : ["postgres", "s3"];
await $`docker compose up -d --wait ${services}`.env(env);

if (prepare) {
  // Keep the migration history in public even after the agrat schema exists.
  const online = {
    ...env,
    SQLX_OFFLINE: "false",
    DATABASE_URL: env.DATABASE_URL + "?options[search_path]=public,agrat",
  };
  await $`cargo sqlx migrate run --source apps/api/migrations`.env(online);
  await $`cargo sqlx prepare --workspace`.env(online);
  process.exit(0);
}

const weed = (command: string) =>
  $`docker compose exec -T s3 weed shell < ${Buffer.from(command)}`
    .env(env)
    .quiet()
    .text();
const bucketExists = async () =>
  (await weed("s3.bucket.list"))
    .split("\n")
    .some((line) => line.replace(/^[>\s]+/, "").split(/\s/)[0] === env.S3_BUCKET);

if (!(await bucketExists())) {
  // weed shell exits with 0 even when a command fails.
  const output = await weed(`s3.bucket.create -name ${env.S3_BUCKET}`);
  if (!(await bucketExists()))
    throw new Error(`Could not create the local S3 bucket:\n${output}`);
}

const commands: Record<string, string[]> = {
  dev: ["run", "--locked", "-p", "agrat-api"],
  invite: ["run", "--quiet", "--locked", "-p", "agrat-api", "--bin", "invite"],
  test: ["test", "--locked", "--workspace", "--", "--include-ignored"],
};
const args = commands[Bun.argv[2] ?? "dev"];
if (!args) throw new Error(`Unknown command: ${Bun.argv[2]}`);
const cargo = Bun.spawn(["cargo", ...args], {
  env,
  stdout: "inherit",
  stderr: "inherit",
});
process.exit(await cargo.exited);
