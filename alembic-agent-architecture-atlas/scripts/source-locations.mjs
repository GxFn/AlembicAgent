import fs from 'node:fs';
import ts from 'typescript';
import { hash, safeFile } from './atlas-lib.mjs';

// 只为本版已经引用的声明保存行段。跳转指向声明或测试用例，不把它误作运行轨迹。
export function locateSymbols(source, file) {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const found = new Map();
  const line = (p) => tree.getLineAndCharacterOfPosition(p).line + 1;
  const add = (key, node) => {
    const start = line(node.getStart(tree)),
      end = line(node.getEnd() - 1);
    const items = found.get(key) ?? [];
    if (!items.some(([a, b]) => a === start && b === end)) {
      items.push([start, end]);
    }
    found.set(key, items);
  };
  function visit(node, owner = '') {
    const name = node.name?.getText(tree).replace(/^#/u, '');
    if (
      name &&
      (ts.isClassDeclaration(node) || ts.isInterfaceDeclaration(node) || ts.isEnumDeclaration(node))
    ) {
      add(name, node);
      owner = name;
    } else if (
      name &&
      (ts.isFunctionDeclaration(node) ||
        ts.isTypeAliasDeclaration(node) ||
        ts.isVariableDeclaration(node))
    ) {
      add(name, node);
    } else if (
      name &&
      (ts.isMethodDeclaration(node) ||
        ts.isMethodSignature(node) ||
        ts.isPropertyDeclaration(node) ||
        ts.isPropertyAssignment(node) ||
        ts.isGetAccessor(node))
    ) {
      if (owner) {
        add(`${owner}.${name}`, node);
      }
      add(name, node);
    } else if (ts.isConstructorDeclaration(node) && owner) {
      add(`${owner}.constructor`, node);
    } else if (
      ts.isCallExpression(node) &&
      /^(?:it|test)(?:\.|$)/u.test(node.expression.getText(tree)) &&
      node.arguments[0] &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      add(`case:${node.arguments[0].text}`, node);
    }
    ts.forEachChild(node, (child) => visit(child, owner));
  }
  visit(tree);
  return found;
}
export function sourceLocations(catalog, root) {
  const wanted = new Map();
  for (const doc of catalog.documents) {
    for (const m of doc.body.matchAll(/\x60([^\x60\n#]+)#([^\x60\n]+)\x60/gu)) {
      const items = wanted.get(m[1]) ?? new Set();
      items.add(m[2]);
      wanted.set(m[1], items);
    }
  }
  const pilot = 'alembic-agent-architecture-atlas/test/pilot.test.ts';
  const signatures = new Map(catalog.inventory.files.map((f) => [f.path, f.sha256]));
  signatures.set(pilot, catalog.pilot?.testFingerprint);
  const out = Object.create(null);
  for (const [file, keys] of wanted) {
    if (!signatures.get(file) || !/\.[mc]?[jt]sx?$/u.test(file)) {
      continue;
    }
    const content = fs.readFileSync(safeFile(root, file), 'utf8');
    if (hash(content) !== signatures.get(file)) {
      continue;
    }
    const positions = locateSymbols(content, file);
    for (const key of keys) {
      const name = key.startsWith('case:') ? decodeURIComponent(key) : key;
      const rows = positions.get(name);
      if (rows?.length) {
        out[`${file}#${key}`] = rows;
      }
    }
  }
  return out;
}
