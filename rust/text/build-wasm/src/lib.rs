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

#[wasm_bindgen]
pub struct Source(quote::Source);

#[wasm_bindgen]
impl Source {
    #[wasm_bindgen(constructor)]
    pub fn new(text: String, fragment: u32, base: u32, start_cut: bool, end_cut: bool) -> Source {
        Self(quote::Source {
            text,
            fragment,
            base,
            start_cut,
            end_cut,
        })
    }
}

#[wasm_bindgen]
pub struct Span(quote::Span);

#[wasm_bindgen]
impl Span {
    #[wasm_bindgen(constructor)]
    pub fn new(fragment: u32, start: u32, end: u32) -> Span {
        Span(quote::Span {
            fragment,
            start,
            end,
        })
    }
}

#[wasm_bindgen]
pub struct Sources(quote::Sources);

#[wasm_bindgen]
impl Sources {
    #[wasm_bindgen(constructor)]
    pub fn new(sources: Vec<Source>) -> Self {
        Self(quote::Sources::new(
            sources.into_iter().map(|s| s.0).collect(),
        ))
    }

    pub fn place(
        &self,
        hint: Option<Span>,
        exact: &str,
        prefix: &str,
        suffix: &str,
        hint_only: bool,
    ) -> Vec<u32> {
        match self
            .0
            .place(hint.map(|h| h.0), exact, prefix, suffix, hint_only)
        {
            quote::Placed::One(s) => vec![0, s.fragment, s.start, s.end],
            quote::Placed::Many => vec![1],
            quote::Placed::None => vec![2],
            quote::Placed::Empty => vec![3],
        }
    }
}
