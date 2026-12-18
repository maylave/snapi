import type { CreateAiNote } from './aiHandlers.js'

const patterns: [string, RegExp][] = [
	['python', /^(?:print\s*\(.*\)[ \t]*(?:\r?\n|$)|(?:async\s+)?def\s+\w+\s*\([^)]*\)\s*(?:->[^:\n]+)?:|from\s+[\w.]+\s+import\s+|import\s+[\w.]+(?:\s+as\s+\w+)?[ \t]*(?:\r?\n|$)|class\s+\w+(?:\([^)]*\))?:)/],
	['typescript', /^(?:export\s+)?(?:interface\s+\w+\s*\{|type\s+\w+\s*=|(?:const|let)\s+\w+\s*:\s*[\w[<])/],
	['javascript', /^(?:console\.(?:log|warn|error)\(|(?:export\s+)?(?:(?:const|let|var)\s+[\w$]+\s*=|(?:async\s+)?function\s+[\w$]+\s*\()|import\s+.+\s+from\s+['"])/],
	['rust', /^(?:pub\s+)?fn\s+\w+\s*\(/],
	['go', /^(?:package\s+main\b|func\s+\w+\s*\()/],
	['cpp', /^#include\s*[<"]/],
	['java', /^public\s+(?:static\s+void\s+main\(|class\s+\w+\s*\{)/],
	['bash', /^#!\/(?:usr\/bin\/env\s+|bin\/)(?:ba|z)?sh\b/],
	['sql', /^(?:select\s+\S[\s\S]*?\bfrom\s+\w|insert\s+into\s+\w|create\s+table\s+\w|update\s+\w+\s+set\s+)/i],
	['html', /^<(?:!doctype html|html|div|body|section|script|head|p|h[1-6])\b/i]
]

function detectLanguage(text: string) {
	if (text.startsWith('{') || text.startsWith('[')) {
		try {
			JSON.parse(text)
			return 'json'
		} catch {}
	}
	return patterns.find(([, pattern]) => pattern.test(text))?.[0]
}

function isMarkdown(text: string) {
	return /^ {0,3}(?:#{1,6}[ \t]+\S|>\s+\S|[-*+] \[[ xX]\] )/m.test(text)
		|| /^(?:[-*+]|\d+\.)[ \t]+\S.*\r?\n[ \t]*(?:[-*+]|\d+\.)[ \t]+/m.test(text)
		|| /\*\*[^*\n]+\*\*|(?:^|\s)__[^_\n]+__(?:\s|$)|`[^`\n]+`|\[[^\[\]\n]+\]\([^) \n]+\)/.test(text)
		|| /^[^|\n]*\|[^\n]*\r?\n[ \t]*\|?[ \t]*:?-{3,}:?[ \t]*\|/m.test(text)
}

export function noteBlock(data: Pick<CreateAiNote, 'content' | 'format' | 'language' | 'fileName'>) {
	const text = data.content.trim()
	const code = (body: string, language?: string) => ({
		type: 'code' as const, code: body, language: language || 'plaintext', fileName: data.fileName || ''
	})
	const markdown = (body: string) => ({ type: 'text' as const, text: body, markdown: true })
	if (data.format === 'markdown') return markdown(text)
	if (data.format === 'code') return code(data.content, data.language || detectLanguage(text))

	const lines = text.split(/\r?\n/)
	const fence = /^(`{3,}|~{3,})[ \t]*([\w+#.-]{0,64})$/.exec(lines[0]!.trimEnd())
	if (fence && lines.length > 2 && lines.at(-1) === fence[1] && !lines.slice(1, -1).some(line => line.trim() === fence[1])) {
		const body = lines.slice(1, -1).join('\n')
		const tag = fence[2]?.toLowerCase()
		if (!body.trim()) return markdown(text)
		if (tag === 'md' || tag === 'markdown') return markdown(body)
		const aliases: Record<string, string> = { py: 'python', js: 'javascript', ts: 'typescript', sh: 'bash' }
		const language = tag && Object.hasOwn(aliases, tag) ? aliases[tag] : tag
		return code(body, language || data.language || detectLanguage(body.trim()))
	}

	if (/^ {0,3}(?:```|~~~)/m.test(text)) return markdown(text)
	const language = data.language || detectLanguage(text)
	if (language) return code(data.content, language)
	return isMarkdown(text) ? markdown(text) : { type: 'text' as const, text }
}
