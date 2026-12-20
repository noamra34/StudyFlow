# StudyFlow AI Provider - Sprint 2

## Provider evaluation

| Provider | Free allowance | Status |
| --- | --- | --- |
| Groq | 100 requests/day for GPT-OSS-120B | Selected, tested |
| Cloudflare Workers AI | 10,000 Neurons/day | Alternative |
| OpenRouter | 50 free requests/day | Adapter implemented, not tested |
| Gemini | Model and account dependent | Privacy limitations on free tier |

Limits may change. Use free accounts only; do not enable paid billing.

## Implementation

Vercel AI SDK provides the common model interface.

- provider.ts: configurable AI provider.
- learning-ai.ts: question generation and course-grounded chat.
- test-learning-ai.ts: live proof-of-concept using synthetic Hebrew content.

## Run the smoke test

Configure GROQ_API_KEY locally, then run:

pnpm --filter ./backend exec node scripts/test-learning-ai.ts

## Limitations

- No automatic paid fallback.
- API keys must remain server-side.
- Do not submit private student material before privacy and authorization approval.
- Long documents require chunking and quota management.
- AI output validation does not guarantee factual correctness.
- Database and API integration remain pending.

## Official references

https://console.groq.com/docs/rate-limits
https://console.groq.com/docs/your-data
https://developers.cloudflare.com/workers-ai/platform/pricing/
https://openrouter.ai/docs/faq
https://ai.google.dev/gemini-api/terms
https://ai-sdk.dev/

