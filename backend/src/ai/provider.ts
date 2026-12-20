import { groq } from '@ai-sdk/groq';
import { createOpenRouter } from '@openrouter/ai-sdk-provider';

export function getLearningModel() {
    const provider = process.env.AI_PROVIDER ?? 'groq';

    if (provider === 'groq') {
        if (!process.env.GROQ_API_KEY) {
            throw new Error('GROQ_API_KEY is missing');
        }

        return groq(
            process.env.AI_MODEL ?? 'openai/gpt-oss-120b'
        );
    }

    if (provider === 'openrouter') {
        if (!process.env.OPENROUTER_API_KEY) {
            throw new Error('OPENROUTER_API_KEY is missing');
        }

        const model = process.env.AI_MODEL ?? 'openrouter/free';

        if (model !== 'openrouter/free' && !model.endsWith(':free')) {
            throw new Error('Only free OpenRouter models are allowed');
        }

        const openrouter = createOpenRouter({
            apiKey: process.env.OPENROUTER_API_KEY
        });

        return openrouter.chat(model);
    }

    throw new Error('Unsupported AI provider');
}
