use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::unicode::{Nfc, Scalar, whitespace};

#[derive(Debug, PartialEq, Eq)]
#[cfg_attr(feature = "native", derive(uniffi::Record))]
pub struct Norm {
    pub text: String,
    /// Lowest raw source of each code point, then one past the last source.
    /// Bounds can step back inside an NFC-reordered or composed cluster.
    /// Normalize a proposed raw range to verify that it reads the quote.
    pub bounds: Vec<u32>,
}

#[derive(Default)]
pub struct Normalizer {
    nfc: Nfc,
    raw: u32,
    normalized: u32,
    delta: i64,
    space: Option<(u32, u32)>,
}

impl Normalizer {
    /// The chunk, its normalized offset, and changes to the raw-boundary delta.
    /// Each bound gives the lowest raw source of its code point and can step
    /// back inside an NFC-reordered or composed cluster. Normalize a raw range
    /// taken from the bounds to verify that it reads the quote.
    pub fn push(&mut self, text: &str, last: bool) -> (String, u32, Vec<(u32, i64)>) {
        let start = self.normalized;
        let mut chunk = String::new();
        let mut bounds = Vec::new();
        self.visit(text, last, |ch, lo, _| {
            chunk.push(ch);
            bounds.push(lo);
        });
        if last {
            bounds.push(self.raw);
        }
        let mut edits = Vec::new();
        for (i, raw) in bounds.into_iter().enumerate() {
            let at = start + i as u32;
            let delta = i64::from(raw) - i64::from(at);
            if delta != self.delta {
                edits.push((at, delta));
                self.delta = delta;
            }
        }
        (chunk, start, edits)
    }

    fn visit(&mut self, text: &str, last: bool, mut emit: impl FnMut(char, u32, u32)) {
        let Self {
            nfc,
            raw,
            normalized,
            space,
            ..
        } = self;
        let mut output = |s: Scalar| {
            let sources = s.sources();
            let lo = sources[0];
            let hi = sources[sources.len() - 1] + 1;
            if whitespace(s.ch) {
                *space = Some((space.map_or(lo, |s| s.0), hi));
            } else {
                if let Some((lo, hi)) = space.take() {
                    emit(' ', lo, hi);
                    *normalized += 1;
                }
                emit(s.ch, lo, hi);
                *normalized += 1;
            }
        };
        for ch in text.chars() {
            nfc.push(ch, *raw, &mut output);
            *raw += 1;
        }
        if last {
            nfc.finish(&mut output);
            if let Some((lo, hi)) = space.take() {
                emit(' ', lo, hi);
                *normalized += 1;
            }
        }
    }
}

fn visit_trimmed(text: &str, mut emit: impl FnMut(char, u32, u32)) -> u32 {
    let mut end = 0;
    let mut space = None;
    Normalizer::default().visit(text, true, |ch, lo, hi| {
        if ch == ' ' {
            space = Some((lo, hi));
        } else {
            if let Some((lo, hi)) = space.take()
                && end != 0
            {
                emit(' ', lo, hi);
            }
            emit(ch, lo, hi);
            end = end.max(hi);
        }
    });
    end
}

pub fn normalize(text: &str) -> Norm {
    let mut result = Norm {
        text: String::new(),
        bounds: Vec::new(),
    };
    let end = visit_trimmed(text, |ch, lo, _| {
        result.text.push(ch);
        result.bounds.push(lo);
    });
    result.bounds.push(end);
    result
}

pub fn quote_context(text: &str, start: u32, end: u32) -> (String, String) {
    let mut prefix = std::collections::VecDeque::with_capacity(64);
    let mut suffix = String::new();
    let mut suffix_len = 0;
    visit_trimmed(text, |ch, lo, hi| {
        if hi <= start {
            if prefix.len() == 64 {
                prefix.pop_front();
            }
            prefix.push_back(ch);
        }
        if lo >= end && suffix_len < 64 {
            suffix.push(ch);
            suffix_len += 1;
        }
    });
    (
        prefix
            .into_iter()
            .collect::<String>()
            .trim_matches(' ')
            .to_string(),
        suffix.trim_matches(' ').to_string(),
    )
}

pub struct Source<'a> {
    pub text: &'a str,
    pub fragment: u32,
    pub base: u32,
    pub start_cut: bool,
    pub end_cut: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[cfg_attr(feature = "native", derive(uniffi::Record))]
pub struct Span {
    pub fragment: u32,
    pub start: u32,
    pub end: u32,
}

#[derive(Debug, PartialEq, Eq)]
#[cfg_attr(feature = "native", derive(uniffi::Enum))]
pub enum Placed {
    One(Span),
    Many,
    None,
    Empty,
}

pub fn place(
    sources: &[Source],
    hint: Option<Span>,
    exact: &str,
    prefix: &str,
    suffix: &str,
) -> Placed {
    let exact = normalize(exact).text;
    if exact.is_empty() {
        return Placed::Empty;
    }
    if let Some(hint) = hint
        && sources.iter().any(|s| {
            if s.fragment != hint.fragment || hint.start < s.base || hint.start >= hint.end {
                return false;
            }
            let mut bytes = s
                .text
                .char_indices()
                .map(|(byte, _)| byte)
                .chain([s.text.len()]);
            let Some(start) = bytes.nth((hint.start - s.base) as usize) else {
                return false;
            };
            bytes
                .nth((hint.end - hint.start - 1) as usize)
                .is_some_and(|end| normalize(&s.text[start..end]).text == exact)
        })
    {
        return Placed::One(hint);
    }
    let prefix = normalize(prefix).text;
    let suffix = normalize(suffix).text;
    let mut all = Placed::None;
    let mut contextual = Placed::None;
    for s in sources {
        let raw_bytes = raw_bytes(s.text);
        let leading_space = s.text.starts_with(whitespace);
        let trailing_space = s.text.ends_with(whitespace);
        let mut text = String::new();
        let mut chars = Vec::new();
        visit_trimmed(s.text, |ch, lo, hi| {
            chars.push((text.len(), lo, hi));
            text.push(ch);
        });
        let mut at = 0;
        while let Some(found) = text[at..].find(&exact) {
            let start = at + found;
            let end = start + exact.len();
            at = start + text[start..].chars().next().unwrap().len_utf8();
            let first = chars.partition_point(|&(byte, _, _)| byte < start);
            let after = chars.partition_point(|&(byte, _, _)| byte < end);
            let matched = &chars[first..after];
            let lo = matched.iter().map(|&(_, lo, _)| lo).min().unwrap();
            let hi = matched.iter().map(|&(_, _, hi)| hi).max().unwrap();
            // A match can cover only part of a decomposed scalar, or skip a mark
            // that NFC moved. The projected raw interval must read the quote.
            let raw = &s.text[raw_bytes[lo as usize]..raw_bytes[hi as usize]];
            if normalize(raw).text != exact {
                continue;
            }
            let span = Span {
                fragment: s.fragment,
                start: s.base + lo,
                end: s.base + hi,
            };
            add_match(&mut all, span);
            let before = text[..start].trim_end_matches(' ');
            let after = text[end..].trim_start_matches(' ');
            if (before.ends_with(&prefix)
                || s.start_cut
                    && prefix.strip_suffix(before).is_some_and(|rest| {
                        before.is_empty() || !leading_space || rest.ends_with(' ')
                    }))
                && (after.starts_with(&suffix)
                    || s.end_cut
                        && suffix.strip_prefix(after).is_some_and(|rest| {
                            after.is_empty() || !trailing_space || rest.starts_with(' ')
                        }))
            {
                add_match(&mut contextual, span);
                if contextual == Placed::Many {
                    return contextual;
                }
            }
        }
    }
    if contextual == Placed::None {
        all
    } else {
        contextual
    }
}

fn raw_bytes(text: &str) -> Vec<usize> {
    text.char_indices()
        .map(|(byte, _)| byte)
        .chain(std::iter::once(text.len()))
        .collect()
}

fn add_match(matches: &mut Placed, span: Span) {
    match matches {
        Placed::None => *matches = Placed::One(span),
        Placed::One(previous) if *previous != span => *matches = Placed::Many,
        _ => {}
    }
}

pub fn passage_id(
    account: Uuid,
    source_ref: &str,
    exact: &str,
    prefix: &str,
    suffix: &str,
) -> Uuid {
    let quote = serde_json::json!({"exact": exact, "prefix": prefix, "suffix": suffix});
    let hash = Sha256::digest(quote.to_string().as_bytes());
    Uuid::new_v5(
        &account,
        format!("passage:{}:{source_ref}{hash:x}", source_ref.len()).as_bytes(),
    )
}
