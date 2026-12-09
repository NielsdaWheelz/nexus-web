use crate::canonical::{self, Canon, Ev};
use crate::quote::{self, Norm, Placed, Span};

#[uniffi::export]
pub fn events(html: String) -> Vec<Ev> {
    canonical::events(&html)
}

#[uniffi::export]
pub fn serialize(tree: Vec<Ev>) -> String {
    canonical::serialize(&tree)
}

#[derive(uniffi::Record)]
pub struct FixedPoint {
    pub html: String,
    pub events: Vec<Ev>,
}

#[uniffi::export]
pub fn fixpoint(html: String) -> Option<FixedPoint> {
    canonical::fixpoint(&html).map(|(html, events)| FixedPoint { html, events })
}

#[uniffi::export]
pub fn canonicalize(tree: Vec<Ev>) -> Canon {
    canonical::canonicalize(&tree)
}

#[uniffi::export]
pub fn normalize(text: String) -> Norm {
    quote::normalize(&text)
}

#[derive(uniffi::Record)]
pub struct Context {
    pub prefix: String,
    pub suffix: String,
}

#[uniffi::export]
pub fn quote_context(text: String, start: u32, end: u32) -> Context {
    let (prefix, suffix) = quote::quote_context(&text, start, end);
    Context { prefix, suffix }
}

#[derive(uniffi::Record)]
pub struct Source {
    pub text: String,
    pub fragment: u32,
    pub base: u32,
    pub start_cut: bool,
    pub end_cut: bool,
}

#[uniffi::export]
pub fn place(
    sources: Vec<Source>,
    hint: Option<Span>,
    exact: String,
    prefix: String,
    suffix: String,
) -> Placed {
    let sources: Vec<_> = sources
        .iter()
        .map(|s| quote::Source {
            text: &s.text,
            fragment: s.fragment,
            base: s.base,
            start_cut: s.start_cut,
            end_cut: s.end_cut,
        })
        .collect();
    quote::place(&sources, hint, &exact, &prefix, &suffix)
}

use uuid::Uuid;

uniffi::custom_type!(Uuid, String, {
    remote,
    lower: |id| id.to_string(),
    try_lift: |value| Ok(Uuid::parse_str(&value)?),
});

#[uniffi::export]
pub fn passage_id(
    account: Uuid,
    source_ref: String,
    exact: String,
    prefix: String,
    suffix: String,
) -> Uuid {
    quote::passage_id(account, &source_ref, &exact, &prefix, &suffix)
}
