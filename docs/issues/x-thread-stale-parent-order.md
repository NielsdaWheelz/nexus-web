# a detached thread import can place a reply before its saved parent

two imports can prepare evidence before either publishes. in a controlled provider packet accepted by the app, one worker captured parent `100` and reply `0100`. another captured `0100` and its reply `200`, and received an unavailable answer for `100`. publishing the complete parent first stored `[100, 0100]`. publishing the detached evidence second stored `[0100, 100, 200]`. the reader ordinals and description now lead with the reply. both membership rows and their captures survived.

the numeric ordering key ties on the first two exact ids. the detached evidence has no rank for the saved parent. the same result occurred on stock and on the acquisition ordering change, in independent real postgres transactions. differently padded ids are accepted by the app. ordinary provider emission of such a pair is unestablished.

resolved when the locked publication preserves the parent's established precedence in this schedule, admits the new reply, and retains exact capture identities and a stable order on repeat. check the converse where later evidence first reveals a new parent of a saved child, as well as separately edited captures.
