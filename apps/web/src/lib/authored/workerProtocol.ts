/** Local message contract only. The shared worker name and the replica on disk stay stable. */
export const LOCAL_WORKER_REVISION = 1;

export const authoredBrowserDatabase = (accountId: string) => "nexus-authored-" + accountId;
