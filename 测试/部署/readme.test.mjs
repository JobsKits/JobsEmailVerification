import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const root = new URL('../../', import.meta.url)
const read = path => readFileSync(new URL(path, root), 'utf8')
const compact = value => value.replace(/[\s·，]/g, '')

test('根 README 直接展示七张 SVG，折叠的 Mermaid 源码与图中节点、连线一致', () => {
  const readme = read('README.md')
  const files = JSON.parse(read('.github/Distribution/files.json')).required
  // 外层 Markdown 围栏把原图保留为可复制的源码，避免 GitHub 再次调用富媒体渲染。
  const pair = /^!\[.+?\]\(\.\/(.+?\.svg)\)\s+<details>\s+<summary>[^<]+<\/summary>\s+~~~~markdown\n\x60{3}mermaid\n([\s\S]+?)\n\x60{3}\n~~~~\s+<\/details>/gm
  const diagrams = [...readme.matchAll(pair)]
  assert.equal(diagrams.length,7)
  assert.equal(new Set(diagrams.map(m=>m[1])).size,7)
  assert.doesNotMatch(readme.replace(pair,''),/^\s*\x60{3}mermaid/m)
  for (const [,file,source] of diagrams) {
    assert.ok(files.includes(file),file)
    const svg = read(file)
    assert.doesNotMatch(svg,/<(?:script|foreignObject|image)\b|\bhref\s*=|\bon\w+\s*=/i)
    const expected = [...source.matchAll(/(\w+)[[{]\(?"([^"]+)"\)?[\]}]/g)]
      .map(([,id,label])=>[id,compact(label)])
    const visible = [...svg.matchAll(/<g id="node-(\w+)">(.+?)<\/g>/g)]
      .map(([,id,group])=>[id,compact(group.replace(/<[^>]+>/g,''))])
    assert.deepEqual(visible.sort(),expected.sort(),file)
    const edges = [...source.matchAll(/^\s*(\w+).*?-->\s*(?:\|([^|]+)\|\s*)?(\w+)/gm)]
      .map(([,from,label,to])=>{
        if (label) assert.ok(svg.includes('>'+label.replaceAll('"','')+'</text>'),file)
        return from+'-'+to
      })
    const paths = [...svg.matchAll(/<path id="edge-([\w-]+)"/g)].map(m=>m[1])
    assert.deepEqual(paths.sort(),edges.sort(),file)
  }
})
