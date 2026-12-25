import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { $ } from "bun";

const secretFile = "apps/api/.env.s3-secret";
if (!(await Bun.file(secretFile).exists())) {
  writeFileSync(secretFile, randomBytes(24).toString("hex"), {
    mode: 0o600,
    flag: "wx",
  });
}

const env = {
  ...process.env,
  DATABASE_URL: "postgres://agrat:agrat@127.0.0.1:5432/agrat",
  S3_ENDPOINT: "http://127.0.0.1:8333",
  S3_BUCKET: "agrat-files",
  S3_REGION: "us-east-1",
  S3_ACCESS_KEY_ID: "agrat-local",
  S3_SECRET_ACCESS_KEY: readFileSync(secretFile, "utf8").trim(),
};

if (Bun.argv[2] === "down") {
  await $`docker compose down`.env(env);
  process.exit(0);
}

await $`docker compose up -d --wait postgres s3`.env(env);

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

const args =
  Bun.argv[2] === "test"
    ? ["test", "--locked", "--workspace", "--", "--include-ignored"]
    : ["run", "--locked", "-p", "agrat-api"];
const cargo = Bun.spawn(["cargo", ...args], {
  env,
  stdout: "inherit",
  stderr: "inherit",
});
process.exit(await cargo.exited);
