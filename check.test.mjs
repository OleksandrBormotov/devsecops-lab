import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,cpSync,rmSync,unlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {verify} from './check.mjs'
test('the two demos are reachable',()=>verify('site'))
for (const [name,change,expected] of [
  ['missing demo',root=>unlinkSync(join(root,'tracepoint/index.html')),/Missing local asset/],
  ['accidental database',root=>writeFileSync(join(root,'demo.db'),'synthetic'),/Private file/],
  ['accidental environment file',root=>writeFileSync(join(root,'.env'),'DEMO=yes'),/Private file/]
]){
  test(name,t=>{
    const root=mkdtempSync(join(tmpdir(),'portfolio-ci-'))
    t.after(()=>rmSync(root,{recursive:true,force:true}))
    cpSync('site',root,{recursive:true})
    change(root)
    assert.throws(()=>verify(root),expected)
  })
}
