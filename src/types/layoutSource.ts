import ts from "typescript";
import type { WorkspaceBlock } from "./chatWorkspace";

function literal(node: ts.Expression): unknown {
  if (ts.isAsExpression(node) || ts.isParenthesizedExpression(node) || ts.isSatisfiesExpression(node)) return literal(node.expression);
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(node.operand)) return -Number(node.operand.text);
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
  if (node.kind === ts.SyntaxKind.NullKeyword) return null;
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(literal);
  if (ts.isObjectLiteralExpression(node)) {
    return Object.fromEntries(node.properties.map(prop => {
      if (!ts.isPropertyAssignment(prop) || !(ts.isStringLiteral(prop.name) || ts.isIdentifier(prop.name))) throw Error("Ожидается именованное поле блока");
      return [prop.name.text, literal(prop.initializer)];
    }));
  }
  throw Error("Раскладка поддерживает массивы, объекты и литералы TypeScript");
}

export function parseLayout(source: string): WorkspaceBlock[] {
  const file = ts.createSourceFile("layout.ts", source, ts.ScriptTarget.Latest, true);
  const diagnostics = (file as ts.SourceFile & {parseDiagnostics?: ts.Diagnostic[]}).parseDiagnostics;
  if (diagnostics?.length) throw Error(ts.flattenDiagnosticMessageText(diagnostics[0]!.messageText, "\n"));
  const statement = file.statements[0];
  if (file.statements.length !== 1 || !statement || !ts.isExportAssignment(statement) || statement.isExportEquals) throw Error("Используйте export default [...]");
  const blocks = literal(statement.expression);
  if (!Array.isArray(blocks)) throw Error("Ожидается массив блоков");
  const ids = new Set<string>();
  let messages = false;
  for (const b of blocks) {
    if (!b || typeof b !== "object" || typeof b.title !== "string" || (b.half !== undefined && typeof b.half !== "boolean")) throw Error("Укажите title и корректную ширину блока");
    b.id ??= crypto.randomUUID();
    if (typeof b.id !== "string" || !b.id || ids.has(b.id)) throw Error("ID блока должен быть уникальным");
    ids.add(b.id);
    let valid = false;
    switch (b.kind) {
      case "messages": valid = !messages; messages = true; break;
      case "code": case "note": valid = typeof b.text === "string"; break;
      case "palette": valid = Array.isArray(b.colors) && b.colors.every((c: {value:string; name:string}) => c && typeof c.value === "string" && typeof c.name === "string"); break;
      case "checklist": valid = Array.isArray(b.items) && b.items.every((i: {id:string; text:string; done:boolean}) => i && typeof i.id === "string" && typeof i.text === "string" && typeof i.done === "boolean"); break;
      case "table": {
        const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every(x => typeof x === "string");
        valid = strings(b.table?.columns) && b.table.columns.length > 0 && Array.isArray(b.table.rows) && b.table.rows.every((r: unknown) => strings(r) && r.length === b.table.columns.length);
        break;
      }
      case "plugin": valid = typeof b.pluginType === "string" && !!b.pluginType; break;
    }
    if (!valid) throw Error("Проверьте тип и содержимое блока «" + b.title + "»");
  }
  return blocks;
}
