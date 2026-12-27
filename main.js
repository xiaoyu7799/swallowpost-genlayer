import { legacy, version } from "./chain.js";
import {
  wallet,
  read,
  send,
  start,
  $,
  esc,
  report,
  cache,
  short,
} from "./chain.js";
$("#new").onclick = () => $("#compose").showModal();
$("#post").onsubmit = (e) => {
  e.preventDefault();
  if (!wallet) {
    $("#compose").close();
    $("#wallet").click();
    return;
  }
  $("#compose").close();
  send(
    "post",
    [...document.querySelectorAll("#post input")].map((x) => x.value.trim()),
    null,
  );
};
function render(r) {
  const open = !legacy && ["OPEN", "PARTIAL"].includes(r.state);
  const questions = r.questions
    .map((q, i) => {
      const a = r.letters[r.answers[i]];
      return (
        '<div class="question"><small>0' +
        (i + 1) +
        "　" +
        (a ? "ANSWERED" : "UNANSWERED") +
        "</small><br>" +
        esc(q) +
        (a
          ? '<div class="answer">' +
            esc(a.text) +
            "<br><small>" +
            "Letter " +
            (r.answers[i] + 1) +
            " · " +
            short(a.by) +
            "</small></div>"
          : "") +
        "</div>"
      );
    })
    .join("");
  $("#record").innerHTML =
    "<small>" +
    esc(r.state) +
    "　 /　 FROM " +
    short(r.author) +
    "</small><h2>" +
    esc(r.subject) +
    "</h2>" +
    questions +
    "<details><summary>All letters (" +
    r.letters.length +
    "/12)</summary>" +
    r.letters
      .map(
        (x) =>
          "<p>" +
          esc(x.text) +
          "<br><small>" +
          short(x.by) +
          " · " +
          x.facts
            .map(
              (fact, i) =>
                "Q" +
                (i + 1) +
                " " +
                ({
                  DIRECT: "answered",
                  LOCKED: "already settled",
                  NO_CREDIT: "no credit",
                }[fact] || esc(fact)),
            )
            .join(" · ") +
          "</small></p>",
      )
      .join("") +
    "</details>" +
    (legacy
      ? ""
      : open
        ? '<form id="reply"><label>Reply to either or both questions<textarea maxlength="500" required placeholder="Share specific details…"></textarea></label><button>Sign & send ↗</button></form>'
        : '<p>Correspondence closed. <button id="next">Open newest post →</button></p>');
  if (open)
    $("#reply").onsubmit = (e) => {
      e.preventDefault();
      send("reply", [id, r.letters.length, $("textarea").value.trim()], id);
    };
  else if (!legacy) $("#next").onclick = () => refresh(null).catch(report);
}

let id = Number(new URLSearchParams(location.search).get("id")) || 1,
  seq = 0;
function show(n, count, row, fresh) {
  id = n;
  history.replaceState(null, "", "?v=" + version + "&id=" + n);
  $("#fresh").textContent = fresh
    ? "Finalized read"
    : "Saved snapshot · reconnect for updates";
  const ids = Array.from({ length: Math.min(count, 60) }, (_, i) => count - i);
  if (!ids.includes(n)) ids.push(n);
  $("#history").innerHTML = ids
    .map(
      (i) =>
        '<option value="' +
        i +
        '" ' +
        (i === n ? "selected" : "") +
        ">#" +
        i +
        " " +
        esc(cache.get(i)?.subject?.slice(0, 18) || cache.get(i)?.state || "") +
        "</option>",
    )
    .join("");
  render(row);
}
async function refresh(focus = id, actor) {
  const ticket = ++seq;
  const count = Number(await read("size"));
  let n = focus || count;
  if (!Number.isInteger(n) || n < 1 || n > count) throw Error("Unknown record");
  let row;
  for (let i = 0; i < 12 && n > 0; i++, n--) {
    row = JSON.parse(await read("inspect", n));
    if (focus || !actor || row.author === actor) break;
  }
  if (ticket !== seq) return;
  if (!row || (!focus && actor && row.author !== actor))
    throw Error("Select your new record manually");
  cache.set(n, row);
  show(n, count, row, true);
}
const findOpen = document.createElement("button");
findOpen.textContent = "Find open post";
$("nav").after(findOpen);
findOpen.onclick = async () => {
  findOpen.disabled = true;
  try {
    const total = Number(await read("size"));
    for (let k = 1; k <= Math.min(10, total); k++) {
      const n = ((id - k - 1 + total) % total) + 1;
      const row = JSON.parse(await read("inspect", n));
      if (["OPEN", "PARTIAL"].includes(row.state)) {
        await refresh(n);
        return;
      }
    }
    throw Error("No open posts in the next ten records.");
  } catch (err) {
    report(err);
  } finally {
    findOpen.disabled = false;
  }
};
$("#history").onchange = (e) => refresh(+e.target.value).catch(report);
$("#refresh").onclick = () => refresh().catch(report);
$("#link").onclick = async (e) => {
  await navigator.clipboard.writeText(location.href);
  $("#link").textContent = "Copied";
  setTimeout(() => ($("#link").textContent = "Copy link"), 1300);
};
if (cache.has(id)) show(id, Math.max(...cache.keys()), cache.get(id), false);
start(refresh);
