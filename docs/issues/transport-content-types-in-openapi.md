# eight transport responses advertise json

at `319de596b`, the generated api schema labels eight successful file or stream
responses as json with an empty schema. the ordinary clients use the real
transport, but the generated contract can mislead a new consumer.

the affected reads are authored snapshot, feeds opml, media image, epub asset,
public share asset and file, chat run events, and x capture asset. their owners
serve ndjson, xml, negotiated binary content, pdf or an event stream. resolve
when the schema describes the actual successful media types and relevant range
responses, and the existing download and streaming contracts still hold.
