//! Turns the schemas in the OpenAPI contract into Rust types with typify.
use std::{collections::BTreeMap, env, fs, path::Path};

use schemars::schema::Schema;
use typify::{TypeSpace, TypeSpaceImpl, TypeSpaceSettings};

const SPEC: &str = "../../packages/api-spec/openapi.yml";

#[derive(serde::Deserialize)]
struct Spec {
    components: Components,
}

#[derive(serde::Deserialize)]
struct Components {
    schemas: BTreeMap<String, Schema>,
}

fn main() {
    println!("cargo:rerun-if-changed=migrations");
    println!("cargo:rerun-if-changed={SPEC}");
    let spec: Spec = yaml_serde::from_str(&fs::read_to_string(SPEC).unwrap()).unwrap();

    let mut settings = TypeSpaceSettings::default();
    // These decode the hex strictly and stay out of debug output.
    for name in ["LoginKey", "LockedKey"] {
        let path = format!("crate::crypto::{name}");
        settings.with_replacement(name, path, std::iter::empty::<TypeSpaceImpl>());
    }
    let mut types = TypeSpace::new(&settings);
    types.add_ref_types(spec.components.schemas).unwrap();
    let file = syn::parse2(types.to_stream().unwrap()).unwrap();
    let out = Path::new(&env::var_os("OUT_DIR").unwrap()).join("contract.rs");
    fs::write(out, prettyplease::unparse(&file)).unwrap();
}
