use crate::unicode::{Nfc, Scalar, whitespace};

#[cfg(feature = "native")]
pub use crate::html::{events, fixpoint, serialize};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[cfg_attr(feature = "native", derive(uniffi::Enum))]
pub enum Ns {
    Html,
    Svg,
    MathMl,
}

#[derive(Clone, Debug, PartialEq, Eq)]
#[cfg_attr(feature = "native", derive(uniffi::Record))]
pub struct Attr {
    pub name: String,
    pub value: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
#[cfg_attr(feature = "native", derive(uniffi::Enum))]
pub enum Ev {
    Open {
        ns: Ns,
        tag: String,
        attrs: Vec<Attr>,
    },
    Close,
    Text(String),
    Comment(String),
}

#[derive(Debug, PartialEq, Eq)]
#[cfg_attr(feature = "native", derive(uniffi::Record))]
pub struct Run {
    pub at: u32,
    pub len: u32,
    pub event: u32,
    pub lo: u32,
    pub hi: u32,
}

#[derive(Debug, PartialEq, Eq)]
#[cfg_attr(feature = "native", derive(uniffi::Record))]
pub struct Canon {
    pub text: String,
    pub bounds: Vec<u32>,
    pub runs: Vec<Run>,
}

#[derive(Clone, Copy)]
struct Raw {
    ch: char,
    event: u32,
    lo: u32,
    hi: u32,
}

pub fn canonicalize(events: &[Ev]) -> Canon {
    let mut raw: Vec<Raw> = Vec::new();
    let mut bounds = Vec::new();
    let mut stack = Vec::new();
    for (event, entry) in events.iter().enumerate() {
        let event = event as u32;
        let newline = Raw {
            ch: '\n',
            event,
            lo: 0,
            hi: 0,
        };
        match entry {
            Ev::Open { tag, attrs, .. } => {
                let visible = stack.last().is_none_or(|&(_, visible, _)| visible)
                    && !matches!(tag.as_str(), "script" | "style" | "noscript" | "template")
                    && !attrs.iter().any(|attr| {
                        attr.name == "hidden"
                            || attr.name == "aria-hidden" && attr.value.eq_ignore_ascii_case("true")
                    });
                let slot = visible
                    && tag == "figure"
                    && attrs.iter().any(|attr| {
                        attr.name == "data-nexus-document-embed-kind" && attr.value == "x_post"
                    })
                    && attrs
                        .iter()
                        .any(|attr| attr.name == "data-nexus-document-embed-id");
                let block = visible
                    && matches!(
                        tag.as_str(),
                        "p" | "li"
                            | "ul"
                            | "ol"
                            | "h1"
                            | "h2"
                            | "h3"
                            | "h4"
                            | "h5"
                            | "h6"
                            | "blockquote"
                            | "pre"
                            | "div"
                            | "section"
                            | "article"
                            | "header"
                            | "footer"
                            | "nav"
                            | "aside"
                            | "figure"
                            | "figcaption"
                            | "table"
                            | "tr"
                            | "td"
                            | "th"
                    );
                if block && raw.last().is_some_and(|r| r.hi != 0) {
                    raw.push(newline);
                }
                stack.push((bounds.len(), visible && !slot, block && !slot));
                bounds.extend([raw.len(), raw.len()]);
                if visible && tag == "br" {
                    raw.push(newline);
                }
            }
            Ev::Close => {
                let (bound, _, block) = stack.pop().expect("balanced events");
                bounds[bound + 1] = raw.len();
                if block && raw.last().is_some_and(|r| r.hi != 0) {
                    raw.push(newline);
                }
            }
            Ev::Text(text) if stack.last().is_none_or(|&(_, visible, _)| visible) => {
                let mut lo = 0;
                let mut in_space = false;
                for ch in text.chars() {
                    let hi = lo + ch.len_utf16() as u32;
                    let space = whitespace(ch);
                    if space && in_space {
                        raw.last_mut().unwrap().hi = hi;
                    } else {
                        raw.push(Raw { ch, event, lo, hi });
                    }
                    in_space = space;
                    lo = hi;
                }
            }
            Ev::Text(_) | Ev::Comment(_) => {}
        }
    }

    assert!(stack.is_empty(), "balanced events");
    let mut normalized = Vec::with_capacity(raw.len());
    let mut nfc = Nfc::default();
    for (i, r) in raw.iter().enumerate() {
        let ch = if r.hi != 0 && whitespace(r.ch) {
            ' '
        } else {
            r.ch
        };
        nfc.push(ch, i as u32, &mut |s| normalized.push(s));
    }
    nfc.finish(&mut |s| normalized.push(s));

    let mut canon = Canon {
        text: String::new(),
        bounds: Vec::new(),
        runs: Vec::new(),
    };
    let mut counts = vec![0u32; raw.len() + 1];
    let mut at = 0;
    let mut affine = false;
    let mut emit = |s: Scalar, origin: usize| {
        counts[origin + 1] += 1;
        canon.text.push(s.ch);
        let single = s.sources().len() == 1;
        let source = raw[s.sources()[0] as usize];
        let direct =
            single && s.ch == source.ch && source.hi - source.lo == s.ch.len_utf16() as u32;
        if direct
            && affine
            && let Some(run) = canon.runs.last_mut()
            && run.event == source.event
            && run.hi == source.lo
        {
            run.len += 1;
            run.hi = source.hi;
        } else {
            for index in s.sources() {
                let r = raw[*index as usize];
                canon.runs.push(Run {
                    at,
                    len: 1,
                    event: r.event,
                    lo: r.lo,
                    hi: r.hi,
                });
            }
        }
        at += 1;
        affine = direct;
    };

    // Trim each line and keep at most two line breaks between nonempty lines.
    let mut pending = [None, None];
    let mut seen = false;
    for line in normalized.split_inclusive(|s| s.ch == '\n') {
        let (line, newline) = match line.split_last() {
            Some((last, rest)) if last.ch == '\n' => (rest, Some(*last)),
            _ => (line, None),
        };
        let start = line.iter().position(|s| s.ch != ' ');
        if let Some(start) = start {
            let end = line.iter().rposition(|s| s.ch != ' ').unwrap() + 1;
            if seen && let Some(first) = pending[0] {
                emit(first, first.sources()[0] as usize);
                if let Some(second) = pending[1] {
                    // Python assigned both surviving blank-line breaks to the first origin.
                    emit(second, first.sources()[0] as usize);
                }
            }
            for s in &line[start..end] {
                emit(*s, s.sources()[0] as usize);
            }
            pending = [None, None];
            seen = true;
        }
        if pending[0].is_none() {
            pending[0] = newline;
        } else if pending[1].is_none() {
            pending[1] = newline;
        }
    }
    let mut preceding = 0;
    for count in &mut counts {
        preceding += *count;
        *count = preceding;
    }
    canon.bounds = bounds.into_iter().map(|i| counts[i]).collect();
    canon
}
