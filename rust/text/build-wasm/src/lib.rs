use nexus_text::{
    canonical::{self, Attr, Ev, Ns},
    quote::{self, Placed, Span},
};
use serde::Deserialize;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct Normalized {
    #[wasm_bindgen(getter_with_clone)]
    pub text: String,
    #[wasm_bindgen(getter_with_clone)]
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

#[wasm_bindgen]
pub struct NormalizedChunk {
    #[wasm_bindgen(getter_with_clone)]
    pub normalized_text: String,
    pub start_offset: u32,
    #[wasm_bindgen(getter_with_clone)]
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

#[wasm_bindgen]
pub struct Context {
    #[wasm_bindgen(getter_with_clone)]
    pub prefix: String,
    #[wasm_bindgen(getter_with_clone)]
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

#[derive(Deserialize)]
struct Source<'a> {
    #[serde(borrow)]
    text: std::borrow::Cow<'a, str>,
    fragment: u32,
    base: u32,
    start_cut: bool,
    end_cut: bool,
}

#[wasm_bindgen]
pub fn place(
    sources: &str,
    hint: Option<Vec<u32>>,
    exact: &str,
    prefix: &str,
    suffix: &str,
) -> Result<Vec<u32>, JsError> {
    let sources: Vec<Source> = serde_json::from_str(sources)?;
    let sources: Vec<_> = sources
        .iter()
        .map(|source| quote::Source {
            text: &source.text,
            fragment: source.fragment,
            base: source.base,
            start_cut: source.start_cut,
            end_cut: source.end_cut,
        })
        .collect();
    let hint = match hint.as_deref() {
        None => None,
        Some(&[fragment, start, end]) => Some(Span {
            fragment,
            start,
            end,
        }),
        _ => return Err(JsError::new("invalid span")),
    };
    Ok(match quote::place(&sources, hint, exact, prefix, suffix) {
        Placed::One(span) => vec![0, span.fragment, span.start, span.end],
        Placed::Many => vec![1],
        Placed::None => vec![2],
        Placed::Empty => vec![3],
    })
}

#[wasm_bindgen]
pub struct Canonical {
    #[wasm_bindgen(getter_with_clone)]
    pub text: String,
    #[wasm_bindgen(getter_with_clone)]
    pub bounds: Vec<u32>,
    #[wasm_bindgen(getter_with_clone)]
    pub runs: Vec<u32>,
}

/// Open: 0, namespace, tag index, attribute count, then pairs of attribute
/// name index and UTF-8 value length. Close: 1. Text/comment: 2/3, UTF-8 length.
#[wasm_bindgen]
pub fn canonicalize(tags: Vec<String>, buffer: &str, words: &[u32]) -> Canonical {
    let mut buffer = buffer;
    let mut take = |length: u32| {
        let (value, rest) = buffer.split_at(length as usize);
        buffer = rest;
        value.to_owned()
    };
    let mut words = words.iter().copied();
    let mut events = Vec::new();
    while let Some(op) = words.next() {
        events.push(match op {
            0 => {
                let ns = match words.next().unwrap() {
                    0 => Ns::Html,
                    1 => Ns::Svg,
                    2 => Ns::MathMl,
                    _ => panic!("invalid namespace"),
                };
                let tag = tags[words.next().unwrap() as usize].clone();
                let attrs = (0..words.next().unwrap())
                    .map(|_| Attr {
                        name: tags[words.next().unwrap() as usize].clone(),
                        value: take(words.next().unwrap()),
                    })
                    .collect();
                Ev::Open { ns, tag, attrs }
            }
            1 => Ev::Close,
            2 => Ev::Text(take(words.next().unwrap())),
            3 => Ev::Comment(take(words.next().unwrap())),
            _ => panic!("invalid event"),
        });
    }
    let canon = canonical::canonicalize(&events);
    Canonical {
        text: canon.text,
        bounds: canon.bounds,
        runs: canon
            .runs
            .into_iter()
            .flat_map(|run| [run.at, run.len, run.event, run.lo, run.hi])
            .collect(),
    }
}
