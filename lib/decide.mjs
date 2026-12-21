/**
 * Pure decision and prompt logic for pi-recap.
 *
 * No Pi imports and no I/O: this module is unit-testable with plain Node.
 */

/** Prompts that are pure greetings or acknowledgements: never worth a recap. */
const ACK_PHRASES = new Set([
	"hola",
	"hi",
	"hello",
	"hey",
	"buenas",
	"buenos dias",
	"buenas tardes",
	"buenas noches",
	"gracias",
	"muchas gracias",
	"thanks",
	"thank you",
	"thx",
	"ok",
	"okay",
	"vale",
	"perfecto",
	"genial",
	"bien",
	"si",
	"no",
	"sigue",
	"continua",
	"adelante",
	"entendido",
	"claro",
	"de acuerdo",
	"listo",
	"yes",
	"cool",
	"great",
	"nice",
	"done",
]);

/** A turn with no tool calls and an answer shorter than this is small talk. */
export const SMALL_TALK_MAX_CHARS = 200;

/** System prompt for the recap call. Mirrors the shape Claude Code uses:
 *  1-2 plain sentences, under 40 words, goal + current task + next action. */
export const RECAP_SYSTEM_PROMPT = `You recap a coding session for the user, who just looked away. Write 1-2 plain sentences, under 40 words, no markdown. Lead with the overall goal and current task, then the one next action. Skip root-cause narrative, internal details, secondary to-dos, and em-dash tangents. Write in the same language as the user's latest message.`;

/** Lowercase, strip accents and punctuation, collapse whitespace. */
export function normalizePrompt(text) {
	return String(text ?? "")
		.toLowerCase()
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/[^a-z0-9\s]/g, " ")
		.replace(/\s+/g, " ")
		.trim();
}

/** True when the prompt is a bare greeting or acknowledgement. */
export function isAckOrGreeting(text) {
	const norm = normalizePrompt(text);
	if (!norm) return true;
	return ACK_PHRASES.has(norm);
}

/** Stable signature for duplicate detection between consecutive turns. */
export function turnSignature(turn) {
	const user = normalizePrompt(turn?.userText).slice(0, 120);
	const assistant = normalizePrompt(turn?.assistantText).slice(0, 160);
	return `${user}::${assistant}`;
}

/**
 * Decide whether a completed turn deserves a recap.
 *
 * @param {{userText?: string, assistantText?: string, toolCallCount?: number, stopReason?: string, aborted?: boolean}} turn
 * @param {string | undefined} previousSignature
 * @returns {{generate: boolean, reason: string}}
 */
export function shouldRecap(turn, previousSignature) {
	if (!turn) return { generate: false, reason: "no-turn" };

	const stopReason = turn.stopReason ?? "stop";
	if (turn.aborted || stopReason === "error" || stopReason === "aborted") {
		return { generate: false, reason: "turn-failed" };
	}
	if (isAckOrGreeting(turn.userText)) {
		return { generate: false, reason: "greeting" };
	}
	const assistantText = String(turn.assistantText ?? "");
	if ((turn.toolCallCount ?? 0) === 0 && assistantText.length < SMALL_TALK_MAX_CHARS) {
		return { generate: false, reason: "small-talk" };
	}
	if (previousSignature && turnSignature(turn) === previousSignature) {
		return { generate: false, reason: "duplicate" };
	}
	return { generate: true, reason: "work" };
}

/** Build the single user message handed to the recap model. */
export function buildContextText(history, currentTurn) {
	const lines = [];
	const recent = Array.isArray(history) ? history.slice(-6) : [];
	if (recent.length > 0) {
		lines.push("Recent turns:");
		for (const item of recent) {
			lines.push(`- ${item}`);
		}
		lines.push("");
	}
	lines.push("Current turn:");
	lines.push(`User: ${truncate(currentTurn.userText, 800)}`);
	lines.push(`Assistant: ${truncate(currentTurn.assistantText, 1200)}`);
	if ((currentTurn.toolCallCount ?? 0) > 0) {
		lines.push(`Tool calls: ${currentTurn.toolCallCount}`);
	}
	return lines.join("\n");
}

/** First non-empty line, markdown fences stripped, capped. */
export function cleanRecap(raw, maxChars = 240) {
	const stripped = String(raw ?? "")
		.replace(/```[\w-]*\n?/g, "")
		.replace(/```/g, "")
		.replace(/\s+/g, " ")
		.trim();
	if (!stripped) return "";
	return stripped.slice(0, maxChars).trim();
}

function truncate(text, max) {
	const value = String(text ?? "").replace(/\s+/g, " ").trim();
	return value.length > max ? `${value.slice(0, max)}…` : value;
}
