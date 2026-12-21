import test from "node:test";
import assert from "node:assert/strict";
import { buildRecapBox } from "../lib/box.mjs";

test("every box line has exactly the requested width", () => {
	const text = "Pediste revisar el formato del recap. Ajusté el render a gris dim. Siguiente: validar en la sesión.";
	for (const width of [24, 40, 60, 79, 100]) {
		const box = buildRecapBox(text, width);
		assert.equal(box.compact, false, `width ${width}`);
		const top = `${box.topLead}${box.label}${box.topRest}`;
		assert.equal(top.length, width, `top width ${width}`);
		assert.equal(box.bottom.length, width, `bottom width ${width}`);
		for (const line of box.body) {
			assert.equal(line.length, width, `body width ${width}: ${line}`);
		}
	}
});

test("text wraps inside the box without losing words", () => {
	const text = "uno dos tres cuatro cinco seis siete ocho nueve diez once doce";
	const box = buildRecapBox(text, 30);
	const joined = box.body.map((l) => l.slice(2, -2).trim()).join(" ");
	assert.equal(joined, text);
	assert.ok(box.body.length > 1);
});

test("narrow widths fall back to the compact form", () => {
	const box = buildRecapBox("hola mundo", 10);
	assert.equal(box.compact, true);
	assert.ok(box.body[0].startsWith("↳ "));
});
