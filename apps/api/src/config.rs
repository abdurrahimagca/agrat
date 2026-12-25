use std::env;

pub struct Config {
    pub addr: String,
    pub database_url: String,
    pub s3: S3Config,
}

pub struct S3Config {
    pub endpoint: String,
    pub bucket: String,
    pub region: String,
    pub access_key_id: String,
    pub secret_access_key: String,
}

impl Config {
    pub fn from_env() -> Result<Self, String> {
        Ok(Self {
            addr: env::var("API_ADDR").unwrap_or_else(|_| "127.0.0.1:3000".into()),
            database_url: required("DATABASE_URL")?,
            s3: S3Config::from_env()?,
        })
    }
}

impl S3Config {
    pub fn from_env() -> Result<Self, String> {
        Ok(Self {
            endpoint: required("S3_ENDPOINT")?,
            bucket: required("S3_BUCKET")?,
            region: required("S3_REGION")?,
            access_key_id: required("S3_ACCESS_KEY_ID")?,
            secret_access_key: required("S3_SECRET_ACCESS_KEY")?,
        })
    }
}

fn required(name: &str) -> Result<String, String> {
    env::var(name)
        .ok()
        .filter(|value| !value.trim().is_empty())
        .ok_or_else(|| format!("{name} is required"))
}
