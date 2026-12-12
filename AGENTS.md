# Gift Helper
- always keep this file correct and up to date
- must use terse language
- never commit (or push) unless explicitly asked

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

## Decisions
- single admin, password in `config.json`; cookie auth (HMAC, secret in db)
- people: name + free-text facts, reused across sessions
- session: title, person, free-text facts (notes), llm, questionnaire language
- questionnaire: admin sets first 2 questions (or AI-suggests them) + question count; shareable link `/q/<token>`
- look-ahead: while recipient is on Q N, server generates Q N+1 (from answers 1..N-1); failed generations retry when recipient polls
- question types: single, multi, this_or_that, rating 1-5; always skippable; no free text
- "disguise" (default on): quiz must not reveal it's about a gift
- suggestions: title + reason only, star / dismiss feeds next generation
- extract facts: per questionnaire (needs >=1 non-skipped answer), AI distils answers into short English facts, each targeted `person` (lasting) or `session` (occasion); skips known/duplicate facts; admin reviews (tick, edit, retarget) then `POST /sessions/:id/facts/append` saves
- per-session chat with the AI (sees all facts, answers, ideas)
- recipient only ever hits `/api/public/*`: never facts, suggestions or chat

## Architecture
- `src/server`: express 5, `node:sqlite` (`data/gift-helper.db`), config in `config.ts`
- `src/client`: react + vite + react-router SPA (admin + `/q/:token` quiz)
- `src/shared/types.ts`: DTOs + spec/answer validation, used by both
- llm: `anthropic` provider uses `@anthropic-ai/sdk` structured outputs; `openai` provider = any OpenAI-compatible `/chat/completions` (OpenAI, OpenRouter, Ollama)
- prompts in `src/server/prompts.ts`; pipeline in `src/server/questionnaire.ts`
- docker: `start.sh` builds + runs with `--network host` (host localhost + LAN reachable); mounts `config.json` (ro) + `data/`; app listens on `bindAddress:port`
- app reads `--home <dir>` for config + data (Dockerfile sets `/home-dir`, else cwd)

## Dev
- `npm run dev:server` (needs `config.json` in cwd) + `npm run dev` (vite, proxies `/api` to :8480)
- `npm run typecheck`, `npm run build`
