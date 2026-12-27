import { createAccount, createClient } from "genlayer-js";
import { studionet } from "genlayer-js/chains";
import current from "./evidence.json";
import previous from "./v1.json";

const params = new URLSearchParams(location.search);
export const legacy =
  params.get("v") === "1" || (!params.has("v") && params.has("id"));
const proof = legacy ? previous : current;
export const version = legacy ? "1" : "2";

export const address = proof.address;
export const explorer = "https://explorer-studio.genlayer.com";
export const cache = new Map(proof.records.map((r) => [r.id, r.state]));
if (proof.browser) cache.set(proof.browser.id, proof.browser.state);
export const short = (a) => a.slice(0, 6) + "…" + a.slice(-4);
export const $ = (selector) => document.querySelector(selector);
export const esc = (x) =>
  String(x).replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );
const rpc = createClient({ chain: studionet });
export const read = (functionName, ...args) =>
  rpc.readContract({
    address,
    functionName,
    args,
    transactionHashVariant: "latest-final",
  });
const pending = "studionet:" + address;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
export let wallet = "";
let signer,
  provider,
  busy = false,
  reloadView;
const status = (message, hash) => {
  $("#tx").hidden = false;
  $("#notice").textContent = message;
  $("#hash").hidden = !hash;
  if (hash) {
    $("#hash").textContent = short(hash) + " ↗";
    $("#hash").href = explorer + "/transactions/" + hash;
  }
};
export const report = (error) =>
  status(
    (error.shortMessage?.includes("unknown RPC")
      ? "Network request failed. Check the record and wallet history before retrying."
      : error.shortMessage || error.message || String(error)
    ).slice(0, 200),
  );

async function connect(guest) {
  if (busy) return;
  let account, selectedProvider;
  if (guest) {
    account = createAccount();
    selectedProvider = undefined;
  } else {
    selectedProvider = window.ethereum;
    if (!selectedProvider)
      throw Error(
        "No injected wallet found. Install one or use a test session.",
      );
    [account] = await selectedProvider.request({
      method: "eth_requestAccounts",
    });
    const chainId = "0xf22f";
    try {
      await selectedProvider.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId }],
      });
    } catch (e) {
      if (e.code !== 4902) throw e;
      await selectedProvider.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId,
            chainName: "GenLayer Studionet",
            rpcUrls: studionet.rpcUrls.default.http,
            nativeCurrency: studionet.nativeCurrency,
          },
        ],
      });
    }
  }
  provider = selectedProvider;
  signer = createClient({ chain: studionet, account, provider });
  wallet = (guest ? account.address : account).toLowerCase();
  $("#wallet").title = wallet;
  $("#wallet").textContent = (guest ? "Test · " : "") + short(wallet);
  $("#access").hidden = true;
  if ($("#post input").value && !$("#compose").open) $("#compose").showModal();
  status(
    guest
      ? "Test session ready. Its key expires on refresh."
      : "Wallet connected.",
  );
}

async function follow() {
  const saved = JSON.parse(localStorage.getItem(pending));
  if (!saved) return;
  const { hash, focus, actor } = saved;
  busy = true;
  $("#resume").hidden = true;
  try {
    for (let i = 0; i < 150; i++) {
      const tx = await rpc.request({
        method: "eth_getTransactionByHash",
        params: [hash],
      });
      const stage = tx?.status || "SUBMITTED";
      status(
        stage === "ACCEPTED"
          ? "Accepted · awaiting finality"
          : stage + " · checking consensus",
        hash,
      );
      if (
        ["CANCELED", "CANCELLED", "UNDETERMINED", "FINALIZED"].includes(stage)
      ) {
        localStorage.removeItem(pending);
        if (
          stage !== "FINALIZED" ||
          tx.txExecutionResultName !== "FINISHED_WITH_RETURN" ||
          tx.result !== 1
        ) {
          status(
            "No change recorded. Check the receipt, refresh, then retry · " +
              stage,
            hash,
          );
          return;
        }
        status("Finalized · execution succeeded", hash);
        await reloadView(focus, actor);
        return;
      }
      await pause(4000);
    }
    throw Error("Still pending");
  } catch {
    const active = !!localStorage.getItem(pending);
    status(
      active
        ? "Tracking paused. Resume this hash without resubmitting."
        : "Finalized · refresh to load the record.",
      hash,
    );
    $("#resume").hidden = !active;
  } finally {
    busy = false;
  }
}

export async function send(functionName, args, focus) {
  if (legacy) return status("Archived record. Open version 2 to write.");
  if (busy) return;
  if (localStorage.getItem(pending)) {
    await follow();
    return;
  }
  if (!wallet) {
    $("#access").hidden = false;
    return;
  }
  busy = true;
  try {
    if (provider) {
      const accounts = await provider.request({ method: "eth_accounts" });
      if (
        accounts[0]?.toLowerCase() !== wallet ||
        Number(await provider.request({ method: "eth_chainId" })) !== 61999
      )
        throw Error("Reconnect your wallet on Studionet before signing.");
    }
    status("Checking network and test balance…");
    if ((await rpc.getChainId()) !== 61999) throw Error("Wrong network");
    const fees = await signer.estimateTransactionFees({
      leaderTimeunitsAllocation: 600,
      validatorTimeunitsAllocation: 600,
      rotations: [1],
      appealRounds: 0,
    });
    if ((await rpc.getBalance({ address: wallet })) < fees.feeValue) {
      if (provider)
        throw Error("Add Studionet test GEN to your wallet before signing.");
      status("Requesting test GEN for this session…");
      await rpc.request({ method: "sim_fundAccount", params: [wallet, 1e18] });
      for (
        let i = 0;
        i < 24 && (await rpc.getBalance({ address: wallet })) < fees.feeValue;
        i++
      )
        await pause(1400);
      if ((await rpc.getBalance({ address: wallet })) < fees.feeValue)
        throw Error("Faucet pending. Check again in a minute.");
    }
    status(
      provider
        ? "Confirm the call in your wallet…"
        : "Signing with the session wallet…",
    );
    const hash = await signer.writeContract({
      address,
      functionName,
      args,
      value: 0n,
      leaderOnly: false,
      fees,
    });
    localStorage.setItem(
      pending,
      JSON.stringify({ hash, focus, actor: wallet }),
    );
    await follow();
  } catch (e) {
    report(e);
  } finally {
    busy = false;
  }
}

export function start(refresh) {
  reloadView = refresh;
  const jump = document.createElement("a");
  jump.href = legacy ? "?v=2" : "?v=1";
  jump.textContent = legacy ? "Open current contract ↗" : "Browse v1 archive";
  $("footer").append(jump);
  if (legacy) {
    const note = document.createElement("p");
    note.textContent = "Archived v1 · read only. ";
    note.append(jump.cloneNode(true));
    $("header").after(note);
    $("#wallet").hidden = true;
    const create = $("#new") || $("#probe button");
    create.hidden = true;
  }
  $("#wallet").onclick = () => {
    let label = $("#account");
    if (!label) {
      label = document.createElement("p");
      label.id = "account";
      label.style.overflowWrap = "anywhere";
      $("#access h2").after(label);
    }
    label.textContent = wallet ? "Current address · " + wallet : "";
    $("#access").hidden = false;
  };
  $("#guest").onclick = () => connect(true).catch(report);
  $("#injected").onclick = () =>
    connect(false).catch((e) => {
      $("#access").hidden = true;
      report(e);
    });
  $("#resume").onclick = () => {
    if (!busy) follow();
  };
  document.querySelector("#dismiss").onclick = () => {
    if (!localStorage.getItem(pending)) $("#tx").hidden = true;
  };
  $("#contract").href = explorer + "/address/" + address;
  $("#contract").textContent = short(address) + " ↗";
  refresh().catch(report);
  if (localStorage.getItem(pending)) follow();
}
