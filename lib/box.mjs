/**
 * Box layout for the recap row. Pure string math: every returned line has
 * exactly `width` cells so the right border always aligns.
 */

const MIN_WIDTH = 24;

function wrap(text, width) {
	const words = String(text ?? "").split(/\s+/).filter(Boolean);
	const lines = [];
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
	return lines.length > 0 ? lines : [""];
}

function dashFill(count) {
	if (count <= 0) return "";
	const units = Math.floor(count / 2);
	const rest = count % 2;
	return `${"- ".repeat(units)}${rest ? "-" : ""}`;
}

/**
 * @param {string} text
 * @param {number} width
 * @returns {{compact: boolean, topLead?: string, label?: string, topRest?: string, body: string[], bottom?: string}}
 */
export function buildRecapBox(text, width) {
	const w = Math.max(1, Math.floor(width));
	if (w < MIN_WIDTH) {
		return { compact: true, body: wrap(text, Math.max(1, w - 2)).map((l) => `↳ ${l}`) };
	}

	const topLead = "╭ ";
	const label = "Recap";
	const topRest = ` ${dashFill(w - topLead.length - label.length - 2)}╮`;
	const inner = w - 4; // "│ " + inner + " │"
	const raw = String(text ?? "");
	const arrow = raw.startsWith("↳ ") ? "↳ " : "";
	const content = arrow ? raw.slice(2) : raw;
	const wrapped = wrap(content, inner - (arrow ? 2 : 0));
	const body = wrapped.map((line, index) => {
		const prefix = index === 0 ? arrow : arrow ? "  " : "";
		return `│ ${(prefix + line).padEnd(inner)} │`;
	});
	const bottom = `╰${dashFill(w - 2)}╯`;

	return { compact: false, topLead, label, topRest, body, bottom };
}
