/**
 * pi-recap — automatic one-line session recap for the pi coding agent.
 *
 * After each turn that did real work, one small call to the session model
 * produces a 1-2 line recap of what you asked and what pi did, rendered in
 * a widget below the editor. Greetings, small talk, failed turns and
 * repeated turns are skipped.
 *
 * No shortcuts, no session-name changes, no extra dependencies.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { stream } from "@earendil-works/pi-ai";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {
	buildContextText,
	cleanRecap,
	RECAP_SYSTEM_PROMPT,
	shouldRecap,
	turnSignature,
} from "./lib/decide.mjs";

const WIDGET_KEY = "pi-recap";
const MAX_ENTRIES = 4;
const MAX_TOKENS = 200;
const TIMEOUT_MS = 20_000;
const LINE_WIDTH = 78;

const DEBUG = !!process.env.PI_RECAP_DEBUG;
const DEBUG_LOG = path.join(os.tmpdir(), "pi-recap-debug.log");

function debug(message: string): void {
	if (!DEBUG) return;
	try {
		fs.appendFileSync(DEBUG_LOG, `${new Date().toISOString()} ${message}\n`);
	} catch {
		// best effort only
	}
}

type Turn = {
	userText: string;
	assistantText: string;
	toolCallCount: number;
	stopReason?: string;
	aborted?: boolean;
};

type RecapEntry = { text: string; ts: number };
type SessionState = { entries: RecapEntry[]; lastSignature?: string };

function sid(ctx: any): string {
	return ctx.sessionManager.getSessionId();
}

function extractText(content: unknown): string {
	if (typeof content === "string") return content.trim();
	if (!Array.isArray(content)) return "";
	const parts: string[] = [];
	for (const part of content as any[]) {
		if (part?.type === "text" && typeof part.text === "string") {
			parts.push(part.text.trim());
		}
	}
	return parts.join(" ").trim();
}

function countToolCalls(content: unknown): number {
	if (!Array.isArray(content)) return 0;
	let count = 0;
	for (const part of content as any[]) {
		const type = String(part?.type ?? "");
		if (type.toLowerCase().includes("tool")) count++;
	}
	return count;
}

/** Read the last user turn (and a short history) from the session branch. */
function readTurn(ctx: any): { turn: Turn; history: string[] } {
	const messages: any[] = [];
	for (const entry of ctx.sessionManager.getBranch()) {
		if (entry?.type === "message" && entry.message) messages.push(entry.message);
	}

	let lastUser = -1;
	for (let i = messages.length - 1; i >= 0; i--) {
		if (messages[i]?.role === "user") {
			lastUser = i;
			break;
		}
	}

	const history: string[] = [];
	const historyEnd = lastUser >= 0 ? lastUser : messages.length;
	for (const msg of messages.slice(0, historyEnd)) {
		if (msg.role !== "user" && msg.role !== "assistant") continue;
		const text = extractText(msg.content);
		if (!text) continue;
		const role = msg.role === "assistant" ? "Assistant" : "User";
		history.push(`${role}: ${text.slice(0, 400)}`);
	}

	const userText = lastUser >= 0 ? extractText(messages[lastUser].content) : "";
	const after = lastUser >= 0 ? messages.slice(lastUser + 1) : [];

	let assistantText = "";
	let toolCallCount = 0;
	let stopReason: string | undefined;
	let aborted = false;
	for (const msg of after) {
		if (msg?.role !== "assistant") continue;
		toolCallCount += countToolCalls(msg.content);
		const text = extractText(msg.content);
		if (text) assistantText = text;
		if (msg.stopReason) stopReason = msg.stopReason;
		if (msg.stopReason === "aborted") aborted = true;
	}

	return {
		turn: { userText, assistantText, toolCallCount, stopReason, aborted },
		history,
	};
}

function wrap(text: string, width: number): string[] {
	const words = text.split(/\s+/).filter(Boolean);
	const lines: string[] = [];
	let line = "";
	for (const word of words) {
		if (!line) {
			line = word;
			continue;
		}
		if (line.length + 1 + word.length <= width) {
			line += ` ${word}`;
		} else {
			lines.push(line);
			line = word;
		}
	}
	if (line) lines.push(line);
	return lines;
}

function render(ctx: any, entries: RecapEntry[]): void {
	if (!ctx.hasUI) return;
	const lines: string[] = [];
	for (const entry of entries.slice(-MAX_ENTRIES)) {
		lines.push(...wrap(`↳ ${entry.text}`, LINE_WIDTH));
	}
	debug(`render ${lines.length} line(s)`);
	ctx.ui.setWidget(WIDGET_KEY, lines, { placement: "belowEditor" });
}

async function requestRecap(model: any, auth: any, contextText: string, sessionId: string): Promise<string> {
	let text = "";
	const consume = (async () => {
		const events = stream(
			model,
			{
				messages: [
					{
						role: "user" as const,
						content: [{ type: "text" as const, text: contextText }],
						timestamp: Date.now(),
					},
				],
				systemPrompt: RECAP_SYSTEM_PROMPT,
			},
			{
				apiKey: auth.apiKey,
				headers: auth.headers ?? {},
				maxTokens: MAX_TOKENS,
				temperature: 0,
				sessionId,
			},
		);
		for await (const event of events as any) {
			if (event.type === "text_delta") text += event.delta;
			else if (event.type === "text_end" && !text && typeof event.content === "string") text = event.content;
			else if (event.type === "done" && !text) text = extractText(event.message?.content);
			else if (event.type === "error") throw new Error("provider error");
		}
		return text;
	})();

	const timeout = new Promise<string>((resolve) => {
		const timer = setTimeout(() => resolve(""), TIMEOUT_MS);
		(timer as any).unref?.();
	});

	try {
		return await Promise.race([consume, timeout]);
	} catch {
		return "";
	}
}

async function generateRecap(ctx: any, state: SessionState, turn: Turn, history: string[]): Promise<boolean> {
	const model = ctx.model;
	if (!model) {
		debug("no session model");
		return false;
	}

	let auth: any;
	try {
		auth = await ctx.modelRegistry.getApiKeyAndHeaders(model);
	} catch (error) {
		debug(`auth lookup failed: ${String(error)}`);
		return false;
	}
	if (!auth?.ok || !auth.apiKey) {
		debug(`auth not ok for ${model.id}`);
		return false;
	}

	const text = await requestRecap(model, auth, buildContextText(history, turn), sid(ctx));
	const cleaned = cleanRecap(text);
	if (!cleaned) {
		debug(`empty recap from ${model.id}`);
		return false;
	}
	debug(`recap from ${model.id}: ${cleaned}`);

	state.entries.push({ text: cleaned, ts: Date.now() });
	if (state.entries.length > MAX_ENTRIES) {
		state.entries.splice(0, state.entries.length - MAX_ENTRIES);
	}
	render(ctx, state.entries);
	return true;
}

export default function (pi: ExtensionAPI) {
	const sessions = new Map<string, SessionState>();

	const stateFor = (id: string): SessionState => {
		let state = sessions.get(id);
		if (!state) {
			state = { entries: [] };
			sessions.set(id, state);
		}
		return state;
	};

	pi.on("session_start", (_event, ctx) => {
		const id = sid(ctx);
		sessions.set(id, { entries: [] });
		if (ctx.hasUI) ctx.ui.setWidget(WIDGET_KEY, undefined);
	});

	pi.on("session_shutdown", (_event, ctx) => {
		sessions.delete(sid(ctx));
	});

	pi.on("agent_end", (_event, ctx) => {
		if (!ctx.hasUI) return;
		const state = stateFor(sid(ctx));
		const { turn, history } = readTurn(ctx);
		const decision = shouldRecap(turn, state.lastSignature);
		debug(`agent_end: ${decision.generate ? "generate" : "skip"} (${decision.reason}) tools=${turn.toolCallCount} answer=${turn.assistantText.length}`);
		if (!decision.generate) return;
		state.lastSignature = turnSignature(turn);
		void generateRecap(ctx, state, turn, history);
	});

	pi.registerCommand("recap", {
		description: "Generate a session recap now",
		handler: async (_args, ctx) => {
			if (!ctx.hasUI) return;
			const state = stateFor(sid(ctx));
			const { turn, history } = readTurn(ctx);
			if (!turn.userText && !turn.assistantText) {
				ctx.ui.notify("pi-recap: nothing to recap yet", "info");
				return;
			}
			debug("manual /recap");
			const ok = await generateRecap(ctx, state, turn, history);
			if (!ok) ctx.ui.notify("pi-recap: recap failed (set PI_RECAP_DEBUG=1 for details)", "warning");
		},
	});
}
