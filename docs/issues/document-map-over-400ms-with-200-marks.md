# document maps exceed 400 ms with 200 highlights

opening the map for a media or its part can take more than 400 ms with 200 visible highlights. this predates prepared placement sources. [rule 3 of the reader contract](../reader.md#rules-for-all-three) sets the 400 ms wall-time budget for the first correct usable result.

reproduce with a web article and a part covering its text, 200 valid nonoverlapping highlight anchors, and one admitted viewer. time `write_reader_document_map` from entry until the last response byte is serialized. on 2026-12-10 the fixture held 1,834 canonical code points. main (`35d3e03dc`) and coordinates pr 3 each ran five cold and five warm samples in interleaved pairs against the same lab database and article. times below are milliseconds. parentheses show the range.

| reading | sample | main wall | main python cpu | main sql wall | pr 3 wall | pr 3 python cpu | pr 3 sql wall |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| media map | cold | 708 (553–837) | 421 | 231 | 642 (591–692) | 430 | 218 |
| media map | warm | 509 (454–604) | 294 | 216 | 552 (449–650) | 318 | 222 |
| part map | cold | 791 (648–1045) | 512 | 245 | 808 (728–866) | 528 | 238 |
| part map | warm | 735 (649–798) | 490 | 222 | 879 (634–1128) | 500 | 293 |

each media map made 48 sql calls and each part map 50. grant and reading-scope checks and x capture occurrence queries were among the slowest sql. the python process also spends hundreds of milliseconds constructing and serializing the map, including evidence rows and markers. pressure on the host widens wall-clock samples. the list alone is cheaper. main's first cold map run on a cap-sized article did not finish before postgres's idle-in-transaction limit. the pr 3 cap-sized map was not measured. the paired server series used the smaller fixture above.

resolved when the media and part maps complete within 400 ms wall time in five cold and five warm runs with 200 highlights on both the cap-sized article and the small fixture, preserving the same visible evidence and marker positions.
