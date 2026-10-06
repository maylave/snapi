// db/blockSerializers.ts
import type {
  AudioBlock,
  CodeBlock,
  FileBlock,
  ImageBlock,
  LinkBlock,
  ListBlock,
  MessageBlock,
  NoteBlock,
  QuoteBlock,
  TextBlock,
  TodoBlock,
} from '../../src/types/message'
import { messageBlocks } from './schema'

type BlockRow = typeof messageBlocks.$inferSelect
type BlockRowInsert = typeof messageBlocks.$inferInsert

abstract class BlockSerializer<T extends MessageBlock> {
  abstract readonly type: T['type']

  abstract toRow(block: T, messageId: number, position: number): BlockRowInsert
  abstract fromRow(row: BlockRow): T
}

class TextBlockSerializer extends BlockSerializer<TextBlock> {
  readonly type = 'text' as const

  toRow(block: TextBlock, messageId: number, position: number): BlockRowInsert {
    return {
      id: block.id,
      messageId,
      position,
      type: this.type,
      meta: { content: block.content },
    }
  }

  fromRow(row: BlockRow): TextBlock {
    return { id: row.id, type: 'text', content: (row.meta?.content as string) ?? '' }
  }
}

class QuoteBlockSerializer extends BlockSerializer<QuoteBlock> {
  readonly type = 'quote' as const

  toRow(block: QuoteBlock, messageId: number, position: number): BlockRowInsert {
    return {
      id: block.id,
      messageId,
      position,
      type: this.type,
      meta: { content: block.content },
    }
  }

  fromRow(row: BlockRow): QuoteBlock {
    return { id: row.id, type: 'quote', content: (row.meta?.content as string) ?? '' }
  }
}

class NoteBlockSerializer extends BlockSerializer<NoteBlock> {
  readonly type = 'note' as const

  toRow(block: NoteBlock, messageId: number, position: number): BlockRowInsert {
    return {
      id: block.id,
      messageId,
      position,
      type: this.type,
      meta: { content: block.content },
    }
  }

  fromRow(row: BlockRow): NoteBlock {
    return { id: row.id, type: 'note', content: (row.meta?.content as string) ?? '' }
  }
}

class ListBlockSerializer extends BlockSerializer<ListBlock> {
  readonly type = 'list' as const

  toRow(block: ListBlock, messageId: number, position: number): BlockRowInsert {
    return {
      id: block.id,
      messageId,
      position,
      type: this.type,
      meta: { content: block.content },
    }
  }

  fromRow(row: BlockRow): ListBlock {
    return { id: row.id, type: 'list', content: (row.meta?.content as string) ?? '' }
  }
}

class TodoBlockSerializer extends BlockSerializer<TodoBlock> {
  readonly type = 'todo' as const

  toRow(block: TodoBlock, messageId: number, position: number): BlockRowInsert {
    return {
      id: block.id,
      messageId,
      position,
      type: this.type,
      meta: { content: block.content },
    }
  }

  fromRow(row: BlockRow): TodoBlock {
    return { id: row.id, type: 'todo', content: (row.meta?.content as string) ?? '' }
  }
}

class LinkBlockSerializer extends BlockSerializer<LinkBlock> {
  readonly type = 'link' as const

  toRow(block: LinkBlock, messageId: number, position: number): BlockRowInsert {
    return {
      id: block.id,
      messageId,
      position,
      type: this.type,
      meta: { url: block.url, title: block.title },
    }
  }

  fromRow(row: BlockRow): LinkBlock {
    return {
      id: row.id,
      type: 'link',
      url: (row.meta?.url as string) ?? '',
      title: row.meta?.title as string | undefined,
    }
  }
}

class ImageBlockSerializer extends BlockSerializer<ImageBlock> {
  readonly type = 'image' as const

  toRow(block: ImageBlock, messageId: number, position: number): BlockRowInsert {
    return {
      id: block.id,
      messageId,
      position,
      type: this.type,
      fileName: block.fileName,
      fileUrl: block.fileUrl,
      fileSize: block.fileSize,
    }
  }

  fromRow(row: BlockRow): ImageBlock {
    return {
      id: row.id,
      type: 'image',
      fileUrl: row.fileUrl ?? '',
      fileName: row.fileName ?? undefined,
      fileSize: row.fileSize ?? undefined,
    }
  }
}

class AudioBlockSerializer extends BlockSerializer<AudioBlock> {
  readonly type = 'audio' as const

  toRow(block: AudioBlock, messageId: number, position: number): BlockRowInsert {
    return {
      id: block.id,
      messageId,
      position,
      type: this.type,
      fileName: block.fileName,
      fileUrl: block.fileUrl,
      fileSize: block.fileSize,
      meta: block.duration !== undefined ? { duration: block.duration } : undefined,
    }
  }

  fromRow(row: BlockRow): AudioBlock {
    return {
      id: row.id,
      type: 'audio',
      fileUrl: row.fileUrl ?? '',
      fileName: row.fileName ?? undefined,
      fileSize: row.fileSize ?? undefined,
      duration: row.meta?.duration as number | undefined,
    }
  }
}

class CodeBlockSerializer extends BlockSerializer<CodeBlock> {
  readonly type = 'code' as const

  toRow(block: CodeBlock, messageId: number, position: number): BlockRowInsert {
    return {
      id: block.id,
      messageId,
      position,
      type: this.type,
      fileName: block.fileName,
      fileUrl: block.fileUrl,
      fileSize: block.fileSize,
      meta: {
        content: block.textContent,
        language: block.language,
        fileColors: block.fileColors,
      },
    }
  }

  fromRow(row: BlockRow): CodeBlock {
    return {
      id: row.id,
      type: 'code',
      fileName: row.fileName ?? '',
      fileSize: row.fileSize ?? undefined,
      fileUrl: row.fileUrl ?? undefined,
      textContent: (row.meta?.content as string) ?? '',
      language: row.meta?.language as string | undefined,
      fileColors: row.meta?.fileColors as string[] | undefined,
    }
  }
}

class FileBlockSerializer extends BlockSerializer<FileBlock> {
  readonly type = 'file' as const

  toRow(block: FileBlock, messageId: number, position: number): BlockRowInsert {
    return {
      id: block.id,
      messageId,
      position,
      type: this.type,
      fileName: block.fileName,
      fileUrl: block.fileUrl,
      fileSize: block.fileSize,
      meta: { fileKind: block.fileKind },
    }
  }

  fromRow(row: BlockRow): FileBlock {
    return {
      id: row.id,
      type: 'file',
      fileName: row.fileName ?? '',
      fileSize: row.fileSize ?? undefined,
      fileUrl: row.fileUrl ?? undefined,
      fileKind: (row.meta?.fileKind as FileBlock['fileKind']) ?? 'other',
    }
  }
}

// Фасад: единая точка входа для кодирования/декодирования, скрывает
// регистр сериализаторов от вызывающего кода (IPC-хендлеров).
export class BlockCodec {
  private static readonly serializers: BlockSerializer<MessageBlock>[] = [
    new TextBlockSerializer(),
    new QuoteBlockSerializer(),
    new NoteBlockSerializer(), // ✅ Добавлено
    new ListBlockSerializer(), // ✅ Добавлено
    new TodoBlockSerializer(), // ✅ Добавлено
    new LinkBlockSerializer(),
    new ImageBlockSerializer(),
    new AudioBlockSerializer(),
    new CodeBlockSerializer(),
    new FileBlockSerializer(),
  ] as unknown as BlockSerializer<MessageBlock>[]

  private static resolve(type: string): BlockSerializer<MessageBlock> {
    const serializer = this.serializers.find((s) => s.type === type)
    if (!serializer) throw new Error(`BlockCodec: неизвестный тип блока "${type}"`)
    return serializer
  }

  static encode(block: MessageBlock, messageId: number, position: number): BlockRowInsert {
    return this.resolve(block.type).toRow(block, messageId, position)
  }

  static encodeMany(blocks: MessageBlock[], messageId: number): BlockRowInsert[] {
    return blocks.map((block, position) => this.encode(block, messageId, position))
  }

  static decode(row: BlockRow): MessageBlock {
    return this.resolve(row.type).fromRow(row)
  }

  static decodeMany(rows: BlockRow[]): MessageBlock[] {
    return [...rows].sort((a, b) => a.position - b.position).map((row) => this.decode(row))
  }
}
