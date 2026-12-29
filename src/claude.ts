import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type { z } from 'zod';
import type { Config } from './data.ts';

type Message = Anthropic.Beta.BetaMessage;
type Params = Anthropic.Beta.MessageCreateParamsNonStreaming;
export type Send = (params: Params) => Promise<Message>;

export class OutOfBudget extends Error {}

/** Web search costs $10 for 1,000 searches. Opening pages is free, apart from their tokens. */
const SEARCH = 0.01;
/** Past this many pauses something is wrong, and every one costs money. */
const PAUSES = 6;

export class Claude {
	spent = 0;
	private config: Config;
	private send: Send;
	constructor(config: Config, send?: Send) {
		this.config = config;
		if (!config.prices[config.model]) throw new Error(`Add the price of ${config.model} to config.json, or the budget cannot be kept.`);
		const client = send ? null : new Anthropic();
		this.send = send ?? ((params) => client!.beta.messages.stream(params).finalMessage());
	}

	private count(usage: Message['usage']) {
		const [input, output] = this.config.prices[this.config.model];
		this.spent += ((usage.input_tokens + (usage.cache_creation_input_tokens ?? 0) * 1.25 + (usage.cache_read_input_tokens ?? 0) * 0.1) * input + usage.output_tokens * output) / 1e6 + (usage.server_tool_use?.web_search_requests ?? 0) * SEARCH;
	}

	/** Asks one question that Claude answers from the web, in the shape of `schema`. */
	async ask<T extends z.ZodType>(system: string, question: string, schema: T): Promise<z.infer<T>> {
		const { model, effort, searchesPerPlace, pagesPerPlace, budgetUsd } = this.config;
		const { type, schema: shape } = betaZodOutputFormat(schema);
		const params: Params = {
			model, max_tokens: 32_000,
			system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
			messages: [{ role: 'user', content: question }],
			output_config: { effort, format: { type, schema: shape } },
			tools: [
				{ type: 'web_search_20260318', name: 'web_search', max_uses: searchesPerPlace },
				{ type: 'web_fetch_20260318', name: 'web_fetch', max_uses: pagesPerPlace, max_content_tokens: 12_000 }
			],
			// The subject is crimes against children, so a safety filter may step in. Another model then finishes the answer. Haiku has no such stand-in.
			...(!model.includes('haiku') && { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const })
		};
		for (let attempt = 0; attempt < 2; attempt++) {
			let messages = params.messages, container: string | undefined;
			for (let pause = 0; pause <= PAUSES; pause++) {
				if (this.spent >= budgetUsd) throw new OutOfBudget(`The budget of $${budgetUsd} for one run is used up.`);
				const reply = await this.send({ ...params, messages, ...(container && { container }) });
				this.count(reply.usage);
				container = reply.container?.id ?? container;
				if (reply.stop_reason === 'pause_turn') { messages = [...messages, { role: 'assistant', content: reply.content }]; continue; }
				if (reply.stop_reason === 'schema_enforcement_failed') break;
				if (reply.stop_reason !== 'end_turn') throw new Error(`No usable answer: ${reply.stop_reason}`);
				const text = reply.content.filter((b) => b.type === 'text').at(-1)?.text;
				if (!text) throw new Error('No usable answer: it is empty');
				return schema.parse(JSON.parse(text));
			}
		}
		throw new Error('No usable answer after two tries');
	}
}
