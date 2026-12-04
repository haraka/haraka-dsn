import DSN from '@haraka/dsn'

const created: DSN = DSN.create(550, 'nope', 1, 1)
const user: DSN = DSN.no_such_user()
const multi: DSN = DSN.mbox_full(['line one', 'line two'], '452')
const direct = new DSN(450, undefined, null, 4, 1)
const reply: string | string[] = direct.reply
const text: string = user.toString()
const cls: number = created.cls
const code: string = user.code.toString()

// @ts-expect-error the message is text
DSN.no_such_user(42)

// @ts-expect-error subject is a number
DSN.create(550, 'nope', '1')

export { multi, reply, text, cls, code }
