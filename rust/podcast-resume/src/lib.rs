//! Episode coordinates only. Hosts bind every fact to the account and episode, select the
//! newest account observation by revision, and fence the effects by occurrence and command.

#[cfg(feature = "native")]
uniffi::setup_scaffolding!();

#[cfg_attr(feature = "native", derive(uniffi::Record))]
#[cfg_attr(feature = "wasm", derive(serde::Deserialize, tsify::Tsify))]
#[cfg_attr(feature = "wasm", serde(deny_unknown_fields))]
#[cfg_attr(feature = "wasm", tsify(missing_as_null))]
pub struct ResumeFacts {
    #[cfg_attr(feature = "wasm", tsify(optional))]
    pub account: Option<AccountPlace>,
    /// Original durable facts, oldest first. A later seek does not erase pending completion.
    pub pending: Vec<PendingPlace>,
    #[cfg_attr(feature = "wasm", tsify(optional))]
    pub loaded: Option<LoadedPlace>,
    #[cfg_attr(feature = "wasm", tsify(optional))]
    pub decoded_duration_ms: Option<i32>,
    /// None only before the gesture has an admitted epoch (or for a passive observation).
    #[cfg_attr(feature = "wasm", tsify(optional))]
    pub gesture_epoch: Option<i32>,
}

#[cfg_attr(feature = "native", derive(uniffi::Record))]
#[cfg_attr(feature = "wasm", derive(serde::Deserialize, tsify::Tsify))]
#[cfg_attr(feature = "wasm", serde(deny_unknown_fields))]
#[cfg_attr(feature = "wasm", tsify(missing_as_null))]
pub struct AccountPlace {
    #[cfg_attr(feature = "wasm", tsify(optional))]
    pub position_ms: Option<i32>,
    pub reset_epoch: i32,
    #[cfg_attr(feature = "wasm", tsify(optional))]
    pub override_revision: Option<i32>,
    pub override_status: OverrideStatus,
}

#[cfg_attr(feature = "native", derive(uniffi::Enum))]
#[cfg_attr(feature = "wasm", derive(serde::Deserialize, tsify::Tsify))]
pub enum OverrideStatus {
    Unset,
    Unread,
    Finished,
}

#[cfg_attr(feature = "native", derive(uniffi::Record))]
#[cfg_attr(feature = "wasm", derive(serde::Deserialize, tsify::Tsify))]
#[cfg_attr(feature = "wasm", serde(deny_unknown_fields))]
#[cfg_attr(feature = "wasm", tsify(missing_as_null))]
pub struct PendingPlace {
    pub position_ms: i32,
    #[cfg_attr(feature = "wasm", tsify(optional))]
    pub duration_ms: Option<i32>,
    pub reset_epoch: i32,
    pub kind: PendingKind,
}

#[cfg_attr(feature = "native", derive(uniffi::Enum))]
#[cfg_attr(feature = "wasm", derive(serde::Deserialize, tsify::Tsify))]
#[cfg_attr(feature = "wasm", serde(deny_unknown_fields, tag = "kind"))]
#[cfg_attr(feature = "wasm", tsify(missing_as_null))]
pub enum PendingKind {
    Sample,
    Terminal {
        #[cfg_attr(feature = "wasm", tsify(optional))]
        override_revision: Option<i32>,
    },
}

#[cfg_attr(feature = "native", derive(uniffi::Record))]
#[cfg_attr(feature = "wasm", derive(serde::Deserialize, tsify::Tsify))]
#[cfg_attr(feature = "wasm", serde(deny_unknown_fields))]
pub struct LoadedPlace {
    pub position_ms: i32,
    pub reset_epoch: i32,
    pub ended: bool,
    pub unsaved_movement: bool,
    /// The observation is newer than the one applied to this load.
    pub observation_is_newer: bool,
}

#[cfg_attr(feature = "native", derive(uniffi::Enum))]
#[cfg_attr(feature = "wasm", derive(serde::Deserialize, tsify::Tsify))]
#[cfg_attr(feature = "wasm", serde(deny_unknown_fields, tag = "kind"))]
pub enum ResumeIntent {
    Open,
    RestorePaused,
    Resume,
    Explicit { position_ms: i32 },
    ObserveAccount,
}

#[cfg_attr(feature = "native", derive(uniffi::Enum))]
#[cfg_attr(feature = "wasm", derive(serde::Serialize, tsify::Tsify))]
#[cfg_attr(feature = "wasm", serde(tag = "kind"))]
pub enum ResumeDecision {
    Keep,
    Position { position_ms: i32 },
    PauseAt { position_ms: i32 },
}

#[derive(Debug)]
#[cfg_attr(feature = "native", derive(uniffi::Error))]
pub enum ResumeError {
    NegativeFact,
}

impl std::fmt::Display for ResumeError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("negative episode resume coordinate or revision")
    }
}

impl std::error::Error for ResumeError {}

#[cfg_attr(feature = "native", uniffi::export)]
pub fn choose_resume(
    facts: ResumeFacts,
    intent: ResumeIntent,
) -> Result<ResumeDecision, ResumeError> {
    let ResumeFacts {
        account,
        pending,
        loaded,
        decoded_duration_ms,
        gesture_epoch,
    } = facts;
    if [
        account.as_ref().and_then(|place| place.position_ms),
        account.as_ref().map(|place| place.reset_epoch),
        account.as_ref().and_then(|place| place.override_revision),
        loaded.as_ref().map(|place| place.position_ms),
        loaded.as_ref().map(|place| place.reset_epoch),
        decoded_duration_ms,
        gesture_epoch,
        match intent {
            ResumeIntent::Explicit { position_ms } => Some(position_ms),
            _ => None,
        },
    ]
    .into_iter()
    .flatten()
    .any(|value| value < 0)
        || pending.iter().any(|place| {
            place.position_ms < 0
                || place.reset_epoch < 0
                || place.duration_ms.is_some_and(|duration| duration < 0)
                || matches!(place.kind, PendingKind::Terminal { override_revision: Some(revision) } if revision < 0)
        })
    {
        return Err(ResumeError::NegativeFact);
    }

    let clamp = |position| decoded_duration_ms.map_or(position, |end| i32::min(position, end));
    let epoch = account.as_ref().map_or(0, |place| place.reset_epoch);
    let raw = account
        .as_ref()
        .and_then(|place| place.position_ms)
        .unwrap_or(0);
    let position = |ms| ResumeDecision::Position {
        position_ms: clamp(ms),
    };

    if loaded
        .as_ref()
        .is_some_and(|place| place.reset_epoch < epoch)
    {
        return Ok(ResumeDecision::PauseAt {
            position_ms: clamp(raw),
        });
    }
    if matches!(intent, ResumeIntent::ObserveAccount)
        || gesture_epoch.is_some_and(|original| original < epoch)
    {
        return Ok(ResumeDecision::Keep);
    }
    if let ResumeIntent::Explicit { position_ms } = intent {
        return Ok(position(position_ms));
    }

    if let (ResumeIntent::Resume, Some(place)) = (intent, loaded) {
        return Ok(
            if place.ended || decoded_duration_ms.is_some_and(|end| place.position_ms >= end) {
                position(0)
            } else if !place.unsaved_movement && place.observation_is_newer {
                position(raw)
            } else {
                ResumeDecision::Keep
            },
        );
    }

    if matches!(
        account.as_ref().map(|place| &place.override_status),
        Some(OverrideStatus::Finished)
    ) {
        return Ok(position(0));
    }
    let override_revision = account.as_ref().and_then(|place| place.override_revision);
    let mut newest = raw;
    for place in pending
        .into_iter()
        .filter(|place| place.reset_epoch == epoch)
    {
        match place.kind {
            PendingKind::Terminal {
                override_revision: expected,
            } if expected == override_revision => {
                return Ok(position(0));
            }
            PendingKind::Terminal { .. } => {}
            PendingKind::Sample => {
                if place
                    .duration_ms
                    .filter(|&ms| ms > 0)
                    .or(decoded_duration_ms.filter(|&ms| ms > 0))
                    .is_some_and(|duration| {
                        100 * i64::from(place.position_ms) >= 95 * i64::from(duration)
                    })
                {
                    return Ok(position(0));
                }
                newest = place.position_ms;
            }
        }
    }
    Ok(position(newest))
}

#[cfg(feature = "wasm")]
mod wasm {
    use super::{ResumeDecision, ResumeFacts, ResumeIntent, choose_resume};
    use tsify::Ts;
    use wasm_bindgen::prelude::*;

    #[wasm_bindgen(js_name = choose_resume)]
    pub fn choose(
        facts: Ts<ResumeFacts>,
        intent: Ts<ResumeIntent>,
    ) -> Result<Ts<ResumeDecision>, JsError> {
        let facts = facts.to_rust()?;
        let intent = intent.to_rust()?;
        let decision = choose_resume(facts, intent)?;
        Ok(Ts::from_rust(&decision)?)
    }
}
