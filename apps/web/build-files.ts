import { $ } from "bun";

const target = "wasm32-unknown-unknown";
await $`cargo build --locked --release -p agrat-files --target ${target}`;
const { target_directory } =
  await $`cargo metadata --no-deps --format-version 1`.json();
const wasm = `${target_directory}/${target}/release/agrat_files.wasm`;
await $`wasm-bindgen --target web --out-dir apps/web/src/generated/files ${wasm}`;
