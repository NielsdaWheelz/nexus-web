/** Source discovery has no library scope. */
export const feedDirectories = {
  podcast: { verb: "BrowsePodcasts", href: "/browse?kind=Podcast" },
  article: { verb: "BrowseFeeds", href: "/browse?kind=Feed" },
} as const;
