export type AiPermission =
	| 'profiles.read'
	| 'profiles.manage'
	| 'folders.read'
	| 'chats.read'
	| 'chats.create'
	| 'chats.update'
	| 'chats.delete'
	| 'notes.read'
	| 'notes.create'
	| 'notes.update'
	| 'notes.delete'
	| 'files.read'
	| 'files.write'
	| 'devices.read'
	| 'devices.control'
	| `plugins.${string}`

export interface AiToolOptions {
	enabled: boolean
	description: string
	permission: AiPermission
	inputSchema: Record<string, unknown>
}

export interface RegisterOptions {
	ai?: AiToolOptions
}

export interface AiTool extends AiToolOptions {
	action: string
}

export interface AiAgent {
	id: string
	name: string
	permissions: AiPermission[]
	allChats?: boolean
	allowedChatIds: string[]
}

export interface AiRequest {
	requestId: string
	action: string
	data?: unknown
}

export interface AiResponse {
	requestId: string
	status: 'ok' | 'error'
	payload?: unknown
	message?: string
}
