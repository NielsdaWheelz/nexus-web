# historical document embed offsets need a data check

`document_embeds.source_start_offset` and `source_end_offset` are nullable
integers at schema 0350. the current embed writer and reader use
`canonical_start_offset` and `canonical_end_offset`. the orm fetches the
older pair with the entity, but no current product or operator consumer was
found. neither column has a default, constraint, index, trigger or stored
function dependency. the text-part reader's `source_start_offset` belongs
to a clipped reader unit and still translates its coordinates.

the november 29 mac census found two retained rehearsal archives at schema
0347. the single-book epub archive and the sealed migration fixture each had
zero document embed rows. both source and canonical counts were therefore
zero. those fixtures give no evidence about a populated installation.

before removing the columns, restore a verified, quiesced backup representative
of the current database into a disposable database. record the backup digest and
schema revision. count all embed rows, each source field's non-null values,
incomplete source pairs, and complete pairs that match or differ from the
canonical pair, including missing canonical values. emit aggregates only.
confirm external readers and upgrade procedures use the canonical fields.
retire the pair after proving it carries no unique retained coordinates, or
after the owner decides how to preserve those that differ.
