use html5ever::serialize::{HtmlSerializer, SerializeOpts, Serializer};
use html5ever::tendril::TendrilSink;
use html5ever::{QualName, local_name, ns, parse_fragment};
use markup5ever_rcdom::{NodeData, RcDom};

use crate::canonical::{Ev, Ns};

pub fn events(html: &str) -> Vec<Ev> {
    let dom = parse_fragment(
        RcDom::default(),
        Default::default(),
        QualName::new(None, ns!(html), local_name!("div")),
        vec![],
        true,
    )
    .one(html);
    // Fragment parsing hangs the result on a synthetic html node.
    let root = dom.document.children.borrow()[0].clone();
    let mut pending: Vec<_> = root
        .children
        .borrow()
        .iter()
        .rev()
        .cloned()
        .map(Some)
        .collect();
    let mut output = Vec::new();
    while let Some(node) = pending.pop() {
        let Some(node) = node else {
            output.push(Ev::Close);
            continue;
        };
        match &node.data {
            NodeData::Element {
                name,
                attrs,
                template_contents,
                ..
            } => {
                let ns = match name.ns {
                    ns!(html) => Ns::Html,
                    ns!(svg) => Ns::Svg,
                    ns!(mathml) => Ns::MathMl,
                    _ => unreachable!("html fragment element namespace"),
                };
                let attrs = attrs
                    .borrow()
                    .iter()
                    .map(|attr| {
                        let name = &attr.name;
                        let key = match &name.prefix {
                            Some(prefix) => format!("{prefix}:{}", name.local),
                            None => name.local.to_string(),
                        };
                        (key, attr.value.to_string())
                    })
                    .collect();
                output.push(Ev::Open {
                    ns,
                    tag: name.local.to_string(),
                    attrs,
                });
                pending.push(None);
                let template = template_contents.borrow();
                let children = template.as_ref().unwrap_or(&node).children.borrow();
                pending.extend(children.iter().rev().cloned().map(Some));
            }
            NodeData::Text { contents } => output.push(Ev::Text(contents.borrow().to_string())),
            NodeData::Comment { contents } => output.push(Ev::Comment(contents.to_string())),
            _ => unreachable!("html fragment node type"),
        }
    }
    output
}

pub fn serialize(events: &[Ev]) -> String {
    let mut writer = HtmlSerializer::new(Vec::new(), SerializeOpts::default());
    let mut open = Vec::new();
    let mut after_open = false;
    for event in events {
        match event {
            Ev::Open { ns, tag, attrs } => {
                let space = match ns {
                    Ns::Html => ns!(html),
                    Ns::Svg => ns!(svg),
                    Ns::MathMl => ns!(mathml),
                };
                let name = QualName::new(None, space, tag.as_str().into());
                let attrs: Vec<_> = attrs
                    .iter()
                    .map(|(key, value)| {
                        (
                            QualName::new(None, ns!(), key.as_str().into()),
                            value.as_str(),
                        )
                    })
                    .collect();
                writer
                    .start_elem(name.clone(), attrs.iter().map(|(key, value)| (key, *value)))
                    .unwrap();
                open.push(name);
            }
            Ev::Close => writer
                .end_elem(open.pop().expect("balanced events"))
                .unwrap(),
            Ev::Text(text) => {
                if after_open
                    && text.starts_with('\n')
                    && let Some(name) = open.last()
                    && name.ns == ns!(html)
                    && matches!(&*name.local, "pre" | "textarea" | "listing")
                {
                    writer.write_text("\n").unwrap();
                }
                writer.write_text(text).unwrap();
            }
            Ev::Comment(text) => writer.write_comment(text).unwrap(),
        }
        after_open = matches!(event, Ev::Open { .. });
    }
    let html = String::from_utf8(writer.writer).expect("html serializer writes utf-8");
    if html.contains('\r') {
        html.replace('\r', "&#13;")
    } else {
        html
    }
}

pub fn fixpoint(html: &str) -> Option<(String, Vec<Ev>)> {
    let mut current = html.to_owned();
    for _ in 0..128 {
        let tree = events(&current);
        let mut depth = 0;
        for event in &tree {
            match event {
                Ev::Open { .. } => {
                    depth += 1;
                    if depth > 511 {
                        return None;
                    }
                }
                Ev::Close => depth -= 1,
                _ => {}
            }
        }
        let next = serialize(&tree);
        if next == current {
            return Some((current, tree));
        }
        current = next;
    }
    None
}
