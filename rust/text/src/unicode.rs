use unicode_normalization::char::{canonical_combining_class, compose, decompose_canonical};

pub(crate) fn whitespace(ch: char) -> bool {
    ch.is_whitespace() || matches!(ch, '\u{1c}'..='\u{1f}')
}

// The longest full canonical decomposition in Unicode 15.0 has four scalars.
const _: () = assert!(matches!(unicode_normalization::UNICODE_VERSION, (15, 0, 0)));

#[derive(Clone, Copy)]
pub(crate) struct Scalar {
    pub ch: char,
    pub sources: [u32; 4],
    pub len: usize,
}

impl Scalar {
    fn new(ch: char, at: u32) -> Self {
        Self {
            ch,
            sources: [at; 4],
            len: 1,
        }
    }

    fn join(&mut self, ch: char, other: Self) {
        self.ch = ch;
        for at in other.sources() {
            if !self.sources().contains(at) {
                self.sources[self.len] = *at;
                self.len += 1;
            }
        }
        self.sources[..self.len].sort_unstable();
    }

    pub fn sources(&self) -> &[u32] {
        &self.sources[..self.len]
    }
}

#[derive(Default)]
pub(crate) struct Nfc {
    starter: Option<Scalar>,
    marks: Vec<(u8, Scalar)>,
    unordered: bool,
}

impl Nfc {
    pub fn push(&mut self, ch: char, at: u32, emit: &mut impl FnMut(Scalar)) {
        decompose_canonical(ch, |ch| {
            let scalar = Scalar::new(ch, at);
            let class = canonical_combining_class(ch);
            if class != 0 {
                self.unordered |= self.marks.last().is_some_and(|&(last, _)| last > class);
                self.marks.push((class, scalar));
                return;
            }
            self.compose_marks();
            if self.marks.is_empty()
                && let Some(starter) = &mut self.starter
                && let Some(composed) = compose(starter.ch, ch)
            {
                starter.join(composed, scalar);
            } else {
                self.emit(emit);
                self.starter = Some(scalar);
            }
        });
    }

    pub fn finish(&mut self, emit: &mut impl FnMut(Scalar)) {
        self.compose_marks();
        self.emit(emit);
    }

    fn compose_marks(&mut self) {
        // Stable counting sort by combining class. An unbounded cluster can
        // be out of order, so the number of comparisons must not grow with it.
        if std::mem::take(&mut self.unordered) {
            let mut starts = [0; 256];
            for &(class, _) in &self.marks {
                starts[class as usize] += 1;
            }
            let mut end = 0;
            for count in &mut starts {
                let start = end;
                end += *count;
                *count = start;
            }
            let mut ordered = vec![self.marks[0]; self.marks.len()];
            for &mark in &self.marks {
                let index = &mut starts[mark.0 as usize];
                ordered[*index] = mark;
                *index += 1;
            }
            self.marks = ordered;
        }
        let Some(starter) = &mut self.starter else {
            return;
        };
        let mut kept = 0;
        let mut last = 0;
        for i in 0..self.marks.len() {
            let (class, mark) = self.marks[i];
            if last < class
                && let Some(ch) = compose(starter.ch, mark.ch)
            {
                starter.join(ch, mark);
            } else {
                self.marks[kept] = (class, mark);
                kept += 1;
                last = class;
            }
        }
        self.marks.truncate(kept);
    }

    fn emit(&mut self, emit: &mut impl FnMut(Scalar)) {
        if let Some(starter) = self.starter.take() {
            emit(starter);
        }
        for (_, mark) in self.marks.drain(..) {
            emit(mark);
        }
    }
}
