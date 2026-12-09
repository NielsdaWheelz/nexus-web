//! Code-point coordinates for reader text and quotes.

pub mod canonical;
pub mod quote;
mod unicode;

#[cfg(feature = "native")]
mod bindings;
#[cfg(feature = "native")]
mod html;

#[cfg(feature = "native")]
uniffi::setup_scaffolding!();
