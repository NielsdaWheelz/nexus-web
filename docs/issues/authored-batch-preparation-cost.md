# repeated merges during batch preparation

to look up one resource or link, `prepareChange` merges the starting corpus with the accumulated patches and computes every projection. as a batch grows, later lookups repeat earlier work. `lowerGraph` also encodes its growing change and merges the whole selected corpus after each intent. reversible graph admission can lower forward, undo and replay witnesses.

at `9eafd203e`, three unthrottled macbook bun runs prepared a batch of 192 distinct note creates, each containing “synthetic outline body”, against an empty corpus in 583–689 ms. the sealed change was 56,442 bytes. the final merge alone took 6 ms each time. lowering 960 moves of existing links at one parent took 422–576 ms per run. these kernel timings exceed the 400 ms interaction budget. the latency of a corresponding hosted or installed user gesture remains unmeasured.

resolve by measuring an ordinary reachable gesture through its durable receipt. if repeated preparation dominates, remove the repeated work and verify the same sealed changes, causal coverage, binding checks, first refusal and undo/redo behavior. rerun the kernel sizes and the user gesture on the same hosts to establish the effect.
