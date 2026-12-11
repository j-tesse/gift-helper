# Gift Helper

Figure out what to gift someone. Send them a short tap-only quiz whose questions adapt to their answers, then let an AI suggest gift ideas. The person never sees the ideas.

## Run

```sh
./start.sh     # builds + starts the container; first run writes config.json and exits
# fill out config.json, then:
./start.sh
./stop.sh
./restart.sh
```

Data lives in `data/` (SQLite). Put a reverse proxy in front of `bindAddress:port`.

## config.json

```json
{
  "port": 8480,
  "bindAddress": "127.0.0.1",
  "adminPassword": "…",
  "defaultLlm": "claude",
  "llms": [
    { "id": "claude", "name": "Claude Opus 5.5", "provider": "anthropic", "model": "claude-opus-5-5", "apiKey": "sk-ant-…", "effort": "low" },
    { "id": "gpt", "name": "OpenAI", "provider": "openai", "baseUrl": "https://api.openai.com/v1", "model": "…", "apiKey": "sk-…" },
    { "id": "ollama", "name": "Ollama", "provider": "openai", "baseUrl": "http://127.0.0.1:11434/v1", "model": "llama3.1" }
  ]
}
```

- `provider: "openai"` works with any OpenAI-compatible API (OpenAI, OpenRouter, Ollama…).
- `effort` (Anthropic only): `low` keeps question generation snappy.
- Container uses host networking: `127.0.0.1` / LAN addresses in `baseUrl` work as on the host.
- `bindAddress`: `127.0.0.1` = local reverse proxy only; `0.0.0.0` = whole LAN.
