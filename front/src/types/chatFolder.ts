// types/chatFolder.ts
export interface ChatFolderNode {
  id: string
  name: string
  chatIds: string[]
  children: ChatFolderNode[]
}
