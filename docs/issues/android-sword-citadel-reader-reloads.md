# android reader repeatedly reopens

on december 5, the server returned the full book four times in 29 seconds. android recorded the next process exit more than two minutes later. the owner also saw reloads on unsaved media.

the reader checked for a device copy on entry. when the downloads index or the saved edition could not be read, it opened the online copy. each background session check then closed and reopened that reader. the fix keeps the online copy open for the visit. a new visit checks for a download again.

an android webview replay opened an epub absent from the downloads index, scrolled it, and ran two session checks. when the index read failed, the old reader fetched the book three times and lost its place twice. the fix fetched it once and kept the same passage visible. with a readable index, both versions kept their place. a separate replay covered a failed saved manifest, a mismatched edition, and a healthy download.

handset verification remains open. reopen an affected unsaved item and the original book on the updated handset with existing downloads and reading positions intact. confirm that a background session check keeps the same passage visible. if the reader still restarts, capture the local index response and activity lifecycle at the first reload.
