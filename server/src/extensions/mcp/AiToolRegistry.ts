import type { AiTool, AiToolOptions, AiPermission } from './types.js'

export class AiToolRegistry {
	private tools = new Map<string, AiTool>()

	register(action: string, options: AiToolOptions) {
		if (!options.enabled) {
			this.remove(action)
			return
		}

		this.tools.set(action, {
			...options,
			action
		})
	}

	remove(action: string) {
		this.tools.delete(action)
	}

	get(action: string): AiTool | undefined {
		return this.tools.get(action)
	}

	getAll(): AiTool[] {
		return Array.from(this.tools.values())
	}

	getAllowed(permissions: AiPermission[]): AiTool[] {
		return this.getAll().filter(tool => permissions.includes(tool.permission))
	}

	has(action: string): boolean {
		return this.tools.has(action)
	}

	clear() {
		this.tools.clear()
	}
}
