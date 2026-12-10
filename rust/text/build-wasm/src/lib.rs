use nexus_text::quote;
use wasm_bindgen::prelude::*;

#[wasm_bindgen(getter_with_clone)]
pub struct Normalized {
    pub text: String,
    pub bounds: Vec<u32>,
}

#[wasm_bindgen]
pub fn normalize(text: &str) -> Normalized {
    let result = quote::normalize(text);
    Normalized {
        text: result.text,
        bounds: result.bounds,
    }
}

#[wasm_bindgen(getter_with_clone)]
pub struct NormalizedChunk {
    pub normalized_text: String,
    pub start_offset: u32,
    pub edits: Vec<f64>,
}

#[wasm_bindgen]
#[derive(Default)]
pub struct Normalizer(quote::Normalizer);

#[wasm_bindgen]
impl Normalizer {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Self {
        Self::default()
    }

    pub fn push(&mut self, text: &str, last: bool) -> NormalizedChunk {
        let (normalized_text, start_offset, edits) = self.0.push(text, last);
        NormalizedChunk {
            normalized_text,
            start_offset,
            edits: edits
                .into_iter()
                .flat_map(|(offset, delta)| [f64::from(offset), delta as f64])
                .collect(),
        }
    }
}

#[wasm_bindgen(getter_with_clone)]
pub struct Context {
    pub prefix: String,
    pub suffix: String,
}

#[wasm_bindgen]
pub fn quote_context(text: &str, start: u32, end: u32) -> Context {
    let (prefix, suffix) = quote::quote_context(text, start, end);
    Context { prefix, suffix }
}

#[wasm_bindgen]
pub fn passage_id(
    account: &str,
    source_ref: &str,
    exact: &str,
    prefix: &str,
    suffix: &str,
) -> Result<String, JsError> {
    let account = account
        .parse()
        .map_err(|_| JsError::new("invalid account id"))?;
    Ok(quote::passage_id(account, source_ref, exact, prefix, suffix).to_string())
}
