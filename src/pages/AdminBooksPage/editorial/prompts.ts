import texts from "./promptTexts.txt?raw";

const instructions = texts.trimEnd().split(/\r?\n---\r?\n/);

export function buildPrompt(step: 1 | 2 | 3 | 4 | 5 | 6, input: Record<string, unknown>): string {
  return `${instructions[step - 1]}\n${JSON.stringify(input)}`;
}
