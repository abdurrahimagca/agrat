#!/bin/sh
set -eu
umask 077
if [ ! -s apps/api/.env.s3-secret ]; then
    openssl rand -hex 24 > apps/api/.env.s3-secret
fi
. apps/api/local.sh
docker compose up -d --wait postgres s3

bucket() {
    curl -fsS --retry 5 --retry-connrefused --aws-sigv4 "aws:amz:$S3_REGION:s3" \
        -u "$S3_ACCESS_KEY_ID:$S3_SECRET_ACCESS_KEY" "$@" "$S3_ENDPOINT/$S3_BUCKET"
}

bucket --head >/dev/null 2>&1 || bucket -X PUT
