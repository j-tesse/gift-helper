# Gift Helper
- always keep this file correct and up to date
- must use terse language

## Summary
- web app, typescript, node.js and react.js
- main UI allows managing different sessions
- sessions can be sent to someone to gather information relevant for gifting
- can configure multiple LLMs, each session can have a different AI configured and it can be changed
- questionnaires sent out should focus on being easy to finish - not lengthy free text questions, just snappy option selects or ratings
- goal is to narrow down what to get
- main UI should list suggestions, the gift suggestions should not be shown to the person the gift is for (who answered the information gather requests)
- should run in a docker container
- add `start.sh`, `stop.sh` and `restart.sh` to manage the container ("start" should also (re-)build it)
- no configuration via env variables, it should all live in `config.json` (gitignored). on startup, if no config.json exists, just create a sample file and crash with human reable error message instructing to fill out config.json
