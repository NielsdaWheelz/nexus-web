use std::sync::Mutex;

use crate::canonical::{self, Canon, Ns};
use crate::quote::{self, Norm, Placed, Span};

#[derive(uniffi::Record)]
pub struct Attribute {
    pub name: String,
    pub value: String,
}

// UniFFI's wire types own their data and use records for Rust tuples.
#[derive(uniffi::Enum)]
pub enum Ev {
    Open {
        ns: Ns,
        tag: String,
        attrs: Vec<Attribute>,
    },
    Close,
    Text {
        text: String,
    },
    Comment {
        text: String,
    },
}

impl From<Ev> for canonical::Ev {
    fn from(ev: Ev) -> Self {
        match ev {
            Ev::Open { ns, tag, attrs } => Self::Open {
                ns,
                tag,
                attrs: attrs.into_iter().map(|a| (a.name, a.value)).collect(),
            },
            Ev::Close => Self::Close,
            Ev::Text { text } => Self::Text(text),
            Ev::Comment { text } => Self::Comment(text),
        }
    }
}

impl From<canonical::Ev> for Ev {
    fn from(ev: canonical::Ev) -> Self {
        match ev {
            canonical::Ev::Open { ns, tag, attrs } => Self::Open {
                ns,
                tag,
                attrs: attrs
                    .into_iter()
                    .map(|(name, value)| Attribute { name, value })
                    .collect(),
            },
            canonical::Ev::Close => Self::Close,
            canonical::Ev::Text(text) => Self::Text { text },
            canonical::Ev::Comment(text) => Self::Comment { text },
        }
    }
}

#[uniffi::export]
pub fn events(html: String) -> Vec<Ev> {
    canonical::events(&html).into_iter().map(Ev::from).collect()
}

#[uniffi::export]
pub fn serialize(tree: Vec<Ev>) -> String {
    canonical::serialize(
        &tree
            .into_iter()
            .map(canonical::Ev::from)
            .collect::<Vec<_>>(),
    )
}

#[derive(uniffi::Record)]
pub struct FixedPoint {
    pub html: String,
    pub events: Vec<Ev>,
}

#[uniffi::export]
pub fn fixpoint(html: String) -> Option<FixedPoint> {
    canonical::fixpoint(&html).map(|(html, events)| FixedPoint {
        html,
        events: events.into_iter().map(Ev::from).collect(),
    })
}

#[uniffi::export]
pub fn canonicalize(tree: Vec<Ev>) -> Canon {
    canonical::canonicalize(
        &tree
            .into_iter()
            .map(canonical::Ev::from)
            .collect::<Vec<_>>(),
    )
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

#[derive(uniffi::Record)]
pub struct Edit {
    pub at: u32,
    pub delta: i64,
}

#[derive(uniffi::Record)]
pub struct Chunk {
    pub text: String,
    pub start: u32,
    pub edits: Vec<Edit>,
}

#[derive(uniffi::Object)]
pub struct Normalizer(Mutex<quote::Normalizer>);

#[uniffi::export]
impl Normalizer {
    #[uniffi::constructor]
    pub fn new() -> Self {
        Self(Mutex::new(quote::Normalizer::default()))
    }

    pub fn push(&self, text: String, last: bool) -> Chunk {
        let (text, start, edits) = self.0.lock().unwrap().push(&text, last);
        Chunk {
            text,
            start,
            edits: edits
                .into_iter()
                .map(|(at, delta)| Edit { at, delta })
                .collect(),
        }
    }
}
