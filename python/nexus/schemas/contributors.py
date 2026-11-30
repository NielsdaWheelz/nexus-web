"""Contributor search, detail and works responses."""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import Field

from nexus.schemas.closed import Closed
from nexus.schemas.contributor_credit import ContributorCreditOut
from nexus.schemas.media_summary import MediaSummaryOut
from nexus.services.contributor_taxonomy import ContributorRole
from nexus.services.sealed_handles import DiscoveryTargetHandle


class ContributorWorkExampleOut(Closed):
    title: str
    href: str


class ContributorSearchItemOut(Closed):
    handle: str
    href: str
    display_name: str
    work_count: int
    work_examples: list[ContributorWorkExampleOut] = Field(max_length=2)
    matched_alias: str | None


class ContributorSearchPageOut(Closed):
    contributors: list[ContributorSearchItemOut]
    next_cursor: str | None


class ContributorDetailOut(Closed):
    handle: str
    href: str
    display_name: str
    other_names: list[str]
    resource_ref: str
    action_ref: str


class ContributorRoleFactOut(Closed):
    credited_name: str
    role: ContributorRole
    raw_role: str | None


class MediaContributorWorkItemOut(Closed):
    kind: Literal["Media"] = "Media"
    media_summary: MediaSummaryOut
    href: str
    role_facts: list[ContributorRoleFactOut]
    action_ref: str


class PodcastContributorWorkItemOut(Closed):
    kind: Literal["Podcast"] = "Podcast"
    title: str
    href: str
    content_kind: str
    role_facts: list[ContributorRoleFactOut]
    resource_ref: str
    action_ref: str


class ExternalContributorWorkItemOut(Closed):
    """External identity: the sealed target acquires it; href retains provenance only."""

    kind: Literal["ExternalWork"] = "ExternalWork"
    title: str
    href: str
    target: DiscoveryTargetHandle
    content_kind: Literal["project_gutenberg_ebook"]
    contributors: list[ContributorCreditOut]
    role_facts: list[ContributorRoleFactOut]


ContributorWorkItemOut = Annotated[
    MediaContributorWorkItemOut | PodcastContributorWorkItemOut | ExternalContributorWorkItemOut,
    Field(discriminator="kind"),
]
