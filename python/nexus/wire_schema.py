"""OpenAPI for the Python and Rust operations and SSE event payloads.

``python -m nexus.wire_schema`` prints it as sorted JSON, with ``WIRE_REVISION`` as
``info["x-nexus-wire"]``. ``bun run gen:wire`` in apps/web generates both bindings.
The document comes from the route definitions and needs no runtime settings,
database, network or secrets.
"""

import argparse
import json
from pathlib import Path
from typing import Any
from urllib.parse import unquote

from fastapi._compat import (
    ModelField,
    get_definitions,
    get_flat_models_from_fields,
    get_model_name_map,
)
from fastapi.encoders import jsonable_encoder
from fastapi.openapi.models import OpenAPI
from fastapi.openapi.utils import get_fields_from_routes, get_openapi_path
from fastapi.routing import APIRoute
from pydantic import TypeAdapter
from pydantic.fields import FieldInfo

from nexus.api.edge import WIRE_REVISION
from nexus.api.routes import create_api_router
from nexus.responses import Data, ErrorEnvelope
from nexus.schemas.authored import (
    SnapshotFooter,
    SnapshotHeader,
    SnapshotLink,
    SnapshotPassage,
    SnapshotResource,
    SnapshotSourceStub,
)
from nexus.schemas.chat import (
    ChatRunAssistantTextDeltaEventPayload,
    ChatRunDoneEventPayload,
    ChatRunExecutionOut,
    ChatRunToolCallStartEventOut,
    ChatRunToolResultEventOut,
)
from nexus.schemas.collection_index import CollectionIndex
from nexus.schemas.library import LibraryOut
from nexus.schemas.resource_search import TargetPageComplete, TargetPageFailure
from nexus.services.resource_graph.refs import ResourceScheme
from nexus.services.search.query import DiscoveryKind

# Every model whose JSON is an SSE `data:` frame as-is (api/routes/stream.py),
# Tool events use their public projections;
# stored audit models never describe the wire.
STREAM_PAYLOADS = (
    TargetPageComplete,
    TargetPageFailure,
    SnapshotHeader,
    SnapshotResource,
    SnapshotLink,
    SnapshotPassage,
    SnapshotSourceStub,
    SnapshotFooter,
    ChatRunToolCallStartEventOut,
    ChatRunToolResultEventOut,
    ChatRunAssistantTextDeltaEventPayload,
    ChatRunDoneEventPayload,
    ChatRunExecutionOut,
)
RUST_OPERATION = Path(__file__).resolve().parents[2] / "rust/server/src/library-index.json"


def wire_schema() -> dict[str, Any]:
    router = create_api_router()
    fields = get_fields_from_routes(router.routes)
    # A single batch keeps the Rust response and SSE refs in the same name space
    # as the models from mounted Python handlers.
    fields.extend(
        ModelField(
            field_info=FieldInfo(annotation=model),
            name=model.__name__,
            mode="serialization",
        )
        for model in (*STREAM_PAYLOADS, Data[CollectionIndex[LibraryOut]], ErrorEnvelope)
    )
    flat_models = get_flat_models_from_fields(fields, known_models=set())
    model_name_map = get_model_name_map(flat_models)
    field_mapping, definitions = get_definitions(fields=fields, model_name_map=model_name_map)
    paths: dict[str, dict[str, Any]] = {}
    security_schemes: dict[str, Any] = {}
    operation_ids: set[str] = set()

    def add(path: str, method: str, operation: dict[str, Any]) -> None:
        methods = paths.setdefault(path, {})
        operation_id = operation["operationId"]
        if method in methods or operation_id in operation_ids:
            raise ValueError(f"Duplicate OpenAPI operation {method.upper()} {path}: {operation_id}")
        methods[method] = operation
        operation_ids.add(operation_id)

    for route in router.routes:
        if not isinstance(route, APIRoute):
            continue
        result = get_openapi_path(
            route=route,
            operation_ids=set(),
            model_name_map=model_name_map,
            field_mapping=field_mapping,
        )
        if result:
            path, security, path_definitions = result
            for method, operation in path.items():
                add(route.path_format, method, operation)
            security_schemes.update(security)
            definitions.update(path_definitions)
    definitions["ResourceScheme"] = TypeAdapter(ResourceScheme).json_schema()
    definitions["DiscoveryKind"] = TypeAdapter(DiscoveryKind).json_schema()
    components: dict[str, dict[str, Any]] = {
        "schemas": {name: definitions[name] for name in sorted(definitions)}
    }
    if security_schemes:
        components["securitySchemes"] = security_schemes
    rust = json.loads(RUST_OPERATION.read_text(encoding="utf-8"))
    add(rust["path"], rust["method"], rust["operation"])
    document = jsonable_encoder(
        OpenAPI.model_validate(
            {
                "openapi": "3.1.0",
                "info": {"title": "Nexus API", "version": "0.1.0", "x-nexus-wire": WIRE_REVISION},
                "paths": paths,
                "components": components,
            }
        ),
        by_alias=True,
        exclude_none=True,
    )
    _check_refs(document, document)
    return document


def _check_refs(value: Any, document: dict[str, Any]) -> None:
    if isinstance(value, dict):
        if "$ref" in value:
            reference = value["$ref"]
            target: Any = document
            if not reference.startswith("#/"):
                raise ValueError(f"Expected an internal OpenAPI reference: {reference}")
            for part in unquote(reference[2:]).split("/"):
                key = part.replace("~1", "/").replace("~0", "~")
                if not isinstance(target, dict) or key not in target:
                    raise ValueError(f"Unresolved OpenAPI reference: {reference}")
                target = target[key]
        for item in value.values():
            _check_refs(item, document)
    elif isinstance(value, list):
        for item in value:
            _check_refs(item, document)


if __name__ == "__main__":
    from nexus.rust_wire import rust_bindings

    parser = argparse.ArgumentParser()
    parser.add_argument("--rust", nargs="?", const="-", type=Path)
    args = parser.parse_args()
    schema = wire_schema()
    if args.rust == Path("-"):
        print(rust_bindings(schema))
    else:
        if args.rust is not None:
            args.rust.write_text(rust_bindings(schema) + "\n", encoding="utf-8")
        print(json.dumps(schema, indent=1, sort_keys=True, ensure_ascii=False))
