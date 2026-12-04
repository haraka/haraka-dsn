import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { describe, it } from 'node:test'

const require = createRequire(import.meta.url)

describe('package entry', () => {
  it('import() exposes the DSN class', async () => {
    const { default: DSN } = await import('@haraka/dsn')
    assert.equal(DSN.no_such_user().toString(), '5.1.1 No such user')
  })

  it('require() returns the class itself', async () => {
    const { default: DSN } = await import('@haraka/dsn')
    assert.equal(require('@haraka/dsn'), DSN)
  })

  it('rejects deep imports', async () => {
    await assert.rejects(import('@haraka/dsn/index.js'), {
      code: 'ERR_PACKAGE_PATH_NOT_EXPORTED',
    })
  })
})
