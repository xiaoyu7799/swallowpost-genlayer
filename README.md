# SwallowPost

A two-question community mailbox with independent answer credit on GenLayer.

[Open app](https://xiaoyu7799.github.io/swallowpost-genlayer/) · [Contract](https://explorer-studio.genlayer.com/address/0x2f17009a22331aF2dc1E997bBbb4488514Da786F) · [Deployment](https://explorer-studio.genlayer.com/transactions/0x3242b9d02fb225d4a6350412048648d15ba900a50cb9ae05b24fb142641dbc3c) · [Receipts](evidence.json)

![SwallowPost workspace](preview.png)

## Read the mailbag

Open the print club thread. The first letter settles the venue and leaves the packing question open. A second correspondent supplies the missing information. Expand **All letters** to audit per-question decisions. In thread 2 a promise to answer later earns no credit. Use **Find open post** to scan the next ten threads, or start your own with **Write a post**. Share its link with a different signer.

A moderator could favor one contributor by closing both questions after a partial reply. Each validator evaluates each question independently against the same signed letter. Only DIRECT locks the first answering letter for a slot. All incomplete, absent and uncertain readings leave open slots unclaimed. Later answers can fill the other slot but never displace an earlier winner. The ballot is compared in question order, so swapping otherwise identical scores fails.

- `post(subject, first, second)` creates two slots with limits 80, 220 and 220 characters.
- `reply(id, version, letter)` requires a different wallet from the opener and the current letter count. Replies have a 500-character limit. A concurrent reply makes the previous version stale.
- `answers` contains zero-based letter offsets, with −1 for unresolved slots. Both filled means COMPLETE. Twelve letters without completion means EXPIRED.

This is a responsiveness log. A specific but false claim can earn credit. Wallets are pseudonymous and spam can exhaust a thread. Use low-stakes community questions and independently verify factual claims. The swallow illustration was generated for this interface with OpenAI ImageGen.

## How the second reply is scored

Only credit for still-open questions matters. Each validator applies its reading to the current two answer slots. A closed slot always becomes LOCKED. A complete, responsive answer to an open question becomes DIRECT. All other readings become NO_CREDIT. Thus a validator can read a reply as incomplete while another sees an unrelated remark. Both leave the same question open. A disagreement about which question earns credit always fails. The letter log displays only these agreed effects.

[Previous deployment receipts](v1.json) · [Previous contract](https://explorer-studio.genlayer.com/address/0x8C17AB1603E9fFDC32cbfdF61cd33a84406C4b06)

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

Read without signing. Choose a browser wallet funded with test GEN or a disposable local session with test faucet access. The session key disappears on reload. After choosing a wallet submit the form to sign. The browser stores a pending hash for recovery. Check the explorer before repeating any interrupted write. Accepted transactions still await finality. Only successful finalized executions trigger an updated record. The initial snapshot is labeled until a live read succeeds. The selector lists the newest 60 records plus the selected ID. Use `?v=2&id=1` with the desired number. Original unversioned links with an ID open the v1 archive in read-only mode. Records have separate numbering on each deployment.

**Evidence:** 9 successful transactions including deployment. 0 unsuccessful attempts listed separately. [Browser write](https://explorer-studio.genlayer.com/transactions/0x8340a04a85d011c36ea6e31ef0baacf9ab79f983699d4b05b0362dfd3d07a48c).

For an independent deployment run `npm run exercise` in a fresh checkout. It creates ephemeral accounts, uses the test faucet and writes an ignored run.json. Use an isolated deployment while replaying the numbered calls. The script retries a finalized unsuccessful write at most twice and stops on unresolved failures. Exact outcomes may differ across runs.

Every semantic write uses GenLayer multi-validator execution. A malformed response gets one additional model attempt. The verifier reruns the observation and compares their canonical effects. No single server labels the inputs. Without this step a trusted interpreter must supply the facts driving the transition. Strict agreement can reduce availability. Untrusted text can still confuse models and multiple validators can share a bias. All inputs and history are public.
