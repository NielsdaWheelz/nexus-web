# native playback compares occurrence uuid spellings

a playback occurrence is unique within its queue. android's
`PlaybackStore.validateQueue` parses the ids as uuids, then checks uniqueness
and cursor membership in a set of the original strings. the same uuid in lower
and upper case compares equal in the jdk and occupies two entries in that set.
the python queue model rejects the duplicate. the web native receiver requires
canonical lowercase rfc uuids. source and controls were checked at `106592a5f`.

normal web queue creation uses `crypto.randomUUID()`. no installed duplicate or
ordinary producer of noncanonical occurrence ids has been observed. establish
which spellings can reach the android command and restore paths. verify that
repeat media with distinct occurrences survives, the same occurrence cannot
enter twice, and queue, cursor and checkpoint round trip together. preserve
existing saved queues when choosing the decoding boundary.
