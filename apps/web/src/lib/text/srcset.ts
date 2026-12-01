/** srcset candidates: a url (it may hold commas, never ends in one), then its
    descriptors up to the next comma. */
export const SRCSET_CANDIDATES = /[\s,]*(\S*[^\s,])(?:,+|([^,]*))/g;
