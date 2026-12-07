# hosted checks exhaust the five-minute job

the last required check on #1212 and the first docs-only head of #1213 both reached the job’s five-minute limit. github cancelled `scripts/test` before it returned a verdict. on the docs head the last recorded step had reached migration head `0364`. both runs used the published workflow. [implementation run](https://github.com/NielsdaWheelz/nexus-web/actions/runs/47903418309/job/146922186109) · [docs run](https://github.com/NielsdaWheelz/nexus-web/actions/runs/47907533099/job/146935936049)

close when the full required check finishes on a freshly provisioned hosted runner within its declared budget. keep all existing checks. [workflow](../../.github/workflows/ci.yml)
