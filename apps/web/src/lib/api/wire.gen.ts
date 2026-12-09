// GENERATED from the API wire schema by scripts/gen-wire.mjs; do not edit.
// Regenerate: cd apps/web && bun run gen:wire

export const WIRE_REVISION = 29;

export interface paths {
    "/assistant-writes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Assistant Writes */
        get: operations["list_assistant_writes_assistant_writes_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/assistant-writes/{tool_call_id}/undo": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Undo Assistant Write
         * @description Idempotent: an undone write answers 204 again.
         */
        post: operations["undo_assistant_write_assistant_writes__tool_call_id__undo_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/atlas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Read Atlas */
        get: operations["read_atlas_atlas_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/extension-sessions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Create Session
         * @description A new token per call; the extension keeps the last and may revoke any.
         */
        post: operations["create_session_auth_extension_sessions_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/extension-sessions/current": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Read Session
         * @description The account behind the bearer and the byte limits its captures must respect.
         */
        get: operations["read_session_auth_extension_sessions_current_get"];
        put?: never;
        post?: never;
        /**
         * Revoke Session
         * @description A revoked or unknown token is 401, which the extension reads as done.
         */
        delete: operations["revoke_session_auth_extension_sessions_current_delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/handoff-codes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Create Auth Handoff Code Route */
        post: operations["create_auth_handoff_code_route_auth_handoff_codes_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/handoff-codes/consume": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Consume Auth Handoff Code Route */
        post: operations["consume_auth_handoff_code_route_auth_handoff_codes_consume_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/authored/changes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Download */
        get: operations["download_authored_changes_get"];
        put?: never;
        /** Upload */
        post: operations["upload_authored_changes_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/authored/images/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Authored Image */
        get: operations["get_authored_image_authored_images__id__get"];
        /** Put Authored Image */
        put: operations["put_authored_image_authored_images__id__put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/authored/note-view/{block_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Note View */
        get: operations["note_view_authored_note_view__block_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/authored/replicas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Provision */
        post: operations["provision_authored_replicas_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/authored/scope-inputs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Scope Inputs */
        post: operations["scope_inputs_authored_scope_inputs_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/authored/scope-text": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Scope Text */
        post: operations["scope_text_authored_scope_text_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/authored/snapshot": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Snapshot */
        get: operations["snapshot_authored_snapshot_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/browse": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Browse Content */
        get: operations["browse_content_browse_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/browse/preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Browse Preview */
        get: operations["browse_preview_browse_preview_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/browse/selection": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Read Selection */
        get: operations["read_selection_browse_selection_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/browse/selection/refresh": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Refresh Selection */
        post: operations["refresh_selection_browse_selection_refresh_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/browse/selection/view": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** View Selection */
        post: operations["view_selection_browse_selection_view_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/chat-runs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Create Chat Run */
        post: operations["create_chat_run_chat_runs_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/chat-runs/{run_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Chat Run */
        get: operations["get_chat_run_chat_runs__run_id__get"];
        put?: never;
        post?: never;
        /** Delete Turn */
        delete: operations["delete_turn_chat_runs__run_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/chat-runs/{run_id}/cancel": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Cancel Chat Run */
        post: operations["cancel_chat_run_chat_runs__run_id__cancel_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/chat-runs/{run_id}/permissions/{permission_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Choose Permission */
        post: operations["choose_permission_chat_runs__run_id__permissions__permission_id__post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/chat-runs/{run_id}/reconcile": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Reconcile Chat Run */
        post: operations["reconcile_chat_run_chat_runs__run_id__reconcile_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/chat-runs/{run_id}/retry": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Retry Turn */
        post: operations["retry_turn_chat_runs__run_id__retry_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/chat-runs/{run_id}/start-fresh": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Start Fresh Antigravity Session */
        post: operations["start_fresh_antigravity_session_chat_runs__run_id__start_fresh_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/connection-discovery/scans": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Read Scan */
        get: operations["read_scan_connection_discovery_scans_get"];
        put?: never;
        /** Request Scan */
        post: operations["request_scan_connection_discovery_scans_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/consumption/activity": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Post Activity */
        post: operations["post_activity_consumption_activity_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/consumption/activity/device": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Activity Device */
        get: operations["get_activity_device_consumption_activity_device_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/consumption/collections": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Apply Collection Consumption */
        put: operations["apply_collection_consumption_consumption_collections_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/consumption/collections/prepare": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Prepare Collection Consumption */
        post: operations["prepare_collection_consumption_consumption_collections_prepare_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/consumption/collections/undo": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Undo Collection Consumption */
        put: operations["undo_collection_consumption_consumption_collections_undo_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/consumption/exclusions/{exclusion_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Exclude Session */
        put: operations["exclude_session_consumption_exclusions__exclusion_id__put"];
        post?: never;
        /** Restore Session */
        delete: operations["restore_session_consumption_exclusions__exclusion_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/consumption/record": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Record */
        get: operations["get_record_consumption_record_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/consumption/sittings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Sittings */
        get: operations["get_sittings_consumption_sittings_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/consumption/works/{media_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Work */
        get: operations["get_work_consumption_works__media_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/contributors": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Search Contributors */
        get: operations["search_contributors_contributors_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/contributors/{contributor_handle}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Contributor */
        get: operations["get_contributor_contributors__contributor_handle__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/contributors/{contributor_handle}/works": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Contributor Works */
        get: operations["list_contributor_works_contributors__contributor_handle__works_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/daily-brief": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Read Daily */
        get: operations["read_daily_daily_brief_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/daily-brief/refresh": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Refresh Daily */
        post: operations["refresh_daily_daily_brief_refresh_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/daily-brief/view": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** View Daily */
        post: operations["view_daily_daily_brief_view_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/extension/captures": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Create Capture */
        post: operations["create_capture_extension_captures_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/extension/captures/{session_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Delete Capture */
        delete: operations["delete_capture_extension_captures__session_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/extension/captures/{session_id}/confirm": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Confirm Capture */
        post: operations["confirm_capture_extension_captures__session_id__confirm_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/extension/items/{media_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Item */
        get: operations["get_item_extension_items__media_id__get"];
        put?: never;
        post?: never;
        /** Remove Item */
        delete: operations["remove_item_extension_items__media_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/extension/items/{media_id}/removal-preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Removal Preview */
        get: operations["removal_preview_extension_items__media_id__removal_preview_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/extension/libraries/{library_id}/items/{ref}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Set Item Library */
        put: operations["set_item_library_extension_libraries__library_id__items__ref__put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/extension/save-target": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Save Target */
        get: operations["save_target_extension_save_target_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/extension/sources": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Create Source */
        post: operations["create_source_extension_sources_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/extension/sources/{source_attempt_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Read Source */
        get: operations["read_source_extension_sources__source_attempt_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/feed-entries/{media_id}/removal-preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Entry Removal Preview */
        get: operations["entry_removal_preview_feed_entries__media_id__removal_preview_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/feed-entries/{media_id}/remove": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Remove Entry */
        post: operations["remove_entry_feed_entries__media_id__remove_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/feed-opml-imports": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Create Opml Import */
        post: operations["create_opml_import_feed_opml_imports_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/feed-opml-imports/{import_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Opml Import */
        get: operations["get_opml_import_feed_opml_imports__import_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/feed-opml-imports/{import_id}/cancel": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Cancel Opml Import */
        post: operations["cancel_opml_import_feed_opml_imports__import_id__cancel_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/feed-opml-imports/{import_id}/retry": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Retry Opml Import */
        post: operations["retry_opml_import_feed_opml_imports__import_id__retry_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/feeds": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Feeds */
        get: operations["list_feeds_feeds_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/feeds/action-facts/resolve": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Feed Action Facts */
        post: operations["feed_action_facts_feeds_action_facts_resolve_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/feeds/opml": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Export Opml */
        get: operations["export_opml_feeds_opml_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/feeds/opml/preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Preview Opml */
        post: operations["preview_opml_feeds_opml_preview_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/feeds/refresh": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Refresh Feeds */
        post: operations["refresh_feeds_feeds_refresh_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/feeds/resolve": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Resolve Feed */
        post: operations["resolve_feed_feeds_resolve_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/feeds/{feed_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Feed */
        get: operations["get_feed_feeds__feed_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/feeds/{feed_id}/entries": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Entries */
        get: operations["list_entries_feeds__feed_id__entries_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/feeds/{feed_id}/removal-preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Feed Removal Preview */
        get: operations["feed_removal_preview_feeds__feed_id__removal_preview_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/feeds/{feed_id}/stop": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Stop Feed */
        post: operations["stop_feed_feeds__feed_id__stop_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/imports": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Imports */
        get: operations["list_imports_imports_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/imports/dismissals": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Put Import Dismissals */
        put: operations["put_import_dismissals_imports_dismissals_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/imports/recent": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Recent Imports */
        get: operations["get_recent_imports_imports_recent_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/imports/summary": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Import Summary */
        get: operations["get_import_summary_imports_summary_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/imports/{ref}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Import */
        get: operations["get_import_imports__ref__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/imports/{ref}/history": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Import History */
        get: operations["get_import_history_imports__ref__history_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/ingest/email": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Post Email Ingest */
        post: operations["post_email_ingest_ingest_email_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/integrations/jarvis/library/account": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Account */
        get: operations["account_integrations_jarvis_library_account_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/integrations/jarvis/library/commands": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Submit */
        post: operations["submit_integrations_jarvis_library_commands_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/integrations/jarvis/library/commands/{command_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Lookup */
        get: operations["lookup_integrations_jarvis_library_commands__command_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/integrations/jarvis/library/commands/{command_id}/abort": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Abort */
        post: operations["abort_integrations_jarvis_library_commands__command_id__abort_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/integrations/jarvis/library/commands/{command_id}/confirm": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Confirm */
        post: operations["confirm_integrations_jarvis_library_commands__command_id__confirm_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/integrations/jarvis/library/document-search": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Document Search */
        post: operations["document_search_integrations_jarvis_library_document_search_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/integrations/jarvis/library/filing-context": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Filing Context */
        post: operations["filing_context_integrations_jarvis_library_filing_context_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/integrations/jarvis/library/imports/{ref}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Import Status */
        get: operations["import_status_integrations_jarvis_library_imports__ref__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/integrations/jarvis/library/inspect": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Inspect */
        post: operations["inspect_integrations_jarvis_library_inspect_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/integrations/jarvis/library/read": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Read */
        post: operations["read_integrations_jarvis_library_read_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/integrations/jarvis/library/relations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Relations */
        post: operations["relations_integrations_jarvis_library_relations_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/integrations/jarvis/library/resolve": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Resolve */
        post: operations["resolve_integrations_jarvis_library_resolve_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/integrations/jarvis/library/search": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Search */
        post: operations["search_integrations_jarvis_library_search_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/integrations/jarvis/work/claims": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Claim */
        post: operations["claim_integrations_jarvis_work_claims_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/integrations/jarvis/work/claims/{occurrence_id}/ack": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Ack */
        post: operations["ack_integrations_jarvis_work_claims__occurrence_id__ack_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/integrations/jarvis/work/claims/{occurrence_id}/text": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Claim Text */
        get: operations["claim_text_integrations_jarvis_work_claims__occurrence_id__text_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/integrations/jarvis/work/commands": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Command */
        post: operations["command_integrations_jarvis_work_commands_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/integrations/jarvis/work/items": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Items */
        get: operations["items_integrations_jarvis_work_items_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/integrations/jarvis/work/items/{item_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Item */
        get: operations["item_integrations_jarvis_work_items__item_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/lectern": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Lectern */
        get: operations["get_lectern_lectern_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/lectern/collections": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Append Collection Lectern */
        put: operations["append_collection_lectern_lectern_collections_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/lectern/collections/prepare": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Prepare Collection Lectern */
        post: operations["prepare_collection_lectern_lectern_collections_prepare_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/lectern/items/{media_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Place On Lectern */
        put: operations["place_on_lectern_lectern_items__media_id__put"];
        post?: never;
        /** Remove From Lectern */
        delete: operations["remove_from_lectern_lectern_items__media_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/lectern/items/{media_id}/position": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Move On Lectern */
        put: operations["move_on_lectern_lectern_items__media_id__position_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/lectern/quick-reads": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Quick Reads */
        get: operations["get_quick_reads_lectern_quick_reads_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/lectern/suggestions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Lectern Suggestions */
        get: operations["get_lectern_suggestions_lectern_suggestions_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/lectern/suggestions/refresh": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Refresh Lectern Suggestions */
        post: operations["refresh_lectern_suggestions_lectern_suggestions_refresh_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/lectern/suggestions/view": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Reconcile Lectern Suggestions */
        post: operations["reconcile_lectern_suggestions_lectern_suggestions_view_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/librarian/attachments/resolve": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Resolve Librarian Attachments */
        post: operations["resolve_librarian_attachments_librarian_attachments_resolve_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/librarian/messages": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Messages */
        get: operations["get_messages_librarian_messages_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/librarian/turns/resolve": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Resolve Librarian Turns */
        post: operations["resolve_librarian_turns_librarian_turns_resolve_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List Libraries
         * @description All first, then named libraries in name order.
         */
        get: operations["list_libraries_libraries_get"];
        put?: never;
        /** Create Library */
        post: operations["create_library_libraries_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries/destinations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List Destinations
         * @description The complete named libraries the viewer may file into.
         */
        get: operations["list_destinations_libraries_destinations_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries/invites": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Viewer Invitations */
        get: operations["list_viewer_invitations_libraries_invites_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries/invites/{invitation_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Revoke Invitation */
        delete: operations["revoke_invitation_libraries_invites__invitation_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries/invites/{invitation_id}/accept": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Accept Invitation */
        post: operations["accept_invitation_libraries_invites__invitation_id__accept_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries/invites/{invitation_id}/decline": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Decline Invitation */
        post: operations["decline_invitation_libraries_invites__invitation_id__decline_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries/placements/{ref}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List Placements
         * @description Where one media sits among the viewer's libraries.
         */
        get: operations["list_placements_libraries_placements__ref__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries/{library_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Library
         * @description Members only; anyone else gets 404.
         */
        get: operations["get_library_libraries__library_id__get"];
        put?: never;
        post?: never;
        /** Delete Library */
        delete: operations["delete_library_libraries__library_id__delete"];
        options?: never;
        head?: never;
        /** Rename Library */
        patch: operations["rename_library_libraries__library_id__patch"];
        trace?: never;
    };
    "/libraries/{library_id}/entries": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List Entries
         * @description `sort` and `projection`: see `library_listing`.
         */
        get: operations["list_entries_libraries__library_id__entries_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries/{library_id}/entries/{entry_id}/position": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Move Entry */
        put: operations["move_entry_libraries__library_id__entries__entry_id__position_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries/{library_id}/feed-imports": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Create Feed Import */
        post: operations["create_feed_import_libraries__library_id__feed_imports_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries/{library_id}/feed-imports/{import_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Feed Import */
        get: operations["get_feed_import_libraries__library_id__feed_imports__import_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries/{library_id}/feed-imports/{import_id}/cancel": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Cancel Feed Import */
        post: operations["cancel_feed_import_libraries__library_id__feed_imports__import_id__cancel_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries/{library_id}/feed-imports/{import_id}/retry": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Retry Feed Import */
        post: operations["retry_feed_import_libraries__library_id__feed_imports__import_id__retry_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries/{library_id}/feed-subscriptions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Create Feed Subscription */
        post: operations["create_feed_subscription_libraries__library_id__feed_subscriptions_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries/{library_id}/feeds": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Library Feeds */
        get: operations["library_feeds_libraries__library_id__feeds_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries/{library_id}/feeds/{feed_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Library Feed */
        get: operations["library_feed_libraries__library_id__feeds__feed_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries/{library_id}/invites": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Invitations */
        get: operations["list_invitations_libraries__library_id__invites_get"];
        put?: never;
        /** Create Invitation */
        post: operations["create_invitation_libraries__library_id__invites_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries/{library_id}/items/{ref}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Place Item */
        put: operations["place_item_libraries__library_id__items__ref__put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries/{library_id}/members": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Members */
        get: operations["list_members_libraries__library_id__members_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries/{library_id}/members/{user_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Remove Member */
        delete: operations["remove_member_libraries__library_id__members__user_id__delete"];
        options?: never;
        head?: never;
        /** Set Member Role */
        patch: operations["set_member_role_libraries__library_id__members__user_id__patch"];
        trace?: never;
    };
    "/libraries/{library_id}/membership": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Leave Library */
        delete: operations["leave_library_libraries__library_id__membership_delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries/{library_id}/metadata": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Library Metadata */
        get: operations["get_library_metadata_libraries__library_id__metadata_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries/{library_id}/order": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Library Order */
        get: operations["get_library_order_libraries__library_id__order_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries/{library_id}/suggestions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Suggestions
         * @description The library's Reading Slate.
         */
        get: operations["get_suggestions_libraries__library_id__suggestions_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries/{library_id}/suggestions/refresh": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Refresh Library Suggestions */
        post: operations["refresh_library_suggestions_libraries__library_id__suggestions_refresh_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries/{library_id}/suggestions/view": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Reconcile Library Suggestions */
        post: operations["reconcile_library_suggestions_libraries__library_id__suggestions_view_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/libraries/{library_id}/transfer-ownership": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Transfer Ownership */
        post: operations["transfer_ownership_libraries__library_id__transfer_ownership_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/livez": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Liveness
         * @description Prove only that this API process can serve a request.
         */
        get: operations["get_liveness_livez_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/llm-catalog": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Llm Catalog
         * @description Return exact selectable and visible-ineligible generation facts.
         */
        get: operations["get_llm_catalog_llm_catalog_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Me
         * @description Get current user information.
         *
         *     Requires authentication. Returns the authenticated user's ID,
         *     default library ID, email, display name, and the email import address
         *     to its configured owner.
         */
        get: operations["get_me_me_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * Patch Me
         * @description Update supplied user profile fields.
         */
        patch: operations["patch_me_me_patch"];
        trace?: never;
    };
    "/me/chat-selection": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Chat Selection */
        get: operations["get_chat_selection_me_chat_selection_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/me/nexus-ranking": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Nexus Ranking
         * @description The viewer's whole Nexus usage map, read once per palette open.
         */
        get: operations["get_nexus_ranking_me_nexus_ranking_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/me/nexus-selections": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Post Nexus Selection
         * @description Record one accepted internal Nexus selection for the current viewer.
         */
        post: operations["post_nexus_selection_me_nexus_selections_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/me/playback-session": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Playback Session */
        get: operations["get_playback_session_me_playback_session_get"];
        /** Put Playback Session */
        put: operations["put_playback_session_me_playback_session_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/me/reader-profile": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Reader Profile
         * @description Get reader profile (per-user defaults). Returns defaults when none exists.
         */
        get: operations["get_reader_profile_me_reader_profile_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * Patch Reader Profile
         * @description Update reader profile (partial).
         */
        patch: operations["patch_reader_profile_me_reader_profile_patch"];
        trace?: never;
    };
    "/me/workspace-presentations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Post Workspace Presentations
         * @description Read ordered, visible destination identities without loading their content.
         */
        post: operations["post_workspace_presentations_me_workspace_presentations_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/me/workspace-session": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Workspace Session
         * @description This device's own workspace session and the newest one saved elsewhere.
         */
        get: operations["get_workspace_session_me_workspace_session_get"];
        /**
         * Put Workspace Session
         * @description Replace this device's workspace session (last write wins).
         */
        put: operations["put_workspace_session_me_workspace_session_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/from-url": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Create From Url
         * @description Accept a url; resolve its attempt before opening a potentially deduplicated media.
         */
        post: operations["create_from_url_media_from_url_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/from-x-capture": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Create From X Capture */
        post: operations["create_from_x_capture_media_from_x_capture_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/image": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Proxied Image
         * @description Proxy one external image behind SSRF validation; the browser caches it for a day.
         */
        get: operations["get_proxied_image_media_image_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/observations/resolve": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Resolve Media Observations
         * @description Input order; absent and unreadable media both resolve to null.
         */
        post: operations["resolve_media_observations_media_observations_resolve_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/source-attempts/{source_attempt_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Read Source Attempt */
        get: operations["read_source_attempt_media_source_attempts__source_attempt_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/summaries/resolve": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Resolve Media Summaries
         * @description Input order; an id the viewer cannot read resolves to null.
         */
        post: operations["resolve_media_summaries_media_summaries_resolve_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/transcript/forecasts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Forecast Podcast Transcripts */
        post: operations["forecast_podcast_transcripts_media_transcript_forecasts_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/transcript/request/batch": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Request Podcast Transcript Batch */
        post: operations["request_podcast_transcript_batch_media_transcript_request_batch_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/uploads": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Create Upload */
        post: operations["create_upload_media_uploads_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/uploads/{session_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Delete Upload */
        delete: operations["delete_upload_media_uploads__session_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/uploads/{session_id}/confirm": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Confirm Upload */
        post: operations["confirm_upload_media_uploads__session_id__confirm_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{media_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Media
         * @description 404 when the media does not exist or the viewer cannot read it.
         */
        get: operations["get_media_media__media_id__get"];
        put?: never;
        post?: never;
        /**
         * Remove Media
         * @description Idempotent: a media the viewer cannot read is already removed (204); one reachable
         *     only through a system library is 403.
         */
        delete: operations["remove_media_media__media_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{media_id}/assets/{asset_key}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Epub Asset
         * @description Serve one private EPUB image asset; the service owns every policy decision.
         */
        get: operations["get_epub_asset_media__media_id__assets__asset_key__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{media_id}/document-map": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Reader Document Map */
        get: operations["get_reader_document_map_media__media_id__document_map_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{media_id}/embeds/{occurrence_id}/retry": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Retry Embedded Quote */
        post: operations["retry_embedded_quote_media__media_id__embeds__occurrence_id__retry_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{media_id}/file": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Media File
         * @description A short-lived signed download URL: url and expires_at.
         */
        get: operations["get_media_file_media__media_id__file_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{media_id}/finish": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Finish */
        post: operations["finish_media__media_id__finish_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{media_id}/finish/undo": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Undo Finish */
        post: operations["undo_finish_media__media_id__finish_undo_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{media_id}/listening-state": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Put Listening State */
        put: operations["put_listening_state_media__media_id__listening_state_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{media_id}/metadata-enrichment": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Enrich Media Metadata
         * @description A resend after the job landed answers that job (it is newer than ``expected_job_id``).
         */
        post: operations["enrich_media_metadata_media__media_id__metadata_enrichment_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{media_id}/metadata-enrichment/{job_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Media Metadata Operation */
        get: operations["get_media_metadata_operation_media__media_id__metadata_enrichment__job_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{media_id}/natural-end": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Settle Natural End */
        post: operations["settle_natural_end_media__media_id__natural_end_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{media_id}/part": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Part */
        get: operations["get_part_media__media_id__part_get"];
        /** Update Part */
        put: operations["update_part_media__media_id__part_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{media_id}/player": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Player */
        get: operations["get_player_media__media_id__player_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{media_id}/progress/reset": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Reset Progress */
        post: operations["reset_progress_media__media_id__progress_reset_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{media_id}/reader": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Reader Document
         * @description The whole publication the reader mounts, from one snapshot.
         */
        get: operations["get_reader_document_media__media_id__reader_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{media_id}/reader-apparatus/{item_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Reader Apparatus Detail
         * @description Complete source-note targets; no locator repair or reading-progress write.
         */
        get: operations["get_reader_apparatus_detail_media__media_id__reader_apparatus__item_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{media_id}/reader-state": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Reader State */
        get: operations["get_reader_state_media__media_id__reader_state_get"];
        /** Put Reader State */
        put: operations["put_reader_state_media__media_id__reader_state_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{media_id}/refresh": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Refresh Source */
        post: operations["refresh_source_media__media_id__refresh_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{media_id}/removal-preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Media Removal Preview */
        get: operations["media_removal_preview_media__media_id__removal_preview_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{media_id}/repair": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Repair Media
         * @description Requeue the exact dead job the viewer inspected: source or search.
         */
        post: operations["repair_media_media__media_id__repair_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{media_id}/retry": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Retry Source */
        post: operations["retry_source_media__media_id__retry_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{media_id}/transcript/request": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Request Media Transcript
         * @description 202 when it enqueued work, else 200.
         */
        post: operations["request_media_transcript_media__media_id__transcript_request_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{media_id}/unread": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Mark Unread */
        post: operations["mark_unread_media__media_id__unread_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{source_media_id}/part-candidates/{candidate_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Candidate */
        get: operations["get_candidate_media__source_media_id__part_candidates__candidate_id__get"];
        /** Decide Candidate */
        put: operations["decide_candidate_media__source_media_id__part_candidates__candidate_id__put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{source_media_id}/part-discovery": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Discover Parts */
        post: operations["discover_parts_media__source_media_id__part_discovery_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{source_media_id}/parts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Parts */
        get: operations["list_parts_media__source_media_id__parts_get"];
        put?: never;
        /** Create Part */
        post: operations["create_part_media__source_media_id__parts_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{source_media_id}/parts/prepare": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Prepare Parts */
        post: operations["prepare_parts_media__source_media_id__parts_prepare_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/media/{source_media_id}/parts/preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Preview Part */
        post: operations["preview_part_media__source_media_id__parts_preview_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/offline-catalog": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Offline Catalog */
        get: operations["get_offline_catalog_offline_catalog_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/oracle/readings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Oracle Readings */
        get: operations["list_oracle_readings_oracle_readings_get"];
        put?: never;
        /** Create Oracle Reading */
        post: operations["create_oracle_reading_oracle_readings_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/oracle/readings/{reading_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Oracle Reading */
        get: operations["get_oracle_reading_oracle_readings__reading_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/oracle/readings/{reading_id}/concordance": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Oracle Concordance */
        get: operations["get_oracle_concordance_oracle_readings__reading_id__concordance_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/pins/check": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Check */
        post: operations["check_pins_check_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/pins/component": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Component */
        get: operations["component_pins_component_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/pins/manifest": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Manifest */
        get: operations["manifest_pins_manifest_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/pins/migration/verify": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Verify */
        post: operations["verify_pins_migration_verify_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/playback/snapshot": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Capture Playback Snapshot */
        post: operations["capture_playback_snapshot_playback_snapshot_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/podcast-episodes/resolve": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Resolve Podcast Episode */
        post: operations["resolve_podcast_episode_podcast_episodes_resolve_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/podcasts/{podcast_id}/settings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Podcast Settings */
        get: operations["get_podcast_settings_podcasts__podcast_id__settings_get"];
        /** Put Podcast Settings */
        put: operations["put_podcast_settings_podcasts__podcast_id__settings_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/public/resource-share": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Public Resource Share */
        get: operations["get_public_resource_share_public_resource_share_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/public/resource-share/apparatus/{ordinal}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Public Resource Share Apparatus */
        get: operations["get_public_resource_share_apparatus_public_resource_share_apparatus__ordinal__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/public/resource-share/assets/{ordinal}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Public Resource Share Asset */
        get: operations["get_public_resource_share_asset_public_resource_share_assets__ordinal__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/public/resource-share/document": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Public Resource Share Document */
        get: operations["get_public_resource_share_document_public_resource_share_document_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/public/resource-share/file": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Public Resource Share File */
        get: operations["get_public_resource_share_file_public_resource_share_file_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/readyz": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Readiness
         * @description Prove bounded database reachability and exact schema identity.
         */
        get: operations["get_readiness_readyz_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/resource-graph/connections/children/query": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Query Remote Children */
        post: operations["query_remote_children_resource_graph_connections_children_query_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/resource-graph/connections/query": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Query Connections */
        post: operations["query_connections_resource_graph_connections_query_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/resource-graph/connections/resolve": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Resolve Connections */
        post: operations["resolve_connections_resource_graph_connections_resolve_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/resource-graph/facts/{edge_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Remove Fact
         * @description Idempotent: an absent fact is 204 again. Only discovery and assistant facts.
         */
        delete: operations["remove_fact_resource_graph_facts__edge_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/resource-items/source-targets/resolve": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Resolve Source Target */
        post: operations["resolve_source_target_resource_items_source_targets_resolve_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/resource-items/targets/ranked": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Ranked Resource Targets */
        post: operations["ranked_resource_targets_resource_items_targets_ranked_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/resource-items/targets/search": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Search Resource Targets */
        post: operations["search_resource_targets_resource_items_targets_search_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/resource-items/{resource_ref}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Resource Item
         * @description An invisible ref answers 200 with ``missing: true``.
         */
        get: operations["get_resource_item_resource_items__resource_ref__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/resource-items/{resource_ref}/actions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Resource Actions
         * @description The viewer's verbs on one ref now; an invisible ref has none.
         */
        get: operations["get_resource_actions_resource_items__resource_ref__actions_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/resource-items/{resource_ref}/shares": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Resource Shares */
        get: operations["get_resource_shares_resource_items__resource_ref__shares_get"];
        put?: never;
        /** Create Resource Share */
        post: operations["create_resource_share_resource_items__resource_ref__shares_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/resource-shares/{grant_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Delete Resource Share
         * @description Revoke or decline; absent or not the viewer's is 204 too.
         */
        delete: operations["delete_resource_share_resource_shares__grant_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/search": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Search */
        get: operations["search_search_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/search/preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Search Preview */
        get: operations["search_preview_search_preview_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/stream/chat-runs/{run_id}/events": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Stream Chat Run Events
         * @description Each committed run event after ``after``, then ``done``; advisories carry no id.
         *
         *     Every read re-asserts the viewer's ownership in its own session, so no event crosses
         *     the stream after ownership or visibility is revoked.
         */
        get: operations["stream_chat_run_events_stream_chat_runs__run_id__events_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/telemetry/client-defects": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Post Client Defect
         * @description Log a client's render failure with the request id it came from, if any.
         */
        post: operations["post_client_defect_telemetry_client_defects_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/users/search": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Search Users
         * @description Display name contains `q` (at least 3 characters), or email is exactly `q`.
         */
        get: operations["search_users_users_search_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/version": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Version
         * @description Return only the immutable, image-baked release contract.
         */
        get: operations["get_version_version_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/x/captures/save-state": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Read Save State */
        post: operations["read_save_state_x_captures_save_state_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/x/captures/{capture_id}/archive": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Read Archive */
        get: operations["read_archive_x_captures__capture_id__archive_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/x/captures/{capture_id}/assets/{asset_key}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Read Asset */
        get: operations["read_asset_x_captures__capture_id__assets__asset_key__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/x/captures/{capture_id}/document-map": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Read Capture Map */
        get: operations["read_capture_map_x_captures__capture_id__document_map_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/x/captures/{capture_id}/reader": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Read Capture */
        get: operations["read_capture_x_captures__capture_id__reader_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/x/captures/{capture_id}/reader-state": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Capture Cursor */
        get: operations["get_capture_cursor_x_captures__capture_id__reader_state_get"];
        /** Put Capture Cursor */
        put: operations["put_capture_cursor_x_captures__capture_id__reader_state_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/x/captures/{capture_id}/retry-images": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Retry Archive */
        post: operations["retry_archive_x_captures__capture_id__retry_images_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /** Abort */
        Abort: {
            /** Arguments */
            arguments: {
                [key: string]: components["schemas"]["JsonValue"];
            };
            /**
             * Operation
             * @enum {string}
             */
            operation: "place" | "undo_filing" | "import_url" | "import_file" | "cite";
            /**
             * Reason
             * @enum {string}
             */
            reason: "source_unavailable" | "attachment_unavailable" | "attachment_changed";
        };
        /** AcceptedChanges */
        AcceptedChanges: {
            /** Accepted Command Seq */
            accepted_command_seq: string;
            /** Head Cursor */
            head_cursor: string;
        };
        /** AcceptedChatAdmission */
        AcceptedChatAdmission: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Accepted";
            turn: components["schemas"]["ChatRunResponse"];
        };
        /** Ack */
        Ack: {
            /**
             * Disposition
             * @enum {string}
             */
            disposition: "published" | "discarded";
        };
        /** ActivityReceiptOut */
        ActivityReceiptOut: {
            /**
             * Capture Key
             * Format: uuid
             */
            capture_key: string;
            /** Reason */
            reason: ("device_changed" | "source_unavailable" | "clock" | "overlap" | "changed_facts" | "malformed") | null;
            /**
             * Status
             * @enum {string}
             */
            status: "stored" | "already_stored" | "refused";
        };
        /** ActivityReceiptsOut */
        ActivityReceiptsOut: {
            /** Receipts */
            receipts: components["schemas"]["ActivityReceiptOut"][];
        };
        /**
         * ActivityRecordIn
         * @description A batch of one media, modality and device class; the device is the header the bff
         *     stamps (I13).
         */
        ActivityRecordIn: {
            /** Batch */
            batch: components["schemas"]["ReadingActivityBatchIn"] | components["schemas"]["ListeningActivityBatchIn"] | components["schemas"]["ViewingActivityBatchIn"];
            /** Device Binding */
            device_binding: string;
            /**
             * Device Class
             * @enum {string}
             */
            device_class: "Desktop" | "Mobile";
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
        };
        /**
         * AfterPlacement
         * @description After this media's visible row; first when it has none.
         */
        AfterPlacement: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "After";
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
        };
        /** AntigravityPersonalRoute */
        AntigravityPersonalRoute: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "AntigravityPersonal";
        };
        /** AntigravityPersonalSelection */
        AntigravityPersonalSelection: {
            /** Model */
            model: string;
            /** Reasoning */
            reasoning: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            route: "AntigravityPersonal";
        };
        /**
         * ApiErrorCode
         * @description ``E_CATEGORY_NAME``; each member carries its HTTP status.
         * @enum {string}
         */
        ApiErrorCode: "E_UNAUTHENTICATED" | "E_FORBIDDEN" | "E_INTERNAL_ONLY" | "E_DEFAULT_LIBRARY_FORBIDDEN" | "E_LIBRARY_FORBIDDEN" | "E_OWNER_REQUIRED" | "E_OWNER_EXIT_FORBIDDEN" | "E_NOT_FOUND" | "E_LIBRARY_NOT_FOUND" | "E_MEDIA_NOT_FOUND" | "E_MESSAGE_NOT_FOUND" | "E_USER_NOT_FOUND" | "E_INVITE_NOT_FOUND" | "E_UPLOAD_SESSION_NOT_FOUND" | "E_IMPORT_NOT_FOUND" | "E_FEED_UNAVAILABLE" | "E_FEED_IDENTITY_CONFLICT" | "E_FEED_ITEMS_SKIPPED" | "E_FEED_SUBSCRIPTION_ACTIVE" | "E_FEED_CHOICE_REQUIRED" | "E_FEED_PRIVATE_SOURCE" | "E_INVALID_REQUEST" | "E_NAME_INVALID" | "E_INVALID_KIND" | "E_INVALID_CONTENT_TYPE" | "E_FILE_TOO_LARGE" | "E_CAPTURE_TOO_LARGE" | "E_INVALID_FILE_TYPE" | "E_STORAGE_MISSING" | "E_SOURCE_INTEGRITY" | "E_INVALID_CURSOR" | "E_INVALID_BROWSE_QUERY" | "E_INVALID_DISCOVERY_TARGET" | "E_BRANCH_PATH_INVALID" | "E_BRANCH_ANCHOR_INVALID" | "E_EMPTY_NOTE_BODY" | "E_INVITE_ALREADY_EXISTS" | "E_INVITE_MEMBER_EXISTS" | "E_INVITE_NOT_PENDING" | "E_OWNERSHIP_TRANSFER_INVALID" | "E_NOTE_CONFLICT" | "E_AUTHORED_IMAGE_CONFLICT" | "E_RESOURCE_CONFLICT" | "E_WRITING_DEPENDENCY_GONE" | "E_READER_PROFILE_CONFLICT" | "E_READER_STATE_CONFLICT" | "E_READER_CONTENT_CHANGED" | "E_ACTIVITY_CAPTURE_CONFLICT" | "E_SELECTION_CHANGED" | "E_PODCAST_EPISODE_IDENTITY_CONFLICT" | "E_SOURCE_IMPORT_ACTIVE" | "E_SOURCE_TARGET_AMBIGUOUS" | "E_CAPTURE_TARGET_CHANGED" | "E_UPLOAD_CAPABILITY_EXPIRED" | "E_UPLOAD_GENERATION_STALE" | "E_UPLOAD_ALREADY_PUBLISHED" | "E_UPLOAD_INTENT_MISMATCH" | "E_PART_SOURCE_PINNED" | "E_PART_CONFLICT" | "E_PART_SELECTION_INVALID" | "E_QUOTE_AMBIGUOUS" | "E_QUOTE_NOT_FOUND" | "E_HIGHLIGHT_INVALID_RANGE" | "E_HIGHLIGHT_CONFLICT" | "E_MEDIA_NOT_READY" | "E_READER_APPARATUS_STATE_MISSING" | "E_APP_SEARCH_FAILED" | "E_EMBEDDING_PROVIDER_UNAVAILABLE" | "E_EMBEDDING_NOT_CONFIGURED" | "E_SEARCH_TIMEOUT" | "E_MESSAGE_TOO_LONG" | "E_RATE_LIMITED" | "E_CHAT_CREATION_STALE" | "E_READER_SELECTION_NOT_FOUND" | "E_READER_SELECTION_GEOMETRY_ONLY" | "E_READER_SELECTION_TOO_LARGE" | "E_READER_SELECTION_STALE" | "E_READER_SELECTION_PARTIAL_TABLE" | "E_MEDIA_DELETING" | "E_STALE_LISTENING_REVISION" | "E_LIMIT" | "E_CLIENT_DISCONNECT" | "E_WIRE_MISMATCH" | "E_RETRY_INVALID_STATE" | "E_RETRY_NOT_ALLOWED" | "E_REPAIR_NOT_ALLOWED" | "E_ARCHIVE_UNSAFE" | "E_BROWSE_PROVIDER_UNAVAILABLE" | "E_BROWSE_PROVIDER_RATE_LIMITED" | "E_BROWSE_PROVIDER_QUOTA_EXHAUSTED" | "E_PODCAST_PROVIDER_UNAVAILABLE" | "E_X_PROVIDER_UNAVAILABLE" | "E_X_PROVIDER_CREDITS_DEPLETED" | "E_X_PROVIDER_AUTH_REJECTED" | "E_X_PROVIDER_RATE_LIMITED" | "E_X_PROVIDER_TIMEOUT" | "E_X_POST_UNAVAILABLE" | "E_X_ARTICLE_POST_LINK_REQUIRED" | "E_X_ARTICLE_BODY_UNAVAILABLE" | "E_X_ARTICLE_IDENTITY_CHANGED" | "E_X_IDENTITY_CONFLICT" | "E_X_SOURCE_CONFLICT" | "E_TRANSCRIPTION_FAILED" | "E_TRANSCRIPTION_TIMEOUT" | "E_DIARIZATION_FAILED" | "E_TRANSCRIPT_UNAVAILABLE" | "E_EPISODE_DOWNLOAD_CHANGED" | "E_PDF_PASSWORD_REQUIRED" | "E_RESOURCE_LIMIT" | "E_EMAIL_INGEST_UNAVAILABLE" | "E_INGEST_FAILED" | "E_INGEST_TIMEOUT" | "E_SOURCE_ACCESS_DENIED" | "E_SOURCE_NOT_READABLE" | "E_SOURCE_POSITION_UNMAPPABLE" | "E_GENERATION_AUTH" | "E_GENERATION_QUOTA" | "E_GENERATION_TIMEOUT" | "E_GENERATION_OUTPUT_LIMIT" | "E_GENERATION_INVALID_OUTPUT" | "E_GENERATION_POLICY_VIOLATION" | "E_GENERATION_RUNTIME_UNAVAILABLE" | "E_GENERATION_CONTEXT_TOO_LARGE" | "E_GENERATION_CANCELLED" | "E_GENERATION_SOURCE_CHANGED" | "E_GENERATION_SELECTION_UNAVAILABLE" | "E_INVALID_GENERATION_SELECTION" | "E_SSRF_BLOCKED" | "E_IMAGE_FORMAT_UNSUPPORTED" | "E_IMAGE_INVALID" | "E_IMAGE_FETCH_FAILED" | "E_IMAGE_TOO_LARGE" | "E_SOURCE_FETCH_FAILED" | "E_SOURCE_GONE" | "E_SOURCE_TOO_LARGE" | "E_AUTH_UNAVAILABLE" | "E_DATABASE_BUSY" | "E_INTERNAL" | "E_SIGN_UPLOAD_FAILED" | "E_SIGN_DOWNLOAD_FAILED" | "E_STORAGE_ERROR" | "E_SANITIZATION_FAILED";
        /**
         * AssistantTrustTrailOut
         * @description An answer's admitted run, current source identities and operational actions.
         */
        AssistantTrustTrailOut: {
            /** Context */
            context: components["schemas"]["ResourceItemOut"][];
            run: components["schemas"]["TrustRunOut"];
            /** Tool Calls */
            tool_calls: components["schemas"]["TrustToolCallOut"][];
        };
        /** AssistantWriteOut */
        AssistantWriteOut: {
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /** Created Refs */
            created_refs: components["schemas"]["CreatedRefOut"][];
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Reverted At */
            reverted_at: string | null;
            /** Undo Allowed */
            undo_allowed: boolean;
        };
        /** AtlasEdgeOut */
        AtlasEdgeOut: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "context" | "contradicts";
            /**
             * Source Media Id
             * Format: uuid
             */
            source_media_id: string;
            /**
             * Target Media Id
             * Format: uuid
             */
            target_media_id: string;
        };
        /** AtlasOut */
        AtlasOut: {
            /** Constellations */
            constellations: components["schemas"]["ConstellationOut"][];
            /** Edges */
            edges: components["schemas"]["AtlasEdgeOut"][];
            /** Stars */
            stars: components["schemas"]["StarOut"][];
        };
        /** AttachmentOut */
        AttachmentOut: {
            annotation: components["schemas"]["HighlightAnnotationOut"] | null;
            item: components["schemas"]["ResourceItemOut"] | null;
            /** Location Available */
            location_available: boolean;
            reference: components["schemas"]["SavedReference-Output"];
            source: components["schemas"]["MediaSummaryOut"] | null;
        };
        /** AudienceAvailableOut */
        AudienceAvailableOut: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Available";
        };
        /** AudienceUnavailableOut */
        AudienceUnavailableOut: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Unavailable";
            /**
             * Reason
             * @enum {string}
             */
            reason: "UnsupportedSubject" | "Deleting" | "InsufficientAuthority" | "HighlightUnresolved" | "ProjectionNotReady" | "ProjectionUnsupported";
        };
        BrowseCandidate: components["schemas"]["OwnedMediaCandidate"] | components["schemas"]["EpubCandidate"] | components["schemas"]["WebArticleCandidate"] | components["schemas"]["VideoCandidate"] | components["schemas"]["PodcastCandidate"];
        /**
         * BrowseKind
         * @enum {string}
         */
        BrowseKind: "Pdf" | "Epub" | "WebArticle" | "Video" | "Podcast";
        /** BrowsePage */
        BrowsePage: {
            /** Items */
            items: components["schemas"]["BrowseCandidate"][];
            kind: components["schemas"]["BrowseKind"];
            /** Next Cursor */
            next_cursor: string | null;
            /** Query */
            query: string;
            sort: components["schemas"]["BrowseSort"] | null;
            source: components["schemas"]["BrowseSource"];
        };
        BrowsePreview: components["schemas"]["EpubPreview"] | components["schemas"]["WebArticlePreview"] | components["schemas"]["VideoPreview"] | components["schemas"]["PodcastPreview"] | components["schemas"]["EpisodePreview"];
        BrowseResolution: components["schemas"]["InNexusMediaResolution"] | components["schemas"]["InNexusPodcastResolution"] | components["schemas"]["PreviewResolution"];
        /**
         * BrowseSort
         * @enum {string}
         */
        BrowseSort: "Relevance" | "Newest";
        /**
         * BrowseSource
         * @enum {string}
         */
        BrowseSource: "Nexus" | "ProjectGutenberg" | "Brave" | "YouTube" | "PodcastIndex";
        /** BrowserSessionOut */
        BrowserSessionOut: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            revision: components["schemas"]["OrderRevision"];
            state: components["schemas"]["QueueState"];
        };
        /** BrowserSource */
        BrowserSource: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Browser";
            /** X Article Id */
            x_article_id: string | null;
        };
        /** CandidateDetail */
        CandidateDetail: {
            accept: components["schemas"]["PartAction"];
            finding: components["schemas"]["PartFinding"];
            /**
             * Id
             * Format: uuid
             */
            id: string;
            selection: components["schemas"]["SectionSelection"] | null;
            /** Source Generation */
            source_generation: number;
            /** User Decision */
            user_decision: "rejected" | null;
            /** Version */
            version: number;
        };
        /** CandidateReceipt */
        CandidateReceipt: {
            candidate: components["schemas"]["CandidateRow"];
            part: components["schemas"]["PartReceipt"] | null;
            /** Set Revision */
            set_revision: number;
        };
        /** CandidateRow */
        CandidateRow: {
            /** Bound Title */
            bound_title: string | null;
            finding: components["schemas"]["PartFinding"] | null;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Kind
             * @default candidate
             * @constant
             */
            kind: "candidate";
            /** Part Id */
            part_id: string | null;
            /** User Decision */
            user_decision: ("accepted" | "rejected") | null;
            /** Version */
            version: number;
        };
        /** CandidateSummary */
        CandidateSummary: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            placement: components["schemas"]["ContentsPlacement"];
            /** Title */
            title: string | null;
            /** User Decision */
            user_decision: "rejected" | null;
            /** Version */
            version: number;
        };
        /**
         * CapabilitiesOut
         * @description What this viewer can do with the media's text now; ``can_retry``: the source owner
         *     offers a retry of the same source.
         */
        CapabilitiesOut: {
            /** Can Highlight */
            can_highlight: boolean;
            /** Can Quote */
            can_quote: boolean;
            /** Can Read */
            can_read: boolean;
            /** Can Retry */
            can_retry: boolean;
        };
        /** CaptureCursorWrite */
        CaptureCursorWrite: {
            /**
             * Adopt Unresolved
             * @default false
             */
            adopt_unresolved: boolean;
            /** Base Revision */
            base_revision: number;
            /** Expected Identity */
            expected_identity: string;
            locator: components["schemas"]["XReaderResumeState"];
        };
        /**
         * CaptureLimits
         * @description The byte limits the extension checks before it sends anything.
         */
        CaptureLimits: {
            /** Max Article Packet Bytes */
            max_article_packet_bytes: number;
            /** Max Epub Bytes */
            max_epub_bytes: number;
            /** Max Pdf Bytes */
            max_pdf_bytes: number;
        };
        /** CapturedPassageTarget */
        CapturedPassageTarget: {
            /** Field */
            field: "annotation" | null;
            /**
             * Kind
             * @default passage
             * @constant
             */
            kind: "passage";
            /** Locator */
            locator: components["schemas"]["XCaptureOffsetsLocator"] | components["schemas"]["WebTextOffsetsLocator"] | components["schemas"]["EpubFragmentOffsetsLocator"] | components["schemas"]["NoteBlockOffsetsLocator"] | components["schemas"]["HighlightAnnotationOffsetsLocator"] | components["schemas"]["PdfPageGeometryLocator"] | components["schemas"]["PdfPageLocator"] | components["schemas"]["TranscriptTimeRangeLocator"] | components["schemas"]["PlaybackTimeRangeLocator"] | components["schemas"]["MessageOffsetsLocator"] | components["schemas"]["ExternalUrlLocator"];
            /** Owner Ref */
            owner_ref: string;
            /**
             * Precision
             * @enum {string}
             */
            precision: "exact" | "approximate" | "page" | "time";
            /** Source Identity */
            source_identity: string | null;
        };
        /** CardReview */
        "CardReview-Input": {
            /** At Ms */
            at_ms: number;
            grade: components["schemas"]["Register_Union_Annotated_int__FieldInfo_annotation_NoneType__required_True__metadata__Strict_strict_True___Ge_ge_1___Le_le_4______NoneType__"];
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Local Date */
            local_date: string;
            /** Ref */
            ref: string;
        };
        /** CardReview */
        "CardReview-Output": {
            /** At Ms */
            at_ms: number;
            grade: components["schemas"]["Register_Union_Annotated_int__FieldInfo_annotation_NoneType__required_True__metadata__Strict_strict_True___Ge_ge_1___Le_le_4______NoneType__"];
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Local Date */
            local_date: string;
            /** Ref */
            ref: string;
        };
        /** CardRow */
        "CardRow-Input": {
            answer: components["schemas"]["Register_str_"];
            /** Ref */
            ref: string;
        };
        /** CardRow */
        "CardRow-Output": {
            answer: components["schemas"]["Register_str_"];
            /** Ref */
            ref: string;
        };
        /** CatalogArticleOut */
        CatalogArticleOut: {
            /**
             * Entry Id
             * Format: uuid
             */
            entry_id: string;
            /**
             * Entry State
             * @enum {string}
             */
            entry_state: "unread" | "in_progress" | "finished";
            /** Entry Url */
            entry_url: string | null;
            /**
             * Feed Id
             * Format: uuid
             */
            feed_id: string;
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            order: components["schemas"]["EpisodeOrder"];
            /** Published At */
            published_at: string | null;
            /** Published On */
            published_on: string | null;
            /** Transcript State */
            transcript_state: null;
        };
        /** CatalogEpisodeOut */
        CatalogEpisodeOut: {
            consumption: components["schemas"]["EpisodeConsumptionState"];
            /**
             * Entry Id
             * Format: uuid
             */
            entry_id: string;
            /**
             * Entry State
             * @enum {string}
             */
            entry_state: "unread" | "in_progress" | "finished";
            /** Entry Url */
            entry_url: string | null;
            /**
             * Episode State
             * @enum {string}
             */
            episode_state: "unplayed" | "in_progress" | "played";
            /**
             * Feed Id
             * Format: uuid
             */
            feed_id: string;
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            order: components["schemas"]["EpisodeOrder"];
            /** Published At */
            published_at: string | null;
            /** Published On */
            published_on: string | null;
            /** Source Duration Ms */
            source_duration_ms: number | null;
            transcript_state: components["schemas"]["TranscriptState"];
        };
        /** CatalogFeedIndexOut */
        CatalogFeedIndexOut: {
            /** Has New */
            has_new: boolean;
            /** Not In Library */
            not_in_library: boolean;
            order: components["schemas"]["FeedIndexOrder"];
        };
        /** CatalogLibraryMediaOut */
        CatalogLibraryMediaOut: {
            /**
             * Added At
             * Format: date-time
             */
            added_at: string;
            /** Entry Id */
            entry_id: string | null;
            /**
             * Library Id
             * Format: uuid
             */
            library_id: string;
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            order: components["schemas"]["LibraryEntryOrder"];
        };
        /** CatalogLibraryOut */
        CatalogLibraryOut: {
            order: components["schemas"]["LibraryIndexOrder"];
            value: components["schemas"]["LibraryOut"];
        };
        /** CatalogLibrarySourcesOut */
        CatalogLibrarySourcesOut: {
            /**
             * Library Id
             * Format: uuid
             */
            library_id: string;
            value: components["schemas"]["LibraryFeedsOut"];
        };
        /** CatalogMediaOut */
        CatalogMediaOut: {
            /** Is Unfiled */
            is_unfiled: boolean;
            order: components["schemas"]["MediaOrder"];
            /** Remaining Seconds */
            remaining_seconds: number | null;
            summary: components["schemas"]["MediaSummaryOut"];
        };
        /** CatalogSourceOut */
        CatalogSourceOut: {
            detail: components["schemas"]["FeedDetailOut"];
            index: components["schemas"]["CatalogFeedIndexOut"] | null;
        };
        /** Change */
        "Change-Input": {
            /** Card Reviews */
            card_reviews: components["schemas"]["CardReview-Input"][];
            /** Cards */
            cards: components["schemas"]["CardRow-Input"][];
            /** Command Seq */
            command_seq: string;
            /** Habit Checks */
            habit_checks: components["schemas"]["HabitCheck-Input"][];
            /** Habits */
            habits: components["schemas"]["HabitRow"][];
            /** Lamport */
            lamport: string;
            /** Links */
            links: components["schemas"]["LinkState-Input"][];
            /** Passages */
            passages: components["schemas"]["PassageState-Input"][];
            /** Resources */
            resources: (components["schemas"]["NotePatch"] | components["schemas"]["PagePatch"] | components["schemas"]["HighlightPatch-Input"])[];
            /** Source Stubs */
            source_stubs: components["schemas"]["SourceStub-Input"][];
            /** Todos */
            todos: components["schemas"]["TodoRow-Input"][];
            /** Work Selections */
            work_selections: components["schemas"]["WorkSelection-Input"][];
        };
        /** Change */
        "Change-Output": {
            /** Card Reviews */
            card_reviews: components["schemas"]["CardReview-Output"][];
            /** Cards */
            cards: components["schemas"]["CardRow-Output"][];
            /** Command Seq */
            command_seq: string;
            /** Habit Checks */
            habit_checks: components["schemas"]["HabitCheck-Output"][];
            /** Habits */
            habits: components["schemas"]["HabitRow"][];
            /** Lamport */
            lamport: string;
            /** Links */
            links: components["schemas"]["LinkState-Output"][];
            /** Passages */
            passages: components["schemas"]["PassageState-Output"][];
            /** Resources */
            resources: (components["schemas"]["NotePatch"] | components["schemas"]["PagePatch"] | components["schemas"]["HighlightPatch-Output"])[];
            /** Source Stubs */
            source_stubs: components["schemas"]["SourceStub-Output"][];
            /** Todos */
            todos: components["schemas"]["TodoRow-Output"][];
            /** Work Selections */
            work_selections: components["schemas"]["WorkSelection-Output"][];
        };
        /** ChapterOut */
        ChapterOut: {
            /** End Ms */
            end_ms: number | null;
            /** Start Ms */
            start_ms: number;
            /** Title */
            title: string;
        };
        /** ChatAdmissionReceipt */
        ChatAdmissionReceipt: {
            /** Outcome */
            outcome: components["schemas"]["AcceptedChatAdmission"] | components["schemas"]["RejectedChatAdmission"];
        };
        /** ChatAdmissionRejection */
        ChatAdmissionRejection: {
            /**
             * Code
             * @enum {string}
             */
            code: "E_CHAT_CREATION_STALE" | "E_MESSAGE_TOO_LONG" | "E_INVALID_GENERATION_SELECTION" | "E_GENERATION_SELECTION_UNAVAILABLE" | "E_INVALID_REQUEST" | "E_FORBIDDEN" | "E_NOT_FOUND" | "E_MESSAGE_NOT_FOUND" | "E_RETRY_NOT_ALLOWED";
        };
        /** ChatCitationOut */
        ChatCitationOut: {
            annotation: components["schemas"]["HighlightAnnotationOut"] | null;
            /** Cited Edge Id */
            cited_edge_id: string | null;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            item: components["schemas"]["ResourceItemOut"] | null;
            /** Location Available */
            location_available: boolean;
            /** Ordinal */
            ordinal: number;
            source: components["schemas"]["MediaSummaryOut"] | null;
            /** Target */
            target: components["schemas"]["SavedResourceTarget"] | components["schemas"]["UrlRetrievalTarget"];
        };
        /** ChatFailureOut */
        ChatFailureOut: {
            /**
             * Code
             * @enum {string}
             */
            code: "cancelled" | "context_too_large" | "invalid_output" | "incomplete" | "connection_uncertain" | "assistant_unavailable" | "operator_defect";
        };
        /** ChatPermission */
        ChatPermission: {
            /** Action */
            action: string;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Options */
            options: components["schemas"]["ChatPermissionOption"][];
            /** Target */
            target: string | null;
        };
        /** ChatPermissionOption */
        ChatPermissionOption: {
            /** Id */
            id: string;
            /** Label */
            label: string;
        };
        /** ChatPermissionReceipt */
        ChatPermissionReceipt: {
            /** Option Id */
            option_id: string;
        };
        /** ChatPublicationWarning */
        ChatPublicationWarning: {
            /**
             * Code
             * @default CitationsUnavailable
             * @constant
             */
            code: "CitationsUnavailable";
        };
        /** ChatRunAssistantTextDeltaEventPayload */
        ChatRunAssistantTextDeltaEventPayload: {
            /** Text */
            text: string;
        };
        /** ChatRunCreateRequest */
        ChatRunCreateRequest: {
            /** Attachments */
            attachments: (components["schemas"]["ReferenceAttachmentIn"] | components["schemas"]["SelectionAttachmentIn"])[];
            /** Content */
            content: string;
            expected_deletion_revision: components["schemas"]["OrderRevision"];
            /** Selection */
            selection: components["schemas"]["CodexPersonalSelection"] | components["schemas"]["AntigravityPersonalSelection"] | components["schemas"]["ProviderApiSelection"];
        };
        /**
         * ChatRunDoneEventPayload
         * @description The run's one terminal frame; the browser then re-reads the saved answer.
         */
        ChatRunDoneEventPayload: {
            /**
             * Status
             * @enum {string}
             */
            status: "complete" | "error" | "cancelled";
        };
        /** ChatRunExecutionOut */
        ChatRunExecutionOut: {
            /** Cancel Requested */
            cancel_requested: boolean;
            /** Native Activity */
            native_activity: string | null;
            permission: components["schemas"]["ChatPermission"] | null;
            phase: components["schemas"]["DurableExecutionPhase"];
            /** Waiting For Viewer */
            waiting_for_viewer: boolean;
        };
        /** ChatRunResponse */
        ChatRunResponse: {
            assistant_message: components["schemas"]["MessageOut"];
            /** Can Cancel */
            can_cancel: boolean;
            /** Can Delete */
            can_delete: boolean;
            /** Can Retry */
            can_retry: boolean;
            execution: components["schemas"]["ChatRunExecutionOut"] | null;
            /** Needs Reconciliation */
            needs_reconciliation: boolean;
            /** Retry Of Run Id */
            retry_of_run_id: string | null;
            /**
             * Run Id
             * Format: uuid
             */
            run_id: string;
            user_message: components["schemas"]["MessageOut"];
        };
        /** ChatRunRetryRequest */
        ChatRunRetryRequest: {
            expected_deletion_revision: components["schemas"]["OrderRevision"];
            /** Selection */
            selection: components["schemas"]["CodexPersonalSelection"] | components["schemas"]["AntigravityPersonalSelection"] | components["schemas"]["ProviderApiSelection"];
        };
        /** ChatRunToolCallStartEventOut */
        ChatRunToolCallStartEventOut: {
            activity: components["schemas"]["ToolActivityOut"];
            /** Canonical Tool Id */
            canonical_tool_id: string;
            effect: components["schemas"]["ToolEffect"];
            /**
             * Error Type
             * @enum {unknown}
             */
            error_type: "BudgetExceeded" | "Conflict" | "DeadlineExceeded" | "InvalidCursor" | "InvalidInput" | "InvalidUpstreamResponse" | "InvalidUrl" | "MemoryFailure" | "QuoteAmbiguous" | "QuoteNotFound" | "RateLimited" | "ResourceUnavailable" | "StaleCursor" | "TargetAmbiguous" | "TooLarge" | "ToolUnavailable" | "Uninspectable" | "Unreadable" | "UnsafeDestination" | "UnsupportedContent" | "UpstreamUnavailable" | "WriteCapReached" | null;
            /**
             * Result Kind
             * @enum {string}
             */
            result_kind: "mutation" | "navigation" | "retrieval";
            /**
             * Tool Call Id
             * Format: uuid
             */
            tool_call_id: string;
            /** Tool Call Index */
            tool_call_index: number;
        };
        /** ChatRunToolResultEventOut */
        ChatRunToolResultEventOut: {
            activity: components["schemas"]["ToolActivityOut"];
            /** Canonical Tool Id */
            canonical_tool_id: string;
            /** Created Refs */
            created_refs: components["schemas"]["CreatedRefOut"][];
            effect: components["schemas"]["ToolEffect"];
            /**
             * Error Type
             * @enum {unknown}
             */
            error_type: "BudgetExceeded" | "Conflict" | "DeadlineExceeded" | "InvalidCursor" | "InvalidInput" | "InvalidUpstreamResponse" | "InvalidUrl" | "MemoryFailure" | "QuoteAmbiguous" | "QuoteNotFound" | "RateLimited" | "ResourceUnavailable" | "StaleCursor" | "TargetAmbiguous" | "TooLarge" | "ToolUnavailable" | "Uninspectable" | "Unreadable" | "UnsafeDestination" | "UnsupportedContent" | "UpstreamUnavailable" | "WriteCapReached" | null;
            /**
             * Result Kind
             * @enum {string}
             */
            result_kind: "mutation" | "navigation" | "retrieval";
            /** Retrievals */
            retrievals: components["schemas"]["TrustRetrievalOut"][];
            /**
             * Status
             * @enum {string}
             */
            status: "running" | "complete" | "error" | "cancelled";
            /**
             * Tool Call Id
             * Format: uuid
             */
            tool_call_id: string;
            /** Tool Call Index */
            tool_call_index: number;
        };
        /** ChatSeed */
        ChatSeed: {
            presentation: components["schemas"]["SelectionPresentation"] | null;
            /** Selection */
            selection: components["schemas"]["CodexPersonalSelection"] | components["schemas"]["AntigravityPersonalSelection"] | components["schemas"]["ProviderApiSelection"];
            /** State */
            state: components["schemas"]["Selectable"] | components["schemas"]["Ineligible"] | components["schemas"]["OperatorActionRequired"] | components["schemas"]["TemporarilyUnavailable"];
        };
        /** ChatSelectionOut */
        ChatSelectionOut: {
            last_used: components["schemas"]["RememberedChatSelection"] | null;
        };
        /** CheckPins */
        CheckPins: {
            /** Entries */
            entries: components["schemas"]["PinEntry"][];
        };
        /** CitationOut */
        CitationOut: {
            /**
             * Edge Id
             * Format: uuid
             */
            edge_id: string;
            item: components["schemas"]["ResourceItemOut"];
            /** Ordinal */
            ordinal: number;
        };
        /** CitationSourceTargetKey */
        CitationSourceTargetKey: {
            /**
             * Edge Id
             * Format: uuid
             */
            edge_id: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "citation";
            /**
             * Side
             * @enum {string}
             */
            side: "source" | "target";
        };
        /** Cited */
        Cited: {
            /** Exact */
            exact: string;
            /** Passage Ref */
            passage_ref: string;
        };
        /** Claim */
        Claim: {
            /** Expected Vector */
            expected_vector: {
                [key: string]: string;
            };
            /**
             * Item Id
             * Format: uuid
             */
            item_id: string;
            /**
             * Occurrence Id
             * Format: uuid
             */
            occurrence_id: string;
            /**
             * Schedule Id
             * Format: uuid
             */
            schedule_id: string;
        };
        /**
         * ClientDefectAccepted
         * @description The accepted beacon has no response fields.
         */
        ClientDefectAccepted: Record<string, never>;
        /**
         * ClientDefectRequest
         * @description One bounded structural failure report; no exception or request payload.
         */
        ClientDefectRequest: {
            /** Component Stack */
            component_stack: string;
            /** Error Code */
            error_code: string;
            /** Pane Id */
            pane_id: string;
            /** Release */
            release: string;
            /** Request Id */
            request_id: string | null;
            /** Visit Id */
            visit_id: string;
        };
        /** CodexPersonalRoute */
        CodexPersonalRoute: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "CodexPersonal";
        };
        /** CodexPersonalSelection */
        CodexPersonalSelection: {
            /** Model */
            model: string;
            /** Reasoning */
            reasoning: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            route: "CodexPersonal";
        };
        /** CollectionConsumptionOut */
        CollectionConsumptionOut: {
            changed_count: components["schemas"]["_Count"];
            matched_count: components["schemas"]["_Count"];
            undo: components["schemas"]["CollectionConsumptionUndoReceipt"] | null;
        };
        /** CollectionConsumptionPrepareRequest */
        CollectionConsumptionPrepareRequest: {
            selection: components["schemas"]["CollectionSelection"];
        };
        /** CollectionConsumptionPreparedOut */
        CollectionConsumptionPreparedOut: {
            /** Items */
            items: components["schemas"]["StateItem"][];
            /** Label */
            label: string;
        };
        /** CollectionConsumptionRequest */
        CollectionConsumptionRequest: {
            desired_state: components["schemas"]["_Status"];
            /** Items */
            items: components["schemas"]["StateItem"][];
            target: components["schemas"]["CollectionTarget"];
        };
        /** CollectionConsumptionUndoOut */
        CollectionConsumptionUndoOut: {
            restored_count: components["schemas"]["_Count"];
        };
        /** CollectionConsumptionUndoReceipt */
        CollectionConsumptionUndoReceipt: {
            applied_status: components["schemas"]["_Status"];
            /** Items */
            items: components["schemas"]["UndoItem"][];
        };
        /** CollectionIndex[Annotated[Union[MediaContributorWorkItemOut, PodcastContributorWorkItemOut, ExternalContributorWorkItemOut], FieldInfo(annotation=NoneType, required=True, discriminator='kind')]] */
        CollectionIndex_Annotated_Union_MediaContributorWorkItemOut__PodcastContributorWorkItemOut__ExternalContributorWorkItemOut___FieldInfo_annotation_NoneType__required_True__discriminator__kind____: {
            /** Items */
            items: (components["schemas"]["MediaContributorWorkItemOut"] | components["schemas"]["PodcastContributorWorkItemOut"] | components["schemas"]["ExternalContributorWorkItemOut"])[];
        };
        /** CollectionIndex[AssistantWriteOut] */
        CollectionIndex_AssistantWriteOut_: {
            /** Items */
            items: components["schemas"]["AssistantWriteOut"][];
        };
        /** CollectionIndex[ChatRunResponse] */
        CollectionIndex_ChatRunResponse_: {
            /** Items */
            items: components["schemas"]["ChatRunResponse"][];
        };
        /** CollectionIndex[FeedIndexItemOut] */
        CollectionIndex_FeedIndexItemOut_: {
            /** Items */
            items: components["schemas"]["FeedIndexItemOut"][];
        };
        /** CollectionIndex[ImportItem] */
        CollectionIndex_ImportItem_: {
            /** Items */
            items: components["schemas"]["ImportItem"][];
        };
        /** CollectionIndex[LibraryInvitationOut] */
        CollectionIndex_LibraryInvitationOut_: {
            /** Items */
            items: components["schemas"]["LibraryInvitationOut"][];
        };
        /** CollectionIndex[LibraryMemberOut] */
        CollectionIndex_LibraryMemberOut_: {
            /** Items */
            items: components["schemas"]["LibraryMemberOut"][];
        };
        /** CollectionIndex[LibraryOut] */
        CollectionIndex_LibraryOut_: {
            /** Items */
            items: components["schemas"]["LibraryOut"][];
        };
        /** CollectionIndex[SittingOut] */
        CollectionIndex_SittingOut_: {
            /** Items */
            items: components["schemas"]["SittingOut"][];
        };
        /** CollectionIndex[ViewerInvitationOut] */
        CollectionIndex_ViewerInvitationOut_: {
            /** Items */
            items: components["schemas"]["ViewerInvitationOut"][];
        };
        /** CollectionLecternOut */
        CollectionLecternOut: {
            added_count: components["schemas"]["_Count"];
            matched_count: components["schemas"]["_Count"];
            order_revision: components["schemas"]["OrderRevision"];
        };
        /** CollectionLecternPrepareRequest */
        CollectionLecternPrepareRequest: {
            target: components["schemas"]["CollectionTarget"];
        };
        /** CollectionLecternPreparedOut */
        CollectionLecternPreparedOut: {
            already_present_count: components["schemas"]["_Count"];
            available_slots: components["schemas"]["_Count"];
            expected_order_revision: components["schemas"]["OrderRevision"];
            /** Label */
            label: string;
            /** Media Ids */
            media_ids: string[];
        };
        /** CollectionLecternRequest */
        CollectionLecternRequest: {
            expected_order_revision: components["schemas"]["OrderRevision"];
            /** Media Ids */
            media_ids: string[];
            target: components["schemas"]["CollectionTarget"];
        };
        CollectionSelection: components["schemas"]["FeedCollectionSelection"] | components["schemas"]["LibraryCollectionTarget"];
        CollectionTarget: components["schemas"]["FeedCollectionTarget"] | components["schemas"]["LibraryCollectionTarget"];
        /** Command */
        Command: {
            /** Arguments */
            arguments: {
                [key: string]: unknown;
            };
            /**
             * Command Id
             * Format: uuid
             */
            command_id: string;
            /**
             * Operation
             * @enum {string}
             */
            operation: "create" | "edit_text" | "set_todo" | "set_check" | "stop_tracking" | "delete";
        };
        /** CommandResult */
        CommandResult: {
            /**
             * Command Id
             * Format: uuid
             */
            command_id: string;
            /**
             * Operation
             * @enum {string}
             */
            operation: "place" | "undo_filing" | "import_url" | "import_file" | "cite";
            /** Outcome */
            outcome: components["schemas"]["Prepared"] | components["schemas"]["Imported"] | components["schemas"]["Filing"] | components["schemas"]["Undone"] | components["schemas"]["Cited"] | components["schemas"]["Refusal"];
            /** Request Digest */
            request_digest: string;
            /**
             * State
             * @enum {string}
             */
            state: "prepared" | "committed" | "refused";
            upload?: components["schemas"]["SignedPut"] | null;
        };
        /** Confirm */
        Confirm: {
            /** Generation */
            generation: number;
        };
        /** ConfirmCaptureRequest */
        ConfirmCaptureRequest: {
            expected_removal_revision: components["schemas"]["OrderRevision"];
            /** Generation */
            generation: number;
        };
        /** ConfirmUploadRequest */
        ConfirmUploadRequest: {
            /** Destinations */
            destinations: string[];
            expected_removal_revision: components["schemas"]["OrderRevision"];
            /** Generation */
            generation: number;
        };
        /**
         * ConnectionCreationOut
         * @description Who created an assistant link: its tool call, and the answer while its turn exists.
         */
        ConnectionCreationOut: {
            authorship: components["schemas"]["MachineAuthorshipOut"];
            /**
             * Generation Id
             * Format: uuid
             */
            generation_id: string;
            /** Message Id */
            message_id: string | null;
            /**
             * Tool Call Id
             * Format: uuid
             */
            tool_call_id: string;
        };
        /** ConnectionDiscoveryScanOut */
        ConnectionDiscoveryScanOut: {
            /** Outcome */
            outcome: ("ok" | "skipped" | "terminal_failed") | null;
            /**
             * Status
             * @enum {string}
             */
            status: "idle" | "pending" | "running" | "held" | "failed";
        };
        /** ConnectionDiscoveryScanRequest */
        ConnectionDiscoveryScanRequest: {
            /** Ref */
            ref: string;
        };
        /** ConnectionFiltersRequest */
        ConnectionFiltersRequest: {
            /** Kinds */
            kinds?: ("context" | "supports" | "contradicts")[] | null;
            /** Origins */
            origins?: ("user" | "citation" | "note_body" | "discovery" | "document_embed" | "assistant")[] | null;
            /** Source Schemes */
            source_schemes?: ("media" | "library" | "evidence_span" | "content_chunk" | "highlight" | "page" | "note_block" | "fragment" | "message" | "oracle_reading" | "oracle_passage_anchor" | "external_snapshot" | "contributor" | "podcast" | "feed" | "reader_apparatus_item" | "passage_anchor")[] | null;
            /** Target Schemes */
            target_schemes?: ("media" | "library" | "evidence_span" | "content_chunk" | "highlight" | "page" | "note_block" | "fragment" | "message" | "oracle_reading" | "oracle_passage_anchor" | "external_snapshot" | "contributor" | "podcast" | "feed" | "reader_apparatus_item" | "passage_anchor")[] | null;
        };
        /** ConnectionIndexOut */
        ConnectionIndexOut: {
            /** Edge Ids */
            edge_ids: string[];
            /** Matching Edge Ids */
            matching_edge_ids: string[] | null;
        };
        /** ConnectionQueryRequest */
        ConnectionQueryRequest: {
            /**
             * Direction
             * @enum {string}
             */
            direction: "incoming" | "outgoing" | "both";
            filters?: components["schemas"]["ConnectionFiltersRequest"];
            /** Match Text */
            match_text: string | null;
            /** Refs */
            refs: string[];
            /**
             * Rollup
             * @default exact
             * @enum {string}
             */
            rollup: "exact" | "owner";
        };
        /** ConnectionResolveOut */
        ConnectionResolveOut: {
            /** Items */
            items: components["schemas"]["ResolvedConnectionOut"][];
        };
        /** ConnectionResolveRequest */
        ConnectionResolveRequest: {
            /**
             * Direction
             * @enum {string}
             */
            direction: "incoming" | "outgoing" | "both";
            /** Edge Ids */
            edge_ids: string[];
            filters?: components["schemas"]["ConnectionFiltersRequest"];
            /** Refs */
            refs: string[];
            /**
             * Rollup
             * @default exact
             * @enum {string}
             */
            rollup: "exact" | "owner";
        };
        /** ConstellationOut */
        ConstellationOut: {
            /**
             * Library Id
             * Format: uuid
             */
            library_id: string;
            /** Member Media Ids */
            member_media_ids: string[];
            /** Name */
            name: string;
        };
        /** ConsumeHandoffCodeRequest */
        ConsumeHandoffCodeRequest: {
            /** Code */
            code: string;
            /** Verifier */
            verifier: string;
        };
        /** ConsumptionAction */
        ConsumptionAction: {
            /** Blocked */
            blocked: ("PermissionDenied" | "Locked" | "Processing" | "TemporarilyUnavailable" | "FeedSubscription") | null;
            /** Episode */
            episode: boolean;
            /** Finished */
            finished: boolean;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Consumption";
        };
        /** ConsumptionData[CollectionIndex[FeedIndexItemOut]] */
        ConsumptionData_CollectionIndex_FeedIndexItemOut__: {
            consumption_revision: components["schemas"]["OrderRevision"];
            data: components["schemas"]["CollectionIndex_FeedIndexItemOut_"];
            /** Episode Consumption */
            episode_consumption: components["schemas"]["EpisodeConsumptionEntry"][];
        };
        /** ConsumptionData[FeedDetailOut] */
        ConsumptionData_FeedDetailOut_: {
            consumption_revision: components["schemas"]["OrderRevision"];
            data: components["schemas"]["FeedDetailOut"];
            /** Episode Consumption */
            episode_consumption: components["schemas"]["EpisodeConsumptionEntry"][];
        };
        /** ConsumptionData[FeedEntryIndexOut] */
        ConsumptionData_FeedEntryIndexOut_: {
            consumption_revision: components["schemas"]["OrderRevision"];
            data: components["schemas"]["FeedEntryIndexOut"];
            /** Episode Consumption */
            episode_consumption: components["schemas"]["EpisodeConsumptionEntry"][];
        };
        /** ConsumptionData[LecternOut] */
        ConsumptionData_LecternOut_: {
            consumption_revision: components["schemas"]["OrderRevision"];
            data: components["schemas"]["LecternOut"];
            /** Episode Consumption */
            episode_consumption: components["schemas"]["EpisodeConsumptionEntry"][];
        };
        /** ConsumptionData[LibraryEntriesIndexOut] */
        ConsumptionData_LibraryEntriesIndexOut_: {
            consumption_revision: components["schemas"]["OrderRevision"];
            data: components["schemas"]["LibraryEntriesIndexOut"];
            /** Episode Consumption */
            episode_consumption: components["schemas"]["EpisodeConsumptionEntry"][];
        };
        /** ConsumptionData[LibraryFeedOut] */
        ConsumptionData_LibraryFeedOut_: {
            consumption_revision: components["schemas"]["OrderRevision"];
            data: components["schemas"]["LibraryFeedOut"];
            /** Episode Consumption */
            episode_consumption: components["schemas"]["EpisodeConsumptionEntry"][];
        };
        /** ConsumptionData[LibraryFeedsOut] */
        ConsumptionData_LibraryFeedsOut_: {
            consumption_revision: components["schemas"]["OrderRevision"];
            data: components["schemas"]["LibraryFeedsOut"];
            /** Episode Consumption */
            episode_consumption: components["schemas"]["EpisodeConsumptionEntry"][];
        };
        /** ConsumptionData[LibraryMetadataOut] */
        ConsumptionData_LibraryMetadataOut_: {
            consumption_revision: components["schemas"]["OrderRevision"];
            data: components["schemas"]["LibraryMetadataOut"];
            /** Episode Consumption */
            episode_consumption: components["schemas"]["EpisodeConsumptionEntry"][];
        };
        /** ConsumptionData[LibraryOut] */
        ConsumptionData_LibraryOut_: {
            consumption_revision: components["schemas"]["OrderRevision"];
            data: components["schemas"]["LibraryOut"];
            /** Episode Consumption */
            episode_consumption: components["schemas"]["EpisodeConsumptionEntry"][];
        };
        /**
         * ConsumptionOut
         * @description The viewer's read state of the media: the override, else progress, else engagement.
         */
        ConsumptionOut: {
            /** Progress */
            progress: number | null;
            /**
             * State
             * @enum {string}
             */
            state: "Unread" | "InProgress" | "Finished";
        };
        /**
         * ConsumptionOverrideOut
         * @description The register revision acknowledged by a single state write or exact finish inverse.
         */
        ConsumptionOverrideOut: {
            /** Override Revision */
            override_revision: number;
        };
        /** ContentsPart */
        ContentsPart: {
            activation: components["schemas"]["ResourceActivationOut"];
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "part";
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            placement: components["schemas"]["ContentsPlacement"];
            /** Title */
            title: string;
        };
        /** ContentsPlacement */
        ContentsPlacement: {
            /** Anchor Node Id */
            anchor_node_id: string | null;
            extent: components["schemas"]["NavigationTextRangeOut"];
            /** Section Ids */
            section_ids: string[] | null;
        };
        /** ContentsRemovedPart */
        ContentsRemovedPart: {
            /**
             * Candidate Id
             * Format: uuid
             */
            candidate_id: string;
            /** Candidate Version */
            candidate_version: number;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "removed_part";
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            placement: components["schemas"]["ContentsPlacement"];
            /** Title */
            title: string;
        };
        /**
         * ContributorCreditOut
         * @description One ordered credit fact; discovery text facts have no handle or href.
         */
        ContributorCreditOut: {
            /** Contributor Display Name */
            contributor_display_name: string | null;
            /** Contributor Handle */
            contributor_handle: string | null;
            /** Credited Name */
            credited_name: string;
            /** Href */
            href: string | null;
            /** Ordinal */
            ordinal: number | null;
            /** Raw Role */
            raw_role: string | null;
            /**
             * Role
             * @enum {string}
             */
            role: "author" | "editor" | "translator" | "host" | "guest" | "narrator" | "creator" | "producer" | "publisher" | "channel" | "organization" | "unknown";
        };
        /** ContributorDetailOut */
        ContributorDetailOut: {
            /** Action Ref */
            action_ref: string;
            /** Display Name */
            display_name: string;
            /** Handle */
            handle: string;
            /** Href */
            href: string;
            /** Other Names */
            other_names: string[];
            /** Resource Ref */
            resource_ref: string;
        };
        /** ContributorRoleFactOut */
        ContributorRoleFactOut: {
            /** Credited Name */
            credited_name: string;
            /** Raw Role */
            raw_role: string | null;
            /**
             * Role
             * @enum {string}
             */
            role: "author" | "editor" | "translator" | "host" | "guest" | "narrator" | "creator" | "producer" | "publisher" | "channel" | "organization" | "unknown";
        };
        /** ContributorSearchItemOut */
        ContributorSearchItemOut: {
            /** Display Name */
            display_name: string;
            /** Handle */
            handle: string;
            /** Href */
            href: string;
            /** Matched Alias */
            matched_alias: string | null;
            /** Work Count */
            work_count: number;
            /** Work Examples */
            work_examples: components["schemas"]["ContributorWorkExampleOut"][];
        };
        /** ContributorSearchPageOut */
        ContributorSearchPageOut: {
            /** Contributors */
            contributors: components["schemas"]["ContributorSearchItemOut"][];
            /** Next Cursor */
            next_cursor: string | null;
        };
        /** ContributorWorkExampleOut */
        ContributorWorkExampleOut: {
            /** Href */
            href: string;
            /** Title */
            title: string;
        };
        /**
         * CreateCaptureRequest
         * @description The session id and capture intent are frozen at first dispatch.
         */
        CreateCaptureRequest: {
            /**
             * Content Type
             * @enum {string}
             */
            content_type: "application/pdf" | "application/epub+zip" | "application/json";
            /** Filename */
            filename: string;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Kind
             * @enum {string}
             */
            kind: "web_article" | "pdf" | "epub";
            /** Sha256 */
            sha256: string;
            /** Size Bytes */
            size_bytes: number;
            source_binding: components["schemas"]["SourceBinding"];
            /** Source Url */
            source_url: string;
        };
        /** CreateExtensionSourceRequest */
        CreateExtensionSourceRequest: {
            expected_removal_revision: components["schemas"]["OrderRevision"];
            expected_target: components["schemas"]["SourceTarget"] | null;
            /**
             * Id
             * Format: uuid4
             */
            id: string;
            /** Url */
            url: string;
        };
        /**
         * CreateInvitationRequest
         * @description Retry: resend the same client-minted id. `invitee_email` is the email the inviter
         *     typed to find the invitee (theirs, in any case), or null when found by name.
         */
        CreateInvitationRequest: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Invitee Email */
            invitee_email: string | null;
            /**
             * Invitee User Id
             * Format: uuid
             */
            invitee_user_id: string;
            /**
             * Role
             * @enum {string}
             */
            role: "admin" | "member";
        };
        /**
         * CreateLibraryRequest
         * @description Retry: resend the same client-minted id.
         */
        CreateLibraryRequest: {
            expected_removal_revision: components["schemas"]["OrderRevision"] | null;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Initial Items */
            initial_items: string[];
            /** Name */
            name: string;
        };
        /** CreateResourceShareOut */
        CreateResourceShareOut: {
            /** Created */
            created: boolean;
            /** Share */
            share: components["schemas"]["UserShareOut"] | components["schemas"]["LinkShareOut"];
        };
        /**
         * CreateResourceShareRequest
         * @description Retry: resend the same client-minted id.
         */
        CreateResourceShareRequest: {
            /** Audience */
            audience: components["schemas"]["UserAudienceIn"] | components["schemas"]["LinkAudienceIn"];
            /**
             * Id
             * Format: uuid
             */
            id: string;
        };
        /**
         * CreateUploadRequest
         * @description ``id`` is the client's session id; a resend advances an unpublished session.
         */
        CreateUploadRequest: {
            /** Content Type */
            content_type: string;
            /** Filename */
            filename: string;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Kind
             * @enum {string}
             */
            kind: "pdf" | "epub";
            /** Library Ids */
            library_ids?: string[];
            /** Size Bytes */
            size_bytes: number;
        };
        /**
         * CreatedRefOut
         * @description A target one write inserted; its undo removes exactly these.
         */
        CreatedRefOut: {
            /** Field */
            field: "annotation" | null;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Kind
             * @enum {string}
             */
            kind: "entry" | "note_block" | "highlight" | "edge" | "queue" | "page";
            /** Label */
            label: string;
            order_revision: components["schemas"]["OrderRevision"] | null;
        };
        /** CreationAvailabilityOut */
        CreationAvailabilityOut: {
            /** Link */
            link: components["schemas"]["AudienceAvailableOut"] | components["schemas"]["AudienceUnavailableOut"];
            /** User */
            user: components["schemas"]["AudienceAvailableOut"] | components["schemas"]["AudienceUnavailableOut"];
        };
        /**
         * CursorWrite
         * @description Conditional cursor replacement against an acknowledged base revision.
         */
        CursorWrite: {
            /**
             * Adopt Unresolved
             * @default false
             */
            adopt_unresolved: boolean;
            /** Base Revision */
            base_revision: number;
            /** Expected Identity */
            expected_identity?: string | null;
            /** Expected Reader Generation */
            expected_reader_generation?: number | null;
            /** Locator */
            locator: components["schemas"]["PdfReaderResumeState"] | components["schemas"]["WebReaderResumeState"] | components["schemas"]["TranscriptReaderResumeState"] | components["schemas"]["EpubReaderResumeState"] | components["schemas"]["XReaderResumeState"];
        };
        /** DailyEditionOut */
        DailyEditionOut: {
            /** Checked Source Count */
            checked_source_count: number;
            /**
             * Local Date
             * Format: date
             */
            local_date: string;
            /** Source Count */
            source_count: number;
            /** Time Zone */
            time_zone: string;
            /**
             * Window End
             * Format: date-time
             */
            window_end: string;
            /**
             * Window Start
             * Format: date-time
             */
            window_start: string;
        };
        /** Data[AcceptedChanges] */
        Data_AcceptedChanges_: {
            data: components["schemas"]["AcceptedChanges"];
        };
        /** Data[ActivityReceiptsOut] */
        Data_ActivityReceiptsOut_: {
            data: components["schemas"]["ActivityReceiptsOut"];
        };
        /** Data[Annotated[Union[EmailAccepted, EmailSuppressed], FieldInfo(annotation=NoneType, required=True, discriminator='outcome')]] */
        Data_Annotated_Union_EmailAccepted__EmailSuppressed___FieldInfo_annotation_NoneType__required_True__discriminator__outcome____: {
            /** Data */
            data: components["schemas"]["EmailAccepted"] | components["schemas"]["EmailSuppressed"];
        };
        /** Data[Annotated[Union[ReaderTextDocumentOut, ReaderCaptureDocumentOut, ReaderPartDocumentOut, ReaderTranscriptDocumentOut, ReaderPdfDocumentOut], FieldInfo(annotation=NoneType, required=True, discriminator='kind')]] */
        Data_Annotated_Union_ReaderTextDocumentOut__ReaderCaptureDocumentOut__ReaderPartDocumentOut__ReaderTranscriptDocumentOut__ReaderPdfDocumentOut___FieldInfo_annotation_NoneType__required_True__discriminator__kind____: {
            /** Data */
            data: components["schemas"]["ReaderTextDocumentOut"] | components["schemas"]["ReaderCaptureDocumentOut"] | components["schemas"]["ReaderPartDocumentOut"] | components["schemas"]["ReaderTranscriptDocumentOut"] | components["schemas"]["ReaderPdfDocumentOut"];
        };
        /** Data[Annotated[Union[SourceRepairAdmission, SearchRepairAdmission], FieldInfo(annotation=NoneType, required=True, discriminator='kind')]] */
        Data_Annotated_Union_SourceRepairAdmission__SearchRepairAdmission___FieldInfo_annotation_NoneType__required_True__discriminator__kind____: {
            /** Data */
            data: components["schemas"]["SourceRepairAdmission"] | components["schemas"]["SearchRepairAdmission"];
        };
        /** Data[Annotated[Union[UploadRequired, Published, Rejected], FieldInfo(annotation=NoneType, required=True, discriminator='kind')]] */
        Data_Annotated_Union_UploadRequired__Published__Rejected___FieldInfo_annotation_NoneType__required_True__discriminator__kind____: {
            /** Data */
            data: components["schemas"]["UploadRequired"] | components["schemas"]["Published"] | components["schemas"]["Rejected"];
        };
        /** Data[AtlasOut] */
        Data_AtlasOut_: {
            data: components["schemas"]["AtlasOut"];
        };
        /** Data[BrowsePage] */
        Data_BrowsePage_: {
            data: components["schemas"]["BrowsePage"];
        };
        /** Data[BrowsePreview] */
        Data_BrowsePreview_: {
            data: components["schemas"]["BrowsePreview"];
        };
        /** Data[BrowserSessionOut] */
        Data_BrowserSessionOut_: {
            data: components["schemas"]["BrowserSessionOut"];
        };
        /** Data[CandidateDetail] */
        Data_CandidateDetail_: {
            data: components["schemas"]["CandidateDetail"];
        };
        /** Data[CandidateReceipt] */
        Data_CandidateReceipt_: {
            data: components["schemas"]["CandidateReceipt"];
        };
        /** Data[ChatAdmissionReceipt] */
        Data_ChatAdmissionReceipt_: {
            data: components["schemas"]["ChatAdmissionReceipt"];
        };
        /** Data[ChatPermissionReceipt] */
        Data_ChatPermissionReceipt_: {
            data: components["schemas"]["ChatPermissionReceipt"];
        };
        /** Data[ChatRunResponse] */
        Data_ChatRunResponse_: {
            data: components["schemas"]["ChatRunResponse"];
        };
        /** Data[ChatSelectionOut] */
        Data_ChatSelectionOut_: {
            data: components["schemas"]["ChatSelectionOut"];
        };
        /** Data[ClientDefectAccepted] */
        Data_ClientDefectAccepted_: {
            data: components["schemas"]["ClientDefectAccepted"];
        };
        /** Data[CollectionConsumptionOut] */
        Data_CollectionConsumptionOut_: {
            data: components["schemas"]["CollectionConsumptionOut"];
        };
        /** Data[CollectionConsumptionPreparedOut] */
        Data_CollectionConsumptionPreparedOut_: {
            data: components["schemas"]["CollectionConsumptionPreparedOut"];
        };
        /** Data[CollectionConsumptionUndoOut] */
        Data_CollectionConsumptionUndoOut_: {
            data: components["schemas"]["CollectionConsumptionUndoOut"];
        };
        /** Data[CollectionIndex[Annotated[Union[MediaContributorWorkItemOut, PodcastContributorWorkItemOut, ExternalContributorWorkItemOut], FieldInfo(annotation=NoneType, required=True, discriminator='kind')]]] */
        Data_CollectionIndex_Annotated_Union_MediaContributorWorkItemOut__PodcastContributorWorkItemOut__ExternalContributorWorkItemOut___FieldInfo_annotation_NoneType__required_True__discriminator__kind_____: {
            data: components["schemas"]["CollectionIndex_Annotated_Union_MediaContributorWorkItemOut__PodcastContributorWorkItemOut__ExternalContributorWorkItemOut___FieldInfo_annotation_NoneType__required_True__discriminator__kind____"];
        };
        /** Data[CollectionIndex[AssistantWriteOut]] */
        Data_CollectionIndex_AssistantWriteOut__: {
            data: components["schemas"]["CollectionIndex_AssistantWriteOut_"];
        };
        /** Data[CollectionIndex[ChatRunResponse]] */
        Data_CollectionIndex_ChatRunResponse__: {
            data: components["schemas"]["CollectionIndex_ChatRunResponse_"];
        };
        /** Data[CollectionIndex[ImportItem]] */
        Data_CollectionIndex_ImportItem__: {
            data: components["schemas"]["CollectionIndex_ImportItem_"];
        };
        /** Data[CollectionIndex[LibraryInvitationOut]] */
        Data_CollectionIndex_LibraryInvitationOut__: {
            data: components["schemas"]["CollectionIndex_LibraryInvitationOut_"];
        };
        /** Data[CollectionIndex[LibraryMemberOut]] */
        Data_CollectionIndex_LibraryMemberOut__: {
            data: components["schemas"]["CollectionIndex_LibraryMemberOut_"];
        };
        /** Data[CollectionIndex[LibraryOut]] */
        Data_CollectionIndex_LibraryOut__: {
            data: components["schemas"]["CollectionIndex_LibraryOut_"];
        };
        /** Data[CollectionIndex[SittingOut]] */
        Data_CollectionIndex_SittingOut__: {
            data: components["schemas"]["CollectionIndex_SittingOut_"];
        };
        /** Data[CollectionIndex[ViewerInvitationOut]] */
        Data_CollectionIndex_ViewerInvitationOut__: {
            data: components["schemas"]["CollectionIndex_ViewerInvitationOut_"];
        };
        /** Data[CollectionLecternOut] */
        Data_CollectionLecternOut_: {
            data: components["schemas"]["CollectionLecternOut"];
        };
        /** Data[CollectionLecternPreparedOut] */
        Data_CollectionLecternPreparedOut_: {
            data: components["schemas"]["CollectionLecternPreparedOut"];
        };
        /** Data[CommandResult] */
        Data_CommandResult_: {
            data: components["schemas"]["CommandResult"];
        };
        /** Data[ConnectionDiscoveryScanOut] */
        Data_ConnectionDiscoveryScanOut_: {
            data: components["schemas"]["ConnectionDiscoveryScanOut"];
        };
        /** Data[ConnectionIndexOut] */
        Data_ConnectionIndexOut_: {
            data: components["schemas"]["ConnectionIndexOut"];
        };
        /** Data[ConnectionResolveOut] */
        Data_ConnectionResolveOut_: {
            data: components["schemas"]["ConnectionResolveOut"];
        };
        /** Data[ConsumptionOverrideOut] */
        Data_ConsumptionOverrideOut_: {
            data: components["schemas"]["ConsumptionOverrideOut"];
        };
        /** Data[ContributorDetailOut] */
        Data_ContributorDetailOut_: {
            data: components["schemas"]["ContributorDetailOut"];
        };
        /** Data[ContributorSearchPageOut] */
        Data_ContributorSearchPageOut_: {
            data: components["schemas"]["ContributorSearchPageOut"];
        };
        /** Data[CreateResourceShareOut] */
        Data_CreateResourceShareOut_: {
            data: components["schemas"]["CreateResourceShareOut"];
        };
        /** Data[DownloadChanges] */
        Data_DownloadChanges_: {
            data: components["schemas"]["DownloadChanges"];
        };
        /** Data[EpisodeConsumptionObservation] */
        Data_EpisodeConsumptionObservation_: {
            data: components["schemas"]["EpisodeConsumptionObservation"];
        };
        /** Data[EpisodeDownloadOut] */
        Data_EpisodeDownloadOut_: {
            data: components["schemas"]["EpisodeDownloadOut"];
        };
        /** Data[ExtensionItemOut] */
        Data_ExtensionItemOut_: {
            data: components["schemas"]["ExtensionItemOut"];
        };
        /** Data[ExtensionSessionOut] */
        Data_ExtensionSessionOut_: {
            data: components["schemas"]["ExtensionSessionOut"];
        };
        /** Data[ExtensionTokenOut] */
        Data_ExtensionTokenOut_: {
            data: components["schemas"]["ExtensionTokenOut"];
        };
        /** Data[FeedActionFactsOut] */
        Data_FeedActionFactsOut_: {
            data: components["schemas"]["FeedActionFactsOut"];
        };
        /** Data[FeedAdmissionOut] */
        Data_FeedAdmissionOut_: {
            data: components["schemas"]["FeedAdmissionOut"];
        };
        /** Data[FeedEntryRemovalOut] */
        Data_FeedEntryRemovalOut_: {
            data: components["schemas"]["FeedEntryRemovalOut"];
        };
        /** Data[FeedEntryRemovalPreviewOut] */
        Data_FeedEntryRemovalPreviewOut_: {
            data: components["schemas"]["FeedEntryRemovalPreviewOut"];
        };
        /** Data[FeedImportOut] */
        Data_FeedImportOut_: {
            data: components["schemas"]["FeedImportOut"];
        };
        /** Data[FeedRefreshAcceptedOut] */
        Data_FeedRefreshAcceptedOut_: {
            data: components["schemas"]["FeedRefreshAcceptedOut"];
        };
        /** Data[FeedRemovalPreviewOut] */
        Data_FeedRemovalPreviewOut_: {
            data: components["schemas"]["FeedRemovalPreviewOut"];
        };
        /** Data[FeedResolveOut] */
        Data_FeedResolveOut_: {
            data: components["schemas"]["FeedResolveOut"];
        };
        /** Data[FeedStopOut] */
        Data_FeedStopOut_: {
            data: components["schemas"]["FeedStopOut"];
        };
        /** Data[FilingContext] */
        Data_FilingContext_: {
            data: components["schemas"]["FilingContext"];
        };
        /** Data[Finish] */
        Data_Finish_: {
            data: components["schemas"]["Finish"];
        };
        /** Data[FromUrlOut] */
        Data_FromUrlOut_: {
            data: components["schemas"]["FromUrlOut"];
        };
        /** Data[FromXCaptureOut] */
        Data_FromXCaptureOut_: {
            data: components["schemas"]["FromXCaptureOut"];
        };
        /** Data[GenerationCatalog] */
        Data_GenerationCatalog_: {
            data: components["schemas"]["GenerationCatalog"];
        };
        /** Data[Grant] */
        Data_Grant_: {
            data: components["schemas"]["Grant"];
        };
        /** Data[HandoffCode] */
        Data_HandoffCode_: {
            data: components["schemas"]["HandoffCode"];
        };
        /** Data[HandoffTokens] */
        Data_HandoffTokens_: {
            data: components["schemas"]["HandoffTokens"];
        };
        /** Data[HealthStatus[Literal['alive']]] */
        Data_HealthStatus_Literal__alive____: {
            data: components["schemas"]["HealthStatus_Literal__alive___"];
        };
        /** Data[HealthStatus[Literal['ready']]] */
        Data_HealthStatus_Literal__ready____: {
            data: components["schemas"]["HealthStatus_Literal__ready___"];
        };
        /** Data[HealthStatus[Literal['unavailable']]] */
        Data_HealthStatus_Literal__unavailable____: {
            data: components["schemas"]["HealthStatus_Literal__unavailable___"];
        };
        /** Data[ImportDetail] */
        Data_ImportDetail_: {
            data: components["schemas"]["ImportDetail"];
        };
        /** Data[ImportHistory] */
        Data_ImportHistory_: {
            data: components["schemas"]["ImportHistory"];
        };
        /** Data[ImportIndex] */
        Data_ImportIndex_: {
            data: components["schemas"]["ImportIndex"];
        };
        /** Data[ImportStatus] */
        Data_ImportStatus_: {
            data: components["schemas"]["ImportStatus"];
        };
        /** Data[ImportSummary] */
        Data_ImportSummary_: {
            data: components["schemas"]["ImportSummary"];
        };
        /** Data[LecternOrderOut] */
        Data_LecternOrderOut_: {
            data: components["schemas"]["LecternOrderOut"];
        };
        /** Data[LecternWriteOut] */
        Data_LecternWriteOut_: {
            data: components["schemas"]["LecternWriteOut"];
        };
        /** Data[LibraryDestinationsOut] */
        Data_LibraryDestinationsOut_: {
            data: components["schemas"]["LibraryDestinationsOut"];
        };
        /** Data[LibraryInvitationOut] */
        Data_LibraryInvitationOut_: {
            data: components["schemas"]["LibraryInvitationOut"];
        };
        /** Data[LibraryOrderOut] */
        Data_LibraryOrderOut_: {
            data: components["schemas"]["LibraryOrderOut"];
        };
        /** Data[LibraryOut] */
        Data_LibraryOut_: {
            data: components["schemas"]["LibraryOut"];
        };
        /** Data[LibraryPlacementOut] */
        Data_LibraryPlacementOut_: {
            data: components["schemas"]["LibraryPlacementOut"];
        };
        /** Data[LibraryPlacementsOut] */
        Data_LibraryPlacementsOut_: {
            data: components["schemas"]["LibraryPlacementsOut"];
        };
        /** Data[MediaFileOut] */
        Data_MediaFileOut_: {
            data: components["schemas"]["MediaFileOut"];
        };
        /** Data[MediaOut] */
        Data_MediaOut_: {
            data: components["schemas"]["MediaOut"];
        };
        /** Data[MediaRemovalPreviewOut] */
        Data_MediaRemovalPreviewOut_: {
            data: components["schemas"]["MediaRemovalPreviewOut"];
        };
        /** Data[MetadataEnrichmentAccepted] */
        Data_MetadataEnrichmentAccepted_: {
            data: components["schemas"]["MetadataEnrichmentAccepted"];
        };
        /** Data[MetadataOperationOut] */
        Data_MetadataOperationOut_: {
            data: components["schemas"]["MetadataOperationOut"];
        };
        /** Data[MigrationReceipt] */
        Data_MigrationReceipt_: {
            data: components["schemas"]["MigrationReceipt"];
        };
        /** Data[NexusUsageMapOut] */
        Data_NexusUsageMapOut_: {
            data: components["schemas"]["NexusUsageMapOut"];
        };
        /** Data[NoteView] */
        Data_NoteView_: {
            data: components["schemas"]["NoteView"];
        };
        /** Data[OfflineCatalogOut] */
        Data_OfflineCatalogOut_: {
            data: components["schemas"]["OfflineCatalogOut"];
        };
        /** Data[OpmlImportOut] */
        Data_OpmlImportOut_: {
            data: components["schemas"]["OpmlImportOut"];
        };
        /** Data[OpmlPreviewOut] */
        Data_OpmlPreviewOut_: {
            data: components["schemas"]["OpmlPreviewOut"];
        };
        /** Data[OracleReadingCreatedOut] */
        Data_OracleReadingCreatedOut_: {
            data: components["schemas"]["OracleReadingCreatedOut"];
        };
        /** Data[OracleReadingOut] */
        Data_OracleReadingOut_: {
            data: components["schemas"]["OracleReadingOut"];
        };
        /** Data[PartDefinition] */
        Data_PartDefinition_: {
            data: components["schemas"]["PartDefinition"];
        };
        /** Data[PartOperation] */
        Data_PartOperation_: {
            data: components["schemas"]["PartOperation"];
        };
        /** Data[PartPreviewOut] */
        Data_PartPreviewOut_: {
            data: components["schemas"]["PartPreviewOut"];
        };
        /** Data[PartReceipt] */
        Data_PartReceipt_: {
            data: components["schemas"]["PartReceipt"];
        };
        /** Data[PinAnswers] */
        Data_PinAnswers_: {
            data: components["schemas"]["PinAnswers"];
        };
        /** Data[PinManifest] */
        Data_PinManifest_: {
            data: components["schemas"]["PinManifest"];
        };
        /** Data[PlaybackSnapshotOut] */
        Data_PlaybackSnapshotOut_: {
            data: components["schemas"]["PlaybackSnapshotOut"];
        };
        /** Data[PlayerActivationOut] */
        Data_PlayerActivationOut_: {
            data: components["schemas"]["PlayerActivationOut"];
        };
        /** Data[PodcastEpisodeQueryTranscriptForecastOut] */
        Data_PodcastEpisodeQueryTranscriptForecastOut_: {
            data: components["schemas"]["PodcastEpisodeQueryTranscriptForecastOut"];
        };
        /** Data[PodcastEpisodeQueryTranscriptRequestOut] */
        Data_PodcastEpisodeQueryTranscriptRequestOut_: {
            data: components["schemas"]["PodcastEpisodeQueryTranscriptRequestOut"];
        };
        /** Data[PodcastEpisodeResolveOut] */
        Data_PodcastEpisodeResolveOut_: {
            data: components["schemas"]["PodcastEpisodeResolveOut"];
        };
        /** Data[PodcastPlaybackSettingsOut] */
        Data_PodcastPlaybackSettingsOut_: {
            data: components["schemas"]["PodcastPlaybackSettingsOut"];
        };
        /** Data[PublicApparatusOut] */
        Data_PublicApparatusOut_: {
            data: components["schemas"]["PublicApparatusOut"];
        };
        /** Data[PublicShareOut] */
        Data_PublicShareOut_: {
            data: components["schemas"]["PublicShareOut"];
        };
        /** Data[Published] */
        Data_Published_: {
            data: components["schemas"]["Published"];
        };
        /** Data[QuickReadsOut] */
        Data_QuickReadsOut_: {
            data: components["schemas"]["QuickReadsOut"];
        };
        /** Data[QuoteRetrieval] */
        Data_QuoteRetrieval_: {
            data: components["schemas"]["QuoteRetrieval"];
        };
        /** Data[ReadResult] */
        Data_ReadResult_: {
            data: components["schemas"]["ReadResult"];
        };
        /** Data[ReaderApparatusDetailOut] */
        Data_ReaderApparatusDetailOut_: {
            data: components["schemas"]["ReaderApparatusDetailOut"];
        };
        /** Data[ReaderCaptureDocumentMapOut] */
        Data_ReaderCaptureDocumentMapOut_: {
            data: components["schemas"]["ReaderCaptureDocumentMapOut"];
        };
        /** Data[ReaderCaptureDocumentOut] */
        Data_ReaderCaptureDocumentOut_: {
            data: components["schemas"]["ReaderCaptureDocumentOut"];
        };
        /** Data[ReaderDocumentMapOut] */
        Data_ReaderDocumentMapOut_: {
            data: components["schemas"]["ReaderDocumentMapOut"];
        };
        /** Data[ReaderProfileOut] */
        Data_ReaderProfileOut_: {
            data: components["schemas"]["ReaderProfileOut"];
        };
        /** Data[Receipt] */
        Data_Receipt_: {
            data: components["schemas"]["Receipt"];
        };
        /** Data[RecordOut] */
        Data_RecordOut_: {
            data: components["schemas"]["RecordOut"];
        };
        /** Data[RemoteChildrenOut] */
        Data_RemoteChildrenOut_: {
            data: components["schemas"]["RemoteChildrenOut"];
        };
        /** Data[ResolveResult] */
        Data_ResolveResult_: {
            data: components["schemas"]["ResolveResult"];
        };
        /** Data[ResolvedMediaObservationsOut] */
        Data_ResolvedMediaObservationsOut_: {
            data: components["schemas"]["ResolvedMediaObservationsOut"];
        };
        /** Data[ResolvedMediaSummariesOut] */
        Data_ResolvedMediaSummariesOut_: {
            data: components["schemas"]["ResolvedMediaSummariesOut"];
        };
        /** Data[ResourceActionsOut] */
        Data_ResourceActionsOut_: {
            data: components["schemas"]["ResourceActionsOut"];
        };
        /** Data[ResourceItemOut] */
        Data_ResourceItemOut_: {
            data: components["schemas"]["ResourceItemOut"];
        };
        /** Data[ResourceShareSnapshotOut] */
        Data_ResourceShareSnapshotOut_: {
            data: components["schemas"]["ResourceShareSnapshotOut"];
        };
        /** Data[ResourceTargetSearchResponse] */
        Data_ResourceTargetSearchResponse_: {
            data: components["schemas"]["ResourceTargetSearchResponse"];
        };
        /** Data[RuntimeIdentity] */
        Data_RuntimeIdentity_: {
            data: components["schemas"]["RuntimeIdentity"];
        };
        /** Data[SaveTargetOut] */
        Data_SaveTargetOut_: {
            data: components["schemas"]["SaveTargetOut"];
        };
        /** Data[ScopeInputsPage] */
        Data_ScopeInputsPage_: {
            data: components["schemas"]["ScopeInputsPage"];
        };
        /** Data[ScopeTextPage] */
        Data_ScopeTextPage_: {
            data: components["schemas"]["ScopeTextPage"];
        };
        /** Data[SectionPreparationAdmission] */
        Data_SectionPreparationAdmission_: {
            data: components["schemas"]["SectionPreparationAdmission"];
        };
        /** Data[SourceAdmission] */
        Data_SourceAdmission_: {
            data: components["schemas"]["SourceAdmission"];
        };
        /** Data[SourceAttemptOut] */
        Data_SourceAttemptOut_: {
            data: components["schemas"]["SourceAttemptOut"];
        };
        /** Data[SourceContentsOut] */
        Data_SourceContentsOut_: {
            data: components["schemas"]["SourceContentsOut"];
        };
        /** Data[SourceTargetOut] */
        Data_SourceTargetOut_: {
            data: components["schemas"]["SourceTargetOut"];
        };
        /** Data[SuggestionStateOut] */
        Data_SuggestionStateOut_: {
            data: components["schemas"]["SuggestionStateOut"];
        };
        /** Data[SuggestionViewOut] */
        Data_SuggestionViewOut_: {
            data: components["schemas"]["SuggestionViewOut"];
        };
        /** Data[SuggestionsOut] */
        Data_SuggestionsOut_: {
            data: components["schemas"]["SuggestionsOut"];
        };
        /** Data[TimelineOut] */
        Data_TimelineOut_: {
            data: components["schemas"]["TimelineOut"];
        };
        /** Data[TranscriptRequestOut] */
        Data_TranscriptRequestOut_: {
            data: components["schemas"]["TranscriptRequestOut"];
        };
        /** Data[Union[BrowserSessionOut, NoneType]] */
        Data_Union_BrowserSessionOut__NoneType__: {
            data: components["schemas"]["BrowserSessionOut"] | null;
        };
        /** Data[Union[ReaderCursorEmpty, ReaderCursorPositioned, ReaderCursorUnresolved]] */
        Data_Union_ReaderCursorEmpty__ReaderCursorPositioned__ReaderCursorUnresolved__: {
            /** Data */
            data: components["schemas"]["ReaderCursorEmpty"] | components["schemas"]["ReaderCursorPositioned"] | components["schemas"]["ReaderCursorUnresolved"];
        };
        /** Data[UserProfileOut] */
        Data_UserProfileOut_: {
            data: components["schemas"]["UserProfileOut"];
        };
        /** Data[WorkRecordOut] */
        Data_WorkRecordOut_: {
            data: components["schemas"]["WorkRecordOut"];
        };
        /** Data[WorkspacePresentationsOut] */
        Data_WorkspacePresentationsOut_: {
            data: components["schemas"]["WorkspacePresentationsOut"];
        };
        /** Data[WorkspaceSessionsOut] */
        Data_WorkspaceSessionsOut_: {
            data: components["schemas"]["WorkspaceSessionsOut"];
        };
        /** Data[XCaptureArchiveOut] */
        Data_XCaptureArchiveOut_: {
            data: components["schemas"]["XCaptureArchiveOut"];
        };
        /** Data[XPostSaveStateOut] */
        Data_XPostSaveStateOut_: {
            data: components["schemas"]["XPostSaveStateOut"];
        };
        /** Data[list[AttachmentOut]] */
        Data_list_AttachmentOut__: {
            /** Data */
            data: components["schemas"]["AttachmentOut"][];
        };
        /** Data[list[OracleConcordanceOut]] */
        Data_list_OracleConcordanceOut__: {
            /** Data */
            data: components["schemas"]["OracleConcordanceOut"][];
        };
        /** Data[list[OracleReadingSummaryOut]] */
        Data_list_OracleReadingSummaryOut__: {
            /** Data */
            data: components["schemas"]["OracleReadingSummaryOut"][];
        };
        /** Data[list[UserSearchOut]] */
        Data_list_UserSearchOut__: {
            /** Data */
            data: components["schemas"]["UserSearchOut"][];
        };
        /** Data[str] */
        Data_str_: {
            /** Data */
            data: string;
        };
        /** DayOut */
        DayOut: {
            /** Active Ms */
            active_ms: number;
            /**
             * Date
             * Format: date
             */
            date: string;
            /** Finished */
            finished: number;
            /** Level */
            level: number;
        };
        /** DayRecordOut */
        DayRecordOut: {
            /** Active Ms */
            active_ms: number;
            /**
             * Date
             * Format: date
             */
            date: string;
        };
        /** Destination */
        Destination: {
            /**
             * Audience
             * @enum {string}
             */
            audience: "only_you" | "shared";
            /** Blocked */
            blocked: ("SystemManaged" | "FeedSubscription" | "RequiresAdmin") | null;
            /** Can Manage */
            can_manage: boolean;
            /** Included */
            included: boolean | null;
            /**
             * Library Id
             * Format: uuid
             */
            library_id: string;
            /** Name */
            name: string;
            order_revision: components["schemas"]["OrderRevision"];
        };
        /** @enum {string} */
        DiscoveryKind: "documents" | "notes" | "highlights" | "messages" | "people" | "libraries" | "readings" | "saved_passages";
        /** DismissImportsRequest */
        DismissImportsRequest: {
            /** Dismissals */
            dismissals: components["schemas"]["ImportDismissalInput"][];
        };
        /** DocumentEmbedDisplayActionOut */
        DocumentEmbedDisplayActionOut: {
            /**
             * Disabled
             * @default false
             */
            disabled: boolean;
            /** Href */
            href: string | null;
            /**
             * Kind
             * @enum {string}
             */
            kind: "open_child_media" | "open_original" | "view_import" | "retry_child" | "refresh_parent" | "open_capture" | "retry_quote";
            /** Label */
            label: string;
        };
        /** DocumentEmbedDisplayOut */
        DocumentEmbedDisplayOut: {
            /** Actions */
            actions: components["schemas"]["DocumentEmbedDisplayActionOut"][];
            /** Description */
            description: string | null;
            /** Label */
            label: string;
            /** Mode */
            mode: ("resolved" | "pending" | "unsupported" | "failed") | null;
        };
        /** DocumentEmbedLocatorOut */
        DocumentEmbedLocatorOut: {
            /** Canonical End Offset */
            canonical_end_offset: number | null;
            /** Canonical Start Offset */
            canonical_start_offset: number | null;
            /** Document Order Key */
            document_order_key: string;
            /** Fragment Id */
            fragment_id: string | null;
            /**
             * Kind
             * @enum {string}
             */
            kind: "anchored" | "unanchored";
            /** Placeholder Text */
            placeholder_text: string;
            /** Unit Id */
            unit_id: string | null;
        };
        /** DocumentEmbedOut */
        DocumentEmbedOut: {
            authored_text: components["schemas"]["DocumentEmbedTextOut"];
            canonical_url: components["schemas"]["DocumentEmbedUrlOut"];
            description: components["schemas"]["DocumentEmbedTextOut"];
            display: components["schemas"]["DocumentEmbedDisplayOut"];
            error_code: components["schemas"]["DocumentEmbedTextOut"];
            /** Fragment Id */
            fragment_id: string | null;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Kind
             * @enum {string}
             */
            kind: "video" | "post" | "audio" | "link_preview" | "unknown";
            locator: components["schemas"]["DocumentEmbedLocatorOut"];
            /** Media Id */
            media_id: string | null;
            /** Occurrence Key */
            occurrence_key: string;
            /** Ordinal */
            ordinal: number;
            /**
             * Provider
             * @enum {string}
             */
            provider: "youtube" | "x" | "substack" | "vimeo" | "spotify" | "generic" | "unknown";
            provider_target_ref: components["schemas"]["DocumentEmbedProviderRefOut"];
            /** Resolution Status */
            resolution_status: ("resolving" | "resolved" | "unsupported" | "failed") | null;
            retrieval: components["schemas"]["QuoteRetrieval"] | null;
            /**
             * Source Shape
             * @enum {string}
             */
            source_shape: "iframe" | "blockquote" | "anchor" | "video_tag" | "provider_json" | "unknown";
            source_url: components["schemas"]["DocumentEmbedUrlOut"];
            target: components["schemas"]["DocumentEmbedTargetOut"];
            thumbnail_url: components["schemas"]["DocumentEmbedUrlOut"];
            title: components["schemas"]["DocumentEmbedTextOut"];
        };
        /** DocumentEmbedProviderRefOut */
        DocumentEmbedProviderRefOut: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "present" | "absent";
            /** Reason */
            reason: ("unsupported_provider" | "unparseable" | "not_applicable") | null;
            /** Value */
            value: string | null;
        };
        /** DocumentEmbedTargetOut */
        DocumentEmbedTargetOut: {
            /** Byline */
            byline: string | null;
            /** Capture Id */
            capture_id: string | null;
            /** Href */
            href: string | null;
            /** Kind */
            kind: string | null;
            /** Media Id */
            media_id: string | null;
            playback: components["schemas"]["PlaybackSourceOut"] | null;
            /** Resource Ref */
            resource_ref: string | null;
            /**
             * Status
             * @enum {string}
             */
            status: "exact" | "container" | "missing" | "forbidden" | "unanchorable" | "stale" | "unsupported" | "partial";
            /** Thumbnail Url */
            thumbnail_url: string | null;
            /** Title */
            title: string | null;
            x_article_content: components["schemas"]["XArticleContent"] | null;
        };
        /** DocumentEmbedTextOut */
        DocumentEmbedTextOut: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "present" | "absent";
            /** Reason */
            reason: ("not_in_source" | "redacted" | "not_applicable") | null;
            /** Value */
            value: string | null;
        };
        /** DocumentEmbedUrlOut */
        DocumentEmbedUrlOut: {
            /** Error Code */
            error_code: string | null;
            /** Reason */
            reason: ("not_in_source" | "not_applicable") | null;
            /**
             * Status
             * @enum {string}
             */
            status: "present" | "malformed" | "absent";
            /** Value */
            value: string | null;
        };
        /** DocumentSearchRequest */
        DocumentSearchRequest: {
            /**
             * Limit
             * @default 8
             */
            limit: number;
            /** Query */
            query: string;
            /** Ref */
            ref: string;
        };
        /**
         * DownloadAction
         * @description A downloadable media representation.
         */
        DownloadAction: {
            /** Blocked */
            blocked: ("PermissionDenied" | "Locked" | "Processing" | "TemporarilyUnavailable" | "FeedSubscription") | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Download";
            /**
             * Media Kind
             * @enum {string}
             */
            media_kind: "podcast_episode" | "pdf" | "epub" | "web_article" | "text_part" | "video";
            /** Title */
            title: string;
        };
        /** DownloadChanges */
        DownloadChanges: {
            /** Changes */
            changes: components["schemas"]["FeedChange"][];
            /** Evidence Revision */
            evidence_revision: string;
            /** Head Cursor */
            head_cursor: string;
            /** Next Cursor */
            next_cursor: string;
        };
        /**
         * DurableExecutionPhase
         * @description Advisory liveness projected from one live queue job.
         * @enum {string}
         */
        DurableExecutionPhase: "Queued" | "Running" | "Recovering" | "Suspended";
        /** EmailAccepted */
        EmailAccepted: {
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            outcome: "accepted" | "duplicate";
        };
        /**
         * EmailProvenance
         * @description Unverified transmission facts from the outer message, never bibliography.
         */
        EmailProvenance: {
            /** Sender Address */
            sender_address: string;
            /** Sender Name */
            sender_name: string | null;
            /** Sent At */
            sent_at: string | null;
        };
        /** EmailSuppressed */
        EmailSuppressed: {
            /** Media Id */
            media_id: null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            outcome: "suppressed";
        };
        /** EpisodeConsumptionEntry */
        EpisodeConsumptionEntry: {
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            state: components["schemas"]["EpisodeConsumptionState"];
        };
        /** EpisodeConsumptionObservation */
        EpisodeConsumptionObservation: {
            consumption_revision: components["schemas"]["OrderRevision"];
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            state: components["schemas"]["EpisodeConsumptionState"];
        };
        /**
         * EpisodeConsumptionState
         * @description Raw stored listening facts; source duration belongs to the saved rendition/catalog.
         */
        EpisodeConsumptionState: {
            /** Consumption Override Revision */
            consumption_override_revision: number | null;
            /** Consumption Override Status */
            consumption_override_status: ("finished" | "unread") | null;
            /** Duration Ms */
            duration_ms: number | null;
            /** Lectern Member */
            lectern_member: boolean;
            /** Position Ms */
            position_ms: number | null;
            /** Reset Epoch */
            reset_epoch: number;
        };
        /** EpisodeContentAbsent */
        EpisodeContentAbsent: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Absent";
        };
        /** EpisodeContentUnavailable */
        EpisodeContentUnavailable: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Unavailable";
            /**
             * Reason
             * @enum {string}
             */
            reason: "TooLarge" | "E_MEDIA_NOT_READY";
        };
        /** EpisodeDownloadOut */
        EpisodeDownloadOut: {
            /**
             * Captured At
             * Format: date-time
             */
            captured_at: string;
            /**
             * Format Version
             * @constant
             */
            format_version: 1;
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            playback_baseline: components["schemas"]["EpisodePlaybackBaselineOut"];
            rendition: components["schemas"]["EpisodeRenditionOut"];
            /** Show Notes */
            show_notes: components["schemas"]["EpisodeContentAbsent"] | components["schemas"]["EpisodeShowNotesAvailable"] | components["schemas"]["EpisodeContentUnavailable"];
            /** Source Key */
            source_key: string;
            /** Transcript */
            transcript: components["schemas"]["EpisodeContentAbsent"] | components["schemas"]["EpisodeTranscriptAvailable"] | components["schemas"]["EpisodeContentUnavailable"];
        };
        /** EpisodeOrder */
        EpisodeOrder: {
            /** Duration Asc */
            duration_asc: number;
            /** Duration Desc */
            duration_desc: number;
            /** Newest */
            newest: number;
            /** Oldest */
            oldest: number;
        };
        /** EpisodePlaybackBaselineOut */
        EpisodePlaybackBaselineOut: {
            observation: components["schemas"]["EpisodeConsumptionObservation"];
            /** Pause Shortening Mode */
            pause_shortening_mode: ("Off" | "Natural") | null;
            /** Playback Rate */
            playback_rate: number;
        };
        /** EpisodePreview */
        EpisodePreview: {
            /** Contributors */
            contributors: components["schemas"]["ContributorCreditOut"][];
            /** Description */
            description: string | null;
            /** Image */
            image: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Episode";
            kind_facts: components["schemas"]["EpisodePreviewFacts"];
            /** Published At */
            published_at: string | null;
            resolution: components["schemas"]["BrowseResolution"];
            /**
             * Source
             * @default PodcastIndex
             * @constant
             */
            source: "PodcastIndex";
            /** Source Href */
            source_href: string;
            /** Target */
            target: string;
            /** Title */
            title: string;
        };
        /** EpisodePreviewFacts */
        EpisodePreviewFacts: {
            /** Duration Seconds */
            duration_seconds: number | null;
            /** Episode Ref */
            episode_ref: string;
            /** Podcast Ref */
            podcast_ref: string;
            /** Podcast Title */
            podcast_title: string;
        };
        /** EpisodeRenditionOut */
        EpisodeRenditionOut: {
            /** Artwork Url */
            artwork_url: string | null;
            /** Chapters */
            chapters: components["schemas"]["ChapterOut"][];
            /** Duration Ms */
            duration_ms: number | null;
            /** Podcast Id */
            podcast_id: string | null;
            /** Stream Url */
            stream_url: string;
            /** Subtitle */
            subtitle: string | null;
            /** Title */
            title: string;
        };
        /** EpisodeShowNotesAvailable */
        EpisodeShowNotesAvailable: {
            /** Html */
            html: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Available";
        };
        /** EpisodeTranscriptAvailable */
        EpisodeTranscriptAvailable: {
            /** Byte Count */
            byte_count: number;
            /**
             * Coverage
             * @enum {string}
             */
            coverage: "partial" | "full";
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Available";
            /** Sha256 */
            sha256: string;
        };
        /** EpubCandidate */
        EpubCandidate: {
            /** Contributors */
            contributors: components["schemas"]["ContributorCreditOut"][];
            /** Description */
            description: string | null;
            /** Image */
            image: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Epub";
            kind_facts: components["schemas"]["EpubFacts"];
            /** Published At */
            published_at: string | null;
            resolution: components["schemas"]["BrowseResolution"];
            /**
             * Source
             * @default ProjectGutenberg
             * @constant
             */
            source: "ProjectGutenberg";
            /** Target */
            target: string;
            /** Title */
            title: string;
        };
        /** EpubFacts */
        EpubFacts: {
            /** Ebook Ref */
            ebook_ref: string | null;
        };
        /** EpubFragmentOffsetsLocator */
        EpubFragmentOffsetsLocator: {
            /** End Offset */
            end_offset: number;
            /** Fragment Id */
            fragment_id: string;
            /** Media Id */
            media_id: string;
            /** Media Kind */
            media_kind?: string | null;
            /** Section Id */
            section_id?: string | null;
            /** Start Offset */
            start_offset: number;
            text_quote_selector?: components["schemas"]["TextQuoteSelector"] | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "epub_fragment_offsets";
        };
        /** EpubPreview */
        EpubPreview: {
            /** Contributors */
            contributors: components["schemas"]["ContributorCreditOut"][];
            /** Description */
            description: string | null;
            /** Image */
            image: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Epub";
            kind_facts: components["schemas"]["EpubPreviewFacts"];
            /** Published At */
            published_at: string | null;
            resolution: components["schemas"]["BrowseResolution"];
            /**
             * Source
             * @default ProjectGutenberg
             * @constant
             */
            source: "ProjectGutenberg";
            /** Source Href */
            source_href: string;
            /** Target */
            target: string;
            /** Title */
            title: string;
        };
        /** EpubPreviewFacts */
        EpubPreviewFacts: {
            /** Ebook Ref */
            ebook_ref: string;
            /** Import Href */
            import_href: string;
        };
        /** EpubReaderResumeState */
        EpubReaderResumeState: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "epub";
            locations: components["schemas"]["ReaderTextLocations"];
            target: components["schemas"]["ReaderEpubTarget"];
            text: components["schemas"]["ReaderQuoteContext"];
        };
        /** EpubTextOffsetsTargetOut */
        EpubTextOffsetsTargetOut: {
            /** End Offset */
            end_offset: number;
            /**
             * Fragment Id
             * Format: uuid
             */
            fragment_id: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "EpubTextOffsets";
            /** Start Offset */
            start_offset: number;
        };
        /** ErrorEnvelope */
        ErrorEnvelope: {
            error: components["schemas"]["WireError"];
        };
        /** ExcerptBody */
        ExcerptBody: {
            /** Content */
            content: (components["schemas"]["ExcerptText"] | components["schemas"]["ExcerptBreak"] | components["schemas"]["ExcerptMediaGap"] | components["schemas"]["ExcerptBranch-Output"] | components["schemas"]["ExcerptOrderedList-Output"] | components["schemas"]["ExcerptListItem-Output"] | components["schemas"]["ExcerptCell-Output"])[];
            /** Dir */
            dir: ("ltr" | "rtl") | null;
            /** Lang */
            lang: string | null;
            selection: components["schemas"]["ExcerptRange"];
            /**
             * Structure
             * @enum {string}
             */
            structure: "captured" | "unknown" | "plain";
        };
        /** ExcerptBranch */
        "ExcerptBranch-Input": {
            /** Children */
            children: (components["schemas"]["ExcerptText"] | components["schemas"]["ExcerptBreak"] | components["schemas"]["ExcerptMediaGap"] | components["schemas"]["ExcerptBranch-Input"] | components["schemas"]["ExcerptOrderedList-Input"] | components["schemas"]["ExcerptListItem-Input"] | components["schemas"]["ExcerptCell-Input"])[];
            /** Dir */
            dir: ("ltr" | "rtl" | "auto") | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "a" | "article" | "aside" | "b" | "blockquote" | "cite" | "code" | "dd" | "div" | "dl" | "dt" | "em" | "figcaption" | "figure" | "footer" | "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "header" | "i" | "main" | "nav" | "p" | "pre" | "s" | "section" | "span" | "strong" | "sub" | "sup" | "table" | "tbody" | "tfoot" | "thead" | "tr" | "u" | "ul" | "xref";
            /** Lang */
            lang: string | null;
        };
        /** ExcerptBranch */
        "ExcerptBranch-Output": {
            /** Children */
            children: (components["schemas"]["ExcerptText"] | components["schemas"]["ExcerptBreak"] | components["schemas"]["ExcerptMediaGap"] | components["schemas"]["ExcerptBranch-Output"] | components["schemas"]["ExcerptOrderedList-Output"] | components["schemas"]["ExcerptListItem-Output"] | components["schemas"]["ExcerptCell-Output"])[];
            /** Dir */
            dir: ("ltr" | "rtl" | "auto") | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "a" | "article" | "aside" | "b" | "blockquote" | "cite" | "code" | "dd" | "div" | "dl" | "dt" | "em" | "figcaption" | "figure" | "footer" | "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "header" | "i" | "main" | "nav" | "p" | "pre" | "s" | "section" | "span" | "strong" | "sub" | "sup" | "table" | "tbody" | "tfoot" | "thead" | "tr" | "u" | "ul" | "xref";
            /** Lang */
            lang: string | null;
        };
        /** ExcerptBreak */
        ExcerptBreak: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "br" | "hr";
        };
        /** ExcerptCell */
        "ExcerptCell-Input": {
            /** Children */
            children: (components["schemas"]["ExcerptText"] | components["schemas"]["ExcerptBreak"] | components["schemas"]["ExcerptMediaGap"] | components["schemas"]["ExcerptBranch-Input"] | components["schemas"]["ExcerptOrderedList-Input"] | components["schemas"]["ExcerptListItem-Input"] | components["schemas"]["ExcerptCell-Input"])[];
            /** Col Span */
            col_span: number;
            /** Dir */
            dir: ("ltr" | "rtl" | "auto") | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "td" | "th";
            /** Lang */
            lang: string | null;
            /** Row Span */
            row_span: number;
            /** Scope */
            scope: ("row" | "col" | "rowgroup" | "colgroup") | null;
        };
        /** ExcerptCell */
        "ExcerptCell-Output": {
            /** Children */
            children: (components["schemas"]["ExcerptText"] | components["schemas"]["ExcerptBreak"] | components["schemas"]["ExcerptMediaGap"] | components["schemas"]["ExcerptBranch-Output"] | components["schemas"]["ExcerptOrderedList-Output"] | components["schemas"]["ExcerptListItem-Output"] | components["schemas"]["ExcerptCell-Output"])[];
            /** Col Span */
            col_span: number;
            /** Dir */
            dir: ("ltr" | "rtl" | "auto") | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "td" | "th";
            /** Lang */
            lang: string | null;
            /** Row Span */
            row_span: number;
            /** Scope */
            scope: ("row" | "col" | "rowgroup" | "colgroup") | null;
        };
        /** ExcerptContentView */
        ExcerptContentView: {
            body: components["schemas"]["ExcerptBody"];
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "content";
            /** Omitted After */
            omitted_after: boolean | null;
            /** Omitted Before */
            omitted_before: boolean | null;
            /** Selected Truncated After */
            selected_truncated_after: boolean;
            /** Selected Truncated Before */
            selected_truncated_before: boolean;
        };
        /** ExcerptExtent */
        ExcerptExtent: {
            /** Document Identity */
            document_identity: string;
            /** End Offset */
            end_offset: number;
            /** Fragment Id */
            fragment_id: string;
            /** Reading Ref */
            reading_ref: string;
            /** Start Offset */
            start_offset: number;
        };
        /** ExcerptListItem */
        "ExcerptListItem-Input": {
            /** Children */
            children: (components["schemas"]["ExcerptText"] | components["schemas"]["ExcerptBreak"] | components["schemas"]["ExcerptMediaGap"] | components["schemas"]["ExcerptBranch-Input"] | components["schemas"]["ExcerptOrderedList-Input"] | components["schemas"]["ExcerptListItem-Input"] | components["schemas"]["ExcerptCell-Input"])[];
            /** Dir */
            dir: ("ltr" | "rtl" | "auto") | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "li";
            /** Lang */
            lang: string | null;
            /** Value */
            value: number | null;
        };
        /** ExcerptListItem */
        "ExcerptListItem-Output": {
            /** Children */
            children: (components["schemas"]["ExcerptText"] | components["schemas"]["ExcerptBreak"] | components["schemas"]["ExcerptMediaGap"] | components["schemas"]["ExcerptBranch-Output"] | components["schemas"]["ExcerptOrderedList-Output"] | components["schemas"]["ExcerptListItem-Output"] | components["schemas"]["ExcerptCell-Output"])[];
            /** Dir */
            dir: ("ltr" | "rtl" | "auto") | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "li";
            /** Lang */
            lang: string | null;
            /** Value */
            value: number | null;
        };
        /** ExcerptMediaGap */
        ExcerptMediaGap: {
            /**
             * Flow
             * @enum {string}
             */
            flow: "inline" | "block";
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "media_gap";
            /**
             * Media Kind
             * @enum {string}
             */
            media_kind: "image" | "svg" | "embed";
        };
        /** ExcerptOrderedList */
        "ExcerptOrderedList-Input": {
            /** Children */
            children: (components["schemas"]["ExcerptText"] | components["schemas"]["ExcerptBreak"] | components["schemas"]["ExcerptMediaGap"] | components["schemas"]["ExcerptBranch-Input"] | components["schemas"]["ExcerptOrderedList-Input"] | components["schemas"]["ExcerptListItem-Input"] | components["schemas"]["ExcerptCell-Input"])[];
            /** Dir */
            dir: ("ltr" | "rtl" | "auto") | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "ol";
            /** Lang */
            lang: string | null;
            /** Reversed */
            reversed: boolean;
            /** Start */
            start: number;
        };
        /** ExcerptOrderedList */
        "ExcerptOrderedList-Output": {
            /** Children */
            children: (components["schemas"]["ExcerptText"] | components["schemas"]["ExcerptBreak"] | components["schemas"]["ExcerptMediaGap"] | components["schemas"]["ExcerptBranch-Output"] | components["schemas"]["ExcerptOrderedList-Output"] | components["schemas"]["ExcerptListItem-Output"] | components["schemas"]["ExcerptCell-Output"])[];
            /** Dir */
            dir: ("ltr" | "rtl" | "auto") | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "ol";
            /** Lang */
            lang: string | null;
            /** Reversed */
            reversed: boolean;
            /** Start */
            start: number;
        };
        /** ExcerptOut */
        ExcerptOut: {
            /** Text */
            text: string;
            /** Truncated After */
            truncated_after: boolean;
            /** Truncated Before */
            truncated_before: boolean;
        };
        /** ExcerptPoint */
        ExcerptPoint: {
            /** Offset */
            offset: number;
            /** Path */
            path: number[];
        };
        /** ExcerptRange */
        ExcerptRange: {
            end: components["schemas"]["ExcerptPoint"];
            start: components["schemas"]["ExcerptPoint"];
        };
        /** ExcerptTableSummary */
        ExcerptTableSummary: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "table_summary";
        };
        /** ExcerptText */
        ExcerptText: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "text";
            /** Text */
            text: string;
        };
        /**
         * ExcludeSessionIn
         * @description One exact all-time session (``PUT /consumption/exclusions/{id}``).
         */
        ExcludeSessionIn: {
            /** Device Id */
            device_id: string;
            /**
             * Ended At
             * Format: date-time
             */
            ended_at: string;
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            /**
             * Modality
             * @enum {string}
             */
            modality: "Reading" | "Listening" | "Viewing";
            /**
             * Started At
             * Format: date-time
             */
            started_at: string;
        };
        /**
         * ExtensionItemOut
         * @description An authorized saved item, its current source and exact organization guards.
         */
        ExtensionItemOut: {
            acquisition_revision: components["schemas"]["OrderRevision"];
            /** Has Readable Copy */
            has_readable_copy: boolean;
            placements: components["schemas"]["LibraryPlacementsOut"];
            source_attempt: components["schemas"]["ExtensionSourceAttemptOut"] | null;
            summary: components["schemas"]["MediaSummaryOut"];
        };
        /** ExtensionSessionOut */
        ExtensionSessionOut: {
            /** Display Name */
            display_name: string | null;
            /** Email */
            email: string | null;
            limits: components["schemas"]["CaptureLimits"];
            /**
             * User Id
             * Format: uuid
             */
            user_id: string;
        };
        /** ExtensionSourceAttemptOut */
        ExtensionSourceAttemptOut: {
            /** Error Code */
            error_code: string | null;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Status
             * @enum {string}
             */
            status: "accepted" | "queued" | "running" | "succeeded" | "failed";
        };
        /** ExtensionTokenOut */
        ExtensionTokenOut: {
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Token */
            token: string;
        };
        /** ExternalActivityTargetOut */
        ExternalActivityTargetOut: {
            /** Href */
            href: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "external";
        };
        /**
         * ExternalContributorWorkItemOut
         * @description External identity: the sealed target acquires it; href retains provenance only.
         */
        ExternalContributorWorkItemOut: {
            /**
             * Content Kind
             * @constant
             */
            content_kind: "project_gutenberg_ebook";
            /** Contributors */
            contributors: components["schemas"]["ContributorCreditOut"][];
            /** Href */
            href: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "ExternalWork";
            /** Role Facts */
            role_facts: components["schemas"]["ContributorRoleFactOut"][];
            /** Target */
            target: string;
            /** Title */
            title: string;
        };
        /** ExternalUrlLocator */
        ExternalUrlLocator: {
            /** Accessed At */
            accessed_at?: string | null;
            /** Display Url */
            display_url?: string | null;
            /** Title */
            title?: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "external_url";
            /** Url */
            url: string;
        };
        /** FeedActionCanonicalResolutionOut */
        FeedActionCanonicalResolutionOut: {
            /**
             * Feed Id
             * Format: uuid
             */
            feed_id: string;
            /**
             * Feed Kind
             * @enum {string}
             */
            feed_kind: "podcast" | "article";
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Canonical";
            /** Subscribed */
            subscribed: boolean;
        };
        /** FeedActionDiscoveryResolutionOut */
        FeedActionDiscoveryResolutionOut: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Discovery";
        };
        /** FeedActionFactsOut */
        FeedActionFactsOut: {
            /** Items */
            items: components["schemas"]["FeedActionResultOut"][];
        };
        /** FeedActionFactsResolveRequest */
        FeedActionFactsResolveRequest: {
            /** Targets */
            targets: components["schemas"]["FeedCommitTarget"][];
        };
        /** FeedActionResultOut */
        FeedActionResultOut: {
            /** Resolution */
            resolution: components["schemas"]["FeedActionCanonicalResolutionOut"] | components["schemas"]["FeedActionDiscoveryResolutionOut"] | components["schemas"]["FeedActionUnavailableResolutionOut"];
            target: components["schemas"]["FeedCommitTarget"];
        };
        /** FeedActionUnavailableResolutionOut */
        FeedActionUnavailableResolutionOut: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Unavailable";
            /**
             * Reason
             * @enum {string}
             */
            reason: "NotFound" | "InvalidDiscoveryTarget";
        };
        /** FeedAdmissionOut */
        FeedAdmissionOut: {
            /**
             * Feed Id
             * Format: uuid
             */
            feed_id: string;
            /** Href */
            href: string;
            operation: components["schemas"]["FeedImportOut"];
            order_revision: components["schemas"]["OrderRevision"];
            removal_revision: components["schemas"]["OrderRevision"];
            subscription: components["schemas"]["FeedSubscriptionOut"] | null;
        };
        /** FeedCanonicalCommitTarget */
        FeedCanonicalCommitTarget: {
            /**
             * Feed Id
             * Format: uuid
             */
            feed_id: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Canonical";
        };
        /** FeedChange */
        FeedChange: {
            change: components["schemas"]["Change-Output"];
            /**
             * Replica Id
             * Format: uuid
             */
            replica_id: string;
            /** Server Seq */
            server_seq: string;
        };
        /** FeedChooseKindOut */
        FeedChooseKindOut: {
            /** Choices */
            choices: ("podcast" | "article")[];
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            state: "choose_kind";
            /** Url */
            url: string;
        };
        /** FeedChooseUrlOut */
        FeedChooseUrlOut: {
            /** Choices */
            choices: components["schemas"]["FeedUrlChoiceOut"][];
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            state: "choose_url";
        };
        /** FeedCollectionSelection */
        FeedCollectionSelection: {
            /**
             * Feed Id
             * Format: uuid
             */
            feed_id: string;
            /**
             * Feed Kind
             * @enum {string}
             */
            feed_kind: "podcast" | "article";
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Feed";
            /**
             * State
             * @enum {string}
             */
            state: "all" | "unread" | "in_progress" | "finished";
        };
        /** FeedCollectionTarget */
        FeedCollectionTarget: {
            /**
             * Feed Id
             * Format: uuid
             */
            feed_id: string;
            /**
             * Feed Kind
             * @enum {string}
             */
            feed_kind: "podcast" | "article";
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Feed";
        };
        FeedCommitTarget: components["schemas"]["FeedDiscoveryCommitTarget"] | components["schemas"]["FeedCanonicalCommitTarget"];
        /** FeedDestinationOut */
        FeedDestinationOut: {
            /** Can Add Content */
            can_add_content: boolean;
            /** Is Default */
            is_default: boolean;
            /**
             * Library Id
             * Format: uuid
             */
            library_id: string;
            /** Name */
            name: string;
            /**
             * Subscription Id
             * Format: uuid
             */
            subscription_id: string;
        };
        /** FeedDetailOut */
        FeedDetailOut: {
            /** Destinations */
            destinations: components["schemas"]["FeedDestinationOut"][];
            entry_counts: components["schemas"]["FeedEntryCountsOut"];
            feed: components["schemas"]["FeedListItemOut"];
            /** Imports */
            imports: components["schemas"]["FeedImportOut"][];
            playback_settings: components["schemas"]["PodcastPlaybackSettingsOut"] | null;
            recurring: components["schemas"]["FeedRecurringOut"];
        };
        /** FeedDiscoveryCommitTarget */
        FeedDiscoveryCommitTarget: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Discovery";
            /** Target */
            target: string;
        };
        /** FeedDiscoveryResolveRequest */
        FeedDiscoveryResolveRequest: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Discovery";
            /** Target */
            target: string;
        };
        /** FeedEntryCountsOut */
        FeedEntryCountsOut: {
            /** Known Count */
            known_count: number;
            /** Unfinished Count */
            unfinished_count: number;
        };
        /** FeedEntryImportGuardIn */
        FeedEntryImportGuardIn: {
            /** Expected Attempt Version */
            expected_attempt_version: number;
            /**
             * Import Id
             * Format: uuid
             */
            import_id: string;
        };
        /** FeedEntryImportGuardOut */
        FeedEntryImportGuardOut: {
            /** Attempt Version */
            attempt_version: number;
            /**
             * Import Id
             * Format: uuid
             */
            import_id: string;
        };
        /** FeedEntryIndexOut */
        FeedEntryIndexOut: {
            feed: components["schemas"]["FeedDetailOut"];
            /** Items */
            items: components["schemas"]["FeedEntryListItemOut"][];
        };
        /** FeedEntryListItemOut */
        FeedEntryListItemOut: {
            /** Can Play */
            can_play: boolean;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            media_kind: components["schemas"]["MediaKind"];
            /** Other Filter Fields */
            other_filter_fields: string[];
            /**
             * Processing Status
             * @enum {string}
             */
            processing_status: "pending" | "extracting" | "ready_for_reading" | "failed" | "suspended";
            /** Title */
            title: string;
            transcript_state: components["schemas"]["TranscriptState"] | null;
        };
        /** FeedEntryRemovalDestinationOut */
        FeedEntryRemovalDestinationOut: {
            /** Can Add Content */
            can_add_content: boolean;
            /** Imports */
            imports: components["schemas"]["FeedEntryImportGuardOut"][];
            /** Is Default */
            is_default: boolean;
            /** Is Shared */
            is_shared: boolean;
            /** Item Count */
            item_count: number;
            /**
             * Library Id
             * Format: uuid
             */
            library_id: string;
            /** Name */
            name: string;
            order_revision: components["schemas"]["OrderRevision"];
            /** Subscriptions */
            subscriptions: string[];
        };
        /** FeedEntryRemovalDestinationRequest */
        FeedEntryRemovalDestinationRequest: {
            expected_order_revision: components["schemas"]["OrderRevision"];
            /** Imports */
            imports: components["schemas"]["FeedEntryImportGuardIn"][];
            /**
             * Library Id
             * Format: uuid
             */
            library_id: string;
        };
        /** FeedEntryRemovalOut */
        FeedEntryRemovalOut: {
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            removal_revision: components["schemas"]["OrderRevision"];
        };
        /** FeedEntryRemovalPreviewOut */
        FeedEntryRemovalPreviewOut: {
            /** Blocked */
            blocked: components["schemas"]["FeedRemovalBlockedOut"][];
            /** Can Execute */
            can_execute: boolean;
            /** Destinations */
            destinations: components["schemas"]["FeedEntryRemovalDestinationOut"][];
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            removal_revision: components["schemas"]["OrderRevision"];
        };
        /** FeedEntryRemovalRequest */
        FeedEntryRemovalRequest: {
            /** Destinations */
            destinations: components["schemas"]["FeedEntryRemovalDestinationRequest"][];
            expected_removal_revision: components["schemas"]["OrderRevision"];
        };
        /** FeedHistoryOut */
        FeedHistoryOut: {
            /** Error Code */
            error_code: string | null;
            /** Error Detail */
            error_detail: string | null;
            /** Had Coverage Gaps */
            had_coverage_gaps: boolean | null;
            /** Last Checked At */
            last_checked_at: string | null;
            /** Work In Flight */
            work_in_flight: boolean;
        };
        /** FeedImportCancelRequest */
        FeedImportCancelRequest: {
            /** Expected Attempt Version */
            expected_attempt_version: number;
        };
        /** FeedImportCreateRequest */
        FeedImportCreateRequest: {
            expected_removal_revision: components["schemas"]["OrderRevision"];
            /**
             * Id
             * Format: uuid
             */
            id: string;
            target: components["schemas"]["FeedCommitTarget"];
        };
        /** FeedImportOut */
        FeedImportOut: {
            /** Added Count */
            added_count: number;
            /** Already Present Count */
            already_present_count: number;
            /** Attempt Version */
            attempt_version: number;
            /** Can Cancel */
            can_cancel: boolean;
            /** Can Retry */
            can_retry: boolean;
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /** Error Code */
            error_code: string | null;
            /** Error Detail */
            error_detail: string | null;
            /**
             * Feed Id
             * Format: uuid
             */
            feed_id: string;
            /**
             * Feed Kind
             * @enum {string}
             */
            feed_kind: "podcast" | "article";
            /** Feed Title */
            feed_title: string;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Library Id
             * Format: uuid
             */
            library_id: string;
            /** Library Is Default */
            library_is_default: boolean;
            /** Library Name */
            library_name: string;
            /**
             * Run Id
             * Format: uuid
             */
            run_id: string;
            state: components["schemas"]["FeedImportState"];
            /** Subscription Id */
            subscription_id: string | null;
            /**
             * Updated At
             * Format: date-time
             */
            updated_at: string;
            /** Work In Flight */
            work_in_flight: boolean;
        };
        /**
         * FeedImportRetryRequest
         * @description Retry compares only the frozen attempt: an addition depends on no library order.
         */
        FeedImportRetryRequest: {
            /** Expected Attempt Version */
            expected_attempt_version: number;
        };
        /** @enum {string} */
        FeedImportState: "pending" | "running" | "complete" | "failed" | "cancelled";
        /** FeedIndexItemOut */
        FeedIndexItemOut: {
            /** Contributors */
            contributors: components["schemas"]["ContributorCreditOut"][];
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Image Url */
            image_url: string | null;
            /**
             * Kind
             * @enum {string}
             */
            kind: "podcast" | "article";
            /** Title */
            title: string;
        };
        /** FeedIndexOrder */
        FeedIndexOrder: {
            /** Alpha */
            alpha: number;
            /** Recent Entry */
            recent_entry: number;
            /** Unfinished Count */
            unfinished_count: number;
        };
        /** FeedLibrarySourceOut */
        FeedLibrarySourceOut: {
            /** Destinations */
            destinations: components["schemas"]["FeedDestinationOut"][];
            feed: components["schemas"]["FeedListItemOut"];
            /** Imports */
            imports: components["schemas"]["FeedImportOut"][];
            recurring: components["schemas"]["FeedRecurringOut"];
        };
        /** FeedListItemOut */
        FeedListItemOut: {
            /** Contributors */
            contributors: components["schemas"]["ContributorCreditOut"][];
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /** Description */
            description: string | null;
            /** Feed Url */
            feed_url: string | null;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Image Url */
            image_url: string | null;
            /**
             * Kind
             * @enum {string}
             */
            kind: "podcast" | "article";
            /** Provider */
            provider: string | null;
            /** Provider Podcast Id */
            provider_podcast_id: string | null;
            /** Title */
            title: string;
            /**
             * Updated At
             * Format: date-time
             */
            updated_at: string;
            /** Website Url */
            website_url: string | null;
        };
        /** FeedRecurringOut */
        FeedRecurringOut: {
            /** Error Code */
            error_code: string | null;
            /** Error Detail */
            error_detail: string | null;
            /** Had Coverage Gaps */
            had_coverage_gaps: boolean | null;
            history: components["schemas"]["FeedHistoryOut"];
            /** Last Checked At */
            last_checked_at: string | null;
            /** Next Sync At */
            next_sync_at: string | null;
            /**
             * State
             * @enum {string}
             */
            state: "pending" | "running" | "idle";
            /** Work In Flight */
            work_in_flight: boolean;
        };
        /** FeedRefreshAcceptedOut */
        FeedRefreshAcceptedOut: {
            /** Requested Count */
            requested_count: number;
        };
        /** FeedRefreshFeedScope */
        FeedRefreshFeedScope: {
            /**
             * Feed Id
             * Format: uuid
             */
            feed_id: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Feed";
        };
        /** FeedRefreshFeedsScope */
        FeedRefreshFeedsScope: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Feeds";
        };
        /** FeedRefreshLibraryScope */
        FeedRefreshLibraryScope: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Library";
            /**
             * Library Id
             * Format: uuid
             */
            library_id: string;
        };
        /** FeedRemovalBlockedOut */
        FeedRemovalBlockedOut: {
            /** Feeds */
            feeds: components["schemas"]["FeedRemovalSourceOut"][];
            /**
             * Library Id
             * Format: uuid
             */
            library_id: string;
            /** Name */
            name: string;
            /**
             * Reason
             * @enum {string}
             */
            reason: "requires_admin" | "subscription_active";
        };
        /** FeedRemovalDestinationOut */
        FeedRemovalDestinationOut: {
            /** Can Add Content */
            can_add_content: boolean;
            /** Entry Count */
            entry_count: number;
            /** Import Attempt Version */
            import_attempt_version: number | null;
            /** Import Id */
            import_id: string | null;
            /** Is Default */
            is_default: boolean;
            /** Is Shared */
            is_shared: boolean;
            /**
             * Library Id
             * Format: uuid
             */
            library_id: string;
            /** Name */
            name: string;
            order_revision: components["schemas"]["OrderRevision"];
            /** Subscription Id */
            subscription_id: string | null;
        };
        /** FeedRemovalPreviewOut */
        FeedRemovalPreviewOut: {
            /** Blocked */
            blocked: components["schemas"]["FeedRemovalBlockedOut"][];
            /** Can Execute */
            can_execute: boolean;
            /** Destinations */
            destinations: components["schemas"]["FeedRemovalDestinationOut"][];
            /** Entry Count */
            entry_count: number;
            /**
             * Feed Id
             * Format: uuid
             */
            feed_id: string;
            /**
             * Items
             * @enum {string}
             */
            items: "keep" | "remove";
            removal_revision: components["schemas"]["OrderRevision"];
            /**
             * Scope
             * @enum {string}
             */
            scope: "all" | "library";
        };
        /** FeedRemovalSourceOut */
        FeedRemovalSourceOut: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Title */
            title: string;
        };
        FeedResolveOut: components["schemas"]["FeedResolvedOut"] | components["schemas"]["FeedChooseUrlOut"] | components["schemas"]["FeedChooseKindOut"];
        /** FeedResolvedOut */
        FeedResolvedOut: {
            /**
             * Feed Id
             * Format: uuid
             */
            feed_id: string;
            /** Href */
            href: string;
            /**
             * Kind
             * @enum {string}
             */
            kind: "podcast" | "article";
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            state: "resolved";
        };
        /** FeedStopDestinationRequest */
        FeedStopDestinationRequest: {
            /** Expected Import Attempt Version */
            expected_import_attempt_version: number | null;
            /** Expected Import Id */
            expected_import_id: string | null;
            expected_order_revision: components["schemas"]["OrderRevision"] | null;
            /** Expected Subscription Id */
            expected_subscription_id: string | null;
            /**
             * Library Id
             * Format: uuid
             */
            library_id: string;
        };
        /** FeedStopOut */
        FeedStopOut: {
            /** Destinations */
            destinations: components["schemas"]["FeedStoppedDestinationOut"][];
            /**
             * Feed Id
             * Format: uuid
             */
            feed_id: string;
            removal_revision: components["schemas"]["OrderRevision"];
        };
        /** FeedStopRequest */
        FeedStopRequest: {
            /** Destinations */
            destinations: components["schemas"]["FeedStopDestinationRequest"][];
            expected_removal_revision: components["schemas"]["OrderRevision"];
            /**
             * Items
             * @enum {string}
             */
            items: "keep" | "remove";
            /**
             * Scope
             * @enum {string}
             */
            scope: "all" | "library";
        };
        /** FeedStoppedDestinationOut */
        FeedStoppedDestinationOut: {
            /**
             * Library Id
             * Format: uuid
             */
            library_id: string;
            order_revision: components["schemas"]["OrderRevision"];
        };
        /** FeedSubscriptionCreateRequest */
        FeedSubscriptionCreateRequest: {
            expected_removal_revision: components["schemas"]["OrderRevision"];
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Import Id
             * Format: uuid
             */
            import_id: string;
            target: components["schemas"]["FeedCommitTarget"];
        };
        /** FeedSubscriptionOut */
        FeedSubscriptionOut: {
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /**
             * Feed Id
             * Format: uuid
             */
            feed_id: string;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Initial Import Id
             * Format: uuid
             */
            initial_import_id: string;
            /**
             * Library Id
             * Format: uuid
             */
            library_id: string;
        };
        /** FeedSuggestionTargetOut */
        FeedSuggestionTargetOut: {
            /**
             * Feed Id
             * Format: uuid
             */
            feed_id: string;
            /**
             * Feed Kind
             * @enum {string}
             */
            feed_kind: "podcast" | "article";
            /** Href */
            href: string;
            /** Image Url */
            image_url: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Feed";
            /** Ref */
            ref: string;
            /** Subtitle */
            subtitle: string | null;
            /** Title */
            title: string;
        };
        /** FeedUrlChoiceOut */
        FeedUrlChoiceOut: {
            /** Title */
            title: string;
            /** Url */
            url: string;
        };
        /** FeedUrlResolveRequest */
        FeedUrlResolveRequest: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Url";
            /** Selected Kind */
            selected_kind: ("podcast" | "article") | null;
            /** Url */
            url: string;
        };
        /** Filing */
        Filing: {
            /**
             * Library Id
             * Format: uuid
             */
            library_id: string;
            /** Library Name */
            library_name: string;
            /** Media Ref */
            media_ref: string;
            /**
             * Result
             * @enum {string}
             */
            result: "inserted" | "already_present" | "removed" | "already_absent";
            /** Undoable At Commit */
            undoable_at_commit: boolean;
        };
        /** FilingContext */
        FilingContext: {
            /** Destinations */
            destinations: components["schemas"]["Destination"][];
            /**
             * Personal Library Id
             * Format: uuid
             */
            personal_library_id: string;
            removal_revision: components["schemas"]["OrderRevision"];
            /** Undo Eligible */
            undo_eligible: boolean | null;
        };
        /** FilingContextRequest */
        FilingContextRequest: {
            /** Media Ref */
            media_ref?: string | null;
            /** Original Command Id */
            original_command_id?: string | null;
        };
        /**
         * Finish
         * @description A finish's answer and its undo's body: the revision it wrote, the status it replaced, the
         *     completion fact it recorded and the row it removed.
         */
        Finish: {
            /** Completion Id */
            completion_id: string | null;
            /** Prior Status */
            prior_status: ("finished" | "unread") | null;
            removed: components["schemas"]["RemovedItem"] | null;
            /** Revision */
            revision: number;
        };
        /** FinishIn */
        FinishIn: {
            /** Leave Lectern */
            leave_lectern: boolean;
        };
        /** FirstPlacement */
        FirstPlacement: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "First";
        };
        /** FooterAudioActivation */
        FooterAudioActivation: {
            descriptor: components["schemas"]["PlayerDescriptor"];
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "FooterAudio";
        };
        /** FromUrlOut */
        FromUrlOut: {
            /** Created */
            created: boolean;
            /** Import Ref */
            import_ref: string;
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            processing_status: components["schemas"]["ProcessingStatus"];
            /**
             * Source Attempt Id
             * Format: uuid
             */
            source_attempt_id: string;
        };
        /**
         * FromUrlRequest
         * @description ``id`` is the client-minted attempt id: resending it answers the same acceptance.
         *
         *     Version 4 only: successor and system ids are version 5 (``uuid5``), so a client id
         *     can never name an attempt the server derives (I10).
         */
        FromUrlRequest: {
            /** Destinations */
            destinations: string[];
            expected_removal_revision: components["schemas"]["OrderRevision"];
            /**
             * Id
             * Format: uuid4
             */
            id: string;
            /**
             * Url
             * @description The URL to ingest. Must be an absolute http/https URL, including PDF, EPUB, article, or video URLs.
             */
            url: string;
        };
        /**
         * FromXCaptureOut
         * @description Immutable acceptance identities, independent of the current destination.
         */
        FromXCaptureOut: {
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            /**
             * Source Attempt Id
             * Format: uuid
             */
            source_attempt_id: string;
        };
        /** FromXCaptureRequest */
        FromXCaptureRequest: {
            /**
             * Capture Id
             * Format: uuid
             */
            capture_id: string;
            /** Destinations */
            destinations: string[];
            expected_removal_revision: components["schemas"]["OrderRevision"];
            /**
             * Id
             * Format: uuid4
             */
            id: string;
        };
        /** FrozenExcerpt */
        "FrozenExcerpt-Input": {
            /** Content */
            content: (components["schemas"]["ExcerptText"] | components["schemas"]["ExcerptBreak"] | components["schemas"]["ExcerptMediaGap"] | components["schemas"]["ExcerptBranch-Input"] | components["schemas"]["ExcerptOrderedList-Input"] | components["schemas"]["ExcerptListItem-Input"] | components["schemas"]["ExcerptCell-Input"])[];
            /** Dir */
            dir: ("ltr" | "rtl") | null;
            /** Lang */
            lang: string | null;
            selection: components["schemas"]["ExcerptRange"];
            source_extent: components["schemas"]["ExcerptExtent"] | null;
            /**
             * Structure
             * @enum {string}
             */
            structure: "captured" | "unknown" | "plain";
            /** Truncated After */
            truncated_after: boolean | null;
            /** Truncated Before */
            truncated_before: boolean | null;
        };
        /** FrozenExcerpt */
        "FrozenExcerpt-Output": {
            /** Content */
            content: (components["schemas"]["ExcerptText"] | components["schemas"]["ExcerptBreak"] | components["schemas"]["ExcerptMediaGap"] | components["schemas"]["ExcerptBranch-Output"] | components["schemas"]["ExcerptOrderedList-Output"] | components["schemas"]["ExcerptListItem-Output"] | components["schemas"]["ExcerptCell-Output"])[];
            /** Dir */
            dir: ("ltr" | "rtl") | null;
            /** Lang */
            lang: string | null;
            selection: components["schemas"]["ExcerptRange"];
            source_extent: components["schemas"]["ExcerptExtent"] | null;
            /**
             * Structure
             * @enum {string}
             */
            structure: "captured" | "unknown" | "plain";
            /** Truncated After */
            truncated_after: boolean | null;
            /** Truncated Before */
            truncated_before: boolean | null;
        };
        /** @enum {string} */
        GenerationApiProvider: "openai" | "anthropic" | "gemini" | "deepseek" | "xai";
        /** GenerationCatalog */
        GenerationCatalog: {
            chat_seed: components["schemas"]["ChatSeed"];
            /**
             * Observed At
             * Format: date-time
             */
            observed_at: string;
            /** Routes */
            routes: components["schemas"]["GenerationCatalogRoute"][];
        };
        /** GenerationCatalogRoute */
        GenerationCatalogRoute: {
            /** Billing */
            billing: components["schemas"]["SubscriptionBilling"] | components["schemas"]["MeteredApiBilling"];
            /** Label */
            label: string;
            /** Models */
            models: components["schemas"]["GenerationModelRow"][];
            privacy: components["schemas"]["PrivacyDisclosure"];
            processor_chain: components["schemas"]["ProcessorChain"];
            /** Readiness */
            readiness: components["schemas"]["Ready"] | components["schemas"]["OperatorActionRequired"] | components["schemas"]["TemporarilyUnavailable"];
            /** Route */
            route: components["schemas"]["CodexPersonalRoute"] | components["schemas"]["AntigravityPersonalRoute"] | components["schemas"]["ProviderApiRoute"];
        };
        /** GenerationFamily */
        GenerationFamily: {
            /** Key */
            key: string;
            /** Label */
            label: string;
        };
        /** GenerationModelRow */
        GenerationModelRow: {
            /** Description */
            description: string;
            /** Effective Chat Context Budget Tokens */
            effective_chat_context_budget_tokens: number;
            /** Effective Chat Output Budget Tokens */
            effective_chat_output_budget_tokens: number;
            family: components["schemas"]["GenerationFamily"];
            /** Input Modalities */
            input_modalities: ("text" | "image")[];
            /** Key */
            key: string;
            /** Label */
            label: string;
            /**
             * Maker
             * @enum {string}
             */
            maker: "OpenAI" | "Anthropic" | "Google" | "DeepSeek" | "xAI";
            /** Readiness */
            readiness: components["schemas"]["Ready"] | components["schemas"]["OperatorActionRequired"] | components["schemas"]["TemporarilyUnavailable"];
            /** Reasoning */
            reasoning: components["schemas"]["GenerationReasoningRow"][];
            /** Source Context Window */
            source_context_window: number | null;
            /** Source Max Output Tokens */
            source_max_output_tokens: number | null;
        };
        /** GenerationReasoningRow */
        GenerationReasoningRow: {
            /** Chat Default */
            chat_default: boolean;
            /** Chat State */
            chat_state: components["schemas"]["Selectable"] | components["schemas"]["Ineligible"] | components["schemas"]["OperatorActionRequired"] | components["schemas"]["TemporarilyUnavailable"];
            /** Effort */
            effort: string;
            /** Effort Label */
            effort_label: string;
            /** Effort Order */
            effort_order: number;
            /** Key */
            key: string;
            /** Mode */
            mode: string | null;
            /** Mode Label */
            mode_label: string | null;
            /** Readiness */
            readiness: components["schemas"]["Ready"] | components["schemas"]["OperatorActionRequired"] | components["schemas"]["TemporarilyUnavailable"];
        };
        /** Grant */
        Grant: {
            /**
             * Account Id
             * Format: uuid
             */
            account_id: string;
            /**
             * Grant Id
             * Format: uuid
             */
            grant_id: string;
            /** Integration */
            integration: string;
        };
        /** HTTPValidationError */
        HTTPValidationError: {
            /** Detail */
            detail?: components["schemas"]["ValidationError"][];
        };
        /** HabitCheck */
        "HabitCheck-Input": {
            checked: components["schemas"]["Register_Annotated_bool__FieldInfo_annotation_NoneType__required_True__metadata__Strict_strict_True_____"];
            /** Local Date */
            local_date: string;
            /** Ref */
            ref: string;
        };
        /** HabitCheck */
        "HabitCheck-Output": {
            checked: components["schemas"]["Register_Annotated_bool__FieldInfo_annotation_NoneType__required_True__metadata__Strict_strict_True_____"];
            /** Local Date */
            local_date: string;
            /** Ref */
            ref: string;
        };
        /** HabitRow */
        HabitRow: {
            /** Ref */
            ref: string;
        };
        /** HandoffCode */
        HandoffCode: {
            /** Code */
            code: string;
        };
        /** HandoffTokens */
        HandoffTokens: {
            /** Access Token */
            access_token: string;
            /** Refresh Token */
            refresh_token: string;
        };
        /** HealthStatus[Literal['alive']] */
        HealthStatus_Literal__alive___: {
            /**
             * Status
             * @constant
             */
            status: "alive";
        };
        /** HealthStatus[Literal['ready']] */
        HealthStatus_Literal__ready___: {
            /**
             * Status
             * @constant
             */
            status: "ready";
        };
        /** HealthStatus[Literal['unavailable']] */
        HealthStatus_Literal__unavailable___: {
            /**
             * Status
             * @constant
             */
            status: "unavailable";
        };
        /** HighlightAnnotationOffsetsLocator */
        HighlightAnnotationOffsetsLocator: {
            /** Body Sha256 */
            body_sha256: string | null;
            /** End Offset */
            end_offset: number;
            /**
             * Highlight Id
             * Format: uuid
             */
            highlight_id: string;
            /** Start Offset */
            start_offset: number;
            text_quote_selector: components["schemas"]["TextQuoteSelector"];
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "highlight_annotation_offsets";
        };
        /** HighlightAnnotationOut */
        HighlightAnnotationOut: {
            /** Body Pm Json */
            body_pm_json: {
                [key: string]: unknown;
            };
            /** Body Text */
            body_text: string;
        };
        /** HighlightPatch */
        "HighlightPatch-Input": {
            /** Body Update */
            body_update: string | null;
            color: components["schemas"]["Register_Literal__yellow____green____blue____pink____purple___"];
            /** Delete Vv */
            delete_vv: {
                [key: string]: string;
            };
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "highlight";
            /** Ref */
            ref: string;
            selection: components["schemas"]["Register_SelectionCapture_-Input"];
            /** Source Ref */
            source_ref: string;
            /** Touch Vv */
            touch_vv: {
                [key: string]: string;
            };
        };
        /** HighlightPatch */
        "HighlightPatch-Output": {
            /** Body Update */
            body_update: string | null;
            color: components["schemas"]["Register_Literal__yellow____green____blue____pink____purple___"];
            /** Delete Vv */
            delete_vv: {
                [key: string]: string;
            };
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "highlight";
            /** Ref */
            ref: string;
            selection: components["schemas"]["Register_SelectionCapture_-Output"];
            /** Source Ref */
            source_ref: string;
            /** Touch Vv */
            touch_vv: {
                [key: string]: string;
            };
        };
        /** HighlightState */
        HighlightState: {
            /** Body State */
            body_state: string;
            color: components["schemas"]["Register_Literal__yellow____green____blue____pink____purple___"];
            /** Delete Vv */
            delete_vv: {
                [key: string]: string;
            };
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "highlight";
            /** Ref */
            ref: string;
            selection: components["schemas"]["Register_SelectionCapture_-Output"];
            /** Source Ref */
            source_ref: string;
            /** Touch Vv */
            touch_vv: {
                [key: string]: string;
            };
        };
        /** HighlightTargetPdfQuadOut */
        HighlightTargetPdfQuadOut: {
            /** X1 */
            x1: number;
            /** X2 */
            x2: number;
            /** X3 */
            x3: number;
            /** X4 */
            x4: number;
            /** Y1 */
            y1: number;
            /** Y2 */
            y2: number;
            /** Y3 */
            y3: number;
            /** Y4 */
            y4: number;
        };
        /**
         * HistoryEntry
         * @description One recorded event or metadata operation; `id` is `upload:`, `processing:` or
         *     `metadata:` and the row's uuid.
         */
        HistoryEntry: {
            /** Facts */
            facts: components["schemas"]["UploadAccepted"] | components["schemas"]["UploadRecoveryAccepted"] | components["schemas"]["UploadPublished"] | components["schemas"]["UploadFailed"] | components["schemas"]["UploadHistoryBaseline"] | components["schemas"]["SourceAccepted"] | components["schemas"]["SourceExecutionStarted"] | components["schemas"]["SourceStageChanged"] | components["schemas"]["SourceRetryScheduled"] | components["schemas"]["SourceFailed"] | components["schemas"]["SourceRecoveryAccepted"] | components["schemas"]["SourceSucceeded"] | components["schemas"]["SourceHistoryBaseline"] | components["schemas"]["IndexAccepted"] | components["schemas"]["IndexExecutionStarted"] | components["schemas"]["IndexRetryScheduled"] | components["schemas"]["IndexFailed"] | components["schemas"]["IndexRecoveryAccepted"] | components["schemas"]["IndexSucceeded"] | components["schemas"]["IndexSuperseded"] | components["schemas"]["MetadataOperationFacts"];
            failure_code: components["schemas"]["ImportFailureCode"] | null;
            /** Id */
            id: string;
            /**
             * Occurred At
             * Format: date-time
             */
            occurred_at: string;
            /** Stage */
            stage: ("Upload" | "Validate" | "Extract" | "Finalize" | "SourceProcessing" | "Index" | "Metadata") | null;
        };
        /** ImagesResourceBodyOut */
        ImagesResourceBodyOut: {
            /** Alts */
            alts: (components["schemas"]["ExcerptOut"] | null)[];
            /** Count */
            count: number;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "images";
        };
        /**
         * ImportArrival
         * @description An accepted arrival names a media occurrence; its body loads only when visible.
         */
        ImportArrival: {
            /**
             * Arrived At
             * Format: date-time
             */
            arrived_at: string;
            /**
             * Classification
             * @constant
             */
            classification: "Complete";
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            media_kind: components["schemas"]["MediaKind"];
            /** Ref */
            ref: string;
            /** Title */
            title: string;
        };
        /** ImportDetail */
        ImportDetail: {
            email_source: components["schemas"]["EmailProvenance"] | null;
            item: components["schemas"]["ImportItem"];
            original_source: components["schemas"]["OriginalSource"] | null;
            /** Pending Captures */
            pending_captures: components["schemas"]["PendingCapture"][];
            /** Related Imports */
            related_imports: components["schemas"]["RelatedImport"][];
            /** Source Issues */
            source_issues: (components["schemas"]["MissingImage"] | components["schemas"]["UnresolvedNavigationTarget"] | components["schemas"]["TooManyNotes"])[];
        };
        /** ImportDismissal */
        ImportDismissal: {
            /**
             * Through
             * Format: date-time
             */
            through: string;
        };
        /** ImportDismissalInput */
        ImportDismissalInput: {
            /** Ref */
            ref: string;
            /**
             * Through
             * Format: date-time
             */
            through: string;
        };
        ImportFailureCode: ("E_SOURCE_INTEGRITY" | "E_INVALID_FILE_TYPE" | "E_FILE_TOO_LARGE" | "E_CAPTURE_TOO_LARGE") | ("E_ARCHIVE_UNSAFE" | "E_CAPTURE_TOO_LARGE" | "E_EMBEDDING_PROVIDER_UNAVAILABLE" | "E_EMBEDDING_NOT_CONFIGURED" | "E_FORBIDDEN" | "E_FEED_PRIVATE_SOURCE" | "E_INGEST_FAILED" | "E_INGEST_TIMEOUT" | "E_INTERNAL" | "E_INVALID_CONTENT_TYPE" | "E_INVALID_KIND" | "E_INVALID_REQUEST" | "E_MEDIA_NOT_FOUND" | "E_MEDIA_NOT_READY" | "E_OWNER_REQUIRED" | "E_PART_SOURCE_PINNED" | "E_PDF_PASSWORD_REQUIRED" | "E_PDF_TEXT_UNAVAILABLE" | "E_PODCAST_PROVIDER_UNAVAILABLE" | "E_REPAIR_NOT_ALLOWED" | "E_RESOURCE_CONFLICT" | "E_RESOURCE_LIMIT" | "E_RETRY_INVALID_STATE" | "E_RETRY_NOT_ALLOWED" | "E_SANITIZATION_FAILED" | "E_SELECTION_CHANGED" | "E_SIGN_UPLOAD_FAILED" | "E_SOURCE_ACCESS_DENIED" | "E_SOURCE_FETCH_FAILED" | "E_SOURCE_GONE" | "E_SOURCE_NOT_READABLE" | "E_SOURCE_POSITION_UNMAPPABLE" | "E_SOURCE_TOO_LARGE" | "E_SSRF_BLOCKED" | "E_STORAGE_ERROR" | "E_STORAGE_MISSING" | "E_TRANSCRIPTION_FAILED" | "E_TRANSCRIPTION_TIMEOUT" | "E_TRANSCRIPT_UNAVAILABLE" | "E_UPLOAD_CAPABILITY_EXPIRED" | "E_WORKER_HANDLER_FAILED" | "E_WORKER_INTERRUPTED" | "E_X_POST_UNAVAILABLE" | "E_X_ARTICLE_BODY_UNAVAILABLE" | "E_X_ARTICLE_IDENTITY_CHANGED" | "E_X_IDENTITY_CONFLICT" | "E_X_SOURCE_CONFLICT" | "E_X_PROVIDER_AUTH_REJECTED" | "E_X_PROVIDER_CREDITS_DEPLETED" | "E_X_PROVIDER_RATE_LIMITED" | "E_X_PROVIDER_TIMEOUT" | "E_X_PROVIDER_UNAVAILABLE") | components["schemas"]["MetadataFailureCode"];
        /** ImportHistory */
        ImportHistory: {
            /** Entries */
            entries: components["schemas"]["HistoryEntry"][];
        };
        /** ImportIndex */
        ImportIndex: {
            /** Batches */
            batches: components["schemas"]["OpmlImportSummaryOut"][];
            /** Items */
            items: (components["schemas"]["ImportItem"] | components["schemas"]["ImportArrival"])[];
        };
        /** ImportItem */
        ImportItem: {
            /**
             * Accepted At
             * Format: date-time
             */
            accepted_at: string;
            /** Arrived At */
            arrived_at: string | null;
            /** Can Play */
            can_play: boolean;
            /** Can Read */
            can_read: boolean;
            /**
             * Classification
             * @enum {string}
             */
            classification: "Active" | "NeedsAttention" | "Complete";
            dismissal: components["schemas"]["ImportDismissal"] | null;
            /** Dismissed */
            dismissed: ("source" | "search" | "metadata")[];
            /** Media Id */
            media_id: string | null;
            media_kind: components["schemas"]["MediaKind"];
            obligations: components["schemas"]["ImportObligations"];
            /** Original Filename */
            original_filename: string | null;
            /** Pointer */
            pointer: string | null;
            /** Primary */
            primary: ("source" | "search" | "metadata") | null;
            /** Ref */
            ref: string;
            /** Source Issue Count */
            source_issue_count: number;
            summary: components["schemas"]["MediaSummaryOut"] | null;
            /** Text Search Ready */
            text_search_ready: boolean;
            /** Title */
            title: string;
            /**
             * Updated At
             * Format: date-time
             */
            updated_at: string;
        };
        /**
         * ImportObligation
         * @description One source or search obligation as it stands. `status`, `waiting_reason`, `progress`
         *     and `next_retry_at` describe Active work, `failure_code` NeedsAttention work; the
         *     owner's answer is an offer, a restriction, or neither.
         */
        ImportObligation: {
            /**
             * Classification
             * @enum {string}
             */
            classification: "Active" | "NeedsAttention" | "Complete";
            /** Failure Code */
            failure_code: ("E_SOURCE_INTEGRITY" | "E_INVALID_FILE_TYPE" | "E_FILE_TOO_LARGE" | "E_CAPTURE_TOO_LARGE") | ("E_ARCHIVE_UNSAFE" | "E_CAPTURE_TOO_LARGE" | "E_EMBEDDING_PROVIDER_UNAVAILABLE" | "E_EMBEDDING_NOT_CONFIGURED" | "E_FORBIDDEN" | "E_FEED_PRIVATE_SOURCE" | "E_INGEST_FAILED" | "E_INGEST_TIMEOUT" | "E_INTERNAL" | "E_INVALID_CONTENT_TYPE" | "E_INVALID_KIND" | "E_INVALID_REQUEST" | "E_MEDIA_NOT_FOUND" | "E_MEDIA_NOT_READY" | "E_OWNER_REQUIRED" | "E_PART_SOURCE_PINNED" | "E_PDF_PASSWORD_REQUIRED" | "E_PDF_TEXT_UNAVAILABLE" | "E_PODCAST_PROVIDER_UNAVAILABLE" | "E_REPAIR_NOT_ALLOWED" | "E_RESOURCE_CONFLICT" | "E_RESOURCE_LIMIT" | "E_RETRY_INVALID_STATE" | "E_RETRY_NOT_ALLOWED" | "E_SANITIZATION_FAILED" | "E_SELECTION_CHANGED" | "E_SIGN_UPLOAD_FAILED" | "E_SOURCE_ACCESS_DENIED" | "E_SOURCE_FETCH_FAILED" | "E_SOURCE_GONE" | "E_SOURCE_NOT_READABLE" | "E_SOURCE_POSITION_UNMAPPABLE" | "E_SOURCE_TOO_LARGE" | "E_SSRF_BLOCKED" | "E_STORAGE_ERROR" | "E_STORAGE_MISSING" | "E_TRANSCRIPTION_FAILED" | "E_TRANSCRIPTION_TIMEOUT" | "E_TRANSCRIPT_UNAVAILABLE" | "E_UPLOAD_CAPABILITY_EXPIRED" | "E_WORKER_HANDLER_FAILED" | "E_WORKER_INTERRUPTED" | "E_X_POST_UNAVAILABLE" | "E_X_ARTICLE_BODY_UNAVAILABLE" | "E_X_ARTICLE_IDENTITY_CHANGED" | "E_X_IDENTITY_CONFLICT" | "E_X_SOURCE_CONFLICT" | "E_X_PROVIDER_AUTH_REJECTED" | "E_X_PROVIDER_CREDITS_DEPLETED" | "E_X_PROVIDER_RATE_LIMITED" | "E_X_PROVIDER_TIMEOUT" | "E_X_PROVIDER_UNAVAILABLE") | null;
            /** Next Retry At */
            next_retry_at: string | null;
            /** Progress */
            progress: (components["schemas"]["SourceStageProgress"] | components["schemas"]["SourceCountedProgress"]) | null;
            /** Recovery */
            recovery: components["schemas"]["RetryUploadOffer"] | components["schemas"]["RetrySourceOffer"] | components["schemas"]["RepairSourceOffer"] | components["schemas"]["RepairSearchOffer"] | null;
            /**
             * Stage
             * @enum {string}
             */
            stage: "Upload" | "Validate" | "Extract" | "Finalize" | "SourceProcessing" | "Index" | "Metadata";
            /** Status */
            status: ("Queued" | "Processing") | null;
            /** Unavailable Reason */
            unavailable_reason: ("NotOwner" | "SameSourceTerminal" | "SourceNotReacquirable" | "UploadRejected") | null;
            /** Waiting Reason */
            waiting_reason: ("Queue" | "Capacity" | "RetryBackoff" | "AwaitingUploadConfirmation") | null;
        };
        /** ImportObligations */
        ImportObligations: {
            metadata: components["schemas"]["MetadataEnrichmentView"] | null;
            search: components["schemas"]["ImportObligation"] | null;
            source: components["schemas"]["ImportObligation"] | null;
        };
        /** ImportStatus */
        ImportStatus: {
            /** Can Read */
            can_read: boolean;
            /**
             * Classification
             * @enum {string}
             */
            classification: "Active" | "NeedsAttention" | "Complete";
            /** Current Issue */
            current_issue: string | null;
            /** Import Ref */
            import_ref: string;
            /** Media Ref */
            media_ref: string | null;
            obligations: components["schemas"]["ImportObligations"];
            placements: components["schemas"]["LibraryPlacementsOut"] | null;
            /** Text Search Ready */
            text_search_ready: boolean;
        };
        /** ImportSummary */
        ImportSummary: {
            /** Active Count */
            active_count: number;
            /** Digest */
            digest: string;
            /** Needs Attention Count */
            needs_attention_count: number;
            /**
             * Observed At
             * Format: date-time
             */
            observed_at: string;
            /** Work In Flight */
            work_in_flight: boolean;
        };
        /** Imported */
        Imported: {
            /** Import Ref */
            import_ref: string;
            /** Library Id */
            library_id: string | null;
            /** Media Ref */
            media_ref: string;
            /**
             * Result
             * @default accepted
             * @constant
             */
            result: "accepted";
            /**
             * Source Attempt Id
             * Format: uuid
             */
            source_attempt_id: string;
        };
        /** InNexusMediaResolution */
        InNexusMediaResolution: {
            /** Action Ref */
            action_ref: string;
            /** Href */
            href: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "InNexusMedia";
            media_summary: components["schemas"]["MediaSummaryOut"];
        };
        /** InNexusPodcastResolution */
        InNexusPodcastResolution: {
            /** Action Ref */
            action_ref: string;
            /** Href */
            href: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "InNexusPodcast";
            /** Resource Ref */
            resource_ref: string;
        };
        /** IndexAccepted */
        IndexAccepted: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "IndexAccepted";
            /** Revision */
            revision: number;
        };
        /** IndexExecutionStarted */
        IndexExecutionStarted: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "IndexExecutionStarted";
            /** Revision */
            revision: number;
        };
        /** IndexFailed */
        IndexFailed: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "IndexFailed";
            /** Revision */
            revision: number;
            /** Terminal */
            terminal: boolean;
        };
        /** IndexRecoveryAccepted */
        IndexRecoveryAccepted: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "IndexRecoveryAccepted";
            /** Revision */
            revision: number;
        };
        /** IndexRetryScheduled */
        IndexRetryScheduled: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "IndexRetryScheduled";
            /** Revision */
            revision: number;
        };
        /** IndexSucceeded */
        IndexSucceeded: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "IndexSucceeded";
            /** Revision */
            revision: number;
        };
        /**
         * IndexSuperseded
         * @description A claimed execution observed a newer revision and stopped.
         */
        IndexSuperseded: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "IndexSuperseded";
            /** Revision */
            revision: number;
        };
        /** Ineligible */
        Ineligible: {
            /**
             * Code
             * @enum {string}
             */
            code: "unsupported_capability" | "selection_not_configured";
            /** Explanation */
            explanation: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Ineligible";
        };
        /** InspectRequest */
        InspectRequest: {
            /** Cursor */
            cursor?: string | null;
            /**
             * Limit
             * @default 16
             */
            limit: number;
            /** Ref */
            ref: string;
        };
        JsonValue: unknown;
        /** LecternItemOut */
        LecternItemOut: {
            /** Activation */
            activation: components["schemas"]["FooterAudioActivation"] | components["schemas"]["ReadableActivation"] | components["schemas"]["OpenPaneActivation"];
            /**
             * Added At
             * Format: date-time
             */
            added_at: string;
            media_summary: components["schemas"]["MediaSummaryOut"];
        };
        /** LecternMembershipAction */
        LecternMembershipAction: {
            /** Blocked */
            blocked: ("PermissionDenied" | "Locked" | "Processing" | "TemporarilyUnavailable" | "FeedSubscription") | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "LecternMembership";
            /** Lectern Item Id */
            lectern_item_id: string | null;
        };
        /** LecternOrderOut */
        LecternOrderOut: {
            /** Media Ids */
            media_ids: string[];
            order_revision: components["schemas"]["OrderRevision"];
        };
        /**
         * LecternOut
         * @description The visible rows; ``at_capacity`` counts the whole membership, hidden rows included.
         */
        LecternOut: {
            /** At Capacity */
            at_capacity: boolean;
            /** Items */
            items: components["schemas"]["LecternItemOut"][];
            order_revision: components["schemas"]["OrderRevision"];
        };
        /** LecternWriteOut */
        LecternWriteOut: {
            order_revision: components["schemas"]["OrderRevision"];
        };
        /**
         * LibraryAllMembershipOut
         * @description Effective all membership and physical retention in the viewer's personal library.
         */
        LibraryAllMembershipOut: {
            /** Included */
            included: boolean;
            /**
             * Library Id
             * Format: uuid
             */
            library_id: string;
            order_revision: components["schemas"]["OrderRevision"];
            /** Remove Blocked */
            remove_blocked: ("RequiresAdmin" | "FeedSubscription") | null;
            /** Retained */
            retained: boolean;
        };
        /** LibraryCollectionTarget */
        LibraryCollectionTarget: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Library";
            /**
             * Library Id
             * Format: uuid
             */
            library_id: string;
        };
        /** LibraryCommand */
        LibraryCommand: {
            /** Arguments */
            arguments: {
                [key: string]: components["schemas"]["JsonValue"];
            };
            /**
             * Command Id
             * Format: uuid4
             */
            command_id: string;
            /**
             * Operation
             * @enum {string}
             */
            operation: "place" | "undo_filing" | "import_url" | "import_file" | "cite";
        };
        /** LibraryDestinationOut */
        LibraryDestinationOut: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Name */
            name: string;
        };
        /** LibraryDestinationsOut */
        LibraryDestinationsOut: {
            /** Destinations */
            destinations: components["schemas"]["LibraryDestinationOut"][];
            removal_revision: components["schemas"]["OrderRevision"];
        };
        /**
         * LibraryEntriesIndexOut
         * @description Only the unfiltered manual-order view carries a structural revision.
         */
        LibraryEntriesIndexOut: {
            feeds: components["schemas"]["LibraryFeedIndexOut"];
            /** Items */
            items: components["schemas"]["LibraryMediaEntryOut"][];
            library: components["schemas"]["LibraryOut"];
            order_revision: components["schemas"]["OrderRevision"] | null;
        };
        /** LibraryEntryOrder */
        LibraryEntryOrder: {
            /** Added Asc */
            added_asc: number;
            /** Added Desc */
            added_desc: number;
            /** Default */
            default: number;
        };
        /** LibraryFeedIndexOut */
        LibraryFeedIndexOut: {
            /** Can Add Content */
            can_add_content: boolean;
            /** Imports */
            imports: components["schemas"]["FeedImportOut"][];
            order_revision: components["schemas"]["OrderRevision"];
            removal_revision: components["schemas"]["OrderRevision"];
            /** Subscriptions */
            subscriptions: components["schemas"]["LibraryFeedIndexSourceOut"][];
        };
        /** LibraryFeedIndexSourceOut */
        LibraryFeedIndexSourceOut: {
            /** Destinations */
            destinations: components["schemas"]["FeedDestinationOut"][];
            feed: components["schemas"]["FeedIndexItemOut"];
            /** Imports */
            imports: components["schemas"]["FeedImportOut"][];
            recurring: components["schemas"]["FeedRecurringOut"];
        };
        /** LibraryFeedOut */
        LibraryFeedOut: {
            /** Can Add Content */
            can_add_content: boolean;
            /** Entry Count */
            entry_count: number;
            /**
             * Feed Id
             * Format: uuid
             */
            feed_id: string;
            /**
             * Library Id
             * Format: uuid
             */
            library_id: string;
            operation: components["schemas"]["FeedImportOut"] | null;
            removal_revision: components["schemas"]["OrderRevision"];
            subscription: components["schemas"]["FeedSubscriptionOut"] | null;
        };
        /** LibraryFeedsOut */
        LibraryFeedsOut: {
            /** Can Add Content */
            can_add_content: boolean;
            /** Imports */
            imports: components["schemas"]["FeedImportOut"][];
            order_revision: components["schemas"]["OrderRevision"];
            removal_revision: components["schemas"]["OrderRevision"];
            /** Subscriptions */
            subscriptions: components["schemas"]["FeedLibrarySourceOut"][];
        };
        /** LibraryIndexOrder */
        LibraryIndexOrder: {
            /** Default */
            default: number;
        };
        /** LibraryInvitationOut */
        LibraryInvitationOut: {
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Invitee Display Name */
            invitee_display_name: string | null;
            /** Invitee Email */
            invitee_email: string | null;
            /**
             * Invitee User Id
             * Format: uuid
             */
            invitee_user_id: string;
            /**
             * Library Id
             * Format: uuid
             */
            library_id: string;
            /**
             * Role
             * @enum {string}
             */
            role: "admin" | "member";
            /**
             * Status
             * @enum {string}
             */
            status: "pending" | "accepted" | "declined" | "revoked";
        };
        /** LibraryMediaEntryOut */
        LibraryMediaEntryOut: {
            /**
             * Added At
             * Format: date-time
             */
            added_at: string;
            /** Entry Id */
            entry_id: string | null;
            /**
             * Kind
             * @constant
             */
            kind: "media";
            media_summary: components["schemas"]["MediaSummaryOut"];
        };
        /** LibraryMemberOut */
        LibraryMemberOut: {
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /** Display Name */
            display_name: string | null;
            /** Email */
            email: string | null;
            /** Is Owner */
            is_owner: boolean;
            /**
             * Role
             * @enum {string}
             */
            role: "admin" | "member";
            /**
             * User Id
             * Format: uuid
             */
            user_id: string;
        };
        /** LibraryMetadataOut */
        LibraryMetadataOut: {
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /**
             * Kind
             * @enum {string}
             */
            kind: "personal" | "named" | "system";
            library: components["schemas"]["LibraryOut"];
            /** Media Count */
            media_count: number;
            /**
             * Updated At
             * Format: date-time
             */
            updated_at: string;
        };
        /** LibraryOrderOut */
        LibraryOrderOut: {
            /** Entry Ids */
            entry_ids: string[];
            order_revision: components["schemas"]["OrderRevision"];
        };
        /** LibraryOut */
        LibraryOut: {
            /** Can Add Content */
            can_add_content: boolean;
            /** Can Delete */
            can_delete: boolean;
            /** Can Leave */
            can_leave: boolean;
            /** Can Manage */
            can_manage: boolean;
            /** Can Transfer Ownership */
            can_transfer_ownership: boolean;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Is Default */
            is_default: boolean;
            /** Name */
            name: string;
            order_revision: components["schemas"]["OrderRevision"];
            /**
             * Role
             * @enum {string}
             */
            role: "admin" | "member";
        };
        /**
         * LibraryPlacementOut
         * @description A named placement and its exact command precondition.
         */
        LibraryPlacementOut: {
            /** Blocked */
            blocked: ("RequiresAdmin" | "SystemManaged" | "FeedSubscription") | null;
            /**
             * Library Id
             * Format: uuid
             */
            library_id: string;
            /** Name */
            name: string;
            order_revision: components["schemas"]["OrderRevision"];
            /**
             * Relation
             * @enum {string}
             */
            relation: "Absent" | "Direct";
        };
        /** LibraryPlacementsOut */
        LibraryPlacementsOut: {
            all_membership: components["schemas"]["LibraryAllMembershipOut"];
            /** Placements */
            placements: components["schemas"]["LibraryPlacementOut"][];
            removal_revision: components["schemas"]["OrderRevision"];
        };
        /** LibraryQueueCapture */
        LibraryQueueCapture: {
            /** Entry Type */
            entry_type: ("web_article" | "epub" | "pdf" | "video" | "podcast_episode") | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Library";
            /**
             * Library Id
             * Format: uuid
             */
            library_id: string;
            /** Projection */
            projection: ("unfiled" | "in_progress" | "unfinished") | null;
            /** Query */
            query: string;
            /** Sort */
            sort: ("title_asc" | "title_desc" | "creator_asc" | "creator_desc" | "published_asc" | "published_desc" | "remaining_asc" | "remaining_desc" | "added_asc" | "added_desc") | null;
        };
        /**
         * LibrarySourceTarget
         * @description Persist identity, extent and proof. A retained locator carries no quotation.
         */
        "LibrarySourceTarget-Input": {
            /** Content Digest */
            content_digest?: string | null;
            /** Field */
            field?: "annotation" | null;
            /** Locator */
            locator?: (components["schemas"]["XCaptureOffsetsLocator"] | components["schemas"]["WebTextOffsetsLocator"] | components["schemas"]["EpubFragmentOffsetsLocator"] | components["schemas"]["NoteBlockOffsetsLocator"] | components["schemas"]["HighlightAnnotationOffsetsLocator"] | components["schemas"]["PdfPageGeometryLocator"] | components["schemas"]["PdfPageLocator"] | components["schemas"]["TranscriptTimeRangeLocator"] | components["schemas"]["PlaybackTimeRangeLocator"] | components["schemas"]["MessageOffsetsLocator"] | components["schemas"]["ExternalUrlLocator"]) | null;
            /** Occurrence Id */
            occurrence_id?: string | null;
            /** Precision */
            precision?: ("exact" | "approximate" | "page" | "time") | null;
            /** Reading Ref */
            reading_ref: string;
            /** Ref */
            ref: string;
            /** Source Identity */
            source_identity?: string | null;
        };
        /**
         * LibrarySourceTarget
         * @description Persist identity, extent and proof. A retained locator carries no quotation.
         */
        "LibrarySourceTarget-Output": {
            /** Content Digest */
            content_digest?: string | null;
            /** Field */
            field?: "annotation" | null;
            /** Locator */
            locator?: (components["schemas"]["XCaptureOffsetsLocator"] | components["schemas"]["WebTextOffsetsLocator"] | components["schemas"]["EpubFragmentOffsetsLocator"] | components["schemas"]["NoteBlockOffsetsLocator"] | components["schemas"]["HighlightAnnotationOffsetsLocator"] | components["schemas"]["PdfPageGeometryLocator"] | components["schemas"]["PdfPageLocator"] | components["schemas"]["TranscriptTimeRangeLocator"] | components["schemas"]["PlaybackTimeRangeLocator"] | components["schemas"]["MessageOffsetsLocator"] | components["schemas"]["ExternalUrlLocator"]) | null;
            /** Occurrence Id */
            occurrence_id?: string | null;
            /** Precision */
            precision?: ("exact" | "approximate" | "page" | "time") | null;
            /** Reading Ref */
            reading_ref: string;
            /** Ref */
            ref: string;
            /** Source Identity */
            source_identity?: string | null;
        };
        /** LinkAudienceIn */
        LinkAudienceIn: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Link";
        };
        /** LinkShareOut */
        LinkShareOut: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Link";
            /** Public Href */
            public_href: string;
        };
        /** LinkState */
        "LinkState-Input": {
            /** Add Vv */
            add_vv: {
                [key: string]: string;
            };
            /** Endpoint A */
            endpoint_a: string;
            /** Endpoint B */
            endpoint_b: string;
            /**
             * Link Id
             * Format: uuid
             */
            link_id: string;
            position_a: components["schemas"]["Register_str_"] | null;
            position_b: components["schemas"]["Register_str_"] | null;
            /** Remove Vv */
            remove_vv: {
                [key: string]: string;
            };
        };
        /** LinkState */
        "LinkState-Output": {
            /** Add Vv */
            add_vv: {
                [key: string]: string;
            };
            /** Endpoint A */
            endpoint_a: string;
            /** Endpoint B */
            endpoint_b: string;
            /**
             * Link Id
             * Format: uuid
             */
            link_id: string;
            position_a: components["schemas"]["Register_str_"] | null;
            position_b: components["schemas"]["Register_str_"] | null;
            /** Remove Vv */
            remove_vv: {
                [key: string]: string;
            };
        };
        /** ListeningActivityBatchIn */
        ListeningActivityBatchIn: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            modality: "Listening";
            /** Spans */
            spans: (components["schemas"]["ListeningActivitySpanIn"] | components["schemas"]["UnreadableActivitySpan"])[];
        };
        /** ListeningActivitySpanIn */
        ListeningActivitySpanIn: {
            /**
             * Capture Key
             * Format: uuid
             */
            capture_key: string;
            /** Duration Ms */
            duration_ms: number;
            /** Media Position End Ms */
            media_position_end_ms: number | null;
            /** Media Position Start Ms */
            media_position_start_ms: number | null;
            /**
             * Occurred At
             * Format: date-time
             */
            occurred_at: string;
            /** Progress End */
            progress_end: number | null;
            /** Progress Start */
            progress_start: number | null;
        };
        /**
         * ListeningIn
         * @description One sample under its epoch; a null duration or rate keeps the stored one.
         */
        ListeningIn: {
            /** Duration Ms */
            duration_ms: number | null;
            /** Episode Playback Rate */
            episode_playback_rate: number | null;
            /** Expected Reset Epoch */
            expected_reset_epoch: number;
            /** Position Ms */
            position_ms: number;
        };
        /** ListeningStateOut */
        ListeningStateOut: {
            /** Duration Ms */
            duration_ms: number | null;
            /** Position Ms */
            position_ms: number;
        };
        /** LiveReference */
        "LiveReference-Input": {
            /** Field */
            field: "annotation" | null;
            /** Locator */
            locator: (components["schemas"]["WebTextOffsetsTargetOut"] | components["schemas"]["EpubTextOffsetsTargetOut"] | components["schemas"]["TranscriptTextOffsetsTargetOut"] | components["schemas"]["PdfPageGeometryTargetOut"] | components["schemas"]["PdfPageTarget"] | components["schemas"]["TextOffsetsTarget"] | components["schemas"]["TimeRangeTarget"]) | null;
            /** Resource Ref */
            resource_ref: string;
        };
        /** LiveReference */
        "LiveReference-Output": {
            /** Field */
            field: "annotation" | null;
            /** Locator */
            locator: (components["schemas"]["WebTextOffsetsTargetOut"] | components["schemas"]["EpubTextOffsetsTargetOut"] | components["schemas"]["TranscriptTextOffsetsTargetOut"] | components["schemas"]["PdfPageGeometryTargetOut"] | components["schemas"]["PdfPageTarget"] | components["schemas"]["TextOffsetsTarget"] | components["schemas"]["TimeRangeTarget"]) | null;
            /** Resource Ref */
            resource_ref: string;
        };
        /**
         * LiveReferenceSourceTargetKey
         * @description A source and place, with saved words when this reference quotes a passage.
         */
        LiveReferenceSourceTargetKey: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "live_reference";
            reference: components["schemas"]["SavedReference-Input"];
        };
        /**
         * LiveSourceLocationOut
         * @description A live reference's own coordinates, proven to lie inside the source as it is now.
         *     No words travel with them; ``source_identity`` names a media's current publication.
         */
        LiveSourceLocationOut: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "live";
            /** Locator */
            locator: components["schemas"]["WebTextOffsetsTargetOut"] | components["schemas"]["EpubTextOffsetsTargetOut"] | components["schemas"]["TranscriptTextOffsetsTargetOut"] | components["schemas"]["PdfPageGeometryTargetOut"] | components["schemas"]["PdfPageTarget"] | components["schemas"]["TextOffsetsTarget"] | components["schemas"]["TimeRangeTarget"];
            /** Source Identity */
            source_identity: string | null;
        };
        /** LocatedSourceLocationOut */
        LocatedSourceLocationOut: {
            /** Apparatus Reference Id */
            apparatus_reference_id: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "located";
            /** Locator */
            locator: components["schemas"]["XCaptureOffsetsLocator"] | components["schemas"]["WebTextOffsetsLocator"] | components["schemas"]["EpubFragmentOffsetsLocator"] | components["schemas"]["NoteBlockOffsetsLocator"] | components["schemas"]["HighlightAnnotationOffsetsLocator"] | components["schemas"]["PdfPageGeometryLocator"] | components["schemas"]["PdfPageLocator"] | components["schemas"]["TranscriptTimeRangeLocator"] | components["schemas"]["PlaybackTimeRangeLocator"] | components["schemas"]["MessageOffsetsLocator"] | components["schemas"]["ExternalUrlLocator"];
            /**
             * Precision
             * @enum {string}
             */
            precision: "exact" | "approximate" | "page" | "time";
            /** Source Identity */
            source_identity: string | null;
        };
        /**
         * MachineAuthorshipOut
         * @description One immutable target-to-generation provenance fact.
         */
        MachineAuthorshipOut: {
            /**
             * Effect Id
             * Format: uuid
             */
            effect_id: string;
            /** Field */
            field: "annotation" | null;
            /**
             * Generation Id
             * Format: uuid
             */
            generation_id: string;
            /** Generation Seq */
            generation_seq: number;
            /**
             * Position Path
             * @example generation/2147483647/tool/2147483647
             */
            position_path: string;
            /**
             * Target Id
             * Format: uuid
             */
            target_id: string;
            /**
             * Target Kind
             * @enum {string}
             */
            target_kind: "library_entry" | "note_block" | "highlight" | "resource_edge" | "queue_item" | "page";
            /** Tool Position */
            tool_position: number;
        };
        /** MediaContributorWorkItemOut */
        MediaContributorWorkItemOut: {
            /** Action Ref */
            action_ref: string;
            /** Href */
            href: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Media";
            media_summary: components["schemas"]["MediaSummaryOut"];
            /** Role Facts */
            role_facts: components["schemas"]["ContributorRoleFactOut"][];
        };
        /** MediaDurationOut */
        MediaDurationOut: {
            estimate: components["schemas"]["ReadingTimeEstimateOut"];
            /**
             * Modality
             * @enum {string}
             */
            modality: "Read" | "Listen";
        };
        /**
         * MediaFileOut
         * @description A short-lived signed url of the media's file; ``expires_at`` is ISO 8601.
         */
        MediaFileOut: {
            /** Expires At */
            expires_at: string;
            /** Url */
            url: string;
        };
        /**
         * MediaKind
         * @description Types of media that can be ingested.
         * @enum {string}
         */
        MediaKind: "web_article" | "epub" | "text_part" | "pdf" | "video" | "podcast_episode";
        /** MediaNavigationOut */
        MediaNavigationOut: {
            /** Fragments */
            fragments: components["schemas"]["ReaderNavigationFragmentOut"][];
            /** Generation */
            generation: number;
            /**
             * Kind
             * @enum {string}
             */
            kind: "epub" | "web_article";
            /** Landmarks */
            landmarks: components["schemas"]["ReaderNavigationLocationOut"][];
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            /** Page List */
            page_list: components["schemas"]["ReaderNavigationLocationOut"][];
            /** Sections */
            sections: components["schemas"]["ReaderNavigationSectionOut"][];
            /** Source Issues */
            source_issues: (components["schemas"]["MissingImage"] | components["schemas"]["UnresolvedNavigationTarget"] | components["schemas"]["TooManyNotes"])[];
            /** Toc Nodes */
            toc_nodes: components["schemas"]["ReaderNavigationTocNodeOut"][];
        };
        /** MediaObservationOut */
        MediaObservationOut: {
            metadata_enrichment: components["schemas"]["MetadataEnrichmentView"];
            processing: components["schemas"]["MediaProcessingSnapshotOut"];
        };
        /** MediaObservationResolutionOut */
        MediaObservationResolutionOut: {
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            observation: components["schemas"]["MediaObservationOut"] | null;
        };
        /** MediaOrder */
        MediaOrder: {
            /** Creator Asc */
            creator_asc: number;
            /** Creator Desc */
            creator_desc: number;
            /** Published Asc */
            published_asc: number;
            /** Published Desc */
            published_desc: number;
            /** Remaining Asc */
            remaining_asc: number;
            /** Remaining Desc */
            remaining_desc: number;
            /** Title Asc */
            title_asc: number;
            /** Title Desc */
            title_desc: number;
        };
        /**
         * MediaOut
         * @description One media as this viewer sees it: bibliography, processing, readability and the
         *     viewer's own consumption; ``player_descriptor`` only for a playable episode.
         */
        MediaOut: {
            /** Canonical Source Url */
            canonical_source_url: string | null;
            /** Canonical Url */
            canonical_url: string | null;
            capabilities: components["schemas"]["CapabilitiesOut"];
            /** Chapters */
            chapters: components["schemas"]["PodcastEpisodeChapterOut"][];
            consumption: components["schemas"]["ConsumptionOut"];
            /** Contributors */
            contributors: components["schemas"]["ContributorCreditOut"][];
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /** Description */
            description: string | null;
            /** Description Html */
            description_html: string | null;
            /** Description Text */
            description_text: string | null;
            duration: components["schemas"]["MediaDurationOut"] | null;
            /** Edition Isbn */
            edition_isbn: string | null;
            /** Edition Published Date */
            edition_published_date: string | null;
            /** Feed Content Extent */
            feed_content_extent: ("complete" | "excerpt" | "unknown") | null;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            kind: components["schemas"]["MediaKind"];
            /** Language */
            language: string | null;
            /** Last Engaged At */
            last_engaged_at: string | null;
            /** Last Error Code */
            last_error_code: string | null;
            listening_state: components["schemas"]["ListeningStateOut"] | null;
            /** Metadata Enriched At */
            metadata_enriched_at: string | null;
            metadata_enrichment: components["schemas"]["MetadataEnrichmentView"];
            /** Original Published Date */
            original_published_date: string | null;
            part_source: components["schemas"]["MediaPartSourceOut"] | null;
            part_source_edition: components["schemas"]["PartSourceEditionOut"] | null;
            /** Part Version */
            part_version: number | null;
            playback_source: components["schemas"]["PlaybackSourceOut"] | null;
            player_descriptor: components["schemas"]["PlayerDescriptor"] | null;
            /**
             * Processing Status
             * @enum {string}
             */
            processing_status: "pending" | "extracting" | "ready_for_reading" | "failed" | "suspended";
            /** Provider */
            provider: string | null;
            /** Provider Id */
            provider_id: string | null;
            /** Publisher */
            publisher: string | null;
            /** Publisher Publication */
            publisher_publication: (components["schemas"]["PublisherTimestampOut"] | components["schemas"]["PublisherDateOut"]) | null;
            /** Reader Generation */
            reader_generation: number | null;
            /** Requested Url */
            requested_url: string | null;
            /** Retrieval Status */
            retrieval_status: string | null;
            /** Retrieval Status Reason */
            retrieval_status_reason: string | null;
            show: components["schemas"]["MediaShowOut"] | null;
            /** Text Search Ready */
            text_search_ready: boolean;
            /** Title */
            title: string;
            transcript_coverage: components["schemas"]["TranscriptCoverage"] | null;
            /** Transcript Origin */
            transcript_origin: ("Publisher" | "Imported" | "Generated") | null;
            transcript_state: components["schemas"]["TranscriptState"] | null;
            /**
             * Updated At
             * Format: date-time
             */
            updated_at: string;
            x_article_content: components["schemas"]["XArticleContent"] | null;
            x_source_context: components["schemas"]["XSourceContext"] | null;
        };
        /** MediaPartSourceOut */
        MediaPartSourceOut: {
            /** Href */
            href: string | null;
            /** Title */
            title: string;
        };
        /**
         * MediaProcessingSnapshotOut
         * @description The current source work, transcript and indexing facts.
         */
        MediaProcessingSnapshotOut: {
            /** Apparatus Changed At */
            apparatus_changed_at: string | null;
            capabilities: components["schemas"]["CapabilitiesOut"];
            /** Last Error Code */
            last_error_code: string | null;
            /** Linked Article Attempt Id */
            linked_article_attempt_id: string | null;
            /** Navigation Key */
            navigation_key: string | null;
            /**
             * Processing Status
             * @enum {string}
             */
            processing_status: "pending" | "extracting" | "ready_for_reading" | "failed" | "suspended";
            /** Quote Retrievals */
            quote_retrievals: components["schemas"]["XQuoteProcessingOut"][];
            /** Reader Generation */
            reader_generation: number | null;
            /** Retrieval Status */
            retrieval_status: string | null;
            /** Retrieval Status Reason */
            retrieval_status_reason: string | null;
            /** Section Preparation Key */
            section_preparation_key: string | null;
            /** Text Search Ready */
            text_search_ready: boolean;
            transcript_coverage: components["schemas"]["TranscriptCoverage"] | null;
            /** Transcript Reader Key */
            transcript_reader_key: string | null;
            transcript_state: components["schemas"]["TranscriptState"] | null;
            /** Work In Flight */
            work_in_flight: boolean;
        };
        /** MediaRemovalPreviewOut */
        MediaRemovalPreviewOut: {
            acquisition_revision: components["schemas"]["OrderRevision"];
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            /** Title */
            title: string;
        };
        /**
         * MediaResourceBodyOut
         * @description A live stored identity; captured evidence retains its frozen named/passage body.
         */
        MediaResourceBodyOut: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "media";
            media_summary: components["schemas"]["MediaSummaryOut"];
        };
        /**
         * MediaShowOut
         * @description The canonical show of an episode. ``MediaSummaryOut.show`` is non-null exactly
         *     when ``media_kind`` is ``podcast_episode``; missing episode identity is a defect.
         */
        MediaShowOut: {
            /** Image Url */
            image_url: string | null;
            /**
             * Podcast Id
             * Format: uuid
             */
            podcast_id: string;
            /** Title */
            title: string;
        };
        /** MediaSuggestionTargetOut */
        MediaSuggestionTargetOut: {
            /** Href */
            href: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Media";
            media_summary: components["schemas"]["MediaSummaryOut"];
            /** Ref */
            ref: string;
        };
        /** MediaSummaryOut */
        MediaSummaryOut: {
            /** Can Play */
            can_play: boolean;
            consumption: components["schemas"]["ConsumptionOut"];
            /** Contributors */
            contributors: components["schemas"]["ContributorCreditOut"][];
            duration: components["schemas"]["MediaDurationOut"] | null;
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            media_kind: components["schemas"]["MediaKind"];
            /** Original Published Date */
            original_published_date: string | null;
            part_source: components["schemas"]["MediaPartSourceOut"] | null;
            /**
             * Processing Status
             * @enum {string}
             */
            processing_status: "pending" | "extracting" | "ready_for_reading" | "failed" | "suspended";
            /** Publisher Publication */
            publisher_publication: (components["schemas"]["PublisherTimestampOut"] | components["schemas"]["PublisherDateOut"]) | null;
            show: components["schemas"]["MediaShowOut"] | null;
            /** Title */
            title: string;
            x_article_content: components["schemas"]["XArticleContent"] | null;
        };
        /** MediaSummaryResolutionOut */
        MediaSummaryResolutionOut: {
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            summary: components["schemas"]["MediaSummaryOut"] | null;
        };
        /** MessageMetadataOut */
        MessageMetadataOut: {
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /**
             * Role
             * @enum {string}
             */
            role: "user" | "assistant";
            /**
             * Status
             * @enum {string}
             */
            status: "complete" | "error" | "cancelled";
        };
        /**
         * MessageOffsetsLocator
         * @description Codepoint offsets in one message, which owns itself in the account timeline.
         */
        MessageOffsetsLocator: {
            /** End Offset */
            end_offset: number;
            /** Message Id */
            message_id: string;
            /** Message Seq */
            message_seq?: number | null;
            /** Start Offset */
            start_offset: number;
            text_quote_selector?: components["schemas"]["TextQuoteSelector"] | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "message_offsets";
        };
        /** MessageOut */
        MessageOut: {
            /** Attachments */
            attachments: components["schemas"]["AttachmentOut"][];
            /** Citations */
            citations: components["schemas"]["ChatCitationOut"][];
            /** Content */
            content: string;
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Role
             * @enum {string}
             */
            role: "user" | "assistant";
            seq: components["schemas"]["OrderRevision"];
            /**
             * Status
             * @enum {string}
             */
            status: "pending" | "complete" | "error" | "cancelled";
            trust_trail: components["schemas"]["AssistantTrustTrailOut"] | null;
            /**
             * Updated At
             * Format: date-time
             */
            updated_at: string;
        };
        /** MetadataBibliographyCompletedOutcome */
        MetadataBibliographyCompletedOutcome: {
            /** Changed Fields */
            changed_fields: components["schemas"]["MetadataField"][];
            /**
             * Completed At
             * Format: date-time
             */
            completed_at: string;
            edits: components["schemas"]["MetadataEdits"] | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            purpose: "bibliography";
            /**
             * Status
             * @default completed
             * @constant
             */
            status: "completed";
        };
        /** MetadataCompletedOperation */
        MetadataCompletedOperation: {
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /** Generation Id */
            generation_id: string | null;
            /**
             * Job Id
             * Format: uuid
             */
            job_id: string;
            outcome: components["schemas"]["MetadataCompletedOutcome"];
            purpose: components["schemas"]["MetadataPurpose"];
            selection: components["schemas"]["MetadataSelection"] | null;
            /** Started At */
            started_at: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            status: "completed";
        };
        MetadataCompletedOutcome: components["schemas"]["MetadataBibliographyCompletedOutcome"] | components["schemas"]["MetadataTitleCompletedOutcome"];
        /**
         * MetadataEdits
         * @description What a bibliography run changed, what it confirmed, and what it opened.
         *
         *     A confirmed field's finding equalled the stored value. Sources are the item and
         *     the web pages the run's tool calls read successfully, in first-read order; search
         *     hits are not sources, so an empty list means the run opened nothing.
         */
        MetadataEdits: {
            /** Changes */
            changes: components["schemas"]["MetadataFieldChange"][];
            /** Confirmed Fields */
            confirmed_fields: components["schemas"]["MetadataField"][];
            /** Sources */
            sources: (components["schemas"]["SavedResourceTarget"] | components["schemas"]["UrlRetrievalTarget"])[];
        };
        /** MetadataEnrichmentAccepted */
        MetadataEnrichmentAccepted: {
            /**
             * Job Id
             * Format: uuid
             */
            job_id: string;
            /** Last Enriched At */
            last_enriched_at: string | null;
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
        };
        /**
         * MetadataEnrichmentRequest
         * @description The latest job the viewer saw; null when they saw none.
         */
        MetadataEnrichmentRequest: {
            /** Expected Job Id */
            expected_job_id: string | null;
        };
        /**
         * MetadataEnrichmentView
         * @description The latest/oldest unfinished operations and admission; held work stays unfinished
         *     while ``work_in_flight`` names only work that can progress without repair.
         */
        MetadataEnrichmentView: {
            /** Last Enriched At */
            last_enriched_at: string | null;
            operation: components["schemas"]["MetadataOperationOut"] | null;
            retry: components["schemas"]["MetadataRetry"];
            /** Unfinished Count */
            unfinished_count: number;
            unfinished_operation: components["schemas"]["MetadataUnfinishedOperation"] | null;
            /** Work In Flight */
            work_in_flight: boolean;
        };
        /** MetadataFailedOperation */
        MetadataFailedOperation: {
            code: components["schemas"]["MetadataFailureCode"];
            /**
             * Completed At
             * Format: date-time
             */
            completed_at: string;
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /** Generation Id */
            generation_id: string | null;
            /**
             * Job Id
             * Format: uuid
             */
            job_id: string;
            purpose: components["schemas"]["MetadataPurpose"];
            selection: components["schemas"]["MetadataSelection"] | null;
            /** Started At */
            started_at: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            status: "failed";
        };
        /** @enum {string} */
        MetadataFailureCode: "model_unavailable" | "authentication_failed" | "quota_unavailable" | "research_timeout" | "invalid_output" | "input_too_large" | "output_limit" | "stale_input" | "source_context_missing" | "no_longer_eligible" | "access_revoked" | "cancelled" | "policy_violation" | "worker_interrupted" | "execution_failed" | "superseded" | "no_result" | "memory_exhausted" | "execution_timeout" | "invalid_configuration";
        /** @enum {string} */
        MetadataField: "title" | "contributors" | "original_published_date" | "edition_published_date" | "edition_isbn" | "publisher" | "language" | "description";
        /**
         * MetadataFieldChange
         * @description One published edit. Contributors read ``name (role)``, joined by ``, ``.
         */
        MetadataFieldChange: {
            /** After */
            after: string;
            /** Before */
            before: string | null;
            field: components["schemas"]["MetadataField"];
        };
        /** MetadataHeldOperation */
        MetadataHeldOperation: {
            code: components["schemas"]["MetadataFailureCode"];
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /** Generation Id */
            generation_id: string | null;
            /**
             * Held At
             * Format: date-time
             */
            held_at: string;
            /**
             * Job Id
             * Format: uuid
             */
            job_id: string;
            purpose: components["schemas"]["MetadataPurpose"];
            selection: components["schemas"]["MetadataSelection"] | null;
            /** Started At */
            started_at: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            status: "held";
        };
        /**
         * MetadataOperationFacts
         * @description A retained metadata operation projected into history; never stored.
         */
        MetadataOperationFacts: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "MetadataOperation";
            operation: components["schemas"]["MetadataOperationOut"];
        };
        MetadataOperationOut: components["schemas"]["MetadataQueuedOperation"] | components["schemas"]["MetadataRunningOperation"] | components["schemas"]["MetadataRecoveringOperation"] | components["schemas"]["MetadataWaitingOperation"] | components["schemas"]["MetadataCompletedOperation"] | components["schemas"]["MetadataHeldOperation"] | components["schemas"]["MetadataFailedOperation"];
        /** @enum {string} */
        MetadataPurpose: "bibliography" | "title";
        /** MetadataQueuedOperation */
        MetadataQueuedOperation: {
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /** Generation Id */
            generation_id: string | null;
            /**
             * Job Id
             * Format: uuid
             */
            job_id: string;
            purpose: components["schemas"]["MetadataPurpose"];
            selection: components["schemas"]["MetadataSelection"] | null;
            /** Started At */
            started_at: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            status: "queued";
        };
        /** MetadataRecoveringOperation */
        MetadataRecoveringOperation: {
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /** Generation Id */
            generation_id: string | null;
            /**
             * Job Id
             * Format: uuid
             */
            job_id: string;
            purpose: components["schemas"]["MetadataPurpose"];
            selection: components["schemas"]["MetadataSelection"] | null;
            /** Started At */
            started_at: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            status: "recovering";
        };
        MetadataRetry: components["schemas"]["MetadataRetryAllowed"] | components["schemas"]["MetadataRetryBlocked"];
        /** MetadataRetryAllowed */
        MetadataRetryAllowed: {
            /** Expected Job Id */
            expected_job_id: string | null;
            purpose: components["schemas"]["MetadataPurpose"];
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            status: "allowed";
        };
        /** MetadataRetryBlocked */
        MetadataRetryBlocked: {
            purpose: components["schemas"]["MetadataPurpose"];
            /**
             * Reason
             * @enum {string}
             */
            reason: "not_creator" | "not_eligible" | "active" | "source_context_missing";
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            status: "blocked";
        };
        /** MetadataRunningOperation */
        MetadataRunningOperation: {
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /** Generation Id */
            generation_id: string | null;
            /**
             * Job Id
             * Format: uuid
             */
            job_id: string;
            purpose: components["schemas"]["MetadataPurpose"];
            selection: components["schemas"]["MetadataSelection"] | null;
            /** Started At */
            started_at: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            status: "running";
        };
        /**
         * MetadataSelection
         * @description The generation's route, model (a provider route's ``model_ref``) and reasoning.
         */
        MetadataSelection: {
            /** Model */
            model: string;
            /** Reasoning */
            reasoning: string;
            /** Route */
            route: string;
        };
        /** MetadataTitleCompletedOutcome */
        MetadataTitleCompletedOutcome: {
            /** Changed Fields */
            changed_fields: "title"[];
            /**
             * Completed At
             * Format: date-time
             */
            completed_at: string;
            /**
             * Disposition
             * @enum {string}
             */
            disposition: "generated" | "source_label";
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            purpose: "title";
            /**
             * Status
             * @default completed
             * @constant
             */
            status: "completed";
        };
        MetadataUnfinishedOperation: components["schemas"]["MetadataQueuedOperation"] | components["schemas"]["MetadataRunningOperation"] | components["schemas"]["MetadataRecoveringOperation"] | components["schemas"]["MetadataWaitingOperation"] | components["schemas"]["MetadataHeldOperation"];
        /** MetadataWaitingOperation */
        MetadataWaitingOperation: {
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /** Generation Id */
            generation_id: string | null;
            /**
             * Job Id
             * Format: uuid
             */
            job_id: string;
            purpose: components["schemas"]["MetadataPurpose"];
            /**
             * Reason
             * @constant
             */
            reason: "retry";
            selection: components["schemas"]["MetadataSelection"] | null;
            /** Started At */
            started_at: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            status: "waiting";
            /** Until */
            until: string | null;
        };
        /** MeteredApiBilling */
        MeteredApiBilling: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "MeteredApi";
            /**
             * Label
             * @default Metered API
             * @constant
             */
            label: "Metered API";
        };
        /** MigrationReceipt */
        MigrationReceipt: {
            /** Manifest Id */
            manifest_id: string;
            /** Scope */
            scope: string;
            /** Unverified */
            unverified: string[];
            /** Verified */
            verified: string[];
        };
        /** MigrationRequest */
        MigrationRequest: {
            /** Manifest Id */
            manifest_id: string;
            /** Members */
            members: components["schemas"]["RetainedMember"][];
            /** Ref */
            ref: string;
            /**
             * Selection
             * @enum {string}
             */
            selection: "publication" | "episode" | "transcript";
        };
        /** MintHandoffCodeRequest */
        MintHandoffCodeRequest: {
            /** Access Token */
            access_token: string;
            /** Challenge */
            challenge: string;
            /** Refresh Token */
            refresh_token: string;
        };
        /** MissingImage */
        MissingImage: {
            /**
             * Fragment Id
             * Format: uuid
             */
            fragment_id: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "MissingImage";
            /** Marker Ordinal */
            marker_ordinal: number;
            /** Resource Path */
            resource_path: string;
        };
        /**
         * MoveEntryRequest
         * @description Put the entry immediately before `before_entry_id`; null puts it last.
         */
        MoveEntryRequest: {
            /** Before Entry Id */
            before_entry_id: string | null;
            expected_order_revision: components["schemas"]["OrderRevision"];
        };
        /** MoveLecternItemRequest */
        MoveLecternItemRequest: {
            /** Before Media Id */
            before_media_id: string | null;
            expected_order_revision: components["schemas"]["OrderRevision"];
        };
        /** NamedResourceBodyOut */
        NamedResourceBodyOut: {
            /** Contributors */
            contributors: components["schemas"]["ContributorCreditOut"][] | null;
            /** Image Url */
            image_url: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "named";
            media_kind: components["schemas"]["MediaKind"] | null;
            /** Title */
            title: string;
        };
        /** NaturalEndIn */
        NaturalEndIn: {
            /** Expected Override Revision */
            expected_override_revision: number | null;
            terminal_listening: components["schemas"]["ListeningIn"];
        };
        /**
         * NavigationTextPointOut
         * @description An exact canonical codepoint boundary within one source fragment.
         */
        NavigationTextPointOut: {
            /**
             * Fragment Id
             * Format: uuid
             */
            fragment_id: string;
            /** Offset */
            offset: number;
        };
        /**
         * NavigationTextRangeOut
         * @description A semantic extent, potentially spanning several canonical fragments.
         */
        NavigationTextRangeOut: {
            end: components["schemas"]["NavigationTextPointOut"];
            start: components["schemas"]["NavigationTextPointOut"];
        };
        /** NexusSelectionRecordRequest */
        NexusSelectionRecordRequest: {
            /** Query */
            query: string | null;
            /** Target Href */
            target_href: string;
        };
        /**
         * NexusUsageMapOut
         * @description `usages[query_normalized][canonical_href]`; the untyped aggregate is query ``""``.
         */
        NexusUsageMapOut: {
            /** Usages */
            usages: {
                [key: string]: {
                    [key: string]: components["schemas"]["NexusUsageOut"];
                };
            };
        };
        /** NexusUsageOut */
        NexusUsageOut: {
            /** Last Used */
            last_used: string;
            /** Points */
            points: number;
            /** Use Count */
            use_count: number;
        };
        /** NoteBlockOffsetsLocator */
        NoteBlockOffsetsLocator: {
            /** Block Id */
            block_id: string;
            /** Body Version */
            body_version?: number | null;
            /** End Offset */
            end_offset: number;
            /** Start Offset */
            start_offset: number;
            text_quote_selector?: components["schemas"]["TextQuoteSelector"] | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "note_block_offsets";
        };
        /** NotePatch */
        NotePatch: {
            /** Body Update */
            body_update: string | null;
            /** Delete Vv */
            delete_vv: {
                [key: string]: string;
            };
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "note";
            /** Ref */
            ref: string;
            /** Touch Vv */
            touch_vv: {
                [key: string]: string;
            };
            /** Wake Invalidation Vv */
            wake_invalidation_vv: {
                [key: string]: string;
            };
        };
        /** NotePublication */
        NotePublication: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "note_text";
            /** Sha256 */
            sha256: string;
        };
        /** NoteState */
        NoteState: {
            /** Body State */
            body_state: string;
            /** Delete Vv */
            delete_vv: {
                [key: string]: string;
            };
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "note";
            /** Ref */
            ref: string;
            /** Touch Vv */
            touch_vv: {
                [key: string]: string;
            };
            /** Wake Invalidation Vv */
            wake_invalidation_vv: {
                [key: string]: string;
            };
        };
        NoteView: components["schemas"]["NoteViewReady"] | components["schemas"]["NoteViewMissing"] | components["schemas"]["NoteViewChanged"];
        /** NoteViewBody */
        NoteViewBody: {
            /** Body Pm Json */
            body_pm_json: {
                [key: string]: unknown;
            };
            /** Body Text */
            body_text: string;
        };
        /** NoteViewChanged */
        NoteViewChanged: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "changed";
            /** Restart */
            restart: string;
        };
        /** NoteViewMissing */
        NoteViewMissing: {
            /** Head Cursor */
            head_cursor: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "missing";
        };
        /** NoteViewReady */
        NoteViewReady: {
            body: components["schemas"]["NoteViewBody"] | null;
            /** Head Cursor */
            head_cursor: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "ready";
            /** Ref */
            ref: string;
            window: components["schemas"]["NoteViewWindow"];
        };
        /** NoteViewRow */
        NoteViewRow: {
            item: components["schemas"]["ResourceItemOut"];
            /**
             * Link Id
             * Format: uuid
             */
            link_id: string;
        };
        /** NoteViewWindow */
        NoteViewWindow: {
            after: components["schemas"]["LinkState-Output"] | null;
            before: components["schemas"]["LinkState-Output"] | null;
            /** Next Cursor */
            next_cursor: string | null;
            /** Oversized Refs */
            oversized_refs: string[];
            /** Previous Cursor */
            previous_cursor: string | null;
            /** Rows */
            rows: components["schemas"]["NoteViewRow"][];
            tail: components["schemas"]["LinkState-Output"] | null;
        };
        /** Observation */
        Observation: {
            /** Child Ref */
            child_ref?: string | null;
            /** Filing Media Ref */
            filing_media_ref?: string | null;
            /**
             * Kind
             * @enum {string}
             */
            kind: "verbatim" | "preview" | "metadata";
            /** Location Label */
            location_label?: string | null;
            /** Occurrence Id */
            occurrence_id?: string | null;
            /** Ref */
            ref: string;
            target?: components["schemas"]["LibrarySourceTarget-Output"] | null;
            /** Text */
            text?: string | null;
            /** Title */
            title: string;
        };
        /** OfflineCatalogOut */
        OfflineCatalogOut: {
            /**
             * Account Id
             * Format: uuid
             */
            account_id: string;
            /** Articles */
            articles: components["schemas"]["CatalogArticleOut"][];
            /**
             * Captured At
             * Format: date-time
             */
            captured_at: string;
            consumption_revision: components["schemas"]["OrderRevision"];
            /** Episodes */
            episodes: components["schemas"]["CatalogEpisodeOut"][];
            /**
             * Format Version
             * @constant
             */
            format_version: 5;
            lectern: components["schemas"]["LecternOut"];
            /** Libraries */
            libraries: components["schemas"]["CatalogLibraryOut"][];
            /** Library Media */
            library_media: components["schemas"]["CatalogLibraryMediaOut"][];
            /** Library Sources */
            library_sources: components["schemas"]["CatalogLibrarySourcesOut"][];
            /** Media */
            media: components["schemas"]["CatalogMediaOut"][];
            /**
             * Snapshot Id
             * Format: uuid
             */
            snapshot_id: string;
            /** Sources */
            sources: components["schemas"]["CatalogSourceOut"][];
            /** Wire Revision */
            wire_revision: number;
        };
        /** OpenFeedAction */
        OpenFeedAction: {
            /** Blocked */
            blocked: ("PermissionDenied" | "Locked" | "Processing" | "TemporarilyUnavailable" | "FeedSubscription") | null;
            /** Href */
            href: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "OpenFeed";
        };
        /** OpenPaneActivation */
        OpenPaneActivation: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "OpenPane";
        };
        /** OpenSourceAction */
        OpenSourceAction: {
            /** Blocked */
            blocked: ("PermissionDenied" | "Locked" | "Processing" | "TemporarilyUnavailable" | "FeedSubscription") | null;
            /** Href */
            href: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "OpenSource";
        };
        /** OpenWorkOut */
        OpenWorkOut: {
            /** Active Ms */
            active_ms: number;
            /** Covered */
            covered: [
                number,
                number
            ][];
            media: components["schemas"]["MediaSummaryOut"];
            /** Position */
            position: number | null;
            /** Thickness Mm */
            thickness_mm: number;
        };
        /** OperatorActionRequired */
        OperatorActionRequired: {
            /** Action */
            action: string;
            /**
             * Code
             * @enum {string}
             */
            code: "codex_host_unavailable" | "required_tool_unavailable";
            /** Explanation */
            explanation: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "OperatorActionRequired";
            /**
             * Last Checked
             * Format: date-time
             */
            last_checked: string;
        };
        /** OpmlImportCreateRequest */
        OpmlImportCreateRequest: {
            expected_removal_revision: components["schemas"]["OrderRevision"];
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Items */
            items: components["schemas"]["OpmlImportItemRequest"][];
        };
        /** OpmlImportItemOut */
        OpmlImportItemOut: {
            /** Can Retry */
            can_retry: boolean;
            /** Error Code */
            error_code: string | null;
            /** Error Detail */
            error_detail: string | null;
            /** Feed Id */
            feed_id: string | null;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Import Id */
            import_id: string | null;
            /**
             * Library Id
             * Format: uuid
             */
            library_id: string;
            /** Ordinal */
            ordinal: number;
            /** Selected Kind */
            selected_kind: ("podcast" | "article") | null;
            /**
             * State
             * @enum {string}
             */
            state: "pending" | "subscribed" | "already_subscribed" | "failed" | "cancelled";
            /** Subscription Id */
            subscription_id: string | null;
            /** Url */
            url: string;
        };
        /** OpmlImportItemRequest */
        OpmlImportItemRequest: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Initial Import Id
             * Format: uuid
             */
            initial_import_id: string;
            /**
             * Library Id
             * Format: uuid
             */
            library_id: string;
            /** Selected Kind */
            selected_kind: ("podcast" | "article") | null;
            /**
             * Subscription Id
             * Format: uuid
             */
            subscription_id: string;
            /** Url */
            url: string;
        };
        /** OpmlImportMutationRequest */
        OpmlImportMutationRequest: {
            /** Expected Attempt Version */
            expected_attempt_version: number;
        };
        /** OpmlImportOut */
        OpmlImportOut: {
            /** Attempt Version */
            attempt_version: number;
            /** Can Cancel */
            can_cancel: boolean;
            /** Can Retry */
            can_retry: boolean;
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Items */
            items: components["schemas"]["OpmlImportItemOut"][];
            /**
             * State
             * @enum {string}
             */
            state: "pending" | "running" | "complete" | "needs_attention" | "cancelled";
            /**
             * Updated At
             * Format: date-time
             */
            updated_at: string;
        };
        /** OpmlImportSummaryOut */
        OpmlImportSummaryOut: {
            /** Admitted Count */
            admitted_count: number;
            /** Attempt Version */
            attempt_version: number;
            /** Can Cancel */
            can_cancel: boolean;
            /** Can Retry */
            can_retry: boolean;
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /** Failed Count */
            failed_count: number;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Remaining Count */
            remaining_count: number;
            /**
             * State
             * @enum {string}
             */
            state: "pending" | "running" | "complete" | "needs_attention" | "cancelled";
            /**
             * Updated At
             * Format: date-time
             */
            updated_at: string;
        };
        /** OpmlPreviewOut */
        OpmlPreviewOut: {
            /** Rows */
            rows: components["schemas"]["OpmlPreviewRow"][];
        };
        /** OpmlPreviewRequest */
        OpmlPreviewRequest: {
            /** Xml */
            xml: string;
        };
        /** OpmlPreviewRow */
        OpmlPreviewRow: {
            /** Duplicate Of */
            duplicate_of: number | null;
            /** Error */
            error: string | null;
            /** Folder Path */
            folder_path: string[];
            /** Ordinal */
            ordinal: number;
            /** Title */
            title: string;
            /** Url */
            url: string | null;
        };
        /** OracleConcordanceOut */
        OracleConcordanceOut: {
            /** Folio Motto */
            folio_motto: string;
            /** Folio Number */
            folio_number: number;
            /** Folio Theme */
            folio_theme: string | null;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Shared Passage Count */
            shared_passage_count: number;
            /** Shared Plate */
            shared_plate: boolean;
            /** Shared Theme */
            shared_theme: boolean;
        };
        /** @enum {string} */
        OracleFailureCode: "auth" | "quota" | "timeout" | "output_limit" | "invalid_output" | "policy_violation" | "runtime_unavailable" | "context_too_large" | "cancelled" | "E_ORACLE_CORPUS_NOT_READY" | "E_APP_SEARCH_FAILED" | "E_GENERATION_SOURCE_CHANGED";
        /**
         * OraclePassageOut
         * @description One phase's passage; ``citation`` is its current navigation, null when the
         *     target is unavailable (typography).
         */
        OraclePassageOut: {
            /** Attribution */
            attribution: string;
            citation: components["schemas"]["CitationOut"] | null;
            /** Locator Label */
            locator_label: string | null;
            /** Marginalia */
            marginalia: string;
            phase: components["schemas"]["OraclePhase"];
            /** Quote */
            quote: string;
            source_kind: components["schemas"]["OracleSourceKind"];
        };
        /** @enum {string} */
        OraclePhase: "descent" | "ordeal" | "ascent";
        /**
         * OraclePlateOut
         * @description A plate; its image is the static asset ``/oracle-plates/{key}.jpg``. Also the
         *     shape of ``oracle_readings.plate``, the display publication (or history) captured.
         */
        OraclePlateOut: {
            /** Artist */
            artist: string;
            /** Attribution */
            attribution: string;
            /** Height */
            height: number;
            /** Key */
            key: string;
            /** Width */
            width: number;
            /** Work Title */
            work_title: string;
            /** Year */
            year: string | null;
        };
        /** OracleReadingCreateRequest */
        OracleReadingCreateRequest: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Question */
            question: string;
        };
        /** OracleReadingCreatedOut */
        OracleReadingCreatedOut: {
            /**
             * Reading Id
             * Format: uuid
             */
            reading_id: string;
        };
        /**
         * OracleReadingOut
         * @description The reading: every fact it has; a pending one has none, history may be partial.
         */
        OracleReadingOut: {
            /** Argument Text */
            argument_text: string | null;
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            error_code: components["schemas"]["OracleFailureCode"] | null;
            /** Folio Motto */
            folio_motto: string | null;
            /** Folio Motto Gloss */
            folio_motto_gloss: string | null;
            /** Folio Number */
            folio_number: number;
            /** Folio Theme */
            folio_theme: string | null;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Interpretation Text */
            interpretation_text: string | null;
            /** Omens */
            omens: string[];
            /** Passages */
            passages: components["schemas"]["OraclePassageOut"][];
            plate: components["schemas"]["OraclePlateOut"] | null;
            /** Question Text */
            question_text: string;
            status: components["schemas"]["OracleReadingStatus"];
        };
        /** @enum {string} */
        OracleReadingStatus: "pending" | "streaming" | "complete" | "failed" | "held";
        /** OracleReadingSummaryOut */
        OracleReadingSummaryOut: {
            /** Folio Motto */
            folio_motto: string | null;
            /** Folio Number */
            folio_number: number;
            /** Folio Theme */
            folio_theme: string | null;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            plate: components["schemas"]["OraclePlateOut"] | null;
            status: components["schemas"]["OracleReadingStatus"];
        };
        /** @enum {string} */
        OracleSourceKind: "public_domain" | "user_media";
        OrderRevision: string;
        /** OriginalSource */
        OriginalSource: {
            /** Source Label */
            source_label: string;
            /** Source Url */
            source_url: string;
        };
        /** OwnedMediaCandidate */
        OwnedMediaCandidate: {
            /** Description */
            description: string | null;
            /** Image */
            image: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "OwnedMedia";
            resolution: components["schemas"]["InNexusMediaResolution"];
            /**
             * Source
             * @default Nexus
             * @constant
             */
            source: "Nexus";
        };
        /** PagePatch */
        PagePatch: {
            /** Delete Vv */
            delete_vv: {
                [key: string]: string;
            };
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "page";
            /** Last Work At Ms */
            last_work_at_ms: number | null;
            /** Local Date */
            local_date: string | null;
            /** Ref */
            ref: string;
            /** Title Update */
            title_update: string | null;
            /** Touch Vv */
            touch_vv: {
                [key: string]: string;
            };
        };
        /** PageState */
        PageState: {
            /** Delete Vv */
            delete_vv: {
                [key: string]: string;
            };
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "page";
            /** Last Work At Ms */
            last_work_at_ms: number | null;
            /** Local Date */
            local_date: string | null;
            /** Ref */
            ref: string;
            /** Title State */
            title_state: string;
            /** Touch Vv */
            touch_vv: {
                [key: string]: string;
            };
        };
        /** PaneHistory */
        PaneHistory: {
            /** Back */
            back: components["schemas"]["PaneVisit"][];
            /** Forward */
            forward: components["schemas"]["PaneVisit"][];
        };
        /** PaneVisit */
        PaneVisit: {
            /** Href */
            href: string;
            /** Id */
            id: string;
            /** Title Hint */
            title_hint: string | null;
        };
        /** PartAction */
        PartAction: {
            /** Allowed */
            allowed: boolean;
            /** Reason */
            reason: ("not_creator" | "unsupported_source" | "not_ready" | "preparing_structure" | "unknown_end" | "unproved_structure" | "active" | "navigation_changed" | "missing_title" | "existing_piece" | "bound_candidate") | null;
        };
        /** PartCandidateDecision */
        PartCandidateDecision: {
            /**
             * Decision
             * @enum {string}
             */
            decision: "accepted" | "rejected";
            /** Expected Navigation Key */
            expected_navigation_key: string | null;
            /** Expected Version */
            expected_version: number;
            /** Part Id */
            part_id: string | null;
        };
        /** PartCapabilities */
        PartCapabilities: {
            create: components["schemas"]["PartAction"];
            discover: components["schemas"]["PartAction"];
            edit_bounds: components["schemas"]["PartAction"];
            edit_metadata: components["schemas"]["PartAction"];
        };
        /** PartContributor */
        PartContributor: {
            /** Contributor Handle */
            contributor_handle: string | null;
            /** Credited Name */
            credited_name: string;
            /** Raw Role */
            raw_role: string | null;
        };
        /** PartContributorSlice */
        PartContributorSlice: {
            /** Credits */
            credits: components["schemas"]["PartContributor"][];
            /**
             * Role
             * @enum {string}
             */
            role: "author" | "editor" | "translator" | "host" | "guest" | "narrator" | "creator" | "producer" | "publisher" | "channel" | "organization" | "unknown";
        };
        /** PartCreate */
        PartCreate: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            selection: components["schemas"]["SectionSelection"];
            /** Title */
            title: string;
        };
        /** PartCreationConflict */
        PartCreationConflict: {
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            /**
             * Reason
             * @enum {string}
             */
            reason: "existing_piece" | "bound_candidate";
        };
        /** PartDefinition */
        PartDefinition: {
            /** Body Generation */
            body_generation: number;
            capabilities: components["schemas"]["PartCapabilities"];
            extent: components["schemas"]["NavigationTextRangeOut"];
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            selection: components["schemas"]["SectionSelection"] | null;
            /**
             * Source Format
             * @enum {string}
             */
            source_format: "epub" | "web_article";
            /** Source Generation */
            source_generation: number;
            /**
             * Source Media Id
             * Format: uuid
             */
            source_media_id: string;
            /** Source Title */
            source_title: string;
            /** Title */
            title: string;
            /** Version */
            version: number;
        };
        /** PartDiscovery */
        PartDiscovery: {
            /** Expected Latest Job Id */
            expected_latest_job_id: string | null;
            /** Expected Source Generation */
            expected_source_generation: number;
            /**
             * Id
             * Format: uuid
             */
            id: string;
        };
        /** PartEvidence */
        PartEvidence: {
            /** Quote */
            quote: string;
            /** Section Id */
            section_id: string;
        };
        /** PartFinding */
        PartFinding: {
            /** Contributors */
            contributors: components["schemas"]["PartContributorSlice"][] | null;
            /** Evidence */
            evidence: components["schemas"]["PartEvidence"][];
            /** Section Ids */
            section_ids: string[];
            /** Title */
            title: string | null;
            /** Uncertainty Reason */
            uncertainty_reason: string | null;
            /**
             * Verdict
             * @enum {string}
             */
            verdict: "independent_work" | "uncertain" | "not_independent";
        };
        /** PartOperation */
        PartOperation: {
            /** Completed Sections */
            completed_sections: number;
            /** Error Code */
            error_code: string | null;
            /**
             * Job Id
             * Format: uuid
             */
            job_id: string;
            /** Outcome */
            outcome: ("completed" | "superseded") | null;
            /**
             * Status
             * @enum {string}
             */
            status: "pending" | "running" | "failed" | "succeeded" | "dead" | "held";
            /** Total Sections */
            total_sections: number;
        };
        /** PartPrepare */
        PartPrepare: {
            /** Expected Source Generation */
            expected_source_generation: number;
            /**
             * Id
             * Format: uuid
             */
            id: string;
        };
        /** PartPreview */
        PartPreview: {
            selection: components["schemas"]["SectionSelection"];
        };
        /** PartPreviewOut */
        PartPreviewOut: {
            creation_conflict: components["schemas"]["PartCreationConflict"] | null;
            document: components["schemas"]["ReaderPartDocumentOut"];
        };
        /** PartReceipt */
        PartReceipt: {
            /** Body Generation */
            body_generation: number;
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            /** Set Revision */
            set_revision: number;
            /** Version */
            version: number;
        };
        /** PartSectionChoice */
        PartSectionChoice: {
            creation_conflict: components["schemas"]["PartCreationConflict"] | null;
            /** Eligible */
            eligible: boolean;
            /** Reason */
            reason: ("not_creator" | "unsupported_source" | "not_ready" | "preparing_structure" | "unknown_end" | "unproved_structure" | "active" | "navigation_changed" | "missing_title" | "existing_piece" | "bound_candidate") | null;
            /** Section Id */
            section_id: string;
        };
        /** PartSourceEditionOut */
        PartSourceEditionOut: {
            /** Isbn */
            isbn: string | null;
            /** Published Date */
            published_date: string | null;
            /** Publisher */
            publisher: string | null;
        };
        /** PartUpdate */
        PartUpdate: {
            /** Expected Version */
            expected_version: number;
            selection: components["schemas"]["SectionSelection"] | null;
            /** Title */
            title: string;
        };
        /** PassageCapture */
        "PassageCapture-Input": {
            excerpt: components["schemas"]["FrozenExcerpt-Input"];
            /** Locator */
            locator: (components["schemas"]["XCaptureOffsetsLocator"] | components["schemas"]["WebTextOffsetsLocator"] | components["schemas"]["EpubFragmentOffsetsLocator"] | components["schemas"]["NoteBlockOffsetsLocator"] | components["schemas"]["HighlightAnnotationOffsetsLocator"] | components["schemas"]["PdfPageGeometryLocator"] | components["schemas"]["PdfPageLocator"] | components["schemas"]["TranscriptTimeRangeLocator"] | components["schemas"]["PlaybackTimeRangeLocator"] | components["schemas"]["MessageOffsetsLocator"] | components["schemas"]["ExternalUrlLocator"]) | null;
            /** Publication */
            publication: (components["schemas"]["ReaderPublication"] | components["schemas"]["NotePublication"] | components["schemas"]["XCapturePublication"]) | null;
            /** Quote Exact */
            quote_exact: string;
        };
        /** PassageCapture */
        "PassageCapture-Output": {
            excerpt: components["schemas"]["FrozenExcerpt-Output"];
            /** Locator */
            locator: (components["schemas"]["XCaptureOffsetsLocator"] | components["schemas"]["WebTextOffsetsLocator"] | components["schemas"]["EpubFragmentOffsetsLocator"] | components["schemas"]["NoteBlockOffsetsLocator"] | components["schemas"]["HighlightAnnotationOffsetsLocator"] | components["schemas"]["PdfPageGeometryLocator"] | components["schemas"]["PdfPageLocator"] | components["schemas"]["TranscriptTimeRangeLocator"] | components["schemas"]["PlaybackTimeRangeLocator"] | components["schemas"]["MessageOffsetsLocator"] | components["schemas"]["ExternalUrlLocator"]) | null;
            /** Publication */
            publication: (components["schemas"]["ReaderPublication"] | components["schemas"]["NotePublication"] | components["schemas"]["XCapturePublication"]) | null;
            /** Quote Exact */
            quote_exact: string;
        };
        /** PassageResourceBodyOut */
        PassageResourceBodyOut: {
            /** Capture Revision */
            capture_revision: string | null;
            /** Color */
            color: ("yellow" | "green" | "blue" | "pink" | "purple") | null;
            /** Excerpt */
            excerpt: components["schemas"]["ExcerptContentView"] | components["schemas"]["ExcerptTableSummary"];
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "passage";
            /** Link Revision */
            link_revision: string | null;
            /** Reading Ref */
            reading_ref: string | null;
        };
        /** PassageState */
        "PassageState-Input": {
            /**
             * Anchor Id
             * Format: uuid
             */
            anchor_id: string;
            capture: components["schemas"]["Register_PassageCapture_-Input"];
            /** Normalized Exact */
            normalized_exact: string;
            /** Prefix */
            prefix: string;
            /** Source Ref */
            source_ref: string;
            /** Suffix */
            suffix: string;
        };
        /** PassageState */
        "PassageState-Output": {
            /**
             * Anchor Id
             * Format: uuid
             */
            anchor_id: string;
            capture: components["schemas"]["Register_PassageCapture_-Output"];
            /** Normalized Exact */
            normalized_exact: string;
            /** Prefix */
            prefix: string;
            /** Source Ref */
            source_ref: string;
            /** Suffix */
            suffix: string;
        };
        /** PdfGeometryQuad */
        PdfGeometryQuad: {
            /** X1 */
            x1: number;
            /** X2 */
            x2: number;
            /** X3 */
            x3: number;
            /** X4 */
            x4: number;
            /** Y1 */
            y1: number;
            /** Y2 */
            y2: number;
            /** Y3 */
            y3: number;
            /** Y4 */
            y4: number;
        };
        /** PdfPageGeometryLocator */
        PdfPageGeometryLocator: {
            /** Exact */
            exact: string;
            /** Media Id */
            media_id: string;
            /** Page Number */
            page_number: number;
            /** Prefix */
            prefix?: string | null;
            /** Projection */
            projection?: "proportional_text_offsets" | null;
            /** Quads */
            quads: components["schemas"]["PdfGeometryQuad"][];
            /** Suffix */
            suffix?: string | null;
            text_quote_selector?: components["schemas"]["TextQuoteSelector"] | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "pdf_page_geometry";
        };
        /** PdfPageGeometryTargetOut */
        PdfPageGeometryTargetOut: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "PdfPageGeometry";
            /** Page Number */
            page_number: number;
            /** Quads */
            quads: components["schemas"]["HighlightTargetPdfQuadOut"][];
        };
        /** PdfPageLocator */
        PdfPageLocator: {
            /** Media Id */
            media_id: string;
            /** Page Number */
            page_number: number;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "pdf_page";
        };
        /** PdfPageTarget */
        PdfPageTarget: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "PdfPage";
            /** Page Number */
            page_number: number;
        };
        /** PdfReaderResumeState */
        PdfReaderResumeState: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "pdf";
            /** Page */
            page: number;
            /** Page Progression */
            page_progression: number | null;
            /** Position */
            position: number | null;
            /** Zoom */
            zoom: number | null;
        };
        /** PendingCapture */
        PendingCapture: {
            /**
             * Accepted At
             * Format: date-time
             */
            accepted_at: string;
            /**
             * Expires At
             * Format: date-time
             */
            expires_at: string;
            /** Failure Code */
            failure_code: ("E_SOURCE_INTEGRITY" | "E_INVALID_FILE_TYPE" | "E_FILE_TOO_LARGE" | "E_CAPTURE_TOO_LARGE") | ("E_ARCHIVE_UNSAFE" | "E_CAPTURE_TOO_LARGE" | "E_EMBEDDING_PROVIDER_UNAVAILABLE" | "E_EMBEDDING_NOT_CONFIGURED" | "E_FORBIDDEN" | "E_FEED_PRIVATE_SOURCE" | "E_INGEST_FAILED" | "E_INGEST_TIMEOUT" | "E_INTERNAL" | "E_INVALID_CONTENT_TYPE" | "E_INVALID_KIND" | "E_INVALID_REQUEST" | "E_MEDIA_NOT_FOUND" | "E_MEDIA_NOT_READY" | "E_OWNER_REQUIRED" | "E_PART_SOURCE_PINNED" | "E_PDF_PASSWORD_REQUIRED" | "E_PDF_TEXT_UNAVAILABLE" | "E_PODCAST_PROVIDER_UNAVAILABLE" | "E_REPAIR_NOT_ALLOWED" | "E_RESOURCE_CONFLICT" | "E_RESOURCE_LIMIT" | "E_RETRY_INVALID_STATE" | "E_RETRY_NOT_ALLOWED" | "E_SANITIZATION_FAILED" | "E_SELECTION_CHANGED" | "E_SIGN_UPLOAD_FAILED" | "E_SOURCE_ACCESS_DENIED" | "E_SOURCE_FETCH_FAILED" | "E_SOURCE_GONE" | "E_SOURCE_NOT_READABLE" | "E_SOURCE_POSITION_UNMAPPABLE" | "E_SOURCE_TOO_LARGE" | "E_SSRF_BLOCKED" | "E_STORAGE_ERROR" | "E_STORAGE_MISSING" | "E_TRANSCRIPTION_FAILED" | "E_TRANSCRIPTION_TIMEOUT" | "E_TRANSCRIPT_UNAVAILABLE" | "E_UPLOAD_CAPABILITY_EXPIRED" | "E_WORKER_HANDLER_FAILED" | "E_WORKER_INTERRUPTED" | "E_X_POST_UNAVAILABLE" | "E_X_ARTICLE_BODY_UNAVAILABLE" | "E_X_ARTICLE_IDENTITY_CHANGED" | "E_X_IDENTITY_CONFLICT" | "E_X_SOURCE_CONFLICT" | "E_X_PROVIDER_AUTH_REJECTED" | "E_X_PROVIDER_CREDITS_DEPLETED" | "E_X_PROVIDER_RATE_LIMITED" | "E_X_PROVIDER_TIMEOUT" | "E_X_PROVIDER_UNAVAILABLE") | null;
            /**
             * Session Id
             * Format: uuid
             */
            session_id: string;
            /**
             * State
             * @enum {string}
             */
            state: "AwaitingBytes" | "VerificationFailed" | "CapabilityExpired";
        };
        /** PinAnswer */
        PinAnswer: {
            head: components["schemas"]["PinHead"] | null;
            /** Installed Scope Allowed */
            installed_scope_allowed: boolean | null;
            /** Ref */
            ref: string;
            /**
             * Selection
             * @enum {string}
             */
            selection: "publication" | "episode" | "transcript";
            /**
             * Status
             * @enum {string}
             */
            status: "pending" | "withdrawn" | "changed" | "unchanged";
        };
        /** PinAnswers */
        PinAnswers: {
            /** Entries */
            entries: components["schemas"]["PinAnswer"][];
        };
        /** PinComponent */
        PinComponent: {
            /** Byte Count */
            byte_count: number | null;
            /**
             * Coverage
             * @enum {string}
             */
            coverage: "present" | "unavailable" | "external" | "absent";
            /** Digest */
            digest: string | null;
            /** Key */
            key: string;
            /** Mime */
            mime: string | null;
            /**
             * Role
             * @enum {string}
             */
            role: "reader" | "document_map" | "apparatus" | "detail" | "pdf" | "asset" | "image" | "episode" | "audio" | "artwork" | "video" | "cursor";
            /** Source */
            source: string;
        };
        /** PinEntry */
        PinEntry: {
            /** Installed Scope */
            installed_scope: string | null;
            /** Known Edition */
            known_edition: string | null;
            /** Known Overlay */
            known_overlay: string | null;
            /** Ref */
            ref: string;
            /**
             * Repair
             * @default false
             */
            repair: boolean;
            /**
             * Selection
             * @enum {string}
             */
            selection: "publication" | "episode" | "transcript";
        };
        /** PinHead */
        PinHead: {
            /** Edition */
            edition: string;
            /** Manifest Id */
            manifest_id: string;
            /** Overlay */
            overlay: string;
            /** Scope */
            scope: string;
        };
        /** PinManifest */
        PinManifest: {
            /**
             * Account Id
             * Format: uuid
             */
            account_id: string;
            /** Components */
            components: components["schemas"]["PinComponent"][];
            /** Edition */
            edition: string;
            /**
             * Format
             * @constant
             */
            format: 1;
            /** Manifest Id */
            manifest_id: string;
            /** Overlay */
            overlay: string;
            /** Publication Identity */
            publication_identity: string | null;
            /** Ref */
            ref: string;
            /** Scope */
            scope: string;
            /**
             * Selection
             * @enum {string}
             */
            selection: "publication" | "episode" | "transcript";
            /** Title */
            title: string;
        };
        /**
         * PlaceIn
         * @description A null placement only ensures membership: an absent media goes last, a present row stays.
         */
        PlaceIn: {
            expected_order_revision: components["schemas"]["OrderRevision"];
            /** Placement */
            placement: (components["schemas"]["FirstPlacement"] | components["schemas"]["AfterPlacement"]) | null;
        };
        /**
         * PlaceItemRequest
         * @description One absolute media placement with frozen guards.
         */
        PlaceItemRequest: {
            expected_order_revision: components["schemas"]["OrderRevision"];
            expected_removal_revision: components["schemas"]["OrderRevision"] | null;
            /** Included */
            included: boolean;
        };
        /** PlaybackAction */
        PlaybackAction: {
            /** Blocked */
            blocked: ("PermissionDenied" | "Locked" | "Processing" | "TemporarilyUnavailable" | "FeedSubscription") | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Playback";
            player_descriptor: components["schemas"]["PlayerDescriptor"];
        };
        /** PlaybackSnapshotOut */
        PlaybackSnapshotOut: {
            /** Media Ids */
            media_ids: string[];
        };
        /** PlaybackSnapshotRequest */
        PlaybackSnapshotRequest: {
            /**
             * Selected Media Id
             * Format: uuid
             */
            selected_media_id: string;
            /** Source */
            source: components["schemas"]["LibraryQueueCapture"] | components["schemas"]["PodcastQueueCapture"];
        };
        /** PlaybackSourceOut */
        PlaybackSourceOut: {
            /** Embed Url */
            embed_url: string | null;
            /**
             * Kind
             * @enum {string}
             */
            kind: "external_audio" | "external_video";
            /** Provider */
            provider: string | null;
            /** Provider Video Id */
            provider_video_id: string | null;
            /** Source Url */
            source_url: string;
            /** Stream Url */
            stream_url: string;
            /** Watch Url */
            watch_url: string | null;
        };
        /** PlaybackTimeRangeLocator */
        PlaybackTimeRangeLocator: {
            /** Media Id */
            media_id: string;
            /** T End Ms */
            t_end_ms: number;
            /** T Start Ms */
            t_start_ms: number;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "audio_time_range" | "video_time_range";
        };
        /** PlayerActivationOut */
        PlayerActivationOut: {
            descriptor: components["schemas"]["PlayerDescriptor"];
            observation: components["schemas"]["EpisodeConsumptionObservation"];
        };
        /**
         * PlayerDescriptor
         * @description What a device needs to play one episode; ``position_ms`` is the server's resume point and
         *     ``consumption_override_revision`` the version a natural end is fenced on.
         */
        PlayerDescriptor: {
            /** Artwork Url */
            artwork_url: string | null;
            /** Chapters */
            chapters: components["schemas"]["ChapterOut"][];
            /** Consumption Override Revision */
            consumption_override_revision: number | null;
            /** Duration Ms */
            duration_ms: number | null;
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            /** Pause Shortening Mode */
            pause_shortening_mode: ("Off" | "Natural") | null;
            /** Playback Rate */
            playback_rate: number;
            /** Podcast Id */
            podcast_id: string | null;
            /** Position Ms */
            position_ms: number;
            /** Reset Epoch */
            reset_epoch: number;
            /** Stream Url */
            stream_url: string;
            /** Subtitle */
            subtitle: string | null;
            /** Title */
            title: string;
        };
        /** PodcastCandidate */
        PodcastCandidate: {
            /** Contributors */
            contributors: components["schemas"]["ContributorCreditOut"][];
            /** Description */
            description: string | null;
            /** Image */
            image: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Podcast";
            kind_facts: components["schemas"]["PodcastFacts"];
            /** Published At */
            published_at: string | null;
            resolution: components["schemas"]["BrowseResolution"];
            /**
             * Source
             * @default PodcastIndex
             * @constant
             */
            source: "PodcastIndex";
            /** Target */
            target: string;
            /** Title */
            title: string;
        };
        /** PodcastContributorWorkItemOut */
        PodcastContributorWorkItemOut: {
            /** Action Ref */
            action_ref: string;
            /** Content Kind */
            content_kind: string;
            /** Href */
            href: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Podcast";
            /** Resource Ref */
            resource_ref: string;
            /** Role Facts */
            role_facts: components["schemas"]["ContributorRoleFactOut"][];
            /** Title */
            title: string;
        };
        /** PodcastEpisodeChapterOut */
        PodcastEpisodeChapterOut: {
            /** Chapter Idx */
            chapter_idx: number;
            /** Image Url */
            image_url: string | null;
            /** T End Ms */
            t_end_ms: number | null;
            /** T Start Ms */
            t_start_ms: number;
            /** Title */
            title: string;
            /** Url */
            url: string | null;
        };
        /** PodcastEpisodeQueryTranscriptForecastOut */
        PodcastEpisodeQueryTranscriptForecastOut: {
            /** Eligible Count */
            eligible_count: number;
            /** Selection Fingerprint */
            selection_fingerprint: string;
        };
        /** PodcastEpisodeQueryTranscriptRequest */
        PodcastEpisodeQueryTranscriptRequest: {
            /** Selection Fingerprint */
            selection_fingerprint: string;
            target: components["schemas"]["PodcastEpisodeQueryTranscriptTarget"];
        };
        /** PodcastEpisodeQueryTranscriptRequestOut */
        PodcastEpisodeQueryTranscriptRequestOut: {
            /** Matched Count */
            matched_count: number;
            /** Queued Count */
            queued_count: number;
        };
        /** PodcastEpisodeQueryTranscriptTarget */
        PodcastEpisodeQueryTranscriptTarget: {
            /**
             * Kind
             * @constant
             */
            kind: "PodcastEpisodeQuery";
            /**
             * Podcast Id
             * Format: uuid
             */
            podcast_id: string;
            /**
             * Reason
             * @enum {string}
             */
            reason: "search" | "highlight" | "quote";
            selection: components["schemas"]["PodcastEpisodeSelection"];
        };
        /** PodcastEpisodeResolveOut */
        PodcastEpisodeResolveOut: {
            /** Href */
            href: string;
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            /**
             * Podcast Id
             * Format: uuid
             */
            podcast_id: string;
        };
        /** PodcastEpisodeSelection */
        PodcastEpisodeSelection: {
            /**
             * State
             * @enum {string}
             */
            state: "all" | "unplayed" | "in_progress" | "played";
        };
        /** PodcastFacts */
        PodcastFacts: {
            /** Feed Href */
            feed_href: string;
            /** Podcast Ref */
            podcast_ref: string;
            /** Website Href */
            website_href: string | null;
        };
        /** PodcastPlaybackSettingsOut */
        PodcastPlaybackSettingsOut: {
            /** Default Playback Speed */
            default_playback_speed: number | null;
            /** Id */
            id: string | null;
            /** Pause Shortening Mode */
            pause_shortening_mode: ("Off" | "Natural") | null;
            /**
             * Podcast Id
             * Format: uuid
             */
            podcast_id: string;
            settings_version: components["schemas"]["SettingsVersion"];
        };
        /** PodcastPlaybackSettingsRequest */
        PodcastPlaybackSettingsRequest: {
            /** Default Playback Speed */
            default_playback_speed: number | null;
            expected_settings_version: components["schemas"]["SettingsVersion"];
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Pause Shortening Mode */
            pause_shortening_mode: ("Off" | "Natural") | null;
        };
        /** PodcastPreview */
        PodcastPreview: {
            /** Contributors */
            contributors: components["schemas"]["ContributorCreditOut"][];
            /** Description */
            description: string | null;
            episodes: components["schemas"]["PodcastPreviewEpisodes"];
            /** Image */
            image: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Podcast";
            kind_facts: components["schemas"]["PodcastFacts"];
            /** Published At */
            published_at: string | null;
            resolution: components["schemas"]["BrowseResolution"];
            /**
             * Source
             * @default PodcastIndex
             * @constant
             */
            source: "PodcastIndex";
            /** Source Href */
            source_href: string;
            /** Target */
            target: string;
            /** Title */
            title: string;
        };
        /** PodcastPreviewEpisode */
        PodcastPreviewEpisode: {
            /** Contributors */
            contributors: components["schemas"]["ContributorCreditOut"][];
            /** Description */
            description: string | null;
            /** Image */
            image: string | null;
            kind_facts: components["schemas"]["EpisodePreviewFacts"];
            /** Published At */
            published_at: string | null;
            /** Target */
            target: string;
            /** Title */
            title: string;
        };
        /** PodcastPreviewEpisodes */
        PodcastPreviewEpisodes: {
            /** Items */
            items: components["schemas"]["PodcastPreviewEpisode"][];
            /**
             * Source Limit
             * @constant
             */
            source_limit: 1000;
        };
        /** PodcastQueueCapture */
        PodcastQueueCapture: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Podcast";
            /**
             * Podcast Id
             * Format: uuid
             */
            podcast_id: string;
            /** Query */
            query: string;
            /**
             * Sort
             * @enum {string}
             */
            sort: "newest" | "oldest" | "duration_asc" | "duration_desc";
            /**
             * State
             * @enum {string}
             */
            state: "all" | "unplayed" | "in_progress" | "played";
        };
        /** PodcastResolveRequest */
        PodcastResolveRequest: {
            /** Target */
            target: string;
        };
        /** PointSourceLocationOut */
        PointSourceLocationOut: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "point";
            point: components["schemas"]["ReaderPointOut"];
            /** Source Identity */
            source_identity: string;
        };
        /** Prepared */
        Prepared: {
            /**
             * Attachment Id
             * Format: uuid
             */
            attachment_id: string;
            /** Content Type */
            content_type: string;
            expected_removal_revision: components["schemas"]["OrderRevision"];
            /** Filename */
            filename: string;
            /** Generation */
            generation: number;
            /** Library Id */
            library_id?: string | null;
            /**
             * Session Id
             * Format: uuid
             */
            session_id: string;
            /** Sha256 */
            sha256: string;
            /** Size Bytes */
            size_bytes: number;
        };
        /** PreviewResolution */
        PreviewResolution: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Preview";
        };
        /** PrivacyDisclosure */
        PrivacyDisclosure: {
            /** Retention */
            retention: string;
            /** Summary */
            summary: string;
            /** Training */
            training: string;
        };
        /**
         * ProcessingStatus
         * @description Media processing lifecycle states.
         *
         *     States:
         *         pending: Created, waiting for job pickup
         *         extracting: Extraction requested and in-flight or queued
         *         ready_for_reading: Minimum readable artifacts exist
         *         failed: Terminal failure recorded
         * @enum {string}
         */
        ProcessingStatus: "pending" | "extracting" | "ready_for_reading" | "failed";
        /** ProcessorChain */
        ProcessorChain: {
            /** Processors */
            processors: string[];
        };
        /** ProseResourceBodyOut */
        ProseResourceBodyOut: {
            excerpt: components["schemas"]["ExcerptOut"];
            /**
             * Format
             * @enum {string}
             */
            format: "plain" | "code";
            /** Image Count */
            image_count: number;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "prose";
            message: components["schemas"]["MessageMetadataOut"] | null;
        };
        /** ProviderApiRoute */
        ProviderApiRoute: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "ProviderApi";
            provider: components["schemas"]["GenerationApiProvider"];
        };
        /** ProviderApiSelection */
        ProviderApiSelection: {
            /** Model Ref */
            model_ref: string;
            /** Reasoning */
            reasoning: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            route: "ProviderApi";
        };
        /** ProvisionReplica */
        ProvisionReplica: {
            /** Format Revision */
            format_revision: number;
            /**
             * Replica Id
             * Format: uuid
             */
            replica_id: string;
        };
        /** PublicApparatusContentOut */
        PublicApparatusContentOut: {
            /** Canonical Text */
            canonical_text: string;
            /** Html Sanitized */
            html_sanitized: string;
            /** Label */
            label: string | null;
        };
        /**
         * PublicApparatusOut
         * @description One admitted reference and its ordered note bodies; no private identities.
         */
        PublicApparatusOut: {
            /** Content */
            content: components["schemas"]["PublicApparatusContentOut"][];
            /** Identity */
            identity: string;
            /** Label */
            label: string | null;
            /** Ordinal */
            ordinal: number;
        };
        /** PublicHighlightOut */
        PublicHighlightOut: {
            /** Anchor */
            anchor: components["schemas"]["PublicTextAnchorOut"] | components["schemas"]["PublicPdfAnchorOut"];
            /**
             * Color
             * @enum {string}
             */
            color: "yellow" | "green" | "blue" | "pink" | "purple";
            /** Quote */
            quote: string | null;
        };
        /** PublicPdfAnchorOut */
        PublicPdfAnchorOut: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Pdf";
            /** Page Number */
            page_number: number;
            /** Quads */
            quads: components["schemas"]["HighlightTargetPdfQuadOut"][];
        };
        /** PublicShareOut */
        PublicShareOut: {
            /** Bylines */
            bylines: string[];
            highlight: components["schemas"]["PublicHighlightOut"] | null;
            /** Source Label */
            source_label: string | null;
            /** Source Url */
            source_url: string | null;
            /** Title */
            title: string;
        };
        /** PublicTextAnchorOut */
        PublicTextAnchorOut: {
            /** End Offset */
            end_offset: number;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Text";
            /** Ordinal */
            ordinal: number;
            /** Start Offset */
            start_offset: number;
        };
        /** Published */
        Published: {
            /** Created */
            created: boolean;
            current_placements: components["schemas"]["LibraryPlacementsOut"] | null;
            /** Import Ref */
            import_ref: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Published";
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            /**
             * Session Id
             * Format: uuid
             */
            session_id: string;
            /**
             * Source Attempt Id
             * Format: uuid
             */
            source_attempt_id: string;
        };
        /** PublisherDateOut */
        PublisherDateOut: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Date";
            /**
             * On
             * Format: date
             */
            on: string;
        };
        /** PublisherTimestampOut */
        PublisherTimestampOut: {
            /**
             * At
             * Format: date-time
             */
            at: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Timestamp";
        };
        /** PutPlaybackSessionRequest */
        PutPlaybackSessionRequest: {
            expected_revision: components["schemas"]["OrderRevision"] | null;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            state: components["schemas"]["QueueState"];
            terminal: components["schemas"]["TerminalEnd"] | null;
        };
        /** QueueEntry */
        QueueEntry: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
        };
        /** QueueState */
        QueueState: {
            /** Current Entry Id */
            current_entry_id: string | null;
            /** Entries */
            entries: components["schemas"]["QueueEntry"][];
            /**
             * Queue Id
             * Format: uuid
             */
            queue_id: string;
        };
        /** QuickReadsOut */
        QuickReadsOut: {
            /** Items */
            items: components["schemas"]["SuggestionItemOut"][];
        };
        /** QuoteRetrieval */
        QuoteRetrieval: {
            /** Can Retry */
            can_retry: boolean;
            /** Error Code */
            error_code: string | null;
            /**
             * Job Id
             * Format: uuid
             */
            job_id: string;
            /** Message */
            message: string | null;
            /**
             * Status
             * @enum {string}
             */
            status: "queued" | "running" | "recovering" | "failed" | "succeeded";
        };
        /** ReadRequest */
        ReadRequest: {
            /** Cursor */
            cursor?: string | null;
            /** Field */
            field?: "annotation" | null;
            /**
             * Limit
             * @default 8
             */
            limit: number;
            /** Ref */
            ref?: string | null;
            target?: components["schemas"]["LibrarySourceTarget-Input"] | null;
        };
        /** ReadResult */
        ReadResult: {
            /**
             * Coverage
             * @default complete
             * @enum {string}
             */
            coverage: "complete" | "more" | "limited";
            /** Next Cursor */
            next_cursor?: string | null;
            /** Observations */
            observations: components["schemas"]["Observation"][];
            /**
             * Observed State
             * @default ready
             * @enum {string}
             */
            observed_state: "ready" | "processing" | "unavailable" | "metadata_only" | "partial";
            /** Phase */
            phase?: ("lexical" | "hybrid") | null;
            /** Semantic Status */
            semantic_status?: ("not_requested" | "used") | null;
        };
        /** ReadableActivation */
        ReadableActivation: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Readable";
        };
        /**
         * ReaderApparatusDetailOut
         * @description Complete ordered targets for one owner in the named reader publication.
         */
        ReaderApparatusDetailOut: {
            /** Identity */
            identity: string;
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            /** Reference Ref */
            reference_ref: string;
            /** Targets */
            targets: components["schemas"]["ReaderEvidenceSourceTargetOut"][];
        };
        /** ReaderCaptureDocumentMapOut */
        ReaderCaptureDocumentMapOut: {
            /**
             * Capture Id
             * Format: uuid
             */
            capture_id: string;
            diagnostics: components["schemas"]["ReaderDocumentMapDiagnosticsOut"];
            /** Embeds */
            embeds: components["schemas"]["DocumentEmbedOut"][];
            evidence: components["schemas"]["ReaderEvidenceOut"];
            /** Evidence Version */
            evidence_version: number;
            /** Identity */
            identity: string;
            /** Markers */
            markers: components["schemas"]["ReaderDocumentMapMarkerOut"][];
            /** Publication Generation */
            publication_generation: null;
            /**
             * Status
             * @enum {string}
             */
            status: "ready" | "empty" | "partial";
        };
        /** ReaderCaptureDocumentOut */
        ReaderCaptureDocumentOut: {
            /**
             * Capture Id
             * Format: uuid
             */
            capture_id: string;
            /** Citation Occurrences */
            citation_occurrences: components["schemas"]["ReaderCitationOccurrenceOut"][];
            /** Embeds */
            embeds: components["schemas"]["DocumentEmbedOut"][];
            /** Identity */
            identity: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "x_capture";
            /** Publication Generation */
            publication_generation: null;
            /** Sections */
            sections: components["schemas"]["ReaderSectionOut"][];
            /** Source Issues */
            source_issues: (components["schemas"]["MissingImage"] | components["schemas"]["UnresolvedNavigationTarget"] | components["schemas"]["TooManyNotes"])[];
            /** Title */
            title: string;
            /** Toc Nodes */
            toc_nodes: components["schemas"]["ReaderTocNodeOut"][];
            /** Units */
            units: components["schemas"]["ReaderUnitOut"][];
            x_article_content: components["schemas"]["XArticleContent"] | null;
            x_capture: components["schemas"]["ReaderXCaptureOut"] | null;
        };
        /** ReaderCitationOccurrenceOut */
        ReaderCitationOccurrenceOut: {
            at: components["schemas"]["ReaderPointOut"] | null;
            citation: components["schemas"]["CitationOut"];
        };
        /**
         * ReaderCursorEmpty
         * @description No positioned cursor: an absent row is revision 0, a tombstone is >= 1.
         */
        ReaderCursorEmpty: {
            /**
             * Revision
             * @default 0
             */
            revision: number;
            /**
             * State
             * @default Empty
             * @constant
             */
            state: "Empty";
        };
        /** ReaderCursorPositioned */
        ReaderCursorPositioned: {
            /** Locator */
            locator: components["schemas"]["PdfReaderResumeState"] | components["schemas"]["WebReaderResumeState"] | components["schemas"]["TranscriptReaderResumeState"] | components["schemas"]["EpubReaderResumeState"] | components["schemas"]["XReaderResumeState"];
            /** Revision */
            revision: number;
            /**
             * State
             * @default Positioned
             * @constant
             */
            state: "Positioned";
        };
        /** ReaderCursorUnresolved */
        ReaderCursorUnresolved: {
            /** Capture Id */
            capture_id: string | null;
            /** Excerpt */
            excerpt: string;
            /** From Generation */
            from_generation: number | null;
            /** Offset In Excerpt */
            offset_in_excerpt: number;
            /** Previous Locator */
            previous_locator: components["schemas"]["PdfReaderResumeState"] | components["schemas"]["WebReaderResumeState"] | components["schemas"]["TranscriptReaderResumeState"] | components["schemas"]["EpubReaderResumeState"] | components["schemas"]["XReaderResumeState"];
            /** Revision */
            revision: number;
            /** Source Revision Id */
            source_revision_id: string | null;
            /**
             * State
             * @default Unresolved
             * @constant
             */
            state: "Unresolved";
        };
        /**
         * ReaderDirectFactOut
         * @description Membership and facet metadata, never relationship command authority.
         */
        ReaderDirectFactOut: {
            /**
             * Edge Id
             * Format: uuid
             */
            edge_id: string;
            /** Ordinal */
            ordinal: number | null;
            /**
             * Origin
             * @enum {string}
             */
            origin: "user" | "citation" | "note_body" | "discovery" | "document_embed" | "assistant";
            /** Rationale */
            rationale: string | null;
        };
        /** ReaderDocumentMapDiagnosticsOut */
        ReaderDocumentMapDiagnosticsOut: {
            /** Omitted Item Counts */
            omitted_item_counts: {
                [key: string]: number;
            };
        };
        /** ReaderDocumentMapMarkerOut */
        ReaderDocumentMapMarkerOut: {
            /** End Position */
            end_position: number | null;
            /** Id */
            id: string;
            /** Item Id */
            item_id: string;
            /**
             * Kind
             * @enum {string}
             */
            kind: "Embed" | "Highlight" | "SourceReference" | "GeneratedCitation" | "Link" | "MachineLink";
            /** Label */
            label: string;
            /** Position */
            position: number;
            /** Preview */
            preview: string | null;
            /**
             * Tone
             * @enum {string}
             */
            tone: "Neutral" | "Highlight" | "Citation" | "Link" | "MachineLink" | "Warning";
        };
        /**
         * ReaderDocumentMapOut
         * @description Annotations over one publication: ``identity`` is the reader document's identity.
         *     ``publication_generation`` fences canonical owner offsets; null on transcripts.
         *     ``evidence_version`` moves when the viewer's readable annotations of it change.
         */
        ReaderDocumentMapOut: {
            diagnostics: components["schemas"]["ReaderDocumentMapDiagnosticsOut"];
            /** Embeds */
            embeds: components["schemas"]["DocumentEmbedOut"][];
            evidence: components["schemas"]["ReaderEvidenceOut"];
            /** Evidence Version */
            evidence_version: number;
            /** Identity */
            identity: string;
            /** Markers */
            markers: components["schemas"]["ReaderDocumentMapMarkerOut"][];
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            /** Publication Generation */
            publication_generation: number | null;
            /**
             * Status
             * @enum {string}
             */
            status: "ready" | "empty" | "partial";
        };
        /** ReaderDocumentResponseOut */
        ReaderDocumentResponseOut: {
            /** Data */
            data: components["schemas"]["ReaderTextDocumentOut"] | components["schemas"]["ReaderCaptureDocumentOut"] | components["schemas"]["ReaderPartDocumentOut"] | components["schemas"]["ReaderTranscriptDocumentOut"] | components["schemas"]["ReaderPdfDocumentOut"];
            /** Navigation Key */
            navigation_key: string | null;
        };
        /** ReaderEpubTarget */
        ReaderEpubTarget: {
            /** Anchor Id */
            anchor_id: string | null;
            /**
             * Fragment Id
             * Format: uuid
             */
            fragment_id: string;
            /** Href Path */
            href_path: string;
        };
        /** ReaderEvidenceAnchorOut */
        ReaderEvidenceAnchorOut: {
            /** Locator */
            locator: (components["schemas"]["XCaptureOffsetsLocator"] | components["schemas"]["WebTextOffsetsLocator"] | components["schemas"]["EpubFragmentOffsetsLocator"] | components["schemas"]["PdfPageGeometryLocator"] | components["schemas"]["PdfPageLocator"] | components["schemas"]["TranscriptTimeRangeLocator"] | components["schemas"]["PlaybackTimeRangeLocator"]) | components["schemas"]["ReaderPdfPageLocatorOut"];
            /** Passage Anchor Id */
            passage_anchor_id: string | null;
        };
        /** ReaderEvidenceCountsOut */
        ReaderEvidenceCountsOut: {
            /** Citations */
            citations: number;
            /** Highlights */
            highlights: number;
            /** Links */
            links: number;
            /** Machine Links */
            machine_links: number;
        };
        /** ReaderEvidenceHighlightOut */
        ReaderEvidenceHighlightOut: {
            /**
             * Author User Id
             * Format: uuid
             */
            author_user_id: string;
            /**
             * Color
             * @enum {string}
             */
            color: "yellow" | "green" | "blue" | "pink" | "purple";
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /**
             * Highlight Id
             * Format: uuid
             */
            highlight_id: string;
            /** Is Owner */
            is_owner: boolean;
            item: components["schemas"]["ResourceItemOut"];
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Highlight";
            /** Prefix */
            prefix: string;
            /** Quote */
            quote: string;
            /** Suffix */
            suffix: string;
            /**
             * Updated At
             * Format: date-time
             */
            updated_at: string;
        };
        /** ReaderEvidenceOut */
        ReaderEvidenceOut: {
            apparatus_source: components["schemas"]["SourceAttributionOut"] | null;
            counts: components["schemas"]["ReaderEvidenceCountsOut"];
            /** Roots */
            roots: components["schemas"]["ReaderEvidenceRootOut"][];
        };
        /** ReaderEvidenceResolvedOut */
        ReaderEvidenceResolvedOut: {
            anchor: components["schemas"]["ReaderEvidenceAnchorOut"];
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Resolved";
            /** Order Key */
            order_key: string;
        };
        /** ReaderEvidenceResourceOut */
        ReaderEvidenceResourceOut: {
            item: components["schemas"]["ResourceItemOut"];
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Resource";
        };
        /**
         * ReaderEvidenceRootOut
         * @description One exact resource; native content owns its placement when present.
         */
        ReaderEvidenceRootOut: {
            /** Content */
            content: components["schemas"]["ReaderEvidenceHighlightOut"] | components["schemas"]["ReaderEvidenceSourceReferenceOut"] | components["schemas"]["ReaderEvidenceResourceOut"];
            /** Direct Facts */
            direct_facts: components["schemas"]["ReaderDirectFactOut"][];
            /** Ref */
            ref: string;
            /** Resolution */
            resolution: (components["schemas"]["ReaderEvidenceResolvedOut"] | components["schemas"]["ReaderEvidenceUnavailableOut"]) | null;
        };
        /** ReaderEvidenceSourceItemOut */
        ReaderEvidenceSourceItemOut: {
            /** Action Ref */
            action_ref: string;
            activation: components["schemas"]["ResourceActivationOut"];
            /** Label */
            label: string;
            /** Link Revision */
            link_revision: string | null;
            /** Ref */
            ref: string;
            source: components["schemas"]["SourceAttributionOut"] | null;
        };
        /**
         * ReaderEvidenceSourceReferenceOut
         * @description A visible owner preview; its publication attribution is shared by Evidence.
         */
        ReaderEvidenceSourceReferenceOut: {
            /** Action Ref */
            action_ref: string;
            activation: components["schemas"]["ResourceActivationOut"];
            /**
             * Apparatus Kind
             * @enum {string}
             */
            apparatus_kind: "footnote_ref" | "endnote_ref" | "bibliography_ref" | "sidenote_ref" | "margin_note_ref" | "footnote" | "endnote" | "bibliography_entry" | "sidenote" | "margin_note" | "reference_section";
            /**
             * Confidence
             * @enum {string}
             */
            confidence: "exact" | "strong" | "probable";
            excerpt: components["schemas"]["ExcerptOut"];
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "SourceReference";
            /** Label */
            label: string;
            /** Link Revision */
            link_revision: string | null;
            /** Location Label */
            location_label: string | null;
            /** Marker Anchor Id */
            marker_anchor_id: string | null;
            /** Resource Ref */
            resource_ref: string;
            /** Stable Key */
            stable_key: string;
        };
        /** ReaderEvidenceSourceTargetOut */
        ReaderEvidenceSourceTargetOut: {
            /**
             * Apparatus Kind
             * @enum {string}
             */
            apparatus_kind: "footnote_ref" | "endnote_ref" | "bibliography_ref" | "sidenote_ref" | "margin_note_ref" | "footnote" | "endnote" | "bibliography_entry" | "sidenote" | "margin_note" | "reference_section";
            /** Content */
            content: components["schemas"]["ReaderSourceHtmlOut"] | components["schemas"]["ReaderSourceTextOut"] | components["schemas"]["ReaderSourceUnavailableOut"];
            item: components["schemas"]["ReaderEvidenceSourceItemOut"];
            /** Resolution */
            resolution: components["schemas"]["ReaderEvidenceResolvedOut"] | components["schemas"]["ReaderEvidenceUnavailableOut"];
            /** Stable Key */
            stable_key: string;
        };
        /** ReaderEvidenceUnavailableOut */
        ReaderEvidenceUnavailableOut: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Unavailable";
            /**
             * Reason
             * @enum {string}
             */
            reason: "Missing" | "Unanchorable" | "Stale";
        };
        /** ReaderFragmentTarget */
        ReaderFragmentTarget: {
            /** Fragment Id */
            fragment_id: string;
        };
        /**
         * ReaderNavigationFragmentOut
         * @description One unique canonical text unit in document order.
         */
        ReaderNavigationFragmentOut: {
            /** Char Count */
            char_count: number;
            /**
             * Fragment Id
             * Format: uuid
             */
            fragment_id: string;
            /** Fragment Idx */
            fragment_idx: number;
        };
        /**
         * ReaderNavigationLocationOut
         * @description A non-TOC reader navigation target.
         */
        ReaderNavigationLocationOut: {
            /** Id */
            id: string;
            /** Label */
            label: string;
            target: components["schemas"]["NavigationTextPointOut"] | null;
        };
        /** ReaderNavigationSectionOut */
        ReaderNavigationSectionOut: {
            /** Anchor Id */
            anchor_id: string | null;
            extent: components["schemas"]["NavigationTextRangeOut"] | null;
            /** Label */
            label: string;
            /** Parent Section Id */
            parent_section_id: string | null;
            /** Section Id */
            section_id: string;
            /**
             * Source
             * @enum {string}
             */
            source: "Publisher" | "Heading" | "Both" | "InferredNumberedEntry" | "ImplicitOpening";
            target: components["schemas"]["NavigationTextPointOut"];
        };
        /**
         * ReaderNavigationTocNodeOut
         * @description A published destination, independently linked to a reading section.
         */
        ReaderNavigationTocNodeOut: {
            /** Children */
            children: components["schemas"]["ReaderNavigationTocNodeOut"][];
            /** Id */
            id: string;
            /** Label */
            label: string;
            /** Section Id */
            section_id: string | null;
            target: components["schemas"]["NavigationTextPointOut"] | null;
        };
        /** ReaderPartDocumentOut */
        ReaderPartDocumentOut: {
            /** Citation Occurrences */
            citation_occurrences: components["schemas"]["ReaderCitationOccurrenceOut"][];
            /** Embeds */
            embeds: components["schemas"]["DocumentEmbedOut"][];
            /** Identity */
            identity: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "text_part";
            provenance: components["schemas"]["ReaderPartProvenanceOut"];
            /** Sections */
            sections: components["schemas"]["ReaderSectionOut"][];
            /**
             * Source Format
             * @enum {string}
             */
            source_format: "epub" | "web_article";
            /** Source Issues */
            source_issues: (components["schemas"]["MissingImage"] | components["schemas"]["UnresolvedNavigationTarget"] | components["schemas"]["TooManyNotes"])[];
            /** Title */
            title: string;
            /** Toc Nodes */
            toc_nodes: components["schemas"]["ReaderTocNodeOut"][];
            /** Units */
            units: components["schemas"]["ReaderPartUnitOut"][];
            /** X Article Content */
            x_article_content: null;
            /** X Capture */
            x_capture: null;
        };
        /** ReaderPartExtentOut */
        ReaderPartExtentOut: {
            end: components["schemas"]["ReaderPartExtentPointOut"];
            start: components["schemas"]["ReaderPartExtentPointOut"];
        };
        /** ReaderPartExtentPointOut */
        ReaderPartExtentPointOut: {
            /**
             * Fragment Id
             * Format: uuid
             */
            fragment_id: string;
            /** Offset */
            offset: number;
        };
        /** ReaderPartProvenanceOut */
        ReaderPartProvenanceOut: {
            extent: components["schemas"]["ReaderPartExtentOut"];
            /** Source Generation */
            source_generation: number;
            /**
             * Source Media Id
             * Format: uuid
             */
            source_media_id: string;
        };
        /** ReaderPartUnitOut */
        ReaderPartUnitOut: {
            /** Canonical Text */
            canonical_text: string;
            /** Char Count */
            char_count: number;
            /** Href Path */
            href_path: string | null;
            /** Html Sanitized */
            html_sanitized: string;
            /** Id */
            id: string;
            /** Idx */
            idx: number;
            /** Source Start Offset */
            source_start_offset: number;
            /** Speaker Label */
            speaker_label: string | null;
            /** T End Ms */
            t_end_ms: number | null;
            /** T Start Ms */
            t_start_ms: number | null;
            x_post: components["schemas"]["ReaderXPostOut"] | null;
        };
        /**
         * ReaderPdfDocumentOut
         * @description ``publication_generation`` is the mounted file's proven publication; null on a
         *     public share, which grants no annotation authority.
         */
        ReaderPdfDocumentOut: {
            /** Citation Occurrences */
            citation_occurrences: components["schemas"]["ReaderCitationOccurrenceOut"][];
            file: components["schemas"]["ReaderPdfFileOut"];
            /** Identity */
            identity: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "pdf";
            /** Page Count */
            page_count: number | null;
            /** Publication Generation */
            publication_generation: number | null;
            /** Title */
            title: string;
        };
        /** ReaderPdfFileOut */
        ReaderPdfFileOut: {
            /** Expires At */
            expires_at: string | null;
            /** Url */
            url: string;
        };
        /** ReaderPdfPageLocatorOut */
        ReaderPdfPageLocatorOut: {
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            /** Page Number */
            page_number: number;
            /**
             * Type
             * @default pdf_page
             * @constant
             */
            type: "pdf_page";
        };
        /** ReaderPointOut */
        ReaderPointOut: {
            /** Offset */
            offset: number;
            /** Unit Id */
            unit_id: string;
        };
        /**
         * ReaderProfileFields
         * @description Partial update; numeric strings must fail rather than silently coerce.
         */
        ReaderProfileFields: {
            /** Column Width Ch */
            column_width_ch?: number | null;
            /** Focus Mode */
            focus_mode?: ("off" | "distraction_free" | "paragraph" | "sentence") | null;
            /** Font Family */
            font_family?: ("serif" | "sans") | null;
            /** Font Size Px */
            font_size_px?: number | null;
            /** Hyphenation */
            hyphenation?: ("auto" | "off") | null;
            /** Line Height */
            line_height?: number | null;
            /** Theme */
            theme?: ("light" | "dark") | null;
        };
        /**
         * ReaderProfileOut
         * @description Exactly the seven preference fields; ``created_at`` never appears here.
         */
        ReaderProfileOut: {
            /** Column Width Ch */
            column_width_ch: number;
            /**
             * Focus Mode
             * @enum {string}
             */
            focus_mode: "off" | "distraction_free" | "paragraph" | "sentence";
            /**
             * Font Family
             * @enum {string}
             */
            font_family: "serif" | "sans";
            /** Font Size Px */
            font_size_px: number;
            /**
             * Hyphenation
             * @enum {string}
             */
            hyphenation: "auto" | "off";
            /** Line Height */
            line_height: number;
            /**
             * Theme
             * @enum {string}
             */
            theme: "light" | "dark";
        };
        /** ReaderProfilePatch */
        ReaderProfilePatch: {
            changes: components["schemas"]["ReaderProfileFields"];
            expected: components["schemas"]["ReaderProfileFields"];
        };
        /** ReaderPublication */
        ReaderPublication: {
            /** Generation */
            generation: number;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "reader";
        };
        /** ReaderQuoteContext */
        ReaderQuoteContext: {
            /** Quote */
            quote: string | null;
            /** Quote Prefix */
            quote_prefix: string | null;
            /** Quote Suffix */
            quote_suffix: string | null;
        };
        /** ReaderSectionOut */
        ReaderSectionOut: {
            /** Anchor Id */
            anchor_id: string | null;
            at: components["schemas"]["ReaderPointOut"];
            /** Depth */
            depth: number;
            /** Id */
            id: string;
            /** Label */
            label: string;
        };
        /** ReaderSourceHtmlOut */
        ReaderSourceHtmlOut: {
            /** Html Sanitized */
            html_sanitized: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Html";
            /** Text */
            text: string;
        };
        /** ReaderSourceTextOut */
        ReaderSourceTextOut: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Text";
            /** Text */
            text: string;
        };
        /** ReaderSourceUnavailableOut */
        ReaderSourceUnavailableOut: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Unavailable";
        };
        /**
         * ReaderTextDocumentOut
         * @description ``publication_generation`` is the mounted canonical publication whose fragment
         *     offsets the units carry; null when the units belong to other owners (X threads) or
         *     are not canonically addressed (public shares).
         */
        ReaderTextDocumentOut: {
            /** Citation Occurrences */
            citation_occurrences: components["schemas"]["ReaderCitationOccurrenceOut"][];
            /** Embeds */
            embeds: components["schemas"]["DocumentEmbedOut"][];
            /** Identity */
            identity: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "epub" | "web_article";
            /** Publication Generation */
            publication_generation: number | null;
            /** Sections */
            sections: components["schemas"]["ReaderSectionOut"][];
            /** Source Issues */
            source_issues: (components["schemas"]["MissingImage"] | components["schemas"]["UnresolvedNavigationTarget"] | components["schemas"]["TooManyNotes"])[];
            /** Title */
            title: string;
            /** Toc Nodes */
            toc_nodes: components["schemas"]["ReaderTocNodeOut"][];
            /** Units */
            units: components["schemas"]["ReaderUnitOut"][];
            x_article_content: components["schemas"]["XArticleContent"] | null;
            x_capture: components["schemas"]["ReaderXCaptureOut"] | null;
        };
        /** ReaderTextLocations */
        ReaderTextLocations: {
            /** Position */
            position: number | null;
            /** Progression */
            progression: number | null;
            /** Text Offset */
            text_offset: number | null;
            /** Total Progression */
            total_progression: number | null;
        };
        /** ReaderTimeRange */
        ReaderTimeRange: {
            /** End Ms */
            end_ms: number;
            /** Start Ms */
            start_ms: number;
        };
        /** ReaderTocNodeOut */
        ReaderTocNodeOut: {
            at: components["schemas"]["ReaderPointOut"] | null;
            /** Children */
            children: components["schemas"]["ReaderTocNodeOut"][];
            /** Id */
            id: string;
            /** Label */
            label: string;
            /** Section Id */
            section_id: string | null;
        };
        /** ReaderTranscriptDocumentOut */
        ReaderTranscriptDocumentOut: {
            /** Citation Occurrences */
            citation_occurrences: components["schemas"]["ReaderCitationOccurrenceOut"][];
            /** Embeds */
            embeds: components["schemas"]["DocumentEmbedOut"][];
            /** Identity */
            identity: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "transcript";
            /** Sections */
            sections: components["schemas"]["ReaderSectionOut"][];
            /** Source Issues */
            source_issues: (components["schemas"]["MissingImage"] | components["schemas"]["UnresolvedNavigationTarget"] | components["schemas"]["TooManyNotes"])[];
            /** Title */
            title: string;
            /** Toc Nodes */
            toc_nodes: components["schemas"]["ReaderTocNodeOut"][];
            /**
             * Transcript Coverage
             * @enum {string}
             */
            transcript_coverage: "partial" | "full";
            transcript_navigation: components["schemas"]["TranscriptNavigationOut"];
            /** Units */
            units: components["schemas"]["ReaderUnitOut"][];
            x_article_content: components["schemas"]["XArticleContent"] | null;
            x_capture: components["schemas"]["ReaderXCaptureOut"] | null;
        };
        /** ReaderUnitOut */
        ReaderUnitOut: {
            /** Canonical Text */
            canonical_text: string;
            /** Char Count */
            char_count: number;
            /** Href Path */
            href_path: string | null;
            /** Html Sanitized */
            html_sanitized: string;
            /** Id */
            id: string;
            /** Idx */
            idx: number;
            /** Speaker Label */
            speaker_label: string | null;
            /** T End Ms */
            t_end_ms: number | null;
            /** T Start Ms */
            t_start_ms: number | null;
            x_post: components["schemas"]["ReaderXPostOut"] | null;
        };
        /** ReaderXCaptureOut */
        ReaderXCaptureOut: {
            /** Limits */
            limits: ("post_limit" | "operation_limit")[];
            /** Primary Post Count */
            primary_post_count: number;
            /** Root Revision Id */
            root_revision_id: string | null;
            /** Saved At */
            saved_at: string | null;
            /**
             * Scope
             * @enum {string}
             */
            scope: "author_thread" | "post";
            /** Search Exhausted */
            search_exhausted: boolean | null;
            /** Unavailable Context Count */
            unavailable_context_count: number;
            /** Uncaptured Context Count */
            uncaptured_context_count: number;
            /** Unchecked Post Count */
            unchecked_post_count: number;
            /** Unresolved Parent Count */
            unresolved_parent_count: number;
        };
        /** ReaderXPostOut */
        ReaderXPostOut: {
            /** Attribution Text */
            attribution_text: string | null;
            author: components["schemas"]["XSourceAuthor"] | null;
            /** Availability */
            availability: ("available" | "unavailable") | null;
            /** Body Captured At */
            body_captured_at: string | null;
            /**
             * Capture Kind
             * @enum {string}
             */
            capture_kind: "complete_post" | "article_excerpt";
            /** Checked At */
            checked_at: string | null;
            /** Checked In Capture */
            checked_in_capture: boolean | null;
            /** Created At */
            created_at: string | null;
            /** Embed Occurrence Key */
            embed_occurrence_key: string | null;
            /** Insertion Offset */
            insertion_offset: number | null;
            /** Is Edited */
            is_edited: boolean;
            /** Logical Post Id */
            logical_post_id: string | null;
            owner: components["schemas"]["ReaderXPostOwnerOut"] | null;
            /** Parent Source Url */
            parent_source_url: string | null;
            /** Parent Title */
            parent_title: string | null;
            /** Parent Unit Id */
            parent_unit_id: string | null;
            /** Referenced Revision Id */
            referenced_revision_id: string | null;
            /** References */
            references: components["schemas"]["ReaderXReferenceOut"][];
            /**
             * Relation
             * @enum {string}
             */
            relation: "primary" | "quoted" | "replied_to" | "retweeted" | "embedded";
            /** Source Revision Id */
            source_revision_id: string;
            /** Source Url */
            source_url: string;
        };
        /** ReaderXPostOwnerOut */
        ReaderXPostOwnerOut: {
            /**
             * Capture Id
             * Format: uuid
             */
            capture_id: string;
            /**
             * Fragment Id
             * Format: uuid
             */
            fragment_id: string;
        };
        /** ReaderXReferenceOut */
        ReaderXReferenceOut: {
            /**
             * Availability
             * @enum {string}
             */
            availability: "available" | "unavailable" | "not_captured";
            /** Referenced Revision Id */
            referenced_revision_id: string;
            /**
             * Relation
             * @enum {string}
             */
            relation: "quoted" | "replied_to" | "retweeted";
            /** Source Url */
            source_url: string;
            /** Target Unit Id */
            target_unit_id: string | null;
        };
        /** ReadingActivityBatchIn */
        ReadingActivityBatchIn: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            modality: "Reading";
            /** Spans */
            spans: (components["schemas"]["ReadingActivitySpanIn"] | components["schemas"]["UnreadableActivitySpan"])[];
        };
        /** ReadingActivitySpanIn */
        ReadingActivitySpanIn: {
            /**
             * Capture Key
             * Format: uuid
             */
            capture_key: string;
            /** Duration Ms */
            duration_ms: number;
            /**
             * Occurred At
             * Format: date-time
             */
            occurred_at: string;
            /** Progress End */
            progress_end: number | null;
            /** Progress Start */
            progress_start: number | null;
            /** Word End */
            word_end: number | null;
            /** Word Start */
            word_start: number | null;
        };
        /** ReadingTimeEstimateOut */
        ReadingTimeEstimateOut: {
            /** Remaining Minutes */
            remaining_minutes: number | null;
            /** Total Minutes */
            total_minutes: number;
        };
        /** Ready */
        Ready: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Ready";
            /**
             * Last Checked
             * Format: date-time
             */
            last_checked: string;
        };
        /** Receipt */
        Receipt: {
            /**
             * Command Id
             * Format: uuid
             */
            command_id: string;
            /**
             * Operation
             * @enum {string}
             */
            operation: "place" | "undo_filing" | "import_url" | "import_file" | "cite";
            /** Outcome */
            outcome: components["schemas"]["Prepared"] | components["schemas"]["Imported"] | components["schemas"]["Filing"] | components["schemas"]["Undone"] | components["schemas"]["Cited"] | components["schemas"]["Refusal"];
            /** Request Digest */
            request_digest: string;
            /**
             * State
             * @enum {string}
             */
            state: "prepared" | "committed" | "refused";
        };
        /** ReceivedUserShareOut */
        ReceivedUserShareOut: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Kind
             * @default ReceivedUser
             * @constant
             */
            kind: "ReceivedUser";
            shared_by: components["schemas"]["ShareUserOut"];
            /** Subject */
            subject: string;
        };
        /** ReconcileChatTurn */
        ReconcileChatTurn: {
            /**
             * Decision
             * @enum {string}
             */
            decision: "release" | "discard";
        };
        /** RecordOut */
        RecordOut: {
            in_hand: components["schemas"]["WorkRecordOut"] | null;
            /** Lifetime Mm */
            lifetime_mm: number;
            /** Open */
            open: components["schemas"]["OpenWorkOut"][];
            records: components["schemas"]["RecordsOut"];
            slip: components["schemas"]["SlipOut"];
            /** Stack */
            stack: components["schemas"]["StackYearOut"][];
            /** Time Zone */
            time_zone: string;
            /**
             * Today
             * Format: date
             */
            today: string;
        };
        /** RecordsOut */
        RecordsOut: {
            /** First Day */
            first_day: string | null;
            fullest_day: components["schemas"]["DayRecordOut"] | null;
            longest_sitting: components["schemas"]["SittingRecordOut"] | null;
            longest_work: components["schemas"]["WorkLengthOut"] | null;
            /** Observed Ms */
            observed_ms: number;
        };
        /**
         * RecoveryAction
         * @description One import obligation's offer (source, then search; at most one each), carrying
         *     the attempt/job/revision the viewer saw.
         */
        RecoveryAction: {
            /** Blocked */
            blocked: ("PermissionDenied" | "Locked" | "Processing" | "TemporarilyUnavailable" | "FeedSubscription") | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Recovery";
            /** Offer */
            offer: components["schemas"]["RetrySourceOffer"] | components["schemas"]["RepairSourceOffer"] | components["schemas"]["RepairSearchOffer"];
        };
        /** ReferenceAttachmentIn */
        ReferenceAttachmentIn: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Reference";
            reference: components["schemas"]["LiveReference-Input"];
        };
        /** ReferenceQuote */
        "ReferenceQuote-Input": {
            /** Exact */
            exact: string;
            excerpt: components["schemas"]["FrozenExcerpt-Input"];
            /** Prefix */
            prefix: string | null;
            /** Suffix */
            suffix: string | null;
        };
        /** ReferenceQuote */
        "ReferenceQuote-Output": {
            /** Exact */
            exact: string;
            excerpt: components["schemas"]["FrozenExcerpt-Output"];
            /** Prefix */
            prefix: string | null;
            /** Suffix */
            suffix: string | null;
        };
        /** ReferenceResourceBodyOut */
        ReferenceResourceBodyOut: {
            /** Field */
            field: "annotation" | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "reference";
            label: components["schemas"]["ExcerptOut"] | null;
            /** Target Ref */
            target_ref: string;
        };
        /**
         * RefreshSourceAction
         * @description Refresh from the attempt the viewer saw; a refresh admission replays by it.
         */
        RefreshSourceAction: {
            /** Blocked */
            blocked: ("PermissionDenied" | "Locked" | "Processing" | "TemporarilyUnavailable" | "FeedSubscription") | null;
            /** Expected Attempt Id */
            expected_attempt_id: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "RefreshSource";
        };
        /** RefreshSourceRequest */
        RefreshSourceRequest: {
            /**
             * Expected Attempt Id
             * Format: uuid
             */
            expected_attempt_id: string;
        };
        /** Refusal */
        Refusal: {
            /** Code */
            code: string;
            /** Message */
            message: string;
            /** Status */
            status: number;
        };
        /** Register[Annotated[bool, FieldInfo(annotation=NoneType, required=True, metadata=[Strict(strict=True)])]] */
        Register_Annotated_bool__FieldInfo_annotation_NoneType__required_True__metadata__Strict_strict_True_____: {
            stamp: components["schemas"]["Stamp"];
            /** Value */
            value: boolean;
        };
        /** Register[Literal['yellow', 'green', 'blue', 'pink', 'purple']] */
        Register_Literal__yellow____green____blue____pink____purple___: {
            stamp: components["schemas"]["Stamp"];
            /**
             * Value
             * @enum {string}
             */
            value: "yellow" | "green" | "blue" | "pink" | "purple";
        };
        /** Register[PassageCapture] */
        "Register_PassageCapture_-Input": {
            stamp: components["schemas"]["Stamp"];
            value: components["schemas"]["PassageCapture-Input"];
        };
        /** Register[PassageCapture] */
        "Register_PassageCapture_-Output": {
            stamp: components["schemas"]["Stamp"];
            value: components["schemas"]["PassageCapture-Output"];
        };
        /** Register[SelectionCapture] */
        "Register_SelectionCapture_-Input": {
            stamp: components["schemas"]["Stamp"];
            value: components["schemas"]["SelectionCapture-Input"];
        };
        /** Register[SelectionCapture] */
        "Register_SelectionCapture_-Output": {
            stamp: components["schemas"]["Stamp"];
            value: components["schemas"]["SelectionCapture-Output"];
        };
        /** Register[SourceCapture] */
        "Register_SourceCapture_-Input": {
            stamp: components["schemas"]["Stamp"];
            value: components["schemas"]["SourceCapture"];
        };
        /** Register[SourceCapture] */
        "Register_SourceCapture_-Output": {
            stamp: components["schemas"]["Stamp"];
            value: components["schemas"]["SourceCapture"];
        };
        /** Register[TodoLifecycle] */
        Register_TodoLifecycle_: {
            stamp: components["schemas"]["Stamp"];
            value: components["schemas"]["TodoLifecycle"];
        };
        /** Register[Union[Annotated[int, FieldInfo(annotation=NoneType, required=True, metadata=[Strict(strict=True), Ge(ge=1), Le(le=4)])], NoneType]] */
        Register_Union_Annotated_int__FieldInfo_annotation_NoneType__required_True__metadata__Strict_strict_True___Ge_ge_1___Le_le_4______NoneType__: {
            stamp: components["schemas"]["Stamp"];
            /** Value */
            value: number | null;
        };
        /** Register[Union[Annotated[str, AfterValidator], NoneType]] */
        Register_Union_Annotated_str__AfterValidator___NoneType__: {
            stamp: components["schemas"]["Stamp"];
            /** Value */
            value: string | null;
        };
        /** Register[WorkDesignation] */
        Register_WorkDesignation_: {
            stamp: components["schemas"]["Stamp"];
            value: components["schemas"]["WorkDesignation"];
        };
        /** Register[str] */
        Register_str_: {
            stamp: components["schemas"]["Stamp"];
            /** Value */
            value: string;
        };
        /**
         * Rejected
         * @description Verification refused the bytes; only removal remains.
         */
        Rejected: {
            /**
             * Code
             * @enum {string}
             */
            code: "E_SOURCE_INTEGRITY" | "E_INVALID_FILE_TYPE" | "E_FILE_TOO_LARGE" | "E_CAPTURE_TOO_LARGE";
            /** Import Ref */
            import_ref: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Rejected";
            /**
             * Session Id
             * Format: uuid
             */
            session_id: string;
        };
        /** RejectedChatAdmission */
        RejectedChatAdmission: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Rejected";
            reason: components["schemas"]["ChatAdmissionRejection"];
        };
        /** RelatedImport */
        RelatedImport: {
            item: components["schemas"]["ImportItem"];
            /**
             * Relation
             * @enum {string}
             */
            relation: "article" | "thread";
        };
        /** RelationsRequest */
        RelationsRequest: {
            /**
             * Direction
             * @default both
             * @enum {string}
             */
            direction: "incoming" | "outgoing" | "both";
            /** Kinds */
            kinds?: ("context" | "supports" | "contradicts")[] | null;
            /**
             * Limit
             * @default 8
             */
            limit: number;
            /** Ref */
            ref: string;
        };
        /** RememberedChatSelection */
        RememberedChatSelection: {
            revision: components["schemas"]["OrderRevision"];
            /** Route */
            route: components["schemas"]["CodexPersonalRoute"] | components["schemas"]["AntigravityPersonalRoute"] | components["schemas"]["ProviderApiRoute"];
            /** Selection */
            selection: components["schemas"]["CodexPersonalSelection"] | components["schemas"]["AntigravityPersonalSelection"] | components["schemas"]["ProviderApiSelection"];
        };
        /** RemoteChildrenItem */
        RemoteChildrenItem: {
            /** Has Children */
            has_children: boolean | null;
            /** Local Ref */
            local_ref: string | null;
        };
        /** RemoteChildrenOccurrenceRequest */
        RemoteChildrenOccurrenceRequest: {
            /** Excluded Edge Ids */
            excluded_edge_ids: string[];
            /** Resource Ref */
            resource_ref: string;
        };
        /** RemoteChildrenOut */
        RemoteChildrenOut: {
            /** Items */
            items: components["schemas"]["RemoteChildrenItem"][];
        };
        /** RemoteChildrenRequest */
        RemoteChildrenRequest: {
            /** Occurrences */
            occurrences: components["schemas"]["RemoteChildrenOccurrenceRequest"][];
        };
        /**
         * RemoveFactMutation
         * @description Removal of one discovery or assistant fact by ``DELETE /resource-graph/facts/{id}``.
         */
        RemoveFactMutation: {
            /**
             * Kind
             * @default remove_fact
             * @constant
             */
            kind: "remove_fact";
        };
        /** RemoveMediaRequest */
        RemoveMediaRequest: {
            expected_acquisition_revision: components["schemas"]["OrderRevision"];
        };
        /**
         * RemovedItem
         * @description A Lectern row a finish removed: put back with its id and added time.
         */
        RemovedItem: {
            /**
             * Added At
             * Format: date-time
             */
            added_at: string;
            /** After Item Id */
            after_item_id: string | null;
            /**
             * Item Id
             * Format: uuid
             */
            item_id: string;
        };
        /**
         * RenameLibraryRequest
         * @description `expected_name` is the name the client last read (the expected version).
         */
        RenameLibraryRequest: {
            /** Expected Name */
            expected_name: string;
            /** Name */
            name: string;
        };
        /** RepairSearchOffer */
        RepairSearchOffer: {
            /**
             * Expected Job Id
             * Format: uuid
             */
            expected_job_id: string;
            /** Expected Revision */
            expected_revision: number;
            /**
             * Input
             * @default PublishedContent
             * @constant
             */
            input: "PublishedContent";
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "RepairSearch";
        };
        /** RepairSourceOffer */
        RepairSourceOffer: {
            /**
             * Expected Attempt Id
             * Format: uuid
             */
            expected_attempt_id: string;
            /**
             * Expected Job Id
             * Format: uuid
             */
            expected_job_id: string;
            /**
             * Input
             * @enum {string}
             */
            input: "StoredSource" | "RefetchSource";
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "RepairSource";
        };
        /** ResolveLibrarianAttachmentsRequest */
        ResolveLibrarianAttachmentsRequest: {
            /** Attachments */
            attachments: (components["schemas"]["ReferenceAttachmentIn"] | components["schemas"]["SelectionAttachmentIn"])[];
        };
        /** ResolveLibrarianTurnsRequest */
        ResolveLibrarianTurnsRequest: {
            /** Run Ids */
            run_ids: string[];
        };
        /** ResolveMediaObservationsIn */
        ResolveMediaObservationsIn: {
            /** Media Ids */
            media_ids: string[];
        };
        /** ResolveMediaSummariesIn */
        ResolveMediaSummariesIn: {
            /** Media Ids */
            media_ids: string[];
        };
        /** ResolveRequest */
        ResolveRequest: {
            target: components["schemas"]["LibrarySourceTarget-Input"];
        };
        /** ResolveResult */
        ResolveResult: {
            /** Href */
            href: string | null;
            /**
             * State
             * @enum {string}
             */
            state: "exact" | "whole_source" | "unavailable";
        };
        /** ResolveSourceTargetRequest */
        ResolveSourceTargetRequest: {
            /** Reading Media Id */
            reading_media_id: string | null;
            /** Target */
            target: components["schemas"]["ResourceSourceTargetKey"] | components["schemas"]["CitationSourceTargetKey"] | components["schemas"]["LiveReferenceSourceTargetKey"] | components["schemas"]["XPostSourceTargetKey"];
        };
        /** ResolvedConnectionOut */
        ResolvedConnectionOut: {
            creation: components["schemas"]["ConnectionCreationOut"] | null;
            /**
             * Edge Id
             * Format: uuid
             */
            edge_id: string;
            mutation: components["schemas"]["RemoveFactMutation"] | null;
            /** Ordinal */
            ordinal: number | null;
            /**
             * Origin
             * @enum {string}
             */
            origin: "user" | "citation" | "note_body" | "discovery" | "document_embed" | "assistant";
            other: components["schemas"]["ResourceItemOut"];
            /** Rationale */
            rationale: string | null;
        };
        /** ResolvedMediaObservationsOut */
        ResolvedMediaObservationsOut: {
            /** Items */
            items: components["schemas"]["MediaObservationResolutionOut"][];
        };
        /** ResolvedMediaSummariesOut */
        ResolvedMediaSummariesOut: {
            /** Items */
            items: components["schemas"]["MediaSummaryResolutionOut"][];
        };
        /**
         * ResourceActionsOut
         * @description One ref's verbs now. Inapplicable verbs are omitted; forbidden ones carry ``blocked``.
         *     A missing ref has no verbs and a none activation. ``label`` is the name confirmations
         *     quote (a media's bare title).
         */
        ResourceActionsOut: {
            /** Actions */
            actions: (components["schemas"]["SimpleAction"] | components["schemas"]["TurnAction"] | components["schemas"]["RefreshSourceAction"] | components["schemas"]["RetryMetadataAction"] | components["schemas"]["RecoveryAction"] | components["schemas"]["DownloadAction"] | components["schemas"]["OpenSourceAction"] | components["schemas"]["OpenFeedAction"] | components["schemas"]["PlaybackAction"] | components["schemas"]["ConsumptionAction"] | components["schemas"]["TranscriptAction"] | components["schemas"]["LecternMembershipAction"])[];
            activation: components["schemas"]["ResourceActivationOut"];
            /** Label */
            label: string;
            /** Missing */
            missing: boolean;
            /** Ref */
            ref: string;
        };
        /**
         * ResourceActivationOut
         * @description Where opening a ref goes; ``href`` is null exactly when ``kind`` is none.
         */
        ResourceActivationOut: {
            /** Field */
            field: "annotation" | null;
            /** Href */
            href: string | null;
            /**
             * Kind
             * @enum {string}
             */
            kind: "route" | "external" | "none";
            /** Resource Ref */
            resource_ref: string;
            /** Unavailable Reason */
            unavailable_reason: ("source_unavailable" | "location_unavailable") | null;
        };
        /** ResourceActivityTargetOut */
        ResourceActivityTargetOut: {
            item: components["schemas"]["ResourceItemOut"];
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "resource";
        };
        /** ResourceItemOut */
        ResourceItemOut: {
            /** Action Ref */
            action_ref: string;
            activation: components["schemas"]["ResourceActivationOut"];
            /** Authored By Viewer */
            authored_by_viewer: boolean;
            /** Label */
            label: string;
            /** Missing */
            missing: boolean;
            preview: components["schemas"]["ResourcePreviewOut"];
            /** Ref */
            ref: string;
        };
        /** ResourcePreviewOut */
        ResourcePreviewOut: {
            /** Body */
            body: components["schemas"]["NamedResourceBodyOut"] | components["schemas"]["MediaResourceBodyOut"] | components["schemas"]["PassageResourceBodyOut"] | components["schemas"]["ProseResourceBodyOut"] | components["schemas"]["ImagesResourceBodyOut"] | components["schemas"]["ReferenceResourceBodyOut"];
            source: components["schemas"]["SourceAttributionOut"] | null;
        };
        /** ResourceRetrievalTarget */
        ResourceRetrievalTarget: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "resource";
            reference: components["schemas"]["LiveReference-Output"];
        };
        /** @enum {string} */
        ResourceScheme: "media" | "library" | "evidence_span" | "content_chunk" | "highlight" | "page" | "note_block" | "fragment" | "message" | "oracle_reading" | "oracle_passage_anchor" | "external_snapshot" | "contributor" | "podcast" | "feed" | "reader_apparatus_item" | "passage_anchor";
        /** ResourceShareSnapshotOut */
        ResourceShareSnapshotOut: {
            /** Authenticated Href */
            authenticated_href: string;
            creation_availability: components["schemas"]["CreationAvailabilityOut"];
            members: components["schemas"]["ShareMembersOut"] | null;
            /** Received Access */
            received_access: components["schemas"]["ReceivedUserShareOut"][];
            /** Shares */
            shares: (components["schemas"]["UserShareOut"] | components["schemas"]["LinkShareOut"])[];
            /**
             * Sharing
             * @enum {string}
             */
            sharing: "None" | "CopyOnly" | "ResourceGrants" | "HighlightGrants" | "LibraryMembership";
        };
        /** ResourceSourceTargetKey */
        ResourceSourceTargetKey: {
            /** Field */
            field: "annotation" | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "resource";
            /** Resource Ref */
            resource_ref: string;
        };
        /** ResourceTargetPassageOut */
        ResourceTargetPassageOut: {
            /** Candidate Ref */
            candidate_ref: string;
            capture: components["schemas"]["PassageCapture-Output"];
            /** Existing Link Id */
            existing_link_id: string | null;
            item: components["schemas"]["ResourceItemOut"];
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "passage";
            target: components["schemas"]["CapturedPassageTarget"];
        };
        /** ResourceTargetResourceOut */
        ResourceTargetResourceOut: {
            /** Existing Link Id */
            existing_link_id: string | null;
            item: components["schemas"]["ResourceItemOut"];
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "resource";
        };
        /** ResourceTargetSearchRequest */
        ResourceTargetSearchRequest: {
            /** Cursor */
            cursor?: string | null;
            /** Exclude Refs */
            exclude_refs?: string[];
            /** Q */
            q: string;
            /** Reading Media Id */
            reading_media_id?: string | null;
            /** Source Ref */
            source_ref?: string | null;
        };
        /** ResourceTargetSearchResponse */
        ResourceTargetSearchResponse: {
            /** Next Cursor */
            next_cursor: string | null;
            /** Targets */
            targets: (components["schemas"]["ResourceTargetResourceOut"] | components["schemas"]["ResourceTargetPassageOut"])[];
        };
        /** RetainedMember */
        RetainedMember: {
            /** Byte Count */
            byte_count: number;
            /** Digest */
            digest: string;
            /** Key */
            key: string;
        };
        /** RetryMetadataAction */
        RetryMetadataAction: {
            /** Blocked */
            blocked: ("PermissionDenied" | "Locked" | "Processing" | "TemporarilyUnavailable" | "FeedSubscription") | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "RetryMetadata";
            retry: components["schemas"]["MetadataRetry"];
        };
        /** RetrySourceOffer */
        RetrySourceOffer: {
            /**
             * Expected Attempt Id
             * Format: uuid
             */
            expected_attempt_id: string;
            /**
             * Input
             * @enum {string}
             */
            input: "StoredSource" | "RefetchSource";
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "RetrySource";
        };
        /** RetrySourceRequest */
        RetrySourceRequest: {
            /**
             * Expected Attempt Id
             * Format: uuid
             */
            expected_attempt_id: string;
        };
        /** RetryUploadOffer */
        RetryUploadOffer: {
            /**
             * Input
             * @default ChooseOriginalFile
             * @constant
             */
            input: "ChooseOriginalFile";
            /**
             * Kind
             * @default RetryUpload
             * @constant
             */
            kind: "RetryUpload";
        };
        /** RetryXCaptureRequest */
        RetryXCaptureRequest: {
            /**
             * Expected Job Id
             * Format: uuid
             */
            expected_job_id: string;
        };
        /** RunSelectionOut */
        RunSelectionOut: {
            display_at_dispatch: components["schemas"]["SelectionPresentation"];
            /** Selection */
            selection: components["schemas"]["CodexPersonalSelection"] | components["schemas"]["AntigravityPersonalSelection"] | components["schemas"]["ProviderApiSelection"];
        };
        /** RuntimeIdentity */
        RuntimeIdentity: {
            /** Expected Database Revision */
            expected_database_revision: string;
            /** Source Sha */
            source_sha: string;
        };
        /** SaveTargetOut */
        SaveTargetOut: {
            expected_removal_revision: components["schemas"]["OrderRevision"];
            item: components["schemas"]["ExtensionItemOut"] | null;
            /** Source */
            source: components["schemas"]["BrowserSource"] | components["schemas"]["XStatusSource"];
            target: components["schemas"]["SourceTarget"] | null;
        };
        /** SavedReference */
        "SavedReference-Input": {
            /** Field */
            field: "annotation" | null;
            /** Locator */
            locator: (components["schemas"]["WebTextOffsetsTargetOut"] | components["schemas"]["EpubTextOffsetsTargetOut"] | components["schemas"]["TranscriptTextOffsetsTargetOut"] | components["schemas"]["PdfPageGeometryTargetOut"] | components["schemas"]["PdfPageTarget"] | components["schemas"]["TextOffsetsTarget"] | components["schemas"]["TimeRangeTarget"]) | null;
            quote: components["schemas"]["ReferenceQuote-Input"] | null;
            /** Resource Ref */
            resource_ref: string;
        };
        /** SavedReference */
        "SavedReference-Output": {
            /** Field */
            field: "annotation" | null;
            /** Locator */
            locator: (components["schemas"]["WebTextOffsetsTargetOut"] | components["schemas"]["EpubTextOffsetsTargetOut"] | components["schemas"]["TranscriptTextOffsetsTargetOut"] | components["schemas"]["PdfPageGeometryTargetOut"] | components["schemas"]["PdfPageTarget"] | components["schemas"]["TextOffsetsTarget"] | components["schemas"]["TimeRangeTarget"]) | null;
            quote: components["schemas"]["ReferenceQuote-Output"] | null;
            /** Resource Ref */
            resource_ref: string;
        };
        /** SavedResourceTarget */
        SavedResourceTarget: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "resource";
            reference: components["schemas"]["SavedReference-Output"];
        };
        /** ScopeFinish */
        ScopeFinish: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "finish";
            /** Revision */
            revision: string;
        };
        /** ScopeHighlightMember */
        ScopeHighlightMember: {
            /** Highlight Ref */
            highlight_ref: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "highlight_member";
            /** Reading Ref */
            reading_ref: string;
        };
        /** ScopeIdentity */
        ScopeIdentity: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "scope";
            /** Scope Ref */
            scope_ref: string;
        };
        /** ScopeIncompleteTable */
        ScopeIncompleteTable: {
            /** End Offset */
            end_offset: number;
            /**
             * Fragment Id
             * Format: uuid
             */
            fragment_id: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "incomplete_table";
            /** Reading Ref */
            reading_ref: string;
            /** Start Offset */
            start_offset: number;
        };
        /** ScopeInputsPage */
        ScopeInputsPage: {
            /** Next Cursor */
            next_cursor: string | null;
            /** Records */
            records: (components["schemas"]["ScopeIdentity"] | components["schemas"]["ScopeWorkspaceMember"] | components["schemas"]["ScopeMediaMember"] | components["schemas"]["ScopeLibraryMember"] | components["schemas"]["ScopeSourceAlias"] | components["schemas"]["ScopeHighlightMember"] | components["schemas"]["ScopeReading"] | components["schemas"]["ScopeInterval"] | components["schemas"]["ScopeIncompleteTable"])[];
            /** Restart */
            restart: boolean;
            /** Revision */
            revision: string;
            /** Revoked Refs */
            revoked_refs: string[];
        };
        /** ScopeInterval */
        ScopeInterval: {
            /** End Cut */
            end_cut: boolean;
            /** End Offset */
            end_offset: number;
            /**
             * Fragment Id
             * Format: uuid
             */
            fragment_id: string;
            /** Fragment Idx */
            fragment_idx: number;
            /** Interval Key */
            interval_key: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "interval";
            /**
             * Purpose
             * @enum {string}
             */
            purpose: "body" | "required_note";
            /** Reading Ref */
            reading_ref: string;
            /** Start Cut */
            start_cut: boolean;
            /** Start Offset */
            start_offset: number;
        };
        /** ScopeLibraryMember */
        ScopeLibraryMember: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "library_member";
            /** Library Ref */
            library_ref: string;
            /** Reading Ref */
            reading_ref: string;
        };
        /** ScopeMediaMember */
        ScopeMediaMember: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "media_member";
            /** Reading Ref */
            reading_ref: string;
            /** Root Ref */
            root_ref: string;
        };
        /** ScopeMetadata */
        ScopeMetadata: {
            /** Cursor */
            cursor: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "metadata";
            /** Revision */
            revision: string | null;
        };
        /** ScopeReading */
        ScopeReading: {
            /** Body Generation */
            body_generation: number | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "reading";
            /** Reading Ref */
            reading_ref: string;
            /** Source Generation */
            source_generation: number | null;
            /** Source Kind */
            source_kind: string;
            /** Source Ref */
            source_ref: string;
        };
        /** ScopeSourceAlias */
        ScopeSourceAlias: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "source_alias";
            /** Reading Ref */
            reading_ref: string;
            /** Source Ref */
            source_ref: string;
        };
        /** ScopeStatus */
        ScopeStatus: {
            /** Active Refs */
            active_refs: string[];
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "status";
            /** Revision */
            revision: string | null;
        };
        /** ScopeTextChunk */
        ScopeTextChunk: {
            /**
             * Fragment Id
             * Format: uuid
             */
            fragment_id: string;
            /** Fragment Idx */
            fragment_idx: number;
            /** Interval Key */
            interval_key: string;
            /** Start Offset */
            start_offset: number;
            /** Text */
            text: string;
        };
        /** ScopeTextPage */
        ScopeTextPage: {
            /** Chunks */
            chunks: components["schemas"]["ScopeTextChunk"][];
            /** Next Cursor */
            next_cursor: string | null;
            /** Reading Ref */
            reading_ref: string;
            /** Restart */
            restart: boolean;
            /** Revision */
            revision: string;
            /** Revoked Refs */
            revoked_refs: string[];
        };
        /** ScopeTextRequest */
        ScopeTextRequest: {
            /** Cursor */
            cursor: string | null;
            /** Reading Ref */
            reading_ref: string;
            /** Revision */
            revision: string;
        };
        /** ScopeWorkspaceMember */
        ScopeWorkspaceMember: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "workspace_member";
            /** Reading Ref */
            reading_ref: string;
        };
        /** SearchMatchOut */
        SearchMatchOut: {
            excerpt: components["schemas"]["ExcerptOut"];
            /** Ranges */
            ranges: components["schemas"]["SearchMatchRangeOut"][];
        };
        /** SearchMatchRangeOut */
        SearchMatchRangeOut: {
            /** End */
            end: number;
            /** Start */
            start: number;
        };
        /** SearchOccurrenceOut */
        SearchOccurrenceOut: {
            item: components["schemas"]["ResourceItemOut"];
            match: components["schemas"]["SearchMatchOut"] | null;
            /**
             * Match Method
             * @enum {string}
             */
            match_method: "lexical" | "semantic";
            /** Matched Field */
            matched_field: ("quote" | "annotation") | null;
        };
        /** SearchPageInfo */
        SearchPageInfo: {
            /**
             * Has More
             * @default false
             */
            has_more: boolean;
            /** Next Cursor */
            next_cursor: string | null;
        };
        /** SearchPassagesResponse */
        SearchPassagesResponse: {
            page: components["schemas"]["SearchPageInfo"];
            /**
             * Phase
             * @enum {string}
             */
            phase: "lexical" | "hybrid";
            /** Results */
            results: components["schemas"]["SearchOccurrenceOut"][];
            /**
             * Semantic Status
             * @enum {string}
             */
            semantic_status: "not_requested" | "used";
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            view: "passages";
        };
        /** SearchPreviewResponse */
        SearchPreviewResponse: {
            /** Passages */
            passages: components["schemas"]["SearchOccurrenceOut"][];
            /**
             * Phase
             * @enum {string}
             */
            phase: "direct" | "lexical" | "hybrid";
            /** Resources */
            resources: components["schemas"]["SearchResourceOut"][];
            /** Saved */
            saved: components["schemas"]["SearchResourceOut"][];
            /**
             * Semantic Status
             * @enum {string}
             */
            semantic_status: "not_requested" | "used";
        };
        /** SearchRepairAdmission */
        SearchRepairAdmission: {
            /**
             * Job Id
             * Format: uuid
             */
            job_id: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "SearchRepair";
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            /** Revision */
            revision: number;
        };
        /**
         * SearchRepairRequest
         * @description Requeue the exact dead reindex job of one content-index revision.
         */
        SearchRepairRequest: {
            /**
             * Expected Job Id
             * Format: uuid
             */
            expected_job_id: string;
            /** Expected Revision */
            expected_revision: number;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Search";
        };
        /** SearchRequest */
        SearchRequest: {
            /** Authors */
            authors?: string[] | null;
            /** Cursor */
            cursor?: string | null;
            /** Formats */
            formats?: ("article" | "pdf" | "epub" | "video" | "episode" | "podcast")[] | null;
            /** Kinds */
            kinds?: ("documents" | "notes" | "highlights" | "messages" | "people" | "libraries" | "readings" | "saved_passages")[] | null;
            /**
             * Limit
             * @default 8
             */
            limit: number;
            /**
             * Phase
             * @default lexical
             * @enum {string}
             */
            phase: "lexical" | "hybrid";
            /** Query */
            query: string;
            /** Roles */
            roles?: ("author" | "editor" | "translator" | "host" | "guest" | "narrator" | "creator" | "producer" | "publisher" | "channel" | "organization" | "unknown")[] | null;
            /** Scope */
            scope?: string | null;
            /**
             * View
             * @default resources
             * @enum {string}
             */
            view: "resources" | "passages";
        };
        /** SearchResourceOut */
        SearchResourceOut: {
            item: components["schemas"]["ResourceItemOut"];
            match: components["schemas"]["SearchMatchOut"] | null;
            /** Match Method */
            match_method: ("lexical" | "semantic") | null;
            /** Matched Field */
            matched_field: ("quote" | "annotation") | null;
            matching_passage: components["schemas"]["SearchOccurrenceOut"] | null;
            /** Name Match */
            name_match: ("exact" | "prefix" | "substring") | null;
            /**
             * Section
             * @enum {string}
             */
            section: "primary" | "saved" | "inside";
        };
        /** SearchResourcesResponse */
        SearchResourcesResponse: {
            page: components["schemas"]["SearchPageInfo"];
            /**
             * Phase
             * @enum {string}
             */
            phase: "lexical" | "hybrid";
            /** Results */
            results: components["schemas"]["SearchResourceOut"][];
            /**
             * Semantic Status
             * @enum {string}
             */
            semantic_status: "not_requested" | "used";
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            view: "resources";
        };
        /** SectionPreparationAdmission */
        SectionPreparationAdmission: {
            /**
             * Job Id
             * Format: uuid
             */
            job_id: string;
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
        };
        /** SectionPreparationOut */
        SectionPreparationOut: {
            /**
             * Classification
             * @enum {string}
             */
            classification: "Active" | "NeedsAttention" | "Complete";
            /** Failure Code */
            failure_code: string | null;
            /**
             * Job Id
             * Format: uuid
             */
            job_id: string;
            /** Next Retry At */
            next_retry_at: string | null;
            /** Status */
            status: ("Queued" | "Processing") | null;
            /** Waiting Reason */
            waiting_reason: ("Queue" | "Capacity" | "RetryBackoff" | "AwaitingUploadConfirmation") | null;
        };
        /** SectionSelection */
        SectionSelection: {
            /** Navigation Key */
            navigation_key: string;
            /** Section Ids */
            section_ids: string[];
            /** Source Generation */
            source_generation: number;
        };
        /** SelectChatPermission */
        SelectChatPermission: {
            /** Option Id */
            option_id: string;
        };
        /** Selectable */
        Selectable: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Selectable";
        };
        /** SelectionAttachmentIn */
        SelectionAttachmentIn: {
            capture: components["schemas"]["SelectionCapture-Input"];
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Selection";
            /** Reading Ref */
            reading_ref: string;
            /** Source Ref */
            source_ref: string;
        };
        /** SelectionCapture */
        "SelectionCapture-Input": {
            excerpt: components["schemas"]["FrozenExcerpt-Input"];
            /** Locator */
            locator: components["schemas"]["XCaptureOffsetsLocator"] | components["schemas"]["WebTextOffsetsLocator"] | components["schemas"]["EpubFragmentOffsetsLocator"] | components["schemas"]["NoteBlockOffsetsLocator"] | components["schemas"]["HighlightAnnotationOffsetsLocator"] | components["schemas"]["PdfPageGeometryLocator"] | components["schemas"]["PdfPageLocator"] | components["schemas"]["TranscriptTimeRangeLocator"] | components["schemas"]["PlaybackTimeRangeLocator"] | components["schemas"]["MessageOffsetsLocator"] | components["schemas"]["ExternalUrlLocator"];
            /** Passage Ref */
            passage_ref: string | null;
            /** Prefix */
            prefix: string | null;
            /** Publication */
            publication: (components["schemas"]["ReaderPublication"] | components["schemas"]["NotePublication"] | components["schemas"]["XCapturePublication"]) | null;
            /** Quote Exact */
            quote_exact: string;
            /** Suffix */
            suffix: string | null;
        };
        /** SelectionCapture */
        "SelectionCapture-Output": {
            excerpt: components["schemas"]["FrozenExcerpt-Output"];
            /** Locator */
            locator: components["schemas"]["XCaptureOffsetsLocator"] | components["schemas"]["WebTextOffsetsLocator"] | components["schemas"]["EpubFragmentOffsetsLocator"] | components["schemas"]["NoteBlockOffsetsLocator"] | components["schemas"]["HighlightAnnotationOffsetsLocator"] | components["schemas"]["PdfPageGeometryLocator"] | components["schemas"]["PdfPageLocator"] | components["schemas"]["TranscriptTimeRangeLocator"] | components["schemas"]["PlaybackTimeRangeLocator"] | components["schemas"]["MessageOffsetsLocator"] | components["schemas"]["ExternalUrlLocator"];
            /** Passage Ref */
            passage_ref: string | null;
            /** Prefix */
            prefix: string | null;
            /** Publication */
            publication: (components["schemas"]["ReaderPublication"] | components["schemas"]["NotePublication"] | components["schemas"]["XCapturePublication"]) | null;
            /** Quote Exact */
            quote_exact: string;
            /** Suffix */
            suffix: string | null;
        };
        /** SelectionPresentation */
        SelectionPresentation: {
            /** Billing */
            billing: components["schemas"]["SubscriptionBilling"] | components["schemas"]["MeteredApiBilling"];
            /** Model Label */
            model_label: string;
            privacy: components["schemas"]["PrivacyDisclosure"];
            processor_chain: components["schemas"]["ProcessorChain"];
            /** Reasoning Label */
            reasoning_label: string;
            /** Route Label */
            route_label: string;
        };
        /**
         * SetMemberRoleRequest
         * @description `expected_role` is the role the client last read (the expected version).
         */
        SetMemberRoleRequest: {
            /**
             * Expected Role
             * @enum {string}
             */
            expected_role: "admin" | "member";
            /**
             * Role
             * @enum {string}
             */
            role: "admin" | "member";
        };
        SettingsVersion: string;
        /** ShareMembersOut */
        ShareMembersOut: {
            /** Can Manage */
            can_manage: boolean;
        };
        /** ShareUserOut */
        ShareUserOut: {
            /** Display Name */
            display_name: string | null;
            /** Email */
            email: string | null;
            /**
             * User Id
             * Format: uuid
             */
            user_id: string;
        };
        /** SignedPut */
        SignedPut: {
            /**
             * Expires At
             * Format: date-time
             */
            expires_at: string;
            /** Generation */
            generation: number;
            /** Headers */
            headers: {
                [key: string]: string;
            };
            /** Url */
            url: string;
        };
        /** SimpleAction */
        SimpleAction: {
            /** Blocked */
            blocked: ("PermissionDenied" | "Locked" | "Processing" | "TemporarilyUnavailable" | "FeedSubscription") | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "AddEpisodeToAll" | "AddToQueue" | "AddUnfinishedToLectern" | "Chat" | "DeleteHighlight" | "DeleteLibrary" | "DeletePage" | "DownloadOriginal" | "EditHighlight" | "EditHighlightAnnotation" | "EditHighlightBounds" | "EditNoteBody" | "EditPageTitle" | "FeedLibraries" | "LeaveLibrary" | "LibraryPlacement" | "LibrarySettings" | "MarkCollectionFinished" | "MarkCollectionUnread" | "Metadata" | "Open" | "OpenInNewPane" | "PlayNext" | "PodcastSettings" | "RefreshFeed" | "RemoveFeedEntry" | "RemoveFeedItems" | "RemoveMedia" | "ResetProgress" | "Share" | "SubscribeFeed" | "TranscribePodcastEpisodes" | "UnsubscribeFeed";
        };
        /** SittingOut */
        SittingOut: {
            /** Active Ms */
            active_ms: number;
            /**
             * Day
             * Format: date
             */
            day: string;
            /** Device Id */
            device_id: string;
            /**
             * Ended At
             * Format: date-time
             */
            ended_at: string;
            /** Exclusion Id */
            exclusion_id: string | null;
            /** From Place */
            from_place: number | null;
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            /**
             * Modality
             * @enum {string}
             */
            modality: "Reading" | "Listening" | "Viewing";
            /**
             * Started At
             * Format: date-time
             */
            started_at: string;
            /** Title */
            title: string;
            /** To Place */
            to_place: number | null;
        };
        /** SittingRecordOut */
        SittingRecordOut: {
            /** Active Ms */
            active_ms: number;
            media: components["schemas"]["MediaSummaryOut"];
            /**
             * Started At
             * Format: date-time
             */
            started_at: string;
        };
        /** SlipOut */
        SlipOut: {
            /** Days */
            days: components["schemas"]["DayOut"][];
            /** Days Read */
            days_read: number;
            /** Weeks Entire */
            weeks_entire: number;
            /** Weeks Running */
            weeks_running: number;
        };
        /** SnapshotCounts */
        SnapshotCounts: {
            /** Card Reviews */
            card_reviews: number;
            /** Cards */
            cards: number;
            /** Habit Checks */
            habit_checks: number;
            /** Habits */
            habits: number;
            /** Links */
            links: number;
            /** Passages */
            passages: number;
            /** Resources */
            resources: number;
            /** Source Stubs */
            source_stubs: number;
            /** Todos */
            todos: number;
            /** Work Selections */
            work_selections: number;
        };
        /** SnapshotFooter */
        SnapshotFooter: {
            counts: components["schemas"]["SnapshotCounts"];
            /**
             * Format Revision
             * @constant
             */
            format_revision: 10;
            /** Head Cursor */
            head_cursor: string;
            /** Lamport */
            lamport: string;
            /**
             * Type
             * @constant
             */
            type: "footer";
        };
        /** SnapshotHeader */
        SnapshotHeader: {
            /**
             * Format Revision
             * @constant
             */
            format_revision: 10;
            /** Head Cursor */
            head_cursor: string;
            /** Lamport */
            lamport: string;
            /**
             * Type
             * @constant
             */
            type: "header";
        };
        /** SnapshotLink */
        SnapshotLink: {
            state: components["schemas"]["LinkState-Output"];
            /**
             * Type
             * @constant
             */
            type: "link";
        };
        /** SnapshotPassage */
        SnapshotPassage: {
            state: components["schemas"]["PassageState-Output"];
            /**
             * Type
             * @constant
             */
            type: "passage";
        };
        /** SnapshotResource */
        SnapshotResource: {
            /** Card Reviews */
            card_reviews: components["schemas"]["CardReview-Output"][];
            /** Cards */
            cards: components["schemas"]["CardRow-Output"][];
            /** Habit Checks */
            habit_checks: components["schemas"]["HabitCheck-Output"][];
            /** Habits */
            habits: components["schemas"]["HabitRow"][];
            /** State */
            state: components["schemas"]["NoteState"] | components["schemas"]["PageState"] | components["schemas"]["HighlightState"];
            /** Todos */
            todos: components["schemas"]["TodoRow-Output"][];
            /**
             * Type
             * @constant
             */
            type: "resource";
            /** Work Selections */
            work_selections: components["schemas"]["WorkSelection-Output"][];
        };
        /** SnapshotSourceStub */
        SnapshotSourceStub: {
            state: components["schemas"]["SourceStub-Output"];
            /**
             * Type
             * @constant
             */
            type: "source_stub";
        };
        /** SourceAccepted */
        SourceAccepted: {
            /** Attempt No */
            attempt_no: number;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "SourceAccepted";
            /**
             * Source Attempt Id
             * Format: uuid
             */
            source_attempt_id: string;
        };
        /**
         * SourceAdmission
         * @description A retry's or refresh's attempt and its job (none for a successor born settled).
         */
        SourceAdmission: {
            /** Job Id */
            job_id: string | null;
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            /**
             * Source Attempt Id
             * Format: uuid
             */
            source_attempt_id: string;
        };
        /**
         * SourceAttemptOut
         * @description The current destination of an acceptance and whether that identity is settled.
         *
         *     Processing outcomes belong to Imports. Settlement follows the current
         *     destination's latest source attempt, including after supersession.
         */
        SourceAttemptOut: {
            /** Import Ref */
            import_ref: string;
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            /** Settled */
            settled: boolean;
            /**
             * Source Attempt Id
             * Format: uuid
             */
            source_attempt_id: string;
        };
        /** SourceAttributionOut */
        SourceAttributionOut: {
            activation: components["schemas"]["ResourceActivationOut"] | null;
            /** Attribution Text */
            attribution_text: string | null;
            /** Contributors */
            contributors: components["schemas"]["ContributorCreditOut"][] | null;
            /** Location Label */
            location_label: string | null;
            media_kind: components["schemas"]["MediaKind"] | null;
            /** Ref */
            ref: string | null;
            /** Title */
            title: string | null;
        };
        /** SourceBinding */
        SourceBinding: {
            target: components["schemas"]["SourceTarget"] | null;
            /** X Article Id */
            x_article_id: string | null;
        };
        /** SourceCapture */
        SourceCapture: {
            /** Kind */
            kind: string;
            /** Label */
            label: string;
            /** Publication */
            publication: (components["schemas"]["ReaderPublication"] | components["schemas"]["NotePublication"] | components["schemas"]["XCapturePublication"]) | null;
        };
        /** SourceContentsCapabilities */
        SourceContentsCapabilities: {
            create: components["schemas"]["PartAction"];
            discover: components["schemas"]["PartAction"];
        };
        /** SourceContentsOut */
        SourceContentsOut: {
            /** Candidates */
            candidates: components["schemas"]["CandidateSummary"][];
            capabilities: components["schemas"]["SourceContentsCapabilities"];
            navigation: components["schemas"]["MediaNavigationOut"] | null;
            /** Navigation Key */
            navigation_key: string | null;
            operation: components["schemas"]["PartOperation"] | null;
            preparation: components["schemas"]["SectionPreparationOut"] | null;
            /** Section Choices */
            section_choices: components["schemas"]["PartSectionChoice"][];
            /** Set Revision */
            set_revision: number;
            /** Works */
            works: (components["schemas"]["ContentsPart"] | components["schemas"]["ContentsRemovedPart"])[];
        };
        /** SourceCountedProgress */
        SourceCountedProgress: {
            /** Completed */
            completed: number;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Counted";
            /**
             * Stage
             * @default Extract
             * @constant
             */
            stage: "Extract";
            /** Total */
            total: number;
            /**
             * Unit
             * @enum {string}
             */
            unit: "Page" | "Chapter";
            /**
             * Updated At
             * Format: date-time
             */
            updated_at: string;
        };
        /** SourceExecutionStarted */
        SourceExecutionStarted: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "SourceExecutionStarted";
            /**
             * Source Attempt Id
             * Format: uuid
             */
            source_attempt_id: string;
        };
        /** SourceFailed */
        SourceFailed: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "SourceFailed";
            /**
             * Origin
             * @enum {string}
             */
            origin: "Execution" | "Domain";
            progress: components["schemas"]["SourceFailureProgress"] | null;
            /**
             * Source Attempt Id
             * Format: uuid
             */
            source_attempt_id: string;
            /** Terminal */
            terminal: boolean;
        };
        /** SourceFailureProgress */
        SourceFailureProgress: {
            /** Completed */
            completed: number;
            /** Total */
            total: number | null;
            /** Unit */
            unit: string | null;
        };
        /**
         * SourceHistoryBaseline
         * @description Written once by the 2026-09-08 cut (0225): the outcome an earlier attempt had then.
         */
        SourceHistoryBaseline: {
            /** Attempt No */
            attempt_no: number;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "SourceHistoryBaseline";
            /**
             * Outcome
             * @enum {string}
             */
            outcome: "Succeeded" | "Failed" | "InFlight";
            /** Outcome Code */
            outcome_code: ("E_SOURCE_INTEGRITY" | "E_INVALID_FILE_TYPE" | "E_FILE_TOO_LARGE" | "E_CAPTURE_TOO_LARGE") | ("E_ARCHIVE_UNSAFE" | "E_CAPTURE_TOO_LARGE" | "E_EMBEDDING_PROVIDER_UNAVAILABLE" | "E_EMBEDDING_NOT_CONFIGURED" | "E_FORBIDDEN" | "E_FEED_PRIVATE_SOURCE" | "E_INGEST_FAILED" | "E_INGEST_TIMEOUT" | "E_INTERNAL" | "E_INVALID_CONTENT_TYPE" | "E_INVALID_KIND" | "E_INVALID_REQUEST" | "E_MEDIA_NOT_FOUND" | "E_MEDIA_NOT_READY" | "E_OWNER_REQUIRED" | "E_PART_SOURCE_PINNED" | "E_PDF_PASSWORD_REQUIRED" | "E_PDF_TEXT_UNAVAILABLE" | "E_PODCAST_PROVIDER_UNAVAILABLE" | "E_REPAIR_NOT_ALLOWED" | "E_RESOURCE_CONFLICT" | "E_RESOURCE_LIMIT" | "E_RETRY_INVALID_STATE" | "E_RETRY_NOT_ALLOWED" | "E_SANITIZATION_FAILED" | "E_SELECTION_CHANGED" | "E_SIGN_UPLOAD_FAILED" | "E_SOURCE_ACCESS_DENIED" | "E_SOURCE_FETCH_FAILED" | "E_SOURCE_GONE" | "E_SOURCE_NOT_READABLE" | "E_SOURCE_POSITION_UNMAPPABLE" | "E_SOURCE_TOO_LARGE" | "E_SSRF_BLOCKED" | "E_STORAGE_ERROR" | "E_STORAGE_MISSING" | "E_TRANSCRIPTION_FAILED" | "E_TRANSCRIPTION_TIMEOUT" | "E_TRANSCRIPT_UNAVAILABLE" | "E_UPLOAD_CAPABILITY_EXPIRED" | "E_WORKER_HANDLER_FAILED" | "E_WORKER_INTERRUPTED" | "E_X_POST_UNAVAILABLE" | "E_X_ARTICLE_BODY_UNAVAILABLE" | "E_X_ARTICLE_IDENTITY_CHANGED" | "E_X_IDENTITY_CONFLICT" | "E_X_SOURCE_CONFLICT" | "E_X_PROVIDER_AUTH_REJECTED" | "E_X_PROVIDER_CREDITS_DEPLETED" | "E_X_PROVIDER_RATE_LIMITED" | "E_X_PROVIDER_TIMEOUT" | "E_X_PROVIDER_UNAVAILABLE") | null;
            /**
             * Source Attempt Id
             * Format: uuid
             */
            source_attempt_id: string;
        };
        /**
         * SourceRecoveryAccepted
         * @description A recovery admitted for this attempt; its successor is the next attempt in the chain.
         *     Repairs written by operators (reprocess, corrected source type) keep their own kind.
         */
        SourceRecoveryAccepted: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "SourceRecoveryAccepted";
            /**
             * Recovery
             * @enum {string}
             */
            recovery: "RetrySource" | "RepairSource" | "ReprocessSource" | "CorrectSourceType";
            /**
             * Source Attempt Id
             * Format: uuid
             */
            source_attempt_id: string;
        };
        /** SourceRepairAdmission */
        SourceRepairAdmission: {
            /**
             * Job Id
             * Format: uuid
             */
            job_id: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "SourceRepair";
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            /**
             * Source Attempt Id
             * Format: uuid
             */
            source_attempt_id: string;
        };
        /**
         * SourceRepairRequest
         * @description Requeue the exact dead job of one nonterminal source attempt.
         */
        SourceRepairRequest: {
            /**
             * Expected Attempt Id
             * Format: uuid
             */
            expected_attempt_id: string;
            /**
             * Expected Job Id
             * Format: uuid
             */
            expected_job_id: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Source";
        };
        /** SourceRetryScheduled */
        SourceRetryScheduled: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "SourceRetryScheduled";
            /**
             * Source Attempt Id
             * Format: uuid
             */
            source_attempt_id: string;
        };
        /** SourceStageChanged */
        SourceStageChanged: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "SourceStageChanged";
            /**
             * Source Attempt Id
             * Format: uuid
             */
            source_attempt_id: string;
        };
        /** SourceStageProgress */
        SourceStageProgress: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Stage";
            /**
             * Stage
             * @enum {string}
             */
            stage: "Validate" | "Extract" | "Finalize";
            /**
             * Updated At
             * Format: date-time
             */
            updated_at: string;
        };
        /** SourceStub */
        "SourceStub-Input": {
            capture: components["schemas"]["Register_SourceCapture_-Input"];
            /** Source Ref */
            source_ref: string;
        };
        /** SourceStub */
        "SourceStub-Output": {
            capture: components["schemas"]["Register_SourceCapture_-Output"];
            /** Source Ref */
            source_ref: string;
        };
        /** SourceSucceeded */
        SourceSucceeded: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "SourceSucceeded";
            /**
             * Source Attempt Id
             * Format: uuid
             */
            source_attempt_id: string;
        };
        /** SourceTarget */
        SourceTarget: {
            /** Expected Source Attempt Id */
            expected_source_attempt_id: string | null;
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
        };
        /** SourceTargetOut */
        SourceTargetOut: {
            /** Location */
            location: components["schemas"]["WholeSourceLocationOut"] | components["schemas"]["LocatedSourceLocationOut"] | components["schemas"]["LiveSourceLocationOut"] | components["schemas"]["PointSourceLocationOut"] | components["schemas"]["UnavailableSourceLocationOut"] | components["schemas"]["XPostSourceLocationOut"];
            source_activation: components["schemas"]["ResourceActivationOut"] | null;
        };
        /** StackWorkOut */
        StackWorkOut: {
            /** Active Ms */
            active_ms: number;
            /**
             * Finished On
             * Format: date
             */
            finished_on: string;
            media: components["schemas"]["MediaSummaryOut"];
            /** Thickness Mm */
            thickness_mm: number;
            /** Words */
            words: number | null;
        };
        /** StackYearOut */
        StackYearOut: {
            /** Height Mm */
            height_mm: number;
            /** Works */
            works: components["schemas"]["StackWorkOut"][];
            /** Year */
            year: number;
        };
        /** Stamp */
        Stamp: {
            /** Lamport */
            lamport: string;
            /**
             * Replica Id
             * Format: uuid
             */
            replica_id: string;
        };
        /** StarOut */
        StarOut: {
            /** Kind */
            kind: string;
            /** Magnitude */
            magnitude: number;
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            /** Title */
            title: string;
            /** X */
            x: number | null;
            /** Y */
            y: number | null;
        };
        /** StateItem */
        StateItem: {
            expected_override_revision: components["schemas"]["_Revision"] | null;
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
        };
        /** SubscriptionBilling */
        SubscriptionBilling: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Subscription";
            /**
             * Label
             * @default Codex subscription
             * @enum {string}
             */
            label: "Codex subscription" | "Antigravity subscription";
        };
        /** SuggestionItemOut */
        SuggestionItemOut: {
            /** Rationale */
            rationale: string | null;
            /** Target */
            target: components["schemas"]["MediaSuggestionTargetOut"] | components["schemas"]["FeedSuggestionTargetOut"];
        };
        /** SuggestionPublicationMetaOut */
        SuggestionPublicationMetaOut: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
        };
        /** SuggestionPublicationOut */
        SuggestionPublicationOut: {
            edition: components["schemas"]["DailyEditionOut"] | null;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Items */
            items: components["schemas"]["SuggestionItemOut"][];
        };
        /** SuggestionRefreshAtOut */
        SuggestionRefreshAtOut: {
            /**
             * At
             * Format: date-time
             */
            at: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "At";
        };
        /** SuggestionRefreshNowOut */
        SuggestionRefreshNowOut: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Now";
        };
        /** SuggestionRefreshStoppedOut */
        SuggestionRefreshStoppedOut: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Stopped";
        };
        /** SuggestionStateOut */
        SuggestionStateOut: {
            /** Automatic Refresh */
            automatic_refresh: components["schemas"]["SuggestionRefreshNowOut"] | components["schemas"]["SuggestionRefreshAtOut"] | components["schemas"]["SuggestionRefreshStoppedOut"];
            /**
             * Capability
             * @enum {string}
             */
            capability: "Available" | "LecternFull" | "NotApplicable";
            /** Input Revision */
            input_revision: number;
            latest: components["schemas"]["SuggestionPublicationMetaOut"] | null;
            work: components["schemas"]["DurableExecutionPhase"] | null;
        };
        /** SuggestionTargetOut */
        SuggestionTargetOut: {
            /** Target */
            target: components["schemas"]["MediaSuggestionTargetOut"] | components["schemas"]["FeedSuggestionTargetOut"];
        };
        /** SuggestionViewIn */
        SuggestionViewIn: {
            /** Refs */
            refs: string[];
        };
        /** SuggestionViewOut */
        SuggestionViewOut: {
            /** Items */
            items: components["schemas"]["SuggestionTargetOut"][];
            /**
             * Observed At
             * Format: date-time
             */
            observed_at: string;
            state: components["schemas"]["SuggestionStateOut"];
        };
        /** SuggestionsOut */
        SuggestionsOut: {
            /**
             * Observed At
             * Format: date-time
             */
            observed_at: string;
            publication: components["schemas"]["SuggestionPublicationOut"] | null;
            state: components["schemas"]["SuggestionStateOut"];
        };
        /** TargetPageComplete */
        TargetPageComplete: {
            /**
             * Kind
             * @default complete
             * @constant
             */
            kind: "complete";
            /** Next Cursor */
            next_cursor: string | null;
        };
        /** TargetPageFailure */
        TargetPageFailure: {
            code: components["schemas"]["ApiErrorCode"];
            /** Item Local */
            item_local: boolean;
            /**
             * Kind
             * @default failure
             * @constant
             */
            kind: "failure";
            /** Message */
            message: string;
            /** Status */
            status: number;
        };
        /** TemporarilyUnavailable */
        TemporarilyUnavailable: {
            /** Action */
            action: string;
            /**
             * Code
             * @enum {string}
             */
            code: "codex_host_unavailable" | "required_tool_unavailable";
            /** Explanation */
            explanation: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "TemporarilyUnavailable";
            /**
             * Last Checked
             * Format: date-time
             */
            last_checked: string;
        };
        /** TerminalEnd */
        TerminalEnd: {
            /**
             * Ended Entry Id
             * Format: uuid
             */
            ended_entry_id: string;
            /** Expected Override Revision */
            expected_override_revision: number | null;
            terminal_listening: components["schemas"]["ListeningIn"];
        };
        /** TextOffsetsTarget */
        TextOffsetsTarget: {
            /** End Offset */
            end_offset: number;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "TextOffsets";
            /** Start Offset */
            start_offset: number;
        };
        /** _TextQuoteGrammar */
        TextQuoteSelector: {
            /** Exact */
            exact: string;
            /** Prefix */
            prefix?: string | null;
            /** Suffix */
            suffix?: string | null;
        } & {
            [key: string]: unknown;
        };
        /** TimeRangeTarget */
        TimeRangeTarget: {
            /** End Ms */
            end_ms: number;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "TimeRange";
            /** Start Ms */
            start_ms: number;
        };
        /** TimelineOut */
        TimelineOut: {
            /** Items */
            items: components["schemas"]["ChatRunResponse"][];
            /** Order */
            order: components["schemas"]["TimelineTurnOut"][];
        };
        /** TimelineTurnOut */
        TimelineTurnOut: {
            /**
             * Assistant Message Id
             * Format: uuid
             */
            assistant_message_id: string;
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /**
             * Run Id
             * Format: uuid
             */
            run_id: string;
            /**
             * User Message Id
             * Format: uuid
             */
            user_message_id: string;
            user_seq: components["schemas"]["OrderRevision"];
        };
        /** TodoLifecycle */
        TodoLifecycle: {
            /** Completed On */
            completed_on: string | null;
            /**
             * State
             * @enum {string}
             */
            state: "backlog" | "next_up" | "doing_now" | "blocked" | "done" | "cancelled";
        };
        /** TodoRow */
        "TodoRow-Input": {
            due_date: components["schemas"]["Register_Union_Annotated_str__AfterValidator___NoneType__"] | null;
            lifecycle: components["schemas"]["Register_TodoLifecycle_"] | null;
            /** Ref */
            ref: string;
        };
        /** TodoRow */
        "TodoRow-Output": {
            due_date: components["schemas"]["Register_Union_Annotated_str__AfterValidator___NoneType__"] | null;
            lifecycle: components["schemas"]["Register_TodoLifecycle_"] | null;
            /** Ref */
            ref: string;
        };
        /**
         * TooManyNotes
         * @description A web article whose notes exceed the apparatus budget: they stay inline body text.
         */
        TooManyNotes: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "TooManyNotes";
        };
        /** ToolActivityOut */
        ToolActivityOut: {
            /** Detail */
            detail: string | null;
            /** Outcome */
            outcome: string | null;
            /** Subject */
            subject: string | null;
            /** Target */
            target: (components["schemas"]["ResourceActivityTargetOut"] | components["schemas"]["ExternalActivityTargetOut"]) | null;
            /** Verb */
            verb: string;
        };
        /**
         * ToolEffect
         * @enum {string}
         */
        ToolEffect: "Pure" | "Read" | "Write";
        /** TranscriptAction */
        TranscriptAction: {
            /** Blocked */
            blocked: ("PermissionDenied" | "Locked" | "Processing" | "TemporarilyUnavailable" | "FeedSubscription") | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Transcript";
            /**
             * State
             * @enum {string}
             */
            state: "not_requested" | "queued" | "running" | "ready" | "partial" | "unavailable" | "failed_provider";
        };
        /**
         * TranscriptCoverage
         * @description Coverage quality for transcript artifacts.
         * @enum {string}
         */
        TranscriptCoverage: "none" | "partial" | "full";
        /** TranscriptNavigationOut */
        TranscriptNavigationOut: {
            /** Chapters */
            chapters: components["schemas"]["TranscriptReaderChapterOut"][];
            /** Key */
            key: string;
        };
        /** TranscriptReaderChapterOut */
        TranscriptReaderChapterOut: {
            at: components["schemas"]["ReaderPointOut"] | null;
            /** End Ms */
            end_ms: number | null;
            /** Id */
            id: string;
            /** Label */
            label: string;
            search_extent: components["schemas"]["TranscriptReaderSearchExtentOut"] | null;
            /** Start Ms */
            start_ms: number;
        };
        /** TranscriptReaderResumeState */
        TranscriptReaderResumeState: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "transcript";
            locations: components["schemas"]["ReaderTextLocations"];
            target: components["schemas"]["ReaderFragmentTarget"];
            text: components["schemas"]["ReaderQuoteContext"];
        };
        /** TranscriptReaderSearchExtentOut */
        TranscriptReaderSearchExtentOut: {
            end: components["schemas"]["ReaderPointOut"];
            start: components["schemas"]["ReaderPointOut"];
        };
        /** TranscriptRequestOut */
        TranscriptRequestOut: {
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            /**
             * Processing Status
             * @enum {string}
             */
            processing_status: "pending" | "extracting" | "ready_for_reading" | "failed" | "suspended";
            /** Request Enqueued */
            request_enqueued: boolean;
            /**
             * Request Reason
             * @enum {string}
             */
            request_reason: "episode_open" | "search" | "highlight" | "quote" | "background_warming" | "operator_requeue";
            /**
             * Transcript Coverage
             * @enum {string}
             */
            transcript_coverage: "none" | "partial" | "full";
            /**
             * Transcript State
             * @enum {string}
             */
            transcript_state: "not_requested" | "queued" | "running" | "ready" | "partial" | "unavailable" | "failed_provider";
        };
        /** TranscriptRequestRequest */
        TranscriptRequestRequest: {
            /**
             * Reason
             * @default episode_open
             * @enum {string}
             */
            reason: "episode_open" | "search" | "highlight" | "quote" | "background_warming" | "operator_requeue";
        };
        /**
         * TranscriptState
         * @description Lifecycle state for transcript availability.
         * @enum {string}
         */
        TranscriptState: "not_requested" | "queued" | "running" | "ready" | "partial" | "unavailable" | "failed_provider";
        /** TranscriptTextOffsetsTargetOut */
        TranscriptTextOffsetsTargetOut: {
            /** End Offset */
            end_offset: number;
            /**
             * Fragment Id
             * Format: uuid
             */
            fragment_id: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "TranscriptTextOffsets";
            /** Start Offset */
            start_offset: number;
            time_range: components["schemas"]["ReaderTimeRange"] | null;
        };
        /** TranscriptTimeRangeLocator */
        TranscriptTimeRangeLocator: {
            /** Media Id */
            media_id: string;
            /** T End Ms */
            t_end_ms: number;
            /** T Start Ms */
            t_start_ms: number;
            text_quote_selector?: components["schemas"]["TextQuoteSelector"] | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "transcript_time_range";
        };
        /** TransferOwnershipRequest */
        TransferOwnershipRequest: {
            /**
             * User Id
             * Format: uuid
             */
            user_id: string;
        };
        /** TrustRetrievalOut */
        TrustRetrievalOut: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            item: components["schemas"]["ResourceItemOut"] | null;
            /** Location Available */
            location_available: boolean;
            /** Target */
            target: components["schemas"]["ResourceRetrievalTarget"] | components["schemas"]["UrlRetrievalTarget"];
        };
        /** TrustRunOut */
        TrustRunOut: {
            execution: components["schemas"]["ChatRunExecutionOut"] | null;
            failure: components["schemas"]["ChatFailureOut"] | null;
            publication_warning: components["schemas"]["ChatPublicationWarning"] | null;
            /**
             * Run Id
             * Format: uuid
             */
            run_id: string;
            run_selection: components["schemas"]["RunSelectionOut"];
            /**
             * Status
             * @enum {string}
             */
            status: "queued" | "running" | "complete" | "error" | "cancelled";
            /** Support Id */
            support_id: string | null;
        };
        /** TrustToolCallOut */
        TrustToolCallOut: {
            activity: components["schemas"]["ToolActivityOut"];
            /** Canonical Tool Id */
            canonical_tool_id: string;
            /** Created Refs */
            created_refs: components["schemas"]["CreatedRefOut"][];
            effect: components["schemas"]["ToolEffect"];
            /**
             * Error Type
             * @enum {unknown}
             */
            error_type: "BudgetExceeded" | "Conflict" | "DeadlineExceeded" | "InvalidCursor" | "InvalidInput" | "InvalidUpstreamResponse" | "InvalidUrl" | "MemoryFailure" | "QuoteAmbiguous" | "QuoteNotFound" | "RateLimited" | "ResourceUnavailable" | "StaleCursor" | "TargetAmbiguous" | "TooLarge" | "ToolUnavailable" | "Uninspectable" | "Unreadable" | "UnsafeDestination" | "UnsupportedContent" | "UpstreamUnavailable" | "WriteCapReached" | null;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Machine Authorships */
            machine_authorships: components["schemas"]["MachineAuthorshipOut"][];
            /**
             * Result Kind
             * @enum {string}
             */
            result_kind: "mutation" | "navigation" | "retrieval";
            /** Retrievals */
            retrievals: components["schemas"]["TrustRetrievalOut"][];
            /** Reverted At */
            reverted_at: string | null;
            /**
             * Status
             * @enum {string}
             */
            status: "running" | "complete" | "error" | "cancelled";
            /** Tool Call Index */
            tool_call_index: number;
            /** Undo Allowed */
            undo_allowed: boolean;
        };
        /**
         * TurnAction
         * @description A librarian turn's verb, offered on either message of its pair.
         */
        TurnAction: {
            /** Blocked */
            blocked: ("PermissionDenied" | "Locked" | "Processing" | "TemporarilyUnavailable" | "FeedSubscription") | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "DeleteTurn" | "RetryTurn";
            /**
             * Run Id
             * Format: uuid
             */
            run_id: string;
        };
        /** UnavailableSourceLocationOut */
        UnavailableSourceLocationOut: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "unavailable";
            /**
             * Reason
             * @enum {string}
             */
            reason: "source_unavailable" | "location_unavailable";
        };
        /** UndoItem */
        UndoItem: {
            applied_override_revision: components["schemas"]["_Revision"];
            /** Created Completion Id */
            created_completion_id: string | null;
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            prior_status: components["schemas"]["_Status"] | null;
        };
        /** Undone */
        Undone: {
            /**
             * Library Id
             * Format: uuid
             */
            library_id: string;
            /** Library Name */
            library_name: string;
            /** Media Ref */
            media_ref: string;
            /**
             * Original Command Id
             * Format: uuid
             */
            original_command_id: string;
            /**
             * Result
             * @default undone
             * @constant
             */
            result: "undone";
        };
        /** UnitOut */
        UnitOut: {
            /** End */
            end: number;
            /** Label */
            label: string | null;
            /** Part */
            part: number | null;
            /** Start */
            start: number;
            /** Weight */
            weight: number;
        };
        /**
         * UnreadableActivitySpan
         * @description Only the original key survives failed fact validation, so it can receive a refusal.
         */
        UnreadableActivitySpan: {
            /**
             * Capture Key
             * Format: uuid
             */
            capture_key: string;
        };
        /** UnresolvedNavigationTarget */
        UnresolvedNavigationTarget: {
            /** Href */
            href: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "UnresolvedNavigationTarget";
            /** Node Id */
            node_id: string;
        };
        /**
         * UpdateProfileRequest
         * @description Request body for PATCH /me.
         */
        UpdateProfileRequest: {
            /**
             * Calendar Time Zone
             * @description IANA timezone used to resolve account-local calendar dates
             */
            calendar_time_zone?: string | null;
            /** Cards New Per Day */
            cards_new_per_day?: number | null;
            /**
             * Display Name
             * @description Display name (1-100 chars, or null to clear)
             */
            display_name?: string | null;
            expected_calendar_time_zone_version?: components["schemas"]["OrderRevision"] | null;
            expected_cards_new_per_day_version?: components["schemas"]["OrderRevision"] | null;
            expected_display_name_version?: components["schemas"]["OrderRevision"] | null;
            expected_reading_brief_version?: components["schemas"]["OrderRevision"] | null;
            /** Reading Brief */
            reading_brief?: string | null;
        };
        /** UploadAccepted */
        UploadAccepted: {
            /** Generation */
            generation: number;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "UploadAccepted";
        };
        /** UploadChanges */
        UploadChanges: {
            /** Changes */
            changes: components["schemas"]["Change-Input"][];
            /**
             * Format Revision
             * @constant
             */
            format_revision: 10;
            /**
             * Replica Id
             * Format: uuid
             */
            replica_id: string;
        };
        /**
         * UploadFailed
         * @description A verification rejection; the envelope's code says which.
         */
        UploadFailed: {
            /** Generation */
            generation: number;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "UploadFailed";
        };
        /**
         * UploadHistoryBaseline
         * @description Written once by the 2026-09-08 cut (0225) for every session that existed then.
         */
        UploadHistoryBaseline: {
            /** Generation */
            generation: number;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "UploadHistoryBaseline";
        };
        /** UploadPublished */
        UploadPublished: {
            /** Generation */
            generation: number;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "UploadPublished";
        };
        /** UploadRecoveryAccepted */
        UploadRecoveryAccepted: {
            /** Generation */
            generation: number;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "UploadRecoveryAccepted";
        };
        /**
         * UploadRequired
         * @description PUT the exact bytes to ``upload_url`` with ``Content-Type: content_type`` before
         *     ``expires_at``, then confirm ``generation``.
         */
        UploadRequired: {
            /** Content Type */
            content_type: string;
            /**
             * Expires At
             * Format: date-time
             */
            expires_at: string;
            /** Generation */
            generation: number;
            /** Import Ref */
            import_ref: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "UploadRequired";
            /**
             * Session Id
             * Format: uuid
             */
            session_id: string;
            /** Upload Url */
            upload_url: string;
        };
        /** UrlRetrievalTarget */
        UrlRetrievalTarget: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "url";
            /** Url */
            url: string;
        };
        /**
         * UserAudienceIn
         * @description `email` is the email the sharer typed to find the user (theirs, in any case), or
         *     null when found by name.
         */
        UserAudienceIn: {
            /** Email */
            email: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "User";
            /**
             * User Id
             * Format: uuid
             */
            user_id: string;
        };
        /**
         * UserProfileOut
         * @description Authenticated account profile returned by GET and PATCH /me.
         */
        UserProfileOut: {
            /** Calendar Time Zone */
            calendar_time_zone: string;
            calendar_time_zone_version: components["schemas"]["OrderRevision"];
            /** Cards New Per Day */
            cards_new_per_day: number;
            cards_new_per_day_version: components["schemas"]["OrderRevision"];
            chat_deletion_revision: components["schemas"]["OrderRevision"];
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /**
             * Default Library Id
             * Format: uuid
             */
            default_library_id: string;
            /** Display Name */
            display_name: string | null;
            display_name_version: components["schemas"]["OrderRevision"];
            /** Email */
            email: string | null;
            /** Email Ingest Address */
            email_ingest_address: string | null;
            /** Reading Brief */
            reading_brief: string | null;
            reading_brief_version: components["schemas"]["OrderRevision"];
            /**
             * User Id
             * Format: uuid
             */
            user_id: string;
        };
        /**
         * UserSearchOut
         * @description One person found by people search; `email` only when the query was it exactly.
         */
        UserSearchOut: {
            /** Display Name */
            display_name: string | null;
            /** Email */
            email: string | null;
            /**
             * User Id
             * Format: uuid
             */
            user_id: string;
        };
        /** UserShareOut */
        UserShareOut: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "User";
            user: components["schemas"]["ShareUserOut"];
        };
        /** ValidationError */
        ValidationError: {
            /** Context */
            ctx?: Record<string, never>;
            /** Input */
            input?: unknown;
            /** Location */
            loc: (string | number)[];
            /** Message */
            msg: string;
            /** Error Type */
            type: string;
        };
        /** VideoCandidate */
        VideoCandidate: {
            /** Contributors */
            contributors: components["schemas"]["ContributorCreditOut"][];
            /** Description */
            description: string | null;
            /** Image */
            image: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Video";
            kind_facts: components["schemas"]["VideoFacts"];
            /** Published At */
            published_at: string | null;
            resolution: components["schemas"]["BrowseResolution"];
            /**
             * Source
             * @default YouTube
             * @constant
             */
            source: "YouTube";
            /** Target */
            target: string;
            /** Title */
            title: string;
        };
        /** VideoFacts */
        VideoFacts: {
            /** Channel Title */
            channel_title: string | null;
            /** Video Ref */
            video_ref: string | null;
        };
        /** VideoPreview */
        VideoPreview: {
            /** Contributors */
            contributors: components["schemas"]["ContributorCreditOut"][];
            /** Description */
            description: string | null;
            /** Image */
            image: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "Video";
            kind_facts: components["schemas"]["VideoPreviewFacts"];
            /** Published At */
            published_at: string | null;
            resolution: components["schemas"]["BrowseResolution"];
            /**
             * Source
             * @default YouTube
             * @constant
             */
            source: "YouTube";
            /** Source Href */
            source_href: string;
            /** Target */
            target: string;
            /** Title */
            title: string;
        };
        /** VideoPreviewFacts */
        VideoPreviewFacts: {
            /** Channel Title */
            channel_title: string | null;
            /** Embed Href */
            embed_href: string;
            /** Video Ref */
            video_ref: string;
        };
        /**
         * ViewerInvitationOut
         * @description A pending invitation addressed to the viewer, with who sent it.
         */
        ViewerInvitationOut: {
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Inviter Display Name */
            inviter_display_name: string | null;
            /** Inviter Email */
            inviter_email: string | null;
            /**
             * Library Id
             * Format: uuid
             */
            library_id: string;
            /** Library Name */
            library_name: string;
            /**
             * Role
             * @enum {string}
             */
            role: "admin" | "member";
        };
        /** ViewingActivityBatchIn */
        ViewingActivityBatchIn: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            modality: "Viewing";
            /** Spans */
            spans: (components["schemas"]["ViewingActivitySpanIn"] | components["schemas"]["UnreadableActivitySpan"])[];
        };
        /** ViewingActivitySpanIn */
        ViewingActivitySpanIn: {
            /**
             * Capture Key
             * Format: uuid
             */
            capture_key: string;
            /** Duration Ms */
            duration_ms: number;
            /**
             * Occurred At
             * Format: date-time
             */
            occurred_at: string;
        };
        /** WebArticleCandidate */
        WebArticleCandidate: {
            /** Contributors */
            contributors: components["schemas"]["ContributorCreditOut"][];
            /** Description */
            description: string | null;
            /** Image */
            image: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "WebArticle";
            kind_facts: components["schemas"]["WebArticleFacts"];
            /** Published At */
            published_at: string | null;
            resolution: components["schemas"]["BrowseResolution"];
            /**
             * Source
             * @default Brave
             * @constant
             */
            source: "Brave";
            /** Target */
            target: string;
            /** Title */
            title: string;
        };
        /** WebArticleFacts */
        WebArticleFacts: {
            /** Site Name */
            site_name: string | null;
        };
        /** WebArticlePreview */
        WebArticlePreview: {
            /** Contributors */
            contributors: components["schemas"]["ContributorCreditOut"][];
            /** Description */
            description: string | null;
            /** Image */
            image: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "WebArticle";
            kind_facts: components["schemas"]["WebArticlePreviewFacts"];
            /** Published At */
            published_at: string | null;
            resolution: components["schemas"]["BrowseResolution"];
            /**
             * Source
             * @default Brave
             * @constant
             */
            source: "Brave";
            /** Source Href */
            source_href: string;
            /** Target */
            target: string;
            /** Title */
            title: string;
        };
        /** WebArticlePreviewFacts */
        WebArticlePreviewFacts: {
            /** Canonical Url */
            canonical_url: string;
            /** Site Name */
            site_name: string | null;
        };
        /** WebReaderResumeState */
        WebReaderResumeState: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "web";
            locations: components["schemas"]["ReaderTextLocations"];
            target: components["schemas"]["ReaderFragmentTarget"];
            text: components["schemas"]["ReaderQuoteContext"];
        };
        /** WebTextOffsetsLocator */
        WebTextOffsetsLocator: {
            /** End Offset */
            end_offset: number;
            /** Fragment Id */
            fragment_id: string;
            /** Media Id */
            media_id: string;
            /** Media Kind */
            media_kind?: string | null;
            /** Start Offset */
            start_offset: number;
            text_quote_selector?: components["schemas"]["TextQuoteSelector"] | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "web_text_offsets";
        };
        /** WebTextOffsetsTargetOut */
        WebTextOffsetsTargetOut: {
            /** End Offset */
            end_offset: number;
            /**
             * Fragment Id
             * Format: uuid
             */
            fragment_id: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "WebTextOffsets";
            /** Start Offset */
            start_offset: number;
        };
        /** WholeSourceLocationOut */
        WholeSourceLocationOut: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "resource";
        };
        /** WireError */
        WireError: {
            /** Code */
            code: string;
            /** Details */
            details?: {
                [key: string]: unknown;
            };
            /** Message */
            message: string;
            /** Request Id */
            request_id?: string;
        };
        /** WorkDesignation */
        WorkDesignation: {
            /** Enabled */
            enabled: boolean;
            /**
             * Kind
             * @enum {string}
             */
            kind: "todo" | "habit" | "card";
        };
        /** WorkLengthOut */
        WorkLengthOut: {
            media: components["schemas"]["MediaSummaryOut"];
            /** Words */
            words: number;
        };
        /** WorkRecordOut */
        WorkRecordOut: {
            /** Active Ms */
            active_ms: number;
            /** Covered */
            covered: [
                number,
                number
            ][];
            /** Days */
            days: components["schemas"]["DayOut"][];
            /** Finished On */
            finished_on: string | null;
            /** First Read On */
            first_read_on: string | null;
            /** Full Read Ms */
            full_read_ms: number | null;
            media: components["schemas"]["MediaSummaryOut"];
            /** Parts */
            parts: string[];
            /** Position */
            position: number | null;
            /** Sittings */
            sittings: number;
            /** Thickness Mm */
            thickness_mm: number;
            /** Unit */
            unit: ("Chapter" | "Section" | "Page") | null;
            /** Units */
            units: components["schemas"]["UnitOut"][];
            /** Words */
            words: number | null;
        };
        /** WorkSelection */
        "WorkSelection-Input": {
            captured: components["schemas"]["Stamp"];
            designation: components["schemas"]["Register_WorkDesignation_"];
            /** Imported Created At */
            imported_created_at: string | null;
            /** Imported Updated At */
            imported_updated_at: string | null;
            /** Ref */
            ref: string;
        };
        /** WorkSelection */
        "WorkSelection-Output": {
            captured: components["schemas"]["Stamp"];
            designation: components["schemas"]["Register_WorkDesignation_"];
            /** Imported Created At */
            imported_created_at: string | null;
            /** Imported Updated At */
            imported_updated_at: string | null;
            /** Ref */
            ref: string;
        };
        /** WorkspaceCaptureLocator */
        WorkspaceCaptureLocator: {
            /**
             * Capture Id
             * Format: uuid
             */
            capture_id: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "x_capture";
        };
        /** WorkspaceContributorLocator */
        WorkspaceContributorLocator: {
            /** Handle */
            handle: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "contributor_handle";
        };
        /** WorkspacePane */
        "WorkspacePane-Input": {
            current_visit: components["schemas"]["PaneVisit"];
            history: components["schemas"]["PaneHistory"];
            /** Id */
            id: string;
            /** Primary Width Px */
            primary_width_px: number | null;
            secondary: components["schemas"]["WorkspaceSecondaryPane"] | null;
            /**
             * Visibility
             * @enum {string}
             */
            visibility: "visible" | "minimized";
        };
        /** WorkspacePane */
        "WorkspacePane-Output": {
            current_visit: components["schemas"]["PaneVisit"];
            history: components["schemas"]["PaneHistory"];
            /** Id */
            id: string;
            /** Primary Width Px */
            primary_width_px: number | null;
            secondary: components["schemas"]["WorkspaceSecondaryPane"] | null;
            /**
             * Visibility
             * @enum {string}
             */
            visibility: "visible" | "minimized";
        };
        /** WorkspacePresentationItemOut */
        WorkspacePresentationItemOut: {
            /** Locator */
            locator: components["schemas"]["WorkspaceResourceLocator"] | components["schemas"]["WorkspaceContributorLocator"] | components["schemas"]["WorkspaceCaptureLocator"];
            presentation: components["schemas"]["WorkspacePresentationOut"] | null;
        };
        /** WorkspacePresentationOut */
        WorkspacePresentationOut: {
            /** Contributors */
            contributors: components["schemas"]["ContributorCreditOut"][];
            media_kind: components["schemas"]["MediaKind"] | null;
            /** Resource Ref */
            resource_ref: string | null;
            /** Source Label */
            source_label: string | null;
            /** Title */
            title: string;
        };
        /** WorkspacePresentationsOut */
        WorkspacePresentationsOut: {
            /** Items */
            items: components["schemas"]["WorkspacePresentationItemOut"][];
        };
        /** WorkspacePresentationsRequest */
        WorkspacePresentationsRequest: {
            /** Locators */
            locators: (components["schemas"]["WorkspaceResourceLocator"] | components["schemas"]["WorkspaceContributorLocator"] | components["schemas"]["WorkspaceCaptureLocator"])[];
        };
        /** WorkspaceResourceLocator */
        WorkspaceResourceLocator: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "resource_ref";
            /** Ref */
            ref: string;
        };
        /** WorkspaceSecondaryPane */
        WorkspaceSecondaryPane: {
            /**
             * Active Surface Id
             * @enum {string}
             */
            active_surface_id: "resource-contents" | "resource-members" | "resource-connections" | "import-detail" | "librarian-references";
            /**
             * Group Id
             * @enum {string}
             */
            group_id: "resource-inspector" | "imports-inspector" | "librarian-inspector";
            /** Id */
            id: string;
            /**
             * Visibility
             * @enum {string}
             */
            visibility: "visible" | "collapsed";
            /** Width Px */
            width_px: number;
        };
        /**
         * WorkspaceSessionsOut
         * @description This device's session and the newest one saved by another device.
         */
        WorkspaceSessionsOut: {
            most_recent_elsewhere: components["schemas"]["WorkspaceState-Output"] | null;
            own: components["schemas"]["WorkspaceState-Output"] | null;
        };
        /**
         * WorkspaceState
         * @description One device's panes, in strip order, and the active one.
         */
        "WorkspaceState-Input": {
            /** Active Primary Pane Id */
            active_primary_pane_id: string;
            /** Panes */
            panes: components["schemas"]["WorkspacePane-Input"][];
        };
        /**
         * WorkspaceState
         * @description One device's panes, in strip order, and the active one.
         */
        "WorkspaceState-Output": {
            /** Active Primary Pane Id */
            active_primary_pane_id: string;
            /** Panes */
            panes: components["schemas"]["WorkspacePane-Output"][];
        };
        /** @enum {string} */
        XArticleCompleteness: "unknown" | "incomplete";
        /**
         * XArticleContent
         * @description Facts attached to the saved body; pending or failed attempts do not replace them.
         */
        XArticleContent: {
            completeness: components["schemas"]["XArticleCompleteness"];
            /**
             * Representation
             * @enum {string}
             */
            representation: "api_text" | "browser_capture";
        };
        /** XCaptureArchiveOut */
        XCaptureArchiveOut: {
            /** Assets */
            assets: components["schemas"]["XCaptureAssetOut"][];
            /**
             * Capture Id
             * Format: uuid
             */
            capture_id: string;
            retrieval: components["schemas"]["QuoteRetrieval"] | null;
        };
        /** XCaptureAssetOut */
        XCaptureAssetOut: {
            /** Asset Key */
            asset_key: string;
            /** Url */
            url: string | null;
        };
        /** XCaptureOffsetsLocator */
        XCaptureOffsetsLocator: {
            /**
             * Capture Id
             * Format: uuid
             */
            capture_id: string;
            /** End Offset */
            end_offset: number;
            /**
             * Fragment Id
             * Format: uuid
             */
            fragment_id: string;
            /** Start Offset */
            start_offset: number;
            text_quote_selector?: components["schemas"]["TextQuoteSelector"] | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "x_capture_offsets";
        };
        /** XCapturePublication */
        XCapturePublication: {
            /**
             * Capture Id
             * Format: uuid
             */
            capture_id: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "x_capture";
        };
        /** XPostAcquisition */
        XPostAcquisition: {
            /**
             * Media Id
             * Format: uuid
             */
            media_id: string;
            obligation: components["schemas"]["ImportObligation"];
            /**
             * Source Attempt Id
             * Format: uuid
             */
            source_attempt_id: string;
        };
        /** XPostSaveConflict */
        XPostSaveConflict: {
            /**
             * Capture Id
             * Format: uuid
             */
            capture_id: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "conflict";
            /** Saved Media Id */
            saved_media_id: string | null;
        };
        /** XPostSaveResolved */
        XPostSaveResolved: {
            acquisition: components["schemas"]["XPostAcquisition"] | null;
            /**
             * Capture Id
             * Format: uuid
             */
            capture_id: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "resolved";
            /** Saved Media Id */
            saved_media_id: string | null;
        };
        XPostSaveState: components["schemas"]["XPostSaveUnavailable"] | components["schemas"]["XPostSaveConflict"] | components["schemas"]["XPostSaveResolved"];
        /** XPostSaveStateOut */
        XPostSaveStateOut: {
            /** Items */
            items: components["schemas"]["XPostSaveState"][];
        };
        /** XPostSaveStateRequest */
        XPostSaveStateRequest: {
            /** Capture Ids */
            capture_ids: string[];
        };
        /** XPostSaveUnavailable */
        XPostSaveUnavailable: {
            /**
             * Capture Id
             * Format: uuid
             */
            capture_id: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "unavailable";
        };
        /** XPostSourceLocationOut */
        XPostSourceLocationOut: {
            /**
             * Capture Id
             * Format: uuid
             */
            capture_id: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "x_post";
        };
        /** XPostSourceTargetKey */
        XPostSourceTargetKey: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "x_post";
            /** Revision Id */
            revision_id: string;
        };
        /** XQuoteProcessingOut */
        XQuoteProcessingOut: {
            /**
             * Occurrence Id
             * Format: uuid
             */
            occurrence_id: string;
            retrieval: components["schemas"]["QuoteRetrieval"] | null;
        };
        /**
         * XReaderResumeState
         * @description A displayed occurrence of one canonical X post, inside its reading publication.
         */
        XReaderResumeState: {
            /**
             * Capture Id
             * Format: uuid
             */
            capture_id: string;
            /**
             * Fragment Id
             * Format: uuid
             */
            fragment_id: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "x";
            locations: components["schemas"]["ReaderTextLocations"];
            /** Occurrence Id */
            occurrence_id: string;
            /** Source Revision Id */
            source_revision_id: string;
            text: components["schemas"]["ReaderQuoteContext"];
        };
        /** XSourceAuthor */
        XSourceAuthor: {
            /** Id */
            id: string;
            /** Name */
            name: string;
            /** Username */
            username: string;
        };
        /** XSourceContext */
        XSourceContext: {
            /** Limits */
            limits: ("post_limit" | "operation_limit")[];
            /** Primary Post Count */
            primary_post_count: number;
            /**
             * Published At
             * Format: date-time
             */
            published_at: string;
            /** Root Revision Id */
            root_revision_id: string | null;
            /**
             * Scope
             * @enum {string}
             */
            scope: "author_thread" | "post";
            /** Search Exhausted */
            search_exhausted: boolean | null;
            /**
             * Source Attempt Id
             * Format: uuid
             */
            source_attempt_id: string;
            /** Unavailable Context Count */
            unavailable_context_count: number;
            /** Uncaptured Context Count */
            uncaptured_context_count: number;
            /** Unchecked Post Count */
            unchecked_post_count: number;
            /** Unresolved Parent Count */
            unresolved_parent_count: number;
        };
        /** XStatusSource */
        XStatusSource: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "XStatus";
            /** Revision Id */
            revision_id: string;
        };
        _Count: number;
        _Revision: number;
        /** @enum {string} */
        _Status: "finished" | "unread";
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    list_assistant_writes_assistant_writes_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_CollectionIndex_AssistantWriteOut__"];
                };
            };
        };
    };
    undo_assistant_write_assistant_writes__tool_call_id__undo_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                tool_call_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    read_atlas_atlas_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_AtlasOut_"];
                };
            };
        };
    };
    create_session_auth_extension_sessions_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ExtensionTokenOut_"];
                };
            };
        };
    };
    read_session_auth_extension_sessions_current_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ExtensionSessionOut_"];
                };
            };
        };
    };
    revoke_session_auth_extension_sessions_current_delete: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    create_auth_handoff_code_route_auth_handoff_codes_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MintHandoffCodeRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_HandoffCode_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    consume_auth_handoff_code_route_auth_handoff_codes_consume_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ConsumeHandoffCodeRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_HandoffTokens_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    download_authored_changes_get: {
        parameters: {
            query: {
                after?: number;
                format_revision: string;
            };
            header: {
                "X-Nexus-Account": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_DownloadChanges_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    upload_authored_changes_post: {
        parameters: {
            query?: never;
            header: {
                "X-Nexus-Account": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UploadChanges"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_AcceptedChanges_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_authored_image_authored_images__id__get: {
        parameters: {
            query?: never;
            header: {
                "X-Nexus-Account": string;
            };
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    "X-Nexus-Image-Height": number;
                    "X-Nexus-Image-Width": number;
                    [name: string]: unknown;
                };
                content: {
                    "image/jpeg": string;
                    "image/png": string;
                    "image/webp": string;
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorEnvelope"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    put_authored_image_authored_images__id__put: {
        parameters: {
            query?: never;
            header: {
                "X-Nexus-Account": string;
            };
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "image/jpeg": string;
                "image/png": string;
                "image/webp": string;
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorEnvelope"];
                };
            };
            /** @description Request Entity Too Large */
            413: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorEnvelope"];
                };
            };
            /** @description Unsupported Media Type */
            415: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorEnvelope"];
                };
            };
            /** @description Unprocessable Entity */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorEnvelope"];
                };
            };
        };
    };
    note_view_authored_note_view__block_id__get: {
        parameters: {
            query?: {
                limit?: number;
                continuation?: string | null;
            };
            header: {
                "X-Nexus-Account": string;
            };
            path: {
                block_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_NoteView_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    provision_authored_replicas_post: {
        parameters: {
            query?: never;
            header: {
                "X-Nexus-Account": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ProvisionReplica"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_AcceptedChanges_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    scope_inputs_authored_scope_inputs_post: {
        parameters: {
            query?: never;
            header: {
                "X-Nexus-Account": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ScopeStatus"] | components["schemas"]["ScopeMetadata"] | components["schemas"]["ScopeFinish"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ScopeInputsPage_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    scope_text_authored_scope_text_post: {
        parameters: {
            query?: never;
            header: {
                "X-Nexus-Account": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ScopeTextRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ScopeTextPage_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    snapshot_authored_snapshot_get: {
        parameters: {
            query?: never;
            header: {
                "X-Nexus-Account": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    browse_content_browse_get: {
        parameters: {
            query: {
                q: string;
                kind: components["schemas"]["BrowseKind"];
                source: components["schemas"]["BrowseSource"];
                limit: number;
                sort?: components["schemas"]["BrowseSort"] | null;
                cursor?: string | null;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_BrowsePage_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    browse_preview_browse_preview_get: {
        parameters: {
            query: {
                target: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_BrowsePreview_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    read_selection_browse_selection_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_SuggestionsOut_"];
                };
            };
        };
    };
    refresh_selection_browse_selection_refresh_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_SuggestionStateOut_"];
                };
            };
        };
    };
    view_selection_browse_selection_view_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SuggestionViewIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_SuggestionViewOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_chat_run_chat_runs_post: {
        parameters: {
            query?: never;
            header?: {
                "Idempotency-Key"?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ChatRunCreateRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ChatAdmissionReceipt_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_chat_run_chat_runs__run_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                run_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ChatRunResponse_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    delete_turn_chat_runs__run_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                run_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    cancel_chat_run_chat_runs__run_id__cancel_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                run_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ChatRunResponse_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    choose_permission_chat_runs__run_id__permissions__permission_id__post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                run_id: string;
                permission_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SelectChatPermission"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ChatPermissionReceipt_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    reconcile_chat_run_chat_runs__run_id__reconcile_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                run_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReconcileChatTurn"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    retry_turn_chat_runs__run_id__retry_post: {
        parameters: {
            query?: never;
            header?: {
                "Idempotency-Key"?: string | null;
            };
            path: {
                run_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ChatRunRetryRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ChatAdmissionReceipt_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    start_fresh_antigravity_session_chat_runs__run_id__start_fresh_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                run_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    read_scan_connection_discovery_scans_get: {
        parameters: {
            query: {
                ref: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ConnectionDiscoveryScanOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    request_scan_connection_discovery_scans_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ConnectionDiscoveryScanRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ConnectionDiscoveryScanOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    post_activity_consumption_activity_post: {
        parameters: {
            query?: never;
            header: {
                "X-Nexus-Device": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ActivityRecordIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ActivityReceiptsOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_activity_device_consumption_activity_device_get: {
        parameters: {
            query?: never;
            header: {
                "X-Nexus-Device": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_str_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    apply_collection_consumption_consumption_collections_put: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CollectionConsumptionRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_CollectionConsumptionOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    prepare_collection_consumption_consumption_collections_prepare_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CollectionConsumptionPrepareRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_CollectionConsumptionPreparedOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    undo_collection_consumption_consumption_collections_undo_put: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CollectionConsumptionUndoReceipt"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_CollectionConsumptionUndoOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    exclude_session_consumption_exclusions__exclusion_id__put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                exclusion_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ExcludeSessionIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    restore_session_consumption_exclusions__exclusion_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                exclusion_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_record_consumption_record_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_RecordOut_"];
                };
            };
        };
    };
    get_sittings_consumption_sittings_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_CollectionIndex_SittingOut__"];
                };
            };
        };
    };
    get_work_consumption_works__media_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_WorkRecordOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    search_contributors_contributors_get: {
        parameters: {
            query: {
                q: string;
                cursor?: string | null;
                limit?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ContributorSearchPageOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_contributor_contributors__contributor_handle__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                contributor_handle: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ContributorDetailOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_contributor_works_contributors__contributor_handle__works_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                contributor_handle: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_CollectionIndex_Annotated_Union_MediaContributorWorkItemOut__PodcastContributorWorkItemOut__ExternalContributorWorkItemOut___FieldInfo_annotation_NoneType__required_True__discriminator__kind_____"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    read_daily_daily_brief_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_SuggestionsOut_"];
                };
            };
        };
    };
    refresh_daily_daily_brief_refresh_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_SuggestionStateOut_"];
                };
            };
        };
    };
    view_daily_daily_brief_view_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SuggestionViewIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_SuggestionViewOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_capture_extension_captures_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateCaptureRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_Annotated_Union_UploadRequired__Published__Rejected___FieldInfo_annotation_NoneType__required_True__discriminator__kind____"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    delete_capture_extension_captures__session_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                session_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    confirm_capture_extension_captures__session_id__confirm_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                session_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ConfirmCaptureRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_Published_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_item_extension_items__media_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ExtensionItemOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    remove_item_extension_items__media_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RemoveMediaRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    removal_preview_extension_items__media_id__removal_preview_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_MediaRemovalPreviewOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    set_item_library_extension_libraries__library_id__items__ref__put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
                ref: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PlaceItemRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_LibraryPlacementOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    save_target_extension_save_target_get: {
        parameters: {
            query: {
                source_url: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_SaveTargetOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_source_extension_sources_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateExtensionSourceRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_FromUrlOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    read_source_extension_sources__source_attempt_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                source_attempt_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_SourceAttemptOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    entry_removal_preview_feed_entries__media_id__removal_preview_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_FeedEntryRemovalPreviewOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    remove_entry_feed_entries__media_id__remove_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FeedEntryRemovalRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_FeedEntryRemovalOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_opml_import_feed_opml_imports_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["OpmlImportCreateRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_OpmlImportOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_opml_import_feed_opml_imports__import_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                import_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_OpmlImportOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    cancel_opml_import_feed_opml_imports__import_id__cancel_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                import_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["OpmlImportMutationRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_OpmlImportOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    retry_opml_import_feed_opml_imports__import_id__retry_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                import_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["OpmlImportMutationRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_OpmlImportOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_feeds_feeds_get: {
        parameters: {
            query?: {
                sort?: "recent_entry" | "unfinished_count" | "alpha";
                filter?: "all" | "has_new" | "not_in_library";
                library_id?: string | null;
                kind?: ("podcast" | "article") | null;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ConsumptionData_CollectionIndex_FeedIndexItemOut__"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    feed_action_facts_feeds_action_facts_resolve_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FeedActionFactsResolveRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_FeedActionFactsOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    export_opml_feeds_opml_get: {
        parameters: {
            query?: {
                library_id?: string | null;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    preview_opml_feeds_opml_preview_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["OpmlPreviewRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_OpmlPreviewOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    refresh_feeds_feeds_refresh_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FeedRefreshFeedScope"] | components["schemas"]["FeedRefreshFeedsScope"] | components["schemas"]["FeedRefreshLibraryScope"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_FeedRefreshAcceptedOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    resolve_feed_feeds_resolve_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FeedUrlResolveRequest"] | components["schemas"]["FeedDiscoveryResolveRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_FeedResolveOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_feed_feeds__feed_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                feed_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ConsumptionData_FeedDetailOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_entries_feeds__feed_id__entries_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                feed_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ConsumptionData_FeedEntryIndexOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    feed_removal_preview_feeds__feed_id__removal_preview_get: {
        parameters: {
            query: {
                scope: "all" | "library";
                items: "keep" | "remove";
                library_id?: string | null;
            };
            header?: never;
            path: {
                feed_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_FeedRemovalPreviewOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    stop_feed_feeds__feed_id__stop_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                feed_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FeedStopRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_FeedStopOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_imports_imports_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ImportIndex_"];
                };
            };
        };
    };
    put_import_dismissals_imports_dismissals_put: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DismissImportsRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_recent_imports_imports_recent_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_CollectionIndex_ImportItem__"];
                };
            };
        };
    };
    get_import_summary_imports_summary_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ImportSummary_"];
                };
            };
        };
    };
    get_import_imports__ref__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                ref: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ImportDetail_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_import_history_imports__ref__history_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                ref: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ImportHistory_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    post_email_ingest_ingest_email_post: {
        parameters: {
            query?: never;
            header?: {
                "x-nexus-email-signature"?: string | null;
                "x-nexus-email-recipient"?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_Annotated_Union_EmailAccepted__EmailSuppressed___FieldInfo_annotation_NoneType__required_True__discriminator__outcome____"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    account_integrations_jarvis_library_account_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_Grant_"];
                };
            };
        };
    };
    submit_integrations_jarvis_library_commands_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LibraryCommand"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_CommandResult_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    lookup_integrations_jarvis_library_commands__command_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                command_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_Receipt_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    abort_integrations_jarvis_library_commands__command_id__abort_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                command_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Abort"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_Receipt_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    confirm_integrations_jarvis_library_commands__command_id__confirm_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                command_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Confirm"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_Receipt_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    document_search_integrations_jarvis_library_document_search_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DocumentSearchRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ReadResult_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    filing_context_integrations_jarvis_library_filing_context_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FilingContextRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_FilingContext_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    import_status_integrations_jarvis_library_imports__ref__get: {
        parameters: {
            query?: {
                source_attempt_id?: string | null;
            };
            header?: never;
            path: {
                ref: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ImportStatus_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    inspect_integrations_jarvis_library_inspect_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["InspectRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ReadResult_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    read_integrations_jarvis_library_read_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReadRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ReadResult_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    relations_integrations_jarvis_library_relations_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RelationsRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ReadResult_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    resolve_integrations_jarvis_library_resolve_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ResolveRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ResolveResult_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    search_integrations_jarvis_library_search_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SearchRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ReadResult_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    claim_integrations_jarvis_work_claims_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Claim"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    ack_integrations_jarvis_work_claims__occurrence_id__ack_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                occurrence_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Ack"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    claim_text_integrations_jarvis_work_claims__occurrence_id__text_get: {
        parameters: {
            query?: {
                cursor?: string | null;
            };
            header?: never;
            path: {
                occurrence_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    command_integrations_jarvis_work_commands_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Command"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    items_integrations_jarvis_work_items_get: {
        parameters: {
            query?: {
                kind?: ("todo" | "habit") | null;
                state?: string;
                date?: string | null;
                limit?: number;
                cursor?: string | null;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    item_integrations_jarvis_work_items__item_id__get: {
        parameters: {
            query?: {
                date?: string | null;
                cursor?: string | null;
            };
            header?: never;
            path: {
                item_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_lectern_lectern_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ConsumptionData_LecternOut_"];
                };
            };
        };
    };
    append_collection_lectern_lectern_collections_put: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CollectionLecternRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_CollectionLecternOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    prepare_collection_lectern_lectern_collections_prepare_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CollectionLecternPrepareRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_CollectionLecternPreparedOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    place_on_lectern_lectern_items__media_id__put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PlaceIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_LecternWriteOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    remove_from_lectern_lectern_items__media_id__delete: {
        parameters: {
            query: {
                expected_order_revision: components["schemas"]["OrderRevision"];
            };
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_LecternWriteOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    move_on_lectern_lectern_items__media_id__position_put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MoveLecternItemRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_LecternOrderOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_quick_reads_lectern_quick_reads_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_QuickReadsOut_"];
                };
            };
        };
    };
    get_lectern_suggestions_lectern_suggestions_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_SuggestionsOut_"];
                };
            };
        };
    };
    refresh_lectern_suggestions_lectern_suggestions_refresh_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_SuggestionStateOut_"];
                };
            };
        };
    };
    reconcile_lectern_suggestions_lectern_suggestions_view_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SuggestionViewIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_SuggestionViewOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    resolve_librarian_attachments_librarian_attachments_resolve_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ResolveLibrarianAttachmentsRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_list_AttachmentOut__"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_messages_librarian_messages_get: {
        parameters: {
            query?: {
                around_message_id?: string | null;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_TimelineOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    resolve_librarian_turns_librarian_turns_resolve_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ResolveLibrarianTurnsRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_CollectionIndex_ChatRunResponse__"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_libraries_libraries_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_CollectionIndex_LibraryOut__"];
                };
            };
            /** @description E_INVALID_REQUEST */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorEnvelope"];
                };
            };
            /** @description E_UNAUTHENTICATED */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorEnvelope"];
                };
            };
            /** @description E_INTERNAL_ONLY */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorEnvelope"];
                };
            };
            /** @description E_RESOURCE_CONFLICT */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorEnvelope"];
                };
            };
            /** @description E_WIRE_MISMATCH */
            426: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorEnvelope"];
                };
            };
            /** @description E_INTERNAL */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorEnvelope"];
                };
            };
            /** @description E_AUTH_UNAVAILABLE or E_DATABASE_BUSY */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorEnvelope"];
                };
            };
        };
    };
    create_library_libraries_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateLibraryRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_LibraryOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_destinations_libraries_destinations_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_LibraryDestinationsOut_"];
                };
            };
        };
    };
    list_viewer_invitations_libraries_invites_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_CollectionIndex_ViewerInvitationOut__"];
                };
            };
        };
    };
    revoke_invitation_libraries_invites__invitation_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                invitation_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    accept_invitation_libraries_invites__invitation_id__accept_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                invitation_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    decline_invitation_libraries_invites__invitation_id__decline_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                invitation_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_placements_libraries_placements__ref__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                ref: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_LibraryPlacementsOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_library_libraries__library_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ConsumptionData_LibraryOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    delete_library_libraries__library_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    rename_library_libraries__library_id__patch: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RenameLibraryRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_LibraryOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_entries_libraries__library_id__entries_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ConsumptionData_LibraryEntriesIndexOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    move_entry_libraries__library_id__entries__entry_id__position_put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
                entry_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MoveEntryRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_LibraryOrderOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_feed_import_libraries__library_id__feed_imports_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FeedImportCreateRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_FeedAdmissionOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_feed_import_libraries__library_id__feed_imports__import_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
                import_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_FeedImportOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    cancel_feed_import_libraries__library_id__feed_imports__import_id__cancel_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
                import_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FeedImportCancelRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_FeedImportOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    retry_feed_import_libraries__library_id__feed_imports__import_id__retry_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
                import_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FeedImportRetryRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_FeedImportOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_feed_subscription_libraries__library_id__feed_subscriptions_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FeedSubscriptionCreateRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_FeedAdmissionOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    library_feeds_libraries__library_id__feeds_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ConsumptionData_LibraryFeedsOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    library_feed_libraries__library_id__feeds__feed_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
                feed_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ConsumptionData_LibraryFeedOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_invitations_libraries__library_id__invites_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_CollectionIndex_LibraryInvitationOut__"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_invitation_libraries__library_id__invites_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateInvitationRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_LibraryInvitationOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    place_item_libraries__library_id__items__ref__put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
                ref: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PlaceItemRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_LibraryPlacementOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_members_libraries__library_id__members_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_CollectionIndex_LibraryMemberOut__"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    remove_member_libraries__library_id__members__user_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
                user_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    set_member_role_libraries__library_id__members__user_id__patch: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
                user_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SetMemberRoleRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    leave_library_libraries__library_id__membership_delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_library_metadata_libraries__library_id__metadata_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ConsumptionData_LibraryMetadataOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_library_order_libraries__library_id__order_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_LibraryOrderOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_suggestions_libraries__library_id__suggestions_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_SuggestionsOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    refresh_library_suggestions_libraries__library_id__suggestions_refresh_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_SuggestionStateOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    reconcile_library_suggestions_libraries__library_id__suggestions_view_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SuggestionViewIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_SuggestionViewOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    transfer_ownership_libraries__library_id__transfer_ownership_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                library_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["TransferOwnershipRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_liveness_livez_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_HealthStatus_Literal__alive____"];
                };
            };
        };
    };
    get_llm_catalog_llm_catalog_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_GenerationCatalog_"];
                };
            };
        };
    };
    get_me_me_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_UserProfileOut_"];
                };
            };
        };
    };
    patch_me_me_patch: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateProfileRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_UserProfileOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_chat_selection_me_chat_selection_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ChatSelectionOut_"];
                };
            };
        };
    };
    get_nexus_ranking_me_nexus_ranking_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_NexusUsageMapOut_"];
                };
            };
        };
    };
    post_nexus_selection_me_nexus_selections_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["NexusSelectionRecordRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_playback_session_me_playback_session_get: {
        parameters: {
            query: {
                binding: string;
            };
            header: {
                "X-Nexus-Device": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_Union_BrowserSessionOut__NoneType__"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    put_playback_session_me_playback_session_put: {
        parameters: {
            query: {
                binding: string;
            };
            header: {
                "X-Nexus-Device": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PutPlaybackSessionRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_BrowserSessionOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_reader_profile_me_reader_profile_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ReaderProfileOut_"];
                };
            };
        };
    };
    patch_reader_profile_me_reader_profile_patch: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReaderProfilePatch"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ReaderProfileOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    post_workspace_presentations_me_workspace_presentations_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["WorkspacePresentationsRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_WorkspacePresentationsOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_workspace_session_me_workspace_session_get: {
        parameters: {
            query?: never;
            header: {
                "X-Nexus-Device": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_WorkspaceSessionsOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    put_workspace_session_me_workspace_session_put: {
        parameters: {
            query?: never;
            header: {
                "X-Nexus-Device": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["WorkspaceState-Input"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_from_url_media_from_url_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FromUrlRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_FromUrlOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_from_x_capture_media_from_x_capture_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FromXCaptureRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_FromXCaptureOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_proxied_image_media_image_get: {
        parameters: {
            query: {
                url: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    resolve_media_observations_media_observations_resolve_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ResolveMediaObservationsIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ResolvedMediaObservationsOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    read_source_attempt_media_source_attempts__source_attempt_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                source_attempt_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_SourceAttemptOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    resolve_media_summaries_media_summaries_resolve_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ResolveMediaSummariesIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ResolvedMediaSummariesOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    forecast_podcast_transcripts_media_transcript_forecasts_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PodcastEpisodeQueryTranscriptTarget"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_PodcastEpisodeQueryTranscriptForecastOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    request_podcast_transcript_batch_media_transcript_request_batch_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PodcastEpisodeQueryTranscriptRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_PodcastEpisodeQueryTranscriptRequestOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_upload_media_uploads_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateUploadRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_Annotated_Union_UploadRequired__Published__Rejected___FieldInfo_annotation_NoneType__required_True__discriminator__kind____"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    delete_upload_media_uploads__session_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                session_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    confirm_upload_media_uploads__session_id__confirm_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                session_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ConfirmUploadRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_Published_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_media_media__media_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_MediaOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    remove_media_media__media_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RemoveMediaRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_epub_asset_media__media_id__assets__asset_key__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
                asset_key: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_reader_document_map_media__media_id__document_map_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ReaderDocumentMapOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    retry_embedded_quote_media__media_id__embeds__occurrence_id__retry_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
                occurrence_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RetryXCaptureRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_QuoteRetrieval_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_media_file_media__media_id__file_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_MediaFileOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    finish_media__media_id__finish_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FinishIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_Finish_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    undo_finish_media__media_id__finish_undo_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Finish"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ConsumptionOverrideOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    put_listening_state_media__media_id__listening_state_put: {
        parameters: {
            query?: {
                binding?: string | null;
            };
            header: {
                "X-Nexus-Device": string;
            };
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ListeningIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_EpisodeConsumptionObservation_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    enrich_media_metadata_media__media_id__metadata_enrichment_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MetadataEnrichmentRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_MetadataEnrichmentAccepted_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_media_metadata_operation_media__media_id__metadata_enrichment__job_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
                job_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_MetadataOperationOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    settle_natural_end_media__media_id__natural_end_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["NaturalEndIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_EpisodeConsumptionObservation_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_part_media__media_id__part_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_PartDefinition_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    update_part_media__media_id__part_put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PartUpdate"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_PartReceipt_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_player_media__media_id__player_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_PlayerActivationOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    reset_progress_media__media_id__progress_reset_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ConsumptionOverrideOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_reader_document_media__media_id__reader_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ReaderDocumentResponseOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_reader_apparatus_detail_media__media_id__reader_apparatus__item_id__get: {
        parameters: {
            query: {
                expected_identity: string;
            };
            header?: never;
            path: {
                media_id: string;
                item_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ReaderApparatusDetailOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_reader_state_media__media_id__reader_state_get: {
        parameters: {
            query?: {
                expected_identity?: string | null;
            };
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_Union_ReaderCursorEmpty__ReaderCursorPositioned__ReaderCursorUnresolved__"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    put_reader_state_media__media_id__reader_state_put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CursorWrite"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_Union_ReaderCursorEmpty__ReaderCursorPositioned__ReaderCursorUnresolved__"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    refresh_source_media__media_id__refresh_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RefreshSourceRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_SourceAdmission_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    media_removal_preview_media__media_id__removal_preview_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_MediaRemovalPreviewOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    repair_media_media__media_id__repair_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SourceRepairRequest"] | components["schemas"]["SearchRepairRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_Annotated_Union_SourceRepairAdmission__SearchRepairAdmission___FieldInfo_annotation_NoneType__required_True__discriminator__kind____"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    retry_source_media__media_id__retry_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RetrySourceRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_SourceAdmission_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    request_media_transcript_media__media_id__transcript_request_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody?: {
            content: {
                "application/json": components["schemas"]["TranscriptRequestRequest"] | null;
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_TranscriptRequestOut_"];
                };
            };
            /** @description Accepted */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_TranscriptRequestOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    mark_unread_media__media_id__unread_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                media_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ConsumptionOverrideOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_candidate_media__source_media_id__part_candidates__candidate_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                source_media_id: string;
                candidate_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_CandidateDetail_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    decide_candidate_media__source_media_id__part_candidates__candidate_id__put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                source_media_id: string;
                candidate_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PartCandidateDecision"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_CandidateReceipt_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    discover_parts_media__source_media_id__part_discovery_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                source_media_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PartDiscovery"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_PartOperation_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_parts_media__source_media_id__parts_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                source_media_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_SourceContentsOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_part_media__source_media_id__parts_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                source_media_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PartCreate"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_PartReceipt_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    prepare_parts_media__source_media_id__parts_prepare_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                source_media_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PartPrepare"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_SectionPreparationAdmission_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    preview_part_media__source_media_id__parts_preview_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                source_media_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PartPreview"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_PartPreviewOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_offline_catalog_offline_catalog_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_OfflineCatalogOut_"];
                };
            };
        };
    };
    list_oracle_readings_oracle_readings_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_list_OracleReadingSummaryOut__"];
                };
            };
        };
    };
    create_oracle_reading_oracle_readings_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["OracleReadingCreateRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_OracleReadingCreatedOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_oracle_reading_oracle_readings__reading_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                reading_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_OracleReadingOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_oracle_concordance_oracle_readings__reading_id__concordance_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                reading_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_list_OracleConcordanceOut__"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    check_pins_check_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CheckPins"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_PinAnswers_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    component_pins_component_get: {
        parameters: {
            query: {
                manifest_id: string;
                key: string;
            };
            header?: {
                Range?: string | null;
                "If-Range"?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description A manifest member, with its declared MIME type. Episode JSON uses the ordinary playback capture. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ReaderDocumentResponseOut"] | components["schemas"]["Data_ReaderCaptureDocumentOut_"] | components["schemas"]["Data_MediaOut_"] | components["schemas"]["Data_Union_ReaderCursorEmpty__ReaderCursorPositioned__ReaderCursorUnresolved__"] | components["schemas"]["Data_ReaderDocumentMapOut_"] | components["schemas"]["Data_ReaderCaptureDocumentMapOut_"] | components["schemas"]["Data_ReaderApparatusDetailOut_"] | components["schemas"]["Data_EpisodeDownloadOut_"];
                    "application/octet-stream": string;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    manifest_pins_manifest_get: {
        parameters: {
            query: {
                ref: string;
                selection: "publication" | "episode" | "transcript";
                manifest_id: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_PinManifest_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    verify_pins_migration_verify_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MigrationRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_MigrationReceipt_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    capture_playback_snapshot_playback_snapshot_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PlaybackSnapshotRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_PlaybackSnapshotOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    resolve_podcast_episode_podcast_episodes_resolve_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PodcastResolveRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_PodcastEpisodeResolveOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_podcast_settings_podcasts__podcast_id__settings_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                podcast_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_PodcastPlaybackSettingsOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    put_podcast_settings_podcasts__podcast_id__settings_put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                podcast_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PodcastPlaybackSettingsRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_PodcastPlaybackSettingsOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_public_resource_share_public_resource_share_get: {
        parameters: {
            query?: never;
            header?: {
                "X-Nexus-Share-Token"?: string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_PublicShareOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_public_resource_share_apparatus_public_resource_share_apparatus__ordinal__get: {
        parameters: {
            query?: {
                expected_identity?: string | null;
            };
            header?: {
                "X-Nexus-Share-Token"?: string;
            };
            path: {
                ordinal: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_PublicApparatusOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_public_resource_share_asset_public_resource_share_assets__ordinal__get: {
        parameters: {
            query?: {
                expected_identity?: string | null;
            };
            header?: {
                "X-Nexus-Share-Token"?: string;
            };
            path: {
                ordinal: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_public_resource_share_document_public_resource_share_document_get: {
        parameters: {
            query?: never;
            header?: {
                "X-Nexus-Share-Token"?: string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_Annotated_Union_ReaderTextDocumentOut__ReaderCaptureDocumentOut__ReaderPartDocumentOut__ReaderTranscriptDocumentOut__ReaderPdfDocumentOut___FieldInfo_annotation_NoneType__required_True__discriminator__kind____"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_public_resource_share_file_public_resource_share_file_get: {
        parameters: {
            query?: never;
            header?: {
                "X-Nexus-Share-Token"?: string;
                Range?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_readiness_readyz_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_HealthStatus_Literal__ready____"];
                };
            };
            /** @description Service Unavailable */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_HealthStatus_Literal__unavailable____"];
                };
            };
        };
    };
    query_remote_children_resource_graph_connections_children_query_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RemoteChildrenRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_RemoteChildrenOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    query_connections_resource_graph_connections_query_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ConnectionQueryRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ConnectionIndexOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    resolve_connections_resource_graph_connections_resolve_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ConnectionResolveRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ConnectionResolveOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    remove_fact_resource_graph_facts__edge_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                edge_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    resolve_source_target_resource_items_source_targets_resolve_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ResolveSourceTargetRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_SourceTargetOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    ranked_resource_targets_resource_items_targets_ranked_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ResourceTargetSearchRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    search_resource_targets_resource_items_targets_search_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ResourceTargetSearchRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ResourceTargetSearchResponse_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_resource_item_resource_items__resource_ref__get: {
        parameters: {
            query?: {
                excerpt_mode?: "compact" | "full";
                reading_media_id?: string | null;
                expected_capture_revision?: string | null;
            };
            header?: never;
            path: {
                resource_ref: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ResourceItemOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_resource_actions_resource_items__resource_ref__actions_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                resource_ref: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ResourceActionsOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_resource_shares_resource_items__resource_ref__shares_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                resource_ref: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ResourceShareSnapshotOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_resource_share_resource_items__resource_ref__shares_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                resource_ref: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateResourceShareRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_CreateResourceShareOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    delete_resource_share_resource_shares__grant_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                grant_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    search_search_get: {
        parameters: {
            query: {
                phase: "lexical" | "hybrid";
                view?: "resources" | "passages";
                cursor?: string | null;
                limit?: number;
                /** @description Search query string */
                q?: string;
                /** @description all, media:<id> or library:<id> */
                scope?: string;
                /** @description Comma-separated kinds; omitted means all, empty means none */
                kinds?: string | null;
                /** @description Comma-separated document formats */
                formats?: string | null;
                /** @description Comma-separated contributor handles */
                authors?: string | null;
                /** @description Comma-separated contributor credit roles */
                roles?: string | null;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SearchResourcesResponse"] | components["schemas"]["SearchPassagesResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    search_preview_search_preview_get: {
        parameters: {
            query: {
                phase: "direct" | "lexical" | "hybrid";
                /** @description Search query string */
                q?: string;
                /** @description all, media:<id> or library:<id> */
                scope?: string;
                /** @description Comma-separated kinds; omitted means all, empty means none */
                kinds?: string | null;
                /** @description Comma-separated document formats */
                formats?: string | null;
                /** @description Comma-separated contributor handles */
                authors?: string | null;
                /** @description Comma-separated contributor credit roles */
                roles?: string | null;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SearchPreviewResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    stream_chat_run_events_stream_chat_runs__run_id__events_get: {
        parameters: {
            query?: {
                after?: number;
            };
            header?: never;
            path: {
                run_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    post_client_defect_telemetry_client_defects_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ClientDefectRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ClientDefectAccepted_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    search_users_users_search_get: {
        parameters: {
            query: {
                q: string;
                limit?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_list_UserSearchOut__"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_version_version_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_RuntimeIdentity_"];
                };
            };
        };
    };
    read_save_state_x_captures_save_state_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["XPostSaveStateRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_XPostSaveStateOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    read_archive_x_captures__capture_id__archive_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                capture_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_XCaptureArchiveOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    read_asset_x_captures__capture_id__assets__asset_key__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                capture_id: string;
                asset_key: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    read_capture_map_x_captures__capture_id__document_map_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                capture_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ReaderCaptureDocumentMapOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    read_capture_x_captures__capture_id__reader_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                capture_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_ReaderCaptureDocumentOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_capture_cursor_x_captures__capture_id__reader_state_get: {
        parameters: {
            query?: {
                expected_identity?: string | null;
            };
            header?: never;
            path: {
                capture_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_Union_ReaderCursorEmpty__ReaderCursorPositioned__ReaderCursorUnresolved__"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    put_capture_cursor_x_captures__capture_id__reader_state_put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                capture_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CaptureCursorWrite"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_Union_ReaderCursorEmpty__ReaderCursorPositioned__ReaderCursorUnresolved__"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    retry_archive_x_captures__capture_id__retry_images_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                capture_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RetryXCaptureRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Data_XCaptureArchiveOut_"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
}
