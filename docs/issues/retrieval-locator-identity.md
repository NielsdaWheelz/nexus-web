# retrieval and authored code disagree on locator uuid spelling

eleven fields in `python/nexus/schemas/retrieval.py` accept `UUID | str`. when a caller supplies an uppercase uuid string, the retrieval model keeps its spelling on output. the shared authored validator in `node/authored/src/validate.ts` requires canonical lowercase identifiers or exact equality with a canonical owner reference. a locator can pass the first boundary and fail at the second.

at `c0188bd7b`, round-tripping 15 canonical field and tag combinations through the real retrieval model and authored validator succeeded. changing one uuid to uppercase at a time left twelve projected locators unacceptable to the authored validator. the two x capture fields and the highlight annotation id normalized successfully. the twelve cases cover eleven fields because audio and video share a model. this is a contract discrepancy. an installed malformed row or an ordinary producer of the discrepant spelling has yet to be demonstrated.

resolve when the two boundaries agree on the canonical projection, existing stored and pending captures retain their exact source, and reopening or replaying them succeeds. include web text, epub sections and fragments, notes, messages, pdf and playback. the similarly typed search context id can contain a contributor handle and must keep that meaning.
