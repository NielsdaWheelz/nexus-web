# transcript request drops the uuid type

at `319de596b`, `schemas/podcast.py:112` accepts any string as the result's
media id. its sole constructor in `services/podcasts/transcription.py:56`
receives the validated uuid and converts it to text. the response schema also
declares only 200, although the route returns 202 when it enqueues work.

the current writer emits a canonical id. a new writer can construct an invalid
one undetected. preserve the uuid through the result and verify the generated
response format plus 200 and 202 against the actual request owner.
