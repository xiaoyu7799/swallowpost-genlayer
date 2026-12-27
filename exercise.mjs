import { createClient, createAccount } from 'genlayer-js'
import { studionet } from 'genlayer-js/chains'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
const code = fs.readFileSync('contract.py', 'utf8')
const plan = JSON.parse(fs.readFileSync('examples.json'))
const wallets = {}
const rpc = createClient({ chain: studionet })
assert.equal(await rpc.getChainId(), 61999)
const journal = {
  network: 'Stable Studionet',
  chain: 61999,
  sourceSha256: createHash('sha256').update(code).digest('hex'),
  transactions: [],
  records: [],
}
const save = () =>
  fs.writeFileSync(
    'run.json',
    JSON.stringify(
      journal,
      (_, v) => (typeof v === 'bigint' ? v.toString() : v),
      2,
    ) + '\n',
  )
async function retry(fn) {
  for (let i = 0; ; i++) {
    try {
      return await fn()
    } catch (err) {
      if (i >= 5) throw err
      await new Promise((r) => setTimeout(r, 4000))
    }
  }
}
async function capture(row) {
  const hash = row.hash
  await retry(() =>
    rpc.waitForFinalization({ hash, interval: 4800, retries: 80 }),
  )
  const raw = await retry(() =>
    rpc.request({ method: 'eth_getTransactionByHash', params: [hash] }),
  )
  Object.assign(row, {
    status: raw.status,
    execution: raw.txExecutionResultName,
    result: raw.result,
    votes: raw.consensus_data?.votes,
  })
  if (row.method === 'deploy') journal.address = raw.to_address
  save()
  console.log(row.status, row.execution, row.result)
  assert.equal(raw.status, 'FINALIZED')
  assert.equal(raw.txExecutionResultName, 'FINISHED_WITH_RETURN')
  assert.equal(raw.result, 1)
  assert.ok(Object.values(row.votes).filter((v) => v === 'agree').length >= 3)
}
const query = async (functionName, args = []) =>
  rpc.readContract({
    address: journal.address,
    functionName,
    args,
    transactionHashVariant: 'latest-final',
  })
const read = (...args) => retry(() => query(...args))
async function submit(actor, method, args) {
  if (!wallets[actor]) {
    const account = createAccount()
    const c = createClient({ chain: studionet, account })
    await c.request({
      method: 'sim_fundAccount',
      params: [account.address, 1e18],
    })
    for (
      let i = 0;
      i < 30 && (await c.getBalance({ address: account.address })) === 0n;
      i++
    )
      await new Promise((r) => setTimeout(r, 1200))
    wallets[actor] = c
  }
  const c = wallets[actor]
  const fees = await retry(() =>
    c.estimateTransactionFees({
      leaderTimeunitsAllocation: 600,
      validatorTimeunitsAllocation: 600,
      rotations: [1],
      appealRounds: 0,
    }),
  )
  const options = { args, fees, leaderOnly: false }
  const hash =
    method === 'deploy'
      ? await c.deployContract({ ...options, code })
      : await c.writeContract({
          ...options,
          address: journal.address,
          functionName: method,
          value: 0n,
        })
  const row = { method, args, actor: c.account.address, hash }
  journal.transactions.push(row)
  save()
  console.log(method, hash)
  await capture(row)
}

assert.ok(
  !fs.existsSync('run.json'),
  'Move existing journal before running a new deployment',
)
await retry(() => rpc.getContractSchemaForCode(code))
await submit(0, 'deploy', [])
assert.equal(await retry(() => rpc.getContractCode(journal.address)), code)
for (const [who, method, args] of plan) {
  for (let attempt = 0; ; attempt++) {
    try {
      await submit(who, method, args)
      break
    } catch (err) {
      const row = journal.transactions.at(-1)
      if (
        !row ||
        row.method !== method ||
        row.status !== 'FINALIZED' ||
        row.result === 1 ||
        attempt === 2
      )
        throw err
      journal.failures ??= []
      journal.failures.push(journal.transactions.pop())
      save()
    }
  }
  const id = typeof args[0] === 'number' ? args[0] : Number(await read('size'))
  const state = JSON.parse(await read('inspect', [id]))
  journal.records.push({ id, state })
  console.log(id, state.state)
  save()
}

