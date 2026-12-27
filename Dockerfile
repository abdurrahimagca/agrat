# The API and the web app it serves. Run `bun api:prepare` first: it writes the .sqlx folder,
# which lets the queries compile without a database.
FROM rust:1.100-trixie AS web
RUN rustup target add wasm32-unknown-unknown \
  && cargo install wasm-bindgen-cli --version 0.2.131 --locked
COPY --from=oven/bun:1.4.2 /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /src
COPY Cargo.toml Cargo.lock package.json bun.lock ./
COPY crates crates
COPY packages packages
COPY apps apps
RUN bun install --frozen-lockfile && bun files:build && bun run build

FROM rust:1.100-trixie AS api
WORKDIR /src
COPY Cargo.toml Cargo.lock ./
COPY .sqlx .sqlx
COPY crates crates
COPY packages/api-spec packages/api-spec
COPY apps/web/content-security-policy.txt apps/web/
COPY apps/api apps/api
RUN SQLX_OFFLINE=true cargo build --locked --release -p agrat-api --bins

FROM debian:trixie-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl \
  && rm -rf /var/lib/apt/lists/* \
  && useradd --system --no-create-home agrat
WORKDIR /app
COPY --from=api /src/target/release/agrat-api /src/target/release/invite /usr/local/bin/
COPY --from=web /src/apps/web/dist apps/web/dist
USER agrat
ENV API_ADDR=0.0.0.0:3000
EXPOSE 3000
# Not /ready, because restarting the app doesn't help when the database is down.
HEALTHCHECK --interval=10s --timeout=3s --start-period=30s CMD curl -fsS http://127.0.0.1:3000/health
CMD ["agrat-api"]
