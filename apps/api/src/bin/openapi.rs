fn main() -> Result<(), Box<dyn std::error::Error>> {
    println!("{}", agrat_api::openapi().to_pretty_json()?);
    Ok(())
}
