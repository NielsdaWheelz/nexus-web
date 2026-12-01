"""Nexus command-line entrypoints."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from uuid import UUID

from sqlalchemy import text

from nexus.db.engine import bind_database_role
from nexus.db.session import get_session_factory
from nexus.errors import ApiError
from nexus.services.generation.ledger import generation_history
from nexus.services.gutenberg import sync_project_gutenberg_catalog


def main() -> None:
    parser = argparse.ArgumentParser(prog="nexus")
    subparsers = parser.add_subparsers(dest="command", required=True)
    history_parser = subparsers.add_parser(
        "generation-history", help="inspect one closed generation's audit facts"
    )
    history_parser.add_argument("generation_id", type=UUID)
    repair_parser = subparsers.add_parser(
        "native-repair", help="reconcile and resume one job held on native execution closure"
    )
    repair_parser.add_argument("job_id", type=UUID)
    subparsers.add_parser("memory-capture-status", help="inspect pending shared-memory capture")
    capture_retry = subparsers.add_parser(
        "memory-capture-retry", help="clear one repaired capture diagnostic"
    )
    capture_retry.add_argument("capture_id", type=UUID)
    capture_retry.add_argument("export_seq", type=int)
    capture_enroll = subparsers.add_parser(
        "memory-capture-enroll-retained",
        help="freeze one stopped owner's retained turns before first capture",
    )
    capture_enroll.add_argument("owner_user_id", type=UUID)
    capture_enroll.add_argument("--expect-count", type=int, required=True)
    capture_enroll.add_argument("--expect-next-seq", type=int, required=True)
    capture_enroll.add_argument("--expect-deletion-revision", type=int, required=True)
    subparsers.add_parser(
        "sync-gutenberg-catalog",
        help="download the Project Gutenberg feed and reconcile the mirror",
    )
    epub = subparsers.add_parser("epub-repair", help="review or apply a retained EPUB projection")
    epub_commands = epub.add_subparsers(dest="action", required=True)
    preview = epub_commands.add_parser("preview")
    preview.add_argument("media_id", type=UUID)
    preview.add_argument("--projection", choices=("navigation", "apparatus"), required=True)
    apply = epub_commands.add_parser("apply")
    apply.add_argument("review_file", type=Path)
    for name in ("work", "library"):
        grants = subparsers.add_parser(f"{name}-grant", help=f"manage the jarvis {name} bearer")
        actions = grants.add_subparsers(dest="action", required=True)
        mint = actions.add_parser("mint", help="read signed-in owner's access token on stdin")
        mint.add_argument("--account", type=UUID, required=True)
        if name == "library":
            mint.add_argument("--tier", choices=("read", "curate"), required=True)
        revoke = actions.add_parser("revoke")
        revoke.add_argument("--account", type=UUID, required=True)
        revoke.add_argument("--grant", type=UUID, required=True)
    args = parser.parse_args()

    bind_database_role("maintenance")
    if args.command in (
        "memory-capture-status",
        "memory-capture-retry",
        "memory-capture-enroll-retained",
    ):
        from nexus.services import memory_capture

        try:
            if args.command == "memory-capture-retry":
                memory_capture.retry(args.capture_id, args.export_seq)
            elif args.command == "memory-capture-enroll-retained":
                receipt = memory_capture.enroll_retained(
                    args.owner_user_id,
                    expected_count=args.expect_count,
                    expected_next_seq=args.expect_next_seq,
                    expected_deletion_revision=args.expect_deletion_revision,
                )
                print(json.dumps(receipt, sort_keys=True))
            else:
                print(json.dumps(memory_capture.status(), sort_keys=True))
        except ValueError as error:
            raise SystemExit(str(error)) from None
        return
    if args.command == "epub-repair":
        from nexus.services.section_preparation import (
            EpubRepairReview,
            apply_epub_repair,
            preview_epub_repair,
        )

        try:
            if args.action == "preview":
                preview_epub_repair(args.media_id, args.projection, output=sys.stdout.buffer)
                return
            else:
                review = EpubRepairReview.model_validate_json(args.review_file.read_bytes())
                result = {"status": apply_epub_repair(review)}
        except ApiError as exc:
            raise SystemExit(f"{exc.code.value}: {exc.message}") from exc
        except (OSError, ValueError) as exc:
            raise SystemExit(str(exc)) from exc
        json.dump(result, sys.stdout, default=str, ensure_ascii=False, indent=2)
        sys.stdout.write("\n")
        return
    if args.command == "native-repair":
        from nexus.services.generation.native_execution import repair

        result = repair(args.job_id)
        print(json.dumps(result, sort_keys=True))
        raise SystemExit(1 if result["status"] == "still_held" else 0)
    db = get_session_factory()()
    try:
        if args.command in ("work-grant", "library-grant"):
            from nexus.services import integration_grants as grants

            family = grants.WORK if args.command == "work-grant" else grants.LIBRARY

            if args.action == "revoke":
                grants.revoke(db, args.account, args.grant, family)
            else:
                import asyncio

                from nexus.auth.verifier import TokenVerifier
                from nexus.config import get_settings

                settings = get_settings()
                verifier = TokenVerifier(
                    settings.supabase_jwks_url,
                    settings.supabase_issuer,
                    settings.supabase_audiences,
                )
                owner, _ = asyncio.run(verifier.verify(sys.stdin.readline().strip()))
                if owner != args.account:
                    raise SystemExit("signed-in account differs from requested account")
                grant, token = grants.mint(
                    db, owner, "jarvis" if family == grants.WORK else f"jarvis-library-{args.tier}"
                )
                print(f"grant {grant}", file=sys.stderr)
                print(token)
            return
        if args.command == "generation-history":
            db.execute(text("SET TRANSACTION READ ONLY"))
            try:
                record = generation_history(db, args.generation_id)
            except ValueError as exc:
                raise SystemExit(str(exc)) from exc
            if record is None:
                raise SystemExit(f"generation not found: {args.generation_id}")
            print(json.dumps(record, default=str, indent=2, sort_keys=True))
        else:
            print(json.dumps(sync_project_gutenberg_catalog(db), default=str, sort_keys=True))
    except ApiError as exc:
        raise SystemExit(f"{exc.code.value}: {exc.message}") from exc
    finally:
        db.close()
