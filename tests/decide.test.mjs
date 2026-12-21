import test from "node:test";
import assert from "node:assert/strict";
import {
	buildContextText,
	cleanRecap,
	isAckOrGreeting,
	normalizePrompt,
	shouldRecap,
	turnSignature,
} from "../lib/decide.mjs";

const workTurn = {
	userText: "Revisa el paquete pi-recap y dime si vale la pena instalarlo",
	assistantText:
		"Lo he revisado: tiene un conflicto de atajo con ctrl+shift+r y sobrescribe el nombre de sesión, así que recomiendo no instalarlo y hacer uno propio.",
	toolCallCount: 3,
	stopReason: "stop",
};

test("normalizePrompt strips accents, punctuation and extra spaces", () => {
	assert.equal(normalizePrompt("  ¡Hola,  Verdu! "), "hola verdu");
});

test("greetings and acknowledgements are detected", () => {
	for (const text of ["hola", "Hola!", "gracias", "OK", "vale", "perfecto", "sí", "no", "thx", "done"]) {
		assert.equal(isAckOrGreeting(text), true, text);
	}
	assert.equal(isAckOrGreeting("revisa el paquete"), false);
});

test("a greeting-only turn is skipped", () => {
	const turn = { userText: "hola", assistantText: "Hola, ¿en qué puedo ayudarte?", toolCallCount: 0 };
	assert.deepEqual(shouldRecap(turn, undefined), { generate: false, reason: "greeting" });
});

test("a short answer with no tool calls is small talk", () => {
	const turn = { userText: "¿qué tal?", assistantText: "Todo bien.", toolCallCount: 0 };
	assert.deepEqual(shouldRecap(turn, undefined), { generate: false, reason: "small-talk" });
});

test("a long answer with no tool calls still gets a recap", () => {
	const turn = {
		userText: "explica cómo funciona el recap",
		assistantText: "x".repeat(250),
		toolCallCount: 0,
	};
	assert.deepEqual(shouldRecap(turn, undefined), { generate: true, reason: "work" });
});

test("a turn that used tools gets a recap", () => {
	assert.deepEqual(shouldRecap(workTurn, undefined), { generate: true, reason: "work" });
});

test("failed or aborted turns are skipped", () => {
	assert.deepEqual(
		shouldRecap({ ...workTurn, stopReason: "error" }, undefined),
		{ generate: false, reason: "turn-failed" },
	);
	assert.deepEqual(
		shouldRecap({ ...workTurn, stopReason: "aborted" }, undefined),
		{ generate: false, reason: "turn-failed" },
	);
	assert.deepEqual(
		shouldRecap({ ...workTurn, aborted: true }, undefined),
		{ generate: false, reason: "turn-failed" },
	);
});

test("a repeated turn is skipped as duplicate", () => {
	const signature = turnSignature(workTurn);
	assert.deepEqual(shouldRecap(workTurn, signature), { generate: false, reason: "duplicate" });
});

test("buildContextText includes history and current turn", () => {
	const text = buildContextText(["User: antes\nAssistant: hecho"], workTurn);
	assert.match(text, /Recent turns:/);
	assert.match(text, /User: antes/);
	assert.match(text, /Current turn:/);
	assert.match(text, /User: Revisa el paquete/);
	assert.match(text, /Tool calls: 3/);
});

test("cleanRecap strips fences and collapses whitespace", () => {
	assert.equal(cleanRecap("```\nPediste X. Hecho Y.\n```"), "Pediste X. Hecho Y.");
	assert.equal(cleanRecap("  una   línea  "), "una línea");
	assert.equal(cleanRecap(""), "");
});

test("cleanRecap caps length", () => {
	const long = "a".repeat(400);
	assert.equal(cleanRecap(long, 100).length, 100);
});
