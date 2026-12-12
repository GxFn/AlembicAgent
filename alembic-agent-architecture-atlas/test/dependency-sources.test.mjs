import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import {
  analyzeRepository,
  atlasRoot,
  diagrams,
  documentParts,
  evidenceRows,
  repositoryRoot,
  walk,
} from '../scripts/atlas-lib.mjs';

// 专题有三种读法。仅核对边数无法发现反向箭头、同名文件混用、错误的成员清单或断掉的行为证据链接。
const read = (file) => documentParts(readFileSync(file, 'utf8')).body;
const maps = walk(atlasRoot, 'maps')
  .filter((p) => p.endsWith('/file-dependency.md'))
  .map((p) => path.join(atlasRoot, p));
test('每个文件专题只有一个正典图源，端点、行号、成员及阅读起点均能从本版源码复核', () => {
  assert.equal(maps.length, 13);
  const { edges } = analyzeRepository(repositoryRoot);
  for (const file of maps) {
    const body = read(file);
    const sources = diagrams(body);
    assert.equal(sources.length, 1, file);
    const source = sources[0].source;
    const terms = [
      ...body.matchAll(/^\| (\*{2})?([^|*]+)(?:\*{2})? \| \x60([^\x60]+)\x60　[^|]+ \|$/gmu),
    ];
    const paths = new Map(terms.map(([, , name, p]) => [name, p]));
    const nodes = new Map(
      [...source.matchAll(/^ {2}(\w+)\["([^"]+)"\]$/gmu)].map(([, id, label]) => [
        id,
        paths.get(label),
      ]),
    );
    assert.equal(terms.filter(([, marked]) => marked).length, 1, file);
    assert.ok(![...nodes.values()].includes(undefined), file);
    assert.equal(new Set(nodes.values()).size, terms.length, file);
    const rows = evidenceRows(body);
    const arrows = [...source.matchAll(/^ {2}(\w+) -->\|"(E-[A-Z0-9-]+) ([^"]+)"\| (\w+)$/gmu)];
    assert.equal(rows.length, arrows.length, file);
    const seen = new Set();
    for (const [, start, id, kind, end] of arrows) {
      const from = nodes.get(start),
        to = nodes.get(end);
      const row = rows.find((r) => r.id === id);
      assert.equal(row?.code, `\x60${from}\x60 → \x60${to}\x60`, id);
      assert.ok(!seen.has(row.code), id);
      seen.add(row.code);
      const statements = edges.filter((e) => e.from === from && e.to === to);
      assert.ok(statements.length, id);
      const kinds = new Set(statements.map((e) => e.binding));
      const expected = statements.every((e) => e.kind === 'type-query')
        ? '类型查询'
        : statements.every((e) => e.kind === 're-export')
          ? '再导出'
          : statements.some((e) => e.kind === 're-export')
            ? '混合 · 含再导出'
            : kinds.size === 1 && kinds.has('type')
              ? '类型导入'
              : kinds.size === 1 && kinds.has('value')
                ? '值导入'
                : '混合导入';
      assert.equal(kind, expected, id);
      for (const e of statements) {
        const location = `L${e.line}${e.endLine === e.line ? '' : `–${e.endLine}`} `;
        assert.ok(row.claim.includes(location), `${id} ${location}`);
        const names = e.members.map(
          (m) => `${m.typeOnly ? 'type ' : ''}${m.name}${m.alias ? ` as ${m.alias}` : ''}`,
        );
        if (names.length) {
          assert.ok(row.claim.includes(`\x60${names.join(', ')}\x60`), id);
        }
      }
    }
    if (file.endsWith('06-tool-execution/file-dependency.md')) {
      assert.equal(nodes.size, 8);
      assert.equal(rows.length, 8);
      const all = new Set(nodes.values());
      const actual = edges
        .filter((e) => all.has(e.from) && all.has(e.to))
        .map((e) => `\x60${e.from}\x60 → \x60${e.to}\x60`);
      assert.deepEqual(seen, new Set(actual));
    }
    assert.ok(rows.every((row) => !['E-T02-D1-03', 'E-T03-D1-03'].includes(row.id)));
  }
});

test('每个专题都能由讲解跳到同一版本的调用证据行', () => {
  for (const file of maps) {
    const links = [...read(file).matchAll(/\]\(([^#)]+\.md)#evidence-(E-[A-Z0-9-]+)\)/gu)];
    assert.ok(links.length > 0, file);
    for (const [, relative, id] of links) {
      const target = path.resolve(path.dirname(file), relative);
      assert.equal(evidenceRows(read(target)).filter((r) => r.id === id).length, 1, id);
    }
  }
});
