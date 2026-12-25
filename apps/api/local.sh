# Development only. Matches the loopback services in compose.yaml.
export DATABASE_URL=postgres://agrat:agrat@127.0.0.1:5432/agrat
export S3_ENDPOINT=http://127.0.0.1:8333
export S3_BUCKET=agrat-files
export S3_REGION=us-east-1
export S3_ACCESS_KEY_ID=agrat-local
export S3_SECRET_ACCESS_KEY="$(cat apps/api/.env.s3-secret)"
