import { createClient, abi } from "genlayer-js";
import { studionet } from "genlayer-js/chains";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

const rpc = createClient({ chain: studionet });
const proof = JSON.parse(readFileSync("evidence.json"));
const code = readFileSync("contract.py", "utf8");
const { address, transactions, records } = proof;
async function retry(fn) {
  for (let n = 0; ; n++) {
    try {
      return await fn();
    } catch (e) {
      if (n === 5) throw e;
      await new Promise((r) => setTimeout(r, 4000 * (n + 1)));
    }
  }
}
assert.equal(await retry(() => rpc.getChainId()), 61999);
assert.equal(proof.chain, 61999);
assert.equal(
  createHash("sha256").update(code).digest("hex"),
  proof.sourceSha256,
);
assert.equal(await retry(() => rpc.getContractCode(address)), code);
assert.equal(records.length + 1, transactions.length);
const calls = transactions;
assert.equal(new Set(calls.map((t) => t.hash)).size, calls.length);
const read = async (functionName, ...args) =>
  JSON.parse(
    await retry(() =>
      rpc.readContract({
        address,
        functionName,
        args,
        transactionHashVariant: "latest-final",
      }),
    ),
  );
const latest = new Map(records.map((r) => [r.id, r.state]));

const convert = (value) =>
  JSON.parse(
    JSON.stringify(value, (_, v) => (typeof v === "bigint" ? Number(v) : v)),
  );
await Promise.all(
  calls.map(async (entry, i) => {
    const tx = await retry(() =>
      rpc.request({ method: "eth_getTransactionByHash", params: [entry.hash] }),
    );
    assert.equal(tx.hash, entry.hash);
    assert.equal(tx.to_address.toLowerCase(), address.toLowerCase());
    assert.equal(tx.from_address.toLowerCase(), entry.actor.toLowerCase());
    assert.deepEqual(tx.consensus_data.votes, entry.votes);
    assert.equal(tx.status, "FINALIZED");
    assert.equal(tx.txExecutionResultName, "FINISHED_WITH_RETURN");
    assert.equal(tx.result, 1);
    assert.equal(entry.status, tx.status);
    assert.equal(entry.execution, tx.txExecutionResultName);
    assert.equal(entry.result, tx.result);
    assert.ok(
      Object.values(tx.consensus_data.votes).filter((v) => v === "agree")
        .length >= 3,
    );
    if (i === 0) {
      assert.equal(entry.method, "deploy");
      assert.equal(
        Buffer.from(tx.data.contract_code, "base64").toString("utf8"),
        code,
      );
    } else {
      const call = abi.calldata.decode(
        new Uint8Array(Buffer.from(tx.data.calldata, "base64")),
      );
      assert.equal(call.get(""), entry.method);
      assert.deepEqual(convert(call.get("args")), entry.args);
    }
    console.log(entry.method, entry.hash, tx.status);
  }),
);
for (const failed of proof.failures ?? []) {
  const tx = await retry(() =>
    rpc.request({ method: "eth_getTransactionByHash", params: [failed.hash] }),
  );
  assert.equal(tx.to_address.toLowerCase(), address.toLowerCase());
  assert.equal(tx.hash, failed.hash);
  assert.equal(tx.from_address.toLowerCase(), failed.actor.toLowerCase());
  const call = abi.calldata.decode(
    new Uint8Array(Buffer.from(tx.data.calldata, "base64")),
  );
  assert.equal(call.get(""), failed.method);
  assert.deepEqual(convert(call.get("args")), failed.args);
  assert.equal(tx.result, failed.result);
  assert.notEqual(tx.result, 1);
  assert.equal(tx.status, failed.status);
}
for (const [id, state] of latest) {
  const current = await read("inspect", id);
  // Further replies may close a previously open thread.
  assert.deepEqual(
    current.letters.slice(0, state.letters.length),
    state.letters,
  );
  if (current.letters.length === state.letters.length)
    assert.deepEqual(current, state);
  else {
    for (const k of ["subject", "questions", "author"])
      assert.deepEqual(current[k], state[k]);
    state.answers.forEach((v, i) => {
      if (v >= 0) assert.equal(current.answers[i], v);
    });
  }
}
console.log(
  "Verified source, decoded calls, receipts and finalized state for",
  address,
);

for (const { state: row } of records) {
  const slots = [-1, -1];
  row.letters.forEach((letter, index) => {
    letter.facts.forEach((value, i) => {
      if (slots[i] >= 0) assert.equal(value, "LOCKED");
      else if (value === "DIRECT") slots[i] = index;
      else assert.equal(value, "NO_CREDIT");
    });
  });
  assert.deepEqual(row.answers, slots);
}
