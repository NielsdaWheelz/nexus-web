# passage search blocks unrelated api reads

the api runs one asyncio worker. ranked target search runs its synchronous
reader inside `AsyncSession.run_sync`. database awaits yield to the loop.
the source-window, selection, capture and scope helpers wait for one-shot node
children synchronously on that same thread.

a signed-in mac rehearsal at `73058c5fc` issued one ranked passage query
through the web gateway. a second, already connected http/2 client sent
`get /api/me` as source windowing began. it took 552 ms, versus 13 ms before
and 8 ms after the search. the profile spent 542 ms between client submission
and api entry, then finished in 10 ms. four consecutive native waits occupied
539 ms of that first interval. a 5 ms api loop timer went 545 ms between ticks.
the first verified passage arrived at the client after 1,388 ms. both passages
and the terminal frame arrived in order.

this was one instrumented request on 15 visible synthetic articles, one private
article and the local deterministic provider. process waits include startup,
encoding and scheduling. [first enabled picker frame](search-target-capture-repeats-source.md)
has a separate budget.

resolved when the same profile read can run during native passage processing,
the loop observes cancellation during the wait, and search still joins its
owned child and database cleanup. verify the same ordered frozen answers and
terminal frame on success, backend retirement on disconnect or deadline, and
the existing one-shot bounds for both ordinary and source-window inputs.
