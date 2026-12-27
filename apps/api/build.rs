use std::{
    collections::{BTreeMap, BTreeSet},
    env,
    fmt::Write,
    fs,
    path::PathBuf,
};

use serde_json::Value;

const SPEC: &str = "../../packages/api-spec/openapi.json";

fn main() {
    println!("cargo:rerun-if-changed=migrations");
    println!("cargo:rerun-if-changed={SPEC}");
    let spec: Value = serde_json::from_slice(&fs::read(SPEC).unwrap()).unwrap();
    let out = PathBuf::from(env::var_os("OUT_DIR").unwrap());
    let schemas = spec["components"]["schemas"].as_object().unwrap();
    let mut features = BTreeMap::<&str, Feature>::new();
    let mut ids = BTreeSet::new();
    for (path, methods) in spec["paths"].as_object().unwrap() {
        for (method, op) in methods.as_object().unwrap() {
            let tag = op["tags"][0].as_str().expect("feature tag");
            assert!(tag.chars().all(|c| c.is_ascii_lowercase() || c == '_'));
            let handler = op["operationId"].as_str().expect("operationId");
            assert!(ids.insert(handler), "duplicate operationId {handler}");
            let feature = features.entry(tag).or_default();
            feature.collect(&op["requestBody"], "serde::Deserialize", schemas);
            feature.collect(&op["responses"], "serde::Serialize", schemas);
            writeln!(
                feature.routes,
                ".route({path:?}, axum::routing::{method}({handler}))"
            )
            .unwrap();
        }
    }
    for (feature, Feature { routes, models }) in features {
        fs::write(
            out.join(format!("{feature}_routes.rs")),
            format!("axum::Router::new(){routes}"),
        )
        .unwrap();
        let mut types = String::new();
        for (name, derives) in models {
            let schema = &schemas[name];
            // LoginKey has a stricter deserializer than a plain string.
            if name == "LoginKey" {
                assert_eq!(schema["pattern"], "^[0-9a-f]{64}$");
                continue;
            }
            if let Some(values) = schema["enum"].as_array() {
                writeln!(types, "#[derive(Clone, Copy, PartialEq, serde::Deserialize, serde::Serialize)] pub enum {name} {{").unwrap();
                for value in values {
                    let value = value.as_str().unwrap();
                    let variant = value[..1].to_uppercase() + &value[1..];
                    writeln!(types, "#[serde(rename = {value:?})] {variant},").unwrap();
                }
            } else {
                assert_eq!(schema["type"], "object", "unsupported schema {name}");
                let required = schema["required"].as_array().unwrap();
                let derive = derives.into_iter().collect::<Vec<_>>().join(",");
                writeln!(types, "#[derive({derive})] pub struct {name} {{").unwrap();
                for (field, shape) in schema["properties"].as_object().unwrap() {
                    let ty = rust_type(shape);
                    if required.iter().any(|v| v == field) {
                        writeln!(types, "pub {field}: {ty},").unwrap();
                    } else {
                        writeln!(types, "#[serde(skip_serializing_if = \"Option::is_none\")] pub {field}: Option<{ty}>,").unwrap();
                    }
                }
            }
            types.push_str("}\n");
        }
        fs::write(out.join(format!("{feature}_types.rs")), types).unwrap();
    }
}

#[derive(Default)]
struct Feature<'a> {
    routes: String,
    models: BTreeMap<&'a str, BTreeSet<&'static str>>,
}

impl<'a> Feature<'a> {
    // Follow nested references so request-only credentials never derive Serialize.
    fn collect(
        &mut self,
        node: &'a Value,
        derive: &'static str,
        schemas: &'a serde_json::Map<String, Value>,
    ) {
        match node {
            Value::Object(fields) => {
                if let Some(reference) = node["$ref"].as_str() {
                    let name = reference
                        .strip_prefix("#/components/schemas/")
                        .expect("local schema reference");
                    if self.models.entry(name).or_default().insert(derive) {
                        self.collect(&schemas[name], derive, schemas);
                    }
                }
                for value in fields.values() {
                    self.collect(value, derive, schemas);
                }
            }
            Value::Array(items) => {
                for value in items {
                    self.collect(value, derive, schemas);
                }
            }
            _ => {}
        }
    }
}

fn rust_type(schema: &Value) -> &str {
    if let Some(reference) = schema["$ref"].as_str() {
        return reference.strip_prefix("#/components/schemas/").unwrap();
    }
    let ty = &schema["type"];
    if ty == &serde_json::json!(["string", "null"]) {
        return "String";
    }
    match (ty.as_str(), schema["format"].as_str()) {
        (Some("string"), Some("uuid")) => "uuid::Uuid",
        (Some("string"), None) => "String",
        (Some("integer"), Some("int64")) => "i64",
        (Some("boolean"), None) => "bool",
        _ => panic!("unsupported field schema {schema}"),
    }
}
