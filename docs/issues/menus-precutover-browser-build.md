# the signed pre-cutover browser run stopped at the web build

the detached run of `d7dce3ada` installed its locked dependencies and brought up the owned lab services. the production web build returned 1 before any browser case or oracle comparison ran. the inner cleanup removed the runtime and the private build log before it had been copied. the wrapper retained the tracked checkout because the mac virtualization process still has open file handles under it.

the retry uses the same source SHA and copies the actual build log into the named evidence directory before scratch cleanup. close this once the production build and both signed groups run, and report the verdict and scratch removal separately.
