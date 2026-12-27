# SwallowPost

A two-question community mailbox with independent answer credit on GenLayer.

[Open app](https://xiaoyu7799.github.io/swallowpost-genlayer/) · [Contract](https://explorer-studio.genlayer.com/address/0x8C17AB1603E9fFDC32cbfdF61cd33a84406C4b06) · [Deployment](https://explorer-studio.genlayer.com/transactions/0xfb1bf6a28b39c3e24563f4e1ef7bf3033d65dac8b0acfc0a9a76785b07ae7f3f) · [Receipts](evidence.json)

![SwallowPost workspace](preview.png)

## Read the mailbag

Open the print club thread. The first letter settles the venue and leaves the packing question open. A second correspondent supplies the missing information. Expand **All letters** to audit per-question decisions. In thread 2 a promise to answer later earns no credit. Use **Find open post** to scan the next ten threads, or start your own with **Write a post**. Share its link with a different signer.

A moderator could favor one contributor by closing both questions after a partial reply. Each validator evaluates each question independently against the same signed letter. Only DIRECT locks the first answering letter for a slot. ABSENT, INCOMPLETE and UNKNOWN remain visible without taking that credit. Later answers can fill the other slot but never displace an earlier winner. The ballot is compared in question order, so swapping otherwise identical scores fails.

- `post(subject, first, second)` creates two slots with limits 80, 220 and 220 characters.
- `reply(id, version, letter)` requires a different wallet from the opener and the current letter count. Replies have a 500-character limit. A concurrent reply makes the previous version stale.
- `answers` contains zero-based letter offsets, with −1 for unresolved slots. Both filled means COMPLETE. Twelve letters without completion means EXPIRED.

This is a responsiveness log. A specific but false claim can earn credit. Wallets are pseudonymous and spam can exhaust a thread. Use low-stakes community questions and independently verify factual claims. The swallow illustration was generated for this interface with OpenAI ImageGen.

## Run and verify

Use Python 3.12 and Node 24. From the repository root run

```sh
python -m unittest -v
npm ci --ignore-scripts
npm run verify
npm run dev
npm run build
```

Offline tests replace the host with synthetic ballots. The network verifier independently reads Stable Studionet (61999), compares deployed bytes and source digest, decodes calls, checks signer addresses and successful votes, then compares the latest finalized state for each example. See [source](contract.py) and [call sequence](examples.json). Read `size()` for the count and `inspect(id)` for JSON, starting at 1. Missing records return an empty string.

Read without signing. Choose a browser wallet funded with test GEN or a disposable local session with test faucet access. The session key disappears on reload. After choosing a wallet submit the form to sign. The browser stores a pending hash for recovery. Check the explorer before repeating any interrupted write. Accepted transactions still await finality. Only successful finalized executions trigger an updated record. The initial snapshot is labeled until a live read succeeds. The selector lists the newest 60 records plus the selected ID. Older links use `?id=1` with the desired number.

**Evidence:** 9 successful transactions including deployment. 0 unsuccessful attempts are grouped separately. [Browser write](https://explorer-studio.genlayer.com/transactions/0xa35b7659026970934992030301446d3b28cb5da7e3c058e9c6443cd528da5e5a).

For an independent deployment run `npm run exercise` in a fresh checkout. It creates ephemeral accounts, uses the test faucet and writes an ignored run.json. Use an isolated deployment while replaying the numbered calls. The script retries a finalized unsuccessful write at most twice and stops on unresolved failures. Exact outcomes may differ across runs.

Every semantic write uses GenLayer multi-validator execution. A malformed response gets one additional model attempt. The verifier reruns the observation and compares normalized facts in fixed order. No single server labels the inputs. Without this step a trusted interpreter must supply the facts driving the transition. Strict agreement can reduce availability. Untrusted text can still confuse models and multiple validators can share a bias. All inputs and history are public.
